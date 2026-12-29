import Link from "next/link";
import { missingTable } from "@/lib/mentoring/store";
import { talkStore, type ListedPost, type ReplyRow } from "@/lib/talk/store";
import { BOARD, fileHref } from "@/lib/talk/talk";
import { TalkStatus } from "./TalkStatus";

const when = (iso: string) => new Date(iso).toLocaleString("ko-KR", { timeZone: "Asia/Seoul", dateStyle: "short", timeStyle: "short" });
const box = "rounded-2xl border border-ink/10 bg-white p-4";

/** 사이트 관리 · 커뮤니티: 신고되거나 숨긴 글과 댓글을 먼저, 그 아래에 최근 글 */
export async function TalkPanel() {
  const store = talkStore();
  let held: ListedPost[], replies: ReplyRow[], recent: ListedPost[];
  try {
    if (!store) throw new Error("42P01");
    [held, replies, recent] = await Promise.all([store.posts({ all: true, reported: true, limit: 100 }), store.reportedReplies(), store.posts({ all: true, limit: 50 })]);
  } catch (e) {
    if (missingTable(e) || !store) return <p className="rounded-2xl bg-white p-5 text-sm text-mute">커뮤니티 준비 중</p>;
    throw e;
  }
  recent = recent.filter(p => !held.some(h => h.id === p.id));
  return <div className="space-y-6">
    <section className="space-y-3">
      <h2 className="text-lg font-black">신고와 숨김 {held.length + replies.length}</h2>
      {!held.length && !replies.length && <p className="rounded-2xl bg-white p-5 text-sm text-mute">신고된 글이 없습니다.</p>}
      <ul className="space-y-3">
        {held.map(p => <Post key={p.id} post={p}/>)}
        {replies.map(r => <li key={r.id} className={box}>
          <Line status={r.status} reports={r.reports ?? 0}>댓글 · {r.name || "익명"} · {when(r.created_at)}</Line>
          <p className="mt-2 whitespace-pre-line break-words text-sm">{r.text}</p>
          <div className="mt-3 flex flex-wrap gap-2"><TalkStatus target="reply" id={r.id} hidden={r.status === "hidden"} reported={!!r.reports}/>
            {r.status === "public" && <Open id={r.post}/>}</div>
        </li>)}
      </ul>
    </section>
    <section className="space-y-3">
      <h2 className="text-lg font-black">최근 글</h2>
      {!recent.length && <p className="rounded-2xl bg-white p-5 text-sm text-mute">올라온 글이 없습니다.</p>}
      <ul className="space-y-3">{recent.map(p => <Post key={p.id} post={p}/>)}</ul>
    </section>
  </div>;
}

function Line({ status, reports, children }: { status: string; reports: number; children: React.ReactNode }) {
  return <p className="flex flex-wrap items-center gap-2 text-xs text-mute">
    <span className={`rounded-full px-2.5 py-0.5 font-bold ${status === "hidden" ? "bg-ink/5" : "bg-[#ddf6ef] text-[#0b5e4b]"}`}>{status === "hidden" ? "숨김" : "공개"}</span>
    {!!reports && <span className="rounded-full bg-[#fff1d6] px-2.5 py-0.5 font-bold text-[#7a4b00]">신고 {reports}</span>}
    <span>{children}</span>
  </p>;
}
const Open = ({ id }: { id: string }) => <Link href={"/?tab=talk&post=" + id} className="rounded-full border border-ink/15 px-4 py-1.5 text-sm font-bold">글 보기</Link>;

function Post({ post: p }: { post: ListedPost }) {
  return <li className={box}>
    <Line status={p.status} reports={p.reports}>{BOARD[p.board]} · {p.name || "익명"} · {when(p.created_at)} · 댓글 {p.replies} · 공감 {p.likes}</Line>
    <h3 className="mt-2 break-words text-[15px] font-bold">{p.title}</h3>
    <p className="mt-1 line-clamp-4 whitespace-pre-line break-words text-sm text-mute">{p.body}</p>
    {!!p.media.length && <div className="mt-3 flex flex-wrap gap-2">{p.media.map((m, i) => <a key={m.id} href={fileHref(m.id)} target="_blank" rel="noopener"
      className="grid size-20 place-items-end rounded-xl bg-ink/10 bg-cover bg-center p-1.5 text-xs font-bold text-white" style={{ backgroundImage: `url(${fileHref(m.kind === "image" ? m.id : m.poster ?? m.id)})` }}>
      <span className="rounded-md bg-black/70 px-1.5 py-0.5">{m.kind === "image" ? "사진" : "영상"} {i + 1}</span></a>)}</div>}
    {p.links.map(l => <p key={l.url} className="mt-1 break-all text-sm text-mute">{l.url}</p>)}
    <div className="mt-3 flex flex-wrap gap-2"><TalkStatus target="post" id={p.id} hidden={p.status === "hidden"} reported={!!p.reports}/>{p.status === "public" && <Open id={p.id}/>}</div>
  </li>;
}
