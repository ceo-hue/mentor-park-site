import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { PostInput, PublicPost, PublicReply } from "@/lib/talk/talk";
import type { Tale } from "./talk-examples";

/** 커뮤니티의 글과 댓글을 서버에서 읽고 쓴다. 예시 글은 읽기만 한다 */
const endpoint = "/mentoring/me/talk";
type Failure = { error: string };
export const failed = (r: unknown): r is Failure => !!r && typeof r === "object" && "error" in r;

const WORDS: Record<string, string> = {
  login: "로그인이 필요합니다.", busy: "잠시 뒤에 다시 해 주세요.", full: "오늘은 더 올릴 수 없습니다.", table: "지금은 글을 올릴 수 없습니다.", storage: "지금은 글을 올릴 수 없습니다.",
  name: "이미 쓰는 별명입니다.", reserved: "쓸 수 없는 별명입니다.", missing: "지워졌거나 없는 글입니다.", parent: "지워진 댓글입니다.", file: "붙인 파일을 다시 올려 주세요.", input: "제목과 내용을 적어 주세요.",
};
const fail = (code?: unknown): Failure => ({ error: WORDS[String(code)] ?? "저장하지 못했습니다. 다시 해 주세요." });

async function send<T>(body: object): Promise<T | Failure> {
  try {
    const res = await fetch(endpoint, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), cache: "no-store" });
    const data = await res.json().catch(() => ({}));
    return res.ok ? data : fail(data.error);
  } catch { return fail(); }
}
const get = async (query: string, signal?: AbortSignal) => {
  const res = await fetch(endpoint + query, { cache: "no-store", signal });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Error(data.error ?? "load");
  return data;
};

// 마지막에 익명으로 올렸으면 다음에도 별명을 미리 채우지 않는다
const ANON = "onair-talk-anonymous";
const anonymous = () => { try { return !!localStorage.getItem(ANON); } catch { return false; } };
const remember = (name: string) => { try { if (name.trim()) localStorage.removeItem(ANON); else localStorage.setItem(ANON, "1"); } catch { /* 저장을 막은 브라우저 */ } };

const toTale = (p: PublicPost, replies?: PublicReply[]): Tale => ({
  id: p.id, b: p.board, at: p.at, h: 0, v: 0, sit: -1, m: 0, w: "", l: "", f: "", by: p.by, title: p.title, body: p.body, same: p.same,
  real: true, count: p.count, media: p.media, links: p.links, role: p.role, me: p.me, liked: p.liked, answered: p.answered, edited: p.edited, hidden: p.hidden,
  replies: (replies ?? []).map(r => ({ ...r, thanks: 0 })), loaded: !!replies,
});

export type Talk = ReturnType<typeof useTalk>;

/** on: 글이 보이는 화면인가, own: 내 글까지 필요한가, who: 로그인이 바뀌면 달라지는 값 */
export function useTalk({ samples, on, own, who }: { samples: Tale[]; on: boolean; own: boolean; who: string }) {
  const [posts, setPosts] = useState<Record<string, PublicPost>>({});
  const [threads, setThreads] = useState<Record<string, PublicReply[]>>({});
  const [next, setNext] = useState<string | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "closed" | "failed">("loading");
  const [name, setName] = useState("");
  const [round, setRound] = useState(0);
  const asked = useRef(new Set<string>());
  const removed = useRef(new Set<string>());
  const merge = useCallback((rows: PublicPost[]) => setPosts(all => ({ ...all, ...Object.fromEntries(rows.map(p => [p.id, p])) })), []);

  useEffect(() => {
    if (!on) return;
    const stop = new AbortController();
    Promise.all([get("", stop.signal), own && who ? get("?mine=1", stop.signal) : { posts: [] }]).then(([d, mine]) => {
      asked.current.clear(); setPosts(Object.fromEntries([...mine.posts, ...d.posts].map((p: PublicPost) => [p.id, p]))); setNext(d.next); if (d.nickname && !anonymous()) setName(d.nickname); setState("ready"); })
      .catch(e => { if (!stop.signal.aborted) setState(e.message === "table" || e.message === "storage" ? "closed" : "failed"); });
    return () => stop.abort();
  }, [on, own, who, round]);

  /** 글 하나와 댓글을 새로 읽는다. 없는 글이면 목록에서 뺀다 */
  const load = useCallback(async (id: string) => {
    if (removed.current.has(id)) return false;
    try {
      const d = await get("?post=" + encodeURIComponent(id));
      merge([d.post]); setThreads(all => ({ ...all, [id]: d.replies }));
      return true;
    } catch (e) {
      if ((e as Error).message === "missing") setPosts(all => { const rest = { ...all }; delete rest[id]; return rest; });
      return false;
    }
  }, [merge]);
  /** 아직 받지 않은 옛글이 있을 때만 서버에서 찾는다 */
  const find = useCallback((words: string) => {
    const q = words.trim();
    if (!q || !next || asked.current.has(q)) return;
    const timer = setTimeout(() => { asked.current.add(q); get("?q=" + encodeURIComponent(q)).then(d => merge(d.posts)).catch(() => asked.current.delete(q)); }, 350);
    return () => clearTimeout(timer);
  }, [next, merge]);
  async function older() {
    if (!next) return;
    try { const d = await get("?before=" + encodeURIComponent(next)); merge(d.posts); setNext(d.next); } catch { /* 단추를 다시 누른다 */ }
  }

  const tales = useMemo(() => [...Object.values(posts).map(p => toTale(p, threads[p.id])), ...samples], [posts, threads, samples]);
  const patch = (id: string, edit: (p: PublicPost) => PublicPost) => setPosts(all => all[id] ? { ...all, [id]: edit(all[id]) } : all);

  return {
    tales, state, more: !!next, name, setName, load, find, older, retry: () => { setState("loading"); setRound(n => n + 1); },
    async write(input: PostInput, id?: string) {
      const r = await send<{ post: PublicPost }>({ action: "write", ...input, name, ...(id ? { id } : {}) });
      if (!failed(r) && !id) remember(name);
      if (!failed(r)) merge([{ ...r.post, liked: posts[r.post.id]?.liked, answered: posts[r.post.id]?.answered }]);
      return r;
    },
    async remove(id: string) {
      const r = await send({ action: "remove", post: id });
      if (!failed(r)) { removed.current.add(id); setPosts(all => { const rest = { ...all }; delete rest[id]; return rest; }); }
      return r;
    },
    async like(id: string, on: boolean) {
      const flip = (now: boolean) => patch(id, p => !!p.liked === now ? p : { ...p, liked: now, same: p.same + (now ? 1 : -1) });
      flip(on);
      const r = await send({ action: "like", post: id, on });
      if (failed(r)) flip(!on);
      return r;
    },
    async answer(id: string, text: string, to?: string) {
      const r = await send<{ reply: PublicReply }>({ action: "reply", post: id, text, name, ...(to ? { to } : {}) });
      if (!failed(r)) {
        remember(name);
        setThreads(all => ({ ...all, [id]: [...(all[id] ?? []), r.reply] }));
        patch(id, p => ({ ...p, count: p.count + 1, answered: true }));
      }
      return r;
    },
    async unanswer(id: string, reply: string) {
      const r = await send({ action: "unreply", id: reply });
      if (!failed(r)) await load(id);
      return r;
    },
    async report(id: string, reply?: string) {
      const r = await send<{ hidden: boolean }>({ action: "report", post: id, ...(reply ? { id: reply } : {}) });
      if (!failed(r) && r.hidden) await load(id);
      return r;
    },
  };
}
