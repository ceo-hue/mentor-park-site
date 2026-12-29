import "server-only";
import { readFileSync } from "node:fs";
import path from "node:path";
import { writePrivateFile } from "@/lib/mentoring/store";
import type { Link, Media, Mime, Role, Status } from "./talk";

/**
 * 커뮤니티 저장. Supabase가 있으면 talk_* 표, 없으면(개발) .data/talk.json.
 * owner는 이메일이 아니라 해시한 계정 키다.
 */
export type PostRow = { id: string; owner: string; board: number; status: Status; name: string; role: Role | null; title: string; body: string; media: Media[]; links: Link[]; created_at: string; edited_at: string | null };
export type ListedPost = PostRow & { replies: number; likes: number; reports: number };
export type ReplyRow = { id: string; post: string; to: string | null; owner: string; status: Status | "gone"; name: string; role: Role | null; text: string; created_at: string; reports?: number };
export type FileRow = { id: string; owner: string; post: string | null; mime: Mime; size: number; ready: boolean; created_at: string };
export type ListQuery = { ids?: string[]; owner?: string; before?: string; words?: string; all?: boolean; reported?: boolean; limit?: number };
/** 별명을 다른 계정이 이미 쓰고 있다 */
export class NameTakenError extends Error {}

export type TalkStore = {
  posts(q: ListQuery): Promise<ListedPost[]>;
  savePost(row: PostRow): Promise<void>;
  setPostStatus(id: string, status: Status): Promise<void>;
  removePost(id: string): Promise<void>;
  countSince(owner: string, since: string): Promise<number>;
  replies(post: string): Promise<ReplyRow[]>;
  reportedReplies(): Promise<ReplyRow[]>;
  reply(id: string): Promise<ReplyRow | null>;
  addReply(row: ReplyRow): Promise<void>;
  setReplyStatus(id: string, status: ReplyRow["status"]): Promise<void>;
  /** 답글이 달려 있으면 글자만 지우고 자리를 남긴다 */
  removeReply(row: ReplyRow): Promise<void>;
  /** 내가 공감한 글과 답한 글의 번호 */
  touched(owner: string): Promise<{ liked: string[]; answered: string[] }>;
  setLike(post: string, owner: string, on: boolean): Promise<void>;
  /** 신고를 적고, 지금까지 신고한 계정 수를 돌려준다 */
  report(target: "post" | "reply", id: string, owner: string): Promise<number>;
  clearReports(target: "post" | "reply", id: string): Promise<void>;
  name(owner: string): Promise<string>;
  saveName(owner: string, name: string): Promise<void>;
  file(id: string): Promise<FileRow | null>;
  files(q: { ids: string[] } | { post: string } | { owner: string; loose: true } | { stale: string }): Promise<FileRow[]>;
  saveFile(row: FileRow): Promise<void>;
  attach(ids: string[], post: string): Promise<void>;
  dropFiles(ids: string[]): Promise<void>;
};

const PAGE = 100;

export function talkStore(): TalkStore | null {
  const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (url && key) return remote(url, key);
  return process.env.NODE_ENV === "production" ? null : local;
}

export const supabaseHeaders = (key: string): Record<string, string> => key.startsWith("sb_") ? { apikey: key } : { apikey: key, Authorization: "Bearer " + key };

function remote(url: string, key: string): TalkStore {
  const req = async (resource: string, method = "GET", body?: unknown, prefer?: string) => {
    const res = await fetch(url.replace(/\/$/, "") + "/rest/v1/" + resource, {
      method, cache: "no-store", body: body === undefined ? undefined : JSON.stringify(body),
      headers: { ...supabaseHeaders(key), "Content-Type": "application/json", ...(prefer ? { Prefer: prefer } : {}) },
    });
    const text = await res.text();
    if (res.status === 409 && text.includes("talk_people_name")) throw new NameTakenError("name");
    if (!res.ok) throw new Error(`Talk storage ${res.status}: ${text.slice(0, 300)}`);
    return text ? JSON.parse(text) : null;
  };
  const eq = (v: string) => "eq." + encodeURIComponent(v);
  const among = (ids: string[]) => "in.(" + ids.map(encodeURIComponent).join(",") + ")";
  const upsert = "resolution=merge-duplicates";
  return {
    async posts(q) {
      if (q.ids && !q.ids.length) return [];
      const p = ["select=*", "order=created_at.desc", "limit=" + (q.limit ?? PAGE)];
      if (!q.all) p.push("status=eq.public");
      if (q.ids) p.push("id=" + among(q.ids));
      if (q.owner) p.push("owner=" + eq(q.owner));
      if (q.before) p.push("created_at=lt." + encodeURIComponent(q.before));
      if (q.reported) p.push("or=(reports.gt.0,status.eq.hidden)");
      // 기호는 검색 규칙으로 읽히므로 글자와 숫자만 남긴다
      for (const w of (q.words ?? "").replace(/[^\p{L}\p{N}\s]/gu, " ").split(/\s+/).filter(Boolean).slice(0, 4)) p.push("words=ilike." + encodeURIComponent("*" + w + "*"));
      return req("talk_list?" + p.join("&"));
    },
    savePost: row => req("talk_posts", "POST", row, upsert),
    setPostStatus: (id, status) => req("talk_posts?id=" + eq(id), "PATCH", { status }),
    removePost: id => req("talk_posts?id=" + eq(id), "DELETE"),
    countSince: async (owner, since) => (await req(`talk_posts?select=id&owner=${eq(owner)}&created_at=gt.${encodeURIComponent(since)}&limit=100`)).length,
    replies: post => req(`talk_replies?select=*&post=${eq(post)}&status=neq.hidden&order=created_at.asc&limit=1000`),
    reportedReplies: () => req("talk_reported_replies?select=*&order=created_at.desc&limit=200"),
    reply: async id => (await req(`talk_replies?select=*&id=${eq(id)}&limit=1`))[0] ?? null,
    addReply: row => req("talk_replies", "POST", row),
    setReplyStatus: (id, status) => req("talk_replies?id=" + eq(id), "PATCH", { status }),
    async removeReply(row) {
      const under = await req(`talk_replies?select=id&to=${eq(row.id)}&limit=1`);
      if (under.length) await req("talk_replies?id=" + eq(row.id), "PATCH", { status: "gone", text: "", name: "" });
      else await req("talk_replies?id=" + eq(row.id), "DELETE");
    },
    async touched(owner) {
      const [likes, replies] = await Promise.all([
        req(`talk_likes?select=post&owner=${eq(owner)}&order=created_at.desc&limit=1000`),
        req(`talk_replies?select=post&owner=${eq(owner)}&status=eq.public&order=created_at.desc&limit=1000`),
      ]) as { post: string }[][];
      return { liked: likes.map(r => r.post), answered: [...new Set(replies.map(r => r.post))] };
    },
    setLike: (post, owner, on) => on ? req("talk_likes", "POST", { post, owner }, "resolution=ignore-duplicates") : req(`talk_likes?post=${eq(post)}&owner=${eq(owner)}`, "DELETE"),
    async report(target, id, owner) {
      await req("talk_reports", "POST", { target, id, owner }, "resolution=ignore-duplicates");
      return (await req(`talk_reports?select=owner&target=eq.${target}&id=${eq(id)}&limit=50`)).length;
    },
    clearReports: (target, id) => req(`talk_reports?target=eq.${target}&id=${eq(id)}`, "DELETE"),
    name: async owner => (await req(`talk_people?select=name&owner=${eq(owner)}&limit=1`))[0]?.name ?? "",
    saveName: (owner, name) => req("talk_people", "POST", { owner, name }, upsert),
    file: async id => (await req(`talk_files?select=*&id=${eq(id)}&limit=1`))[0] ?? null,
    files(q) {
      if ("ids" in q) return q.ids.length ? req("talk_files?select=*&id=" + among(q.ids)) : Promise.resolve([]);
      if ("post" in q) return req("talk_files?select=*&post=" + eq(q.post));
      if ("owner" in q) return req(`talk_files?select=*&owner=${eq(q.owner)}&post=is.null&limit=200`);
      return req(`talk_files?select=*&post=is.null&created_at=lt.${encodeURIComponent(q.stale)}&limit=20`);
    },
    saveFile: row => req("talk_files", "POST", row, upsert),
    attach: async (ids, post) => { if (ids.length) await req("talk_files?id=" + among(ids), "PATCH", { post }); },
    dropFiles: async ids => { if (ids.length) await req("talk_files?id=" + among(ids), "DELETE"); },
  };
}

/* ---- 개발용: 파일 하나 ---- */
type Data = { posts: PostRow[]; replies: ReplyRow[]; likes: { post: string; owner: string }[]; reports: { target: string; id: string; owner: string }[]; people: Record<string, string>; files: FileRow[] };
const FILE = path.join(process.cwd(), ".data", "talk.json");
function read(): Data {
  try { return JSON.parse(readFileSync(FILE, "utf8")); }
  catch (e) {
    if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw e;
    return { posts: [], replies: [], likes: [], reports: [], people: {}, files: [] };
  }
}
// 개발 서버는 주소마다 따로 묶으므로 순서를 전역에서 지킨다
const shared = globalThis as typeof globalThis & { onairTalkWrites?: Promise<unknown> };
function change(edit: (d: Data) => void) {
  const next = (shared.onairTalkWrites ?? Promise.resolve()).catch(() => undefined).then(async () => { 
    const d = read();
    edit(d);
    await writePrivateFile(FILE, JSON.stringify(d));
  });
  shared.onairTalkWrites = next;
  return next;
}
const put = <T extends { id: string }>(list: T[], row: T) => { const i = list.findIndex(x => x.id === row.id); if (i < 0) list.push(row); else list[i] = row; };
const newest = (a: { created_at: string }, b: { created_at: string }) => b.created_at.localeCompare(a.created_at);

const local: TalkStore = {
  async posts(q) {
    const d = read(), words = (q.words ?? "").toLowerCase().split(/\s+/).filter(Boolean);
    return d.posts.map(p => ({ ...p,
      replies: d.replies.filter(r => r.post === p.id && r.status === "public").length,
      likes: d.likes.filter(l => l.post === p.id).length,
      reports: d.reports.filter(r => r.target === "post" && r.id === p.id).length }))
      .filter(p => (q.all || p.status === "public") && (!q.ids || q.ids.includes(p.id)) && (!q.owner || p.owner === q.owner) && (!q.before || p.created_at < q.before)
        && (!q.reported || p.reports > 0 || p.status === "hidden") && words.every(w => (p.title + " " + p.body).toLowerCase().includes(w)))
      .sort(newest).slice(0, q.limit ?? PAGE);
  },
  savePost: row => change(d => put(d.posts, row)),
  setPostStatus: (id, status) => change(d => { const p = d.posts.find(x => x.id === id); if (p) p.status = status; }),
  removePost: id => change(d => {
    d.posts = d.posts.filter(p => p.id !== id); d.replies = d.replies.filter(r => r.post !== id); d.likes = d.likes.filter(l => l.post !== id);
    for (const f of d.files) if (f.post === id) f.post = null;
  }),
  countSince: async (owner, since) => read().posts.filter(p => p.owner === owner && p.created_at > since).length,
  replies: async post => read().replies.filter(r => r.post === post && r.status !== "hidden").sort((a, b) => newest(b, a)),
  async reportedReplies() {
    const d = read();
    return d.replies.map(r => ({ ...r, reports: d.reports.filter(x => x.target === "reply" && x.id === r.id).length })).filter(r => r.reports > 0 || r.status === "hidden").sort(newest);
  },
  reply: async id => read().replies.find(r => r.id === id) ?? null,
  addReply: row => change(d => { d.replies.push(row); }),
  setReplyStatus: (id, status) => change(d => { const r = d.replies.find(x => x.id === id); if (r) r.status = status; }),
  removeReply: row => change(d => {
    if (d.replies.some(r => r.to === row.id)) put(d.replies, { ...row, status: "gone", text: "", name: "" });
    else d.replies = d.replies.filter(r => r.id !== row.id);
  }),
  async touched(owner) {
    const d = read();
    return { liked: d.likes.filter(l => l.owner === owner).map(l => l.post), answered: [...new Set(d.replies.filter(r => r.owner === owner && r.status === "public").map(r => r.post))] };
  },
  setLike: (post, owner, on) => change(d => { d.likes = d.likes.filter(l => l.post !== post || l.owner !== owner); if (on) d.likes.push({ post, owner }); }),
  async report(target, id, owner) {
    await change(d => { if (!d.reports.some(r => r.target === target && r.id === id && r.owner === owner)) d.reports.push({ target, id, owner }); });
    return read().reports.filter(r => r.target === target && r.id === id).length;
  },
  clearReports: (target, id) => change(d => { d.reports = d.reports.filter(r => r.target !== target || r.id !== id); }),
  name: async owner => read().people[owner] ?? "",
  async saveName(owner, name) {
    if (Object.entries(read().people).some(([o, n]) => o !== owner && n.toLowerCase() === name.toLowerCase())) throw new NameTakenError("name");
    await change(d => { d.people[owner] = name; });
  },
  file: async id => read().files.find(f => f.id === id) ?? null,
  files: async q => read().files.filter(f => "ids" in q ? q.ids.includes(f.id) : "post" in q ? f.post === q.post : "owner" in q ? f.owner === q.owner && !f.post : !f.post && f.created_at < q.stale),
  saveFile: row => change(d => put(d.files, row)),
  attach: (ids, post) => change(d => { for (const f of d.files) if (ids.includes(f.id)) f.post = post; }),
  dropFiles: ids => change(d => { d.files = d.files.filter(f => !ids.includes(f.id)); }),
};
