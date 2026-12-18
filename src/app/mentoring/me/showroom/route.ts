import { randomBytes } from "node:crypto";
import { memberSession } from "@/lib/mentoring/member";
import { ownerOf } from "@/lib/mentoring/member-plaza";
import { getStore, missingTable } from "@/lib/mentoring/store";
import { rateLimiter } from "@/lib/site/rate-limit";
import { readPost, readResponse, summarize, type ShowPost } from "@/lib/pmf/showroom";

/**
 * PMF 쇼룸의 회원 기능. 로그인 쿠키가 /mentoring 아래에서만 읽혀서 이 주소에 둔다.
 * GET  ?post=ID  내 응답 · (올린 사람이면) 한 줄 경험 전체 · 멘토 한마디를 쓸 수 있는지
 * GET           내가 올린 상세페이지
 * POST {action:"post"|"respond"|"note"}
 */
export const dynamic = "force-dynamic";
const writes = rateLimiter(10 * 60_000);
const MAX_WRITES = 60, MAX_POSTS = 10;
const reply = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "private, no-store", Vary: "Cookie" } });

export async function GET(request: Request) {
  try {
    const session = await memberSession();
    if (!session) return reply({ member: null });
    const store = getStore();
    if (!store) return reply({ error: "storage" }, 503);
    const owner = ownerOf(session.identity);
    const id = new URL(request.url).searchParams.get("post");
    const role = session.member.role;
    if (!id) {
      const mine = (await store.listShowPosts()).filter(p => p.owner === owner).map(({ owner: _o, ...p }) => { void _o; return p; });
      return reply({ member: { role, name: session.member.name }, posts: mine });
    }
    const post = await store.getShowPost(id);
    if (!post) return reply({ error: "missing" }, 404);
    const responses = await store.listShowResponses(id);
    const own = post.owner === owner;
    const mine = responses.find(r => r.owner === owner) ?? null;
    return reply({
      member: { role, name: session.member.name },
      own,
      canNote: role === "mentor" || role === "admin",
      mine: mine && { met: mine.met, now: mine.now, switch: mine.switch, version: mine.version },
      // 한 줄 경험은 올린 사람에게만 (누가 썼는지는 빼고)
      voices: own ? responses.filter(r => r.now && r.version === post.version).map(r => ({ now: r.now, met: r.met, switch: r.switch })) : null,
      versions: own ? [...new Set(responses.map(r => r.version))].sort((a, b) => a - b)
        .map(v => ({ version: v, summary: summarize(responses.filter(r => r.version === v)) })) : null,
    });
  } catch (e) {
    return reply({ error: missingTable(e) ? "table" : "load" }, 503);
  }
}

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host") ?? new URL(request.url).host;
  const site = request.headers.get("sec-fetch-site");
  if (!request.headers.get("content-type")?.startsWith("application/json") || (site && site !== "same-origin") ||
      (origin !== "https://" + host && !(process.env.NODE_ENV !== "production" && origin === "http://" + host))) {
    return reply({ error: "origin" }, 403);
  }
  const body = await request.json().catch(() => null);
  try {
    const session = await memberSession();
    if (!session) return reply({ error: "login" }, 401);
    const owner = ownerOf(session.identity);
    if (writes(owner, MAX_WRITES)) return reply({ error: "busy" }, 429);
    const store = getStore();
    if (!store) return reply({ error: "storage" }, 503);
    const now = new Date().toISOString();
    const role = session.member.role;

    if (body?.action === "post") {
      // 아이디어는 창업자(기업 회원)가 올린다. 운영자는 확인용으로 올릴 수 있다
      if (role !== "company" && role !== "admin") return reply({ error: "role" }, 403);
      const input = readPost(body);
      if (!input.ok) return reply({ error: "missing", field: input.missing }, 400);
      if (typeof body.id === "string" && body.id) {
        const old = await store.getShowPost(body.id);
        if (!old || old.owner !== owner) return reply({ error: "missing" }, 404);
        const changed = (Object.keys(input.fields) as (keyof typeof input.fields)[]).some(k => old[k] !== input.fields[k]) || old.stage !== input.stage;
        const next: ShowPost = { ...old, ...input.fields, stage: input.stage, author: session.member.name || old.author,
          version: changed ? old.version + 1 : old.version, updated_at: now };
        await store.saveShowPost(next);
        return reply({ ok: true, id: next.id, version: next.version });
      }
      const mine = (await store.listShowPosts()).filter(p => p.owner === owner);
      if (mine.length >= MAX_POSTS) return reply({ error: "full" }, 422);
      const post: ShowPost = { id: randomBytes(6).toString("base64url"), owner, author: session.member.name || "예비창업자",
        ...input.fields, stage: input.stage, status: "pending", version: 1, notes: [], created_at: now, updated_at: now };
      await store.saveShowPost(post);
      return reply({ ok: true, id: post.id, status: post.status });
    }

    const id = typeof body?.post === "string" ? body.post.slice(0, 20) : "";
    const post = id ? await store.getShowPost(id) : null;
    if (!post || post.status !== "public") return reply({ error: "missing" }, 404);

    if (body?.action === "respond") {
      if (post.owner === owner) return reply({ error: "own" }, 403);
      const answer = readResponse(body);
      if (!answer) return reply({ error: "answer" }, 400);
      await store.saveShowResponse({ post: post.id, owner, version: post.version, ...answer, created_at: now });
      return reply({ ok: true });
    }

    if (body?.action === "note") {
      if (role !== "mentor" && role !== "admin") return reply({ error: "role" }, 403);
      const text = typeof body.text === "string" ? body.text.replace(/\s+/g, " ").trim().slice(0, 200) : "";
      const notes = post.notes.filter(n => n.mentor !== session.identity);
      if (text) notes.push({ mentor: session.identity, name: session.member.name || "멘토", text, at: now });
      await store.saveShowPost({ ...post, notes, updated_at: now });
      return reply({ ok: true });
    }
    return reply({ error: "action" }, 400);
  } catch (e) {
    return reply({ error: missingTable(e) ? "table" : "write" }, 503);
  }
}
