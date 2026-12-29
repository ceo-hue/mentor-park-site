import { randomBytes } from "node:crypto";
import { memberSession } from "@/lib/mentoring/member";
import { ownerOf } from "@/lib/mentoring/member-plaza";
import { missingTable } from "@/lib/mentoring/store";
import { sameOrigin } from "@/lib/mentoring/upload";
import { rateLimiter } from "@/lib/site/rate-limit";
import { removeFiles } from "@/lib/talk/files";
import { NameTakenError, talkStore, type ListedPost, type PostRow, type ReplyRow, type TalkStore } from "@/lib/talk/store";
import { idOk, nameTaken, readName, readPost, readReply, type Link, type PublicPost, type PublicReply, type Role } from "@/lib/talk/talk";

/**
 * 커뮤니티. 읽기는 누구나, 쓰기는 회원만. 로그인 쿠키가 /mentoring 아래에서만 읽혀서 이 주소에 둔다.
 * GET  (목록) ?before= ?q= · ?mine=1 내 글과 답한 글 · ?post=ID 글 하나와 답
 * POST {action:"write"|"remove"|"like"|"reply"|"unreply"|"report"}
 */
export const dynamic = "force-dynamic";
const LIST = 100, POSTS_A_DAY = 20;
/** 서로 다른 계정이 이만큼 신고하면 운영자가 볼 때까지 숨긴다 */
const HIDE_AT = 3;
const writes = rateLimiter(10 * 60_000), talks = rateLimiter(10 * 60_000);
const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "private, no-store", Vary: "Cookie" } });
const newId = () => randomBytes(9).toString("base64url");

type Me = { owner: string; liked: Set<string>; answered: Set<string> } | null;
const publicPost = (p: ListedPost, me: Me): PublicPost => ({
  id: p.id, board: p.board, at: Date.parse(p.created_at), by: p.name, title: p.title, body: p.body, media: p.media, links: p.links, same: p.likes, count: p.replies,
  ...(p.edited_at ? { edited: true } : {}), ...(p.role ? { role: p.role } : {}), ...(p.status === "hidden" ? { hidden: true } : {}),
  ...(me?.owner === p.owner ? { me: true } : {}), ...(me?.liked.has(p.id) ? { liked: true } : {}), ...(me?.answered.has(p.id) ? { answered: true } : {}),
});
const publicReply = (r: ReplyRow, post: PostRow, owner?: string): PublicReply => r.status === "gone"
  ? { id: r.id, at: Date.parse(r.created_at), by: "", text: "", gone: true, ...(r.to ? { to: r.to } : {}) }
  : { id: r.id, at: Date.parse(r.created_at), by: r.name, text: r.text, ...(r.to ? { to: r.to } : {}), ...(r.role ? { role: r.role } : {}), ...(r.owner === post.owner ? { op: true } : {}), ...(r.owner === owner ? { me: true } : {}) };

export async function GET(request: Request) {
  try {
    const store = talkStore();
    if (!store) return reply({ error: "storage" }, 503);
    const params = new URL(request.url).searchParams, id = params.get("post"), q = params.get("q")?.slice(0, 100), before = params.get("before");
    if (before && !Number.isFinite(Date.parse(before))) return reply({ error: "before" }, 400);
    const session = await memberSession(), owner = session ? ownerOf(session.identity) : undefined;
    const touched = owner ? await store.touched(owner) : null;
    const me: Me = owner && touched ? { owner, liked: new Set(touched.liked), answered: new Set(touched.answered) } : null;

    if (id) {
      const post = idOk(id) ? (await store.posts({ ids: [id], all: true }))[0] : undefined;
      if (!post || (post.status !== "public" && post.owner !== owner)) return reply({ error: "missing" }, 404);
      return reply({ post: publicPost(post, me), replies: (await store.replies(id)).map(r => publicReply(r, post, owner)) });
    }
    if (params.get("mine")) {
      if (!owner || !touched) return reply({ posts: [] });
      const [own, answered] = await Promise.all([store.posts({ owner, all: true }), store.posts({ ids: touched.answered.slice(0, LIST) })]);
      return reply({ posts: [...own, ...answered.filter(p => p.owner !== owner)].map(p => publicPost(p, me)) });
    }
    const [rows, nickname] = await Promise.all([store.posts({ before: before ?? undefined, words: q, limit: LIST + 1 }), owner ? store.name(owner) : ""]);
    return reply({ member: session && { role: session.member.role }, nickname, posts: rows.slice(0, LIST).map(p => publicPost(p, me)),
      // 다음 쪽은 이 글보다 먼저 쓴 글부터
      next: rows.length > LIST ? rows[LIST - 1].created_at : null });
  } catch (e) {
    return reply({ error: missingTable(e) ? "table" : "load" }, 503);
  }
}

/** 유튜브 영상의 제목. 정해진 유튜브 주소에만 묻고, 늦거나 없으면 제목 없이 둔다 */
async function titled(link: Link, known: Link[]): Promise<Link> {
  if (!link.yt) return link;
  const before = known.find(l => l.yt === link.yt)?.title;
  if (before) return { ...link, title: before };
  try {
    const res = await fetch("https://www.youtube.com/oembed?format=json&url=" + encodeURIComponent("https://www.youtube.com/watch?v=" + link.yt), { signal: AbortSignal.timeout(2500), redirect: "error" });
    const title = res.ok ? (await res.json()).title : null;
    return typeof title === "string" && title.trim() ? { ...link, title: title.trim().slice(0, 120) } : link;
  } catch { return link; }
}

export async function POST(request: Request) {
  let from = false;
  try { from = sameOrigin(request); } catch { /* 알 수 없는 곳 */ }
  if (!from || !request.headers.get("content-type")?.startsWith("application/json")) return reply({ error: "origin" }, 403);
  const body = await request.json().catch(() => null);
  try {
    const session = await memberSession();
    if (!session) return reply({ error: "login" }, 401);
    const store = talkStore();
    if (!store) return reply({ error: "storage" }, 503);
    const owner = ownerOf(session.identity), action = body?.action;
    if (writes(owner, 150)) return reply({ error: "busy" }, 429);
    const role: Role | null = session.member.role === "mentor" || session.member.role === "admin" ? session.member.role : null;
    const now = new Date().toISOString();

    if (action === "write") return await write(store, owner, role, now, body);

    if (action === "unreply") {
      const row = idOk(body.id) ? await store.reply(body.id) : null;
      if (!row || row.owner !== owner || row.status !== "public") return reply({ error: "missing" }, 404);
      await store.removeReply(row);
      return reply({ ok: true });
    }

    const post = idOk(body?.post) ? (await store.posts({ ids: [body.post], all: true }))[0] : undefined;
    if (!post || (post.status !== "public" && post.owner !== owner)) return reply({ error: "missing" }, 404);

    if (action === "remove") {
      if (post.owner !== owner) return reply({ error: "missing" }, 404);
      const files = (await store.files({ post: post.id })).map(f => f.id);
      await store.removePost(post.id);
      // 글은 이미 지웠다. 파일을 못 지우면 하루 뒤 정리 때 다시 지운다
      await removeFiles(store, files).catch(() => undefined);
      return reply({ ok: true });
    }
    if (post.status !== "public") return reply({ error: "missing" }, 404);

    if (action === "like") {
      if (post.owner === owner) return reply({ error: "own" }, 403);
      if (typeof body.on !== "boolean") return reply({ error: "input" }, 400);
      await store.setLike(post.id, owner, body.on);
      return reply({ ok: true });
    }
    if (action === "reply") {
      const text = readReply(body.text);
      if (!text) return reply({ error: "input" }, 400);
      if (talks(owner, 40)) return reply({ error: "busy" }, 429);
      const name = await named(store, owner, role, body.name);
      if (name instanceof Response) return name;
      let to: string | null = null;
      if (body.to !== undefined) {
        const parent = idOk(body.to) ? await store.reply(body.to) : null;
        if (!parent || parent.post !== post.id || parent.status !== "public") return reply({ error: "parent" }, 409);
        // 답글은 한 단계까지만: 답글의 답글도 같은 답 아래에 붙인다
        to = parent.to ?? parent.id;
      }
      const row: ReplyRow = { id: newId(), post: post.id, to, owner, status: "public", name, role, text, created_at: now };
      await store.addReply(row);
      return reply({ ok: true, reply: publicReply(row, post, owner) });
    }
    if (action === "report") {
      const target = body.id === undefined ? "post" : "reply";
      const row = target === "reply" ? idOk(body.id) ? await store.reply(body.id) : null : post;
      if (!row || row.status !== "public" || (target === "reply" && (row as ReplyRow).post !== post.id)) return reply({ error: "missing" }, 404);
      if (row.owner === owner) return reply({ error: "own" }, 403);
      const count = await store.report(target, row.id, owner), hidden = count >= HIDE_AT && !row.role;
      if (hidden) await (target === "post" ? store.setPostStatus(row.id, "hidden") : store.setReplyStatus(row.id, "hidden"));
      return reply({ ok: true, hidden });
    }
    return reply({ error: "action" }, 400);
  } catch (e) {
    return reply({ error: missingTable(e) ? "table" : "write" }, 503);
  }
}

/** 별명을 확인하고 이 계정의 것으로 적어 둔다. 비우면 익명 */
async function named(store: TalkStore, owner: string, role: Role | null, raw: unknown): Promise<string | Response> {
  const name = readName(raw);
  if (!name) return "";
  if (!role && nameTaken(name)) return reply({ error: "reserved" }, 409);
  try {
    if (await store.name(owner) !== name) await store.saveName(owner, name);
    return name;
  } catch (e) {
    if (e instanceof NameTakenError) return reply({ error: "name" }, 409);
    throw e;
  }
}

async function write(store: TalkStore, owner: string, role: Role | null, now: string, body: Record<string, unknown>) {
  const input = readPost(body);
  if (!input) return reply({ error: "input" }, 400);
  const old = body.id === undefined ? null : idOk(body.id) ? (await store.posts({ ids: [body.id], all: true }))[0] ?? null : null;
  if (body.id !== undefined && (!old || old.owner !== owner || old.status !== "public")) return reply({ error: "missing" }, 404);
  if (!old && await store.countSince(owner, new Date(Date.now() - 864e5).toISOString()) >= POSTS_A_DAY) return reply({ error: "full" }, 429);

  // 붙인 파일은 이 계정이 올렸고, 확인을 마쳤고, 다른 글에 쓰지 않은 것이어야 한다
  const wanted = input.media.flatMap(m => [{ id: m.id, kind: m.kind }, ...(m.poster ? [{ id: m.poster, kind: "image" as const }] : [])]);
  const files = await store.files({ ids: wanted.map(w => w.id) });
  if (!wanted.every(w => files.some(f => f.id === w.id && f.ready && f.owner === owner && (!f.post || f.post === old?.id) && f.mime.startsWith(w.kind + "/")))) return reply({ error: "file" }, 409);

  // 고칠 때는 처음 올린 이름 그대로 둔다. 익명으로 쓴 글에 별명이 붙지 않는다
  const name = old ? old.name : await named(store, owner, role, body.name);
  if (name instanceof Response) return name;
  const links = await Promise.all(input.links.map(l => titled(l, old?.links ?? [])));
  const row: PostRow = { id: old?.id ?? newId(), owner, board: input.board, status: "public", name, role, title: input.title, body: input.body, media: input.media, links, created_at: old?.created_at ?? now, edited_at: old ? now : null };
  const before = old ? (await store.files({ post: old.id })).map(f => f.id) : [];
  await store.savePost(row);
  await store.attach(wanted.map(w => w.id), row.id);
  await removeFiles(store, before.filter(id => !wanted.some(w => w.id === id))).catch(() => undefined);
  return reply({ ok: true, post: publicPost({ ...row, replies: old?.replies ?? 0, likes: old?.likes ?? 0, reports: 0 }, { owner, liked: new Set(), answered: new Set() }) });
}
