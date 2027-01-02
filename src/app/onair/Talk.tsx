"use client";

import { useViewed, Views } from "@/components/Views";
import { Orb } from "@/components/ui/Orb";
import { useEffect, useRef, useState } from "react";
import { BOARD } from "@/lib/talk/talk";
import { ToolSearch } from "./BoardFilters";
import { HoloTitle } from "./HoloTitle";
import { MenuHead } from "./MenuHead";
import { GrantBar, WideTabs } from "./Origins";
import { TitleLink } from "./PlazaSections";
import { useSheet } from "./useSheet";
import { Icon } from "./Icon";
import { matches, type Tab } from "./directory";
import type { Reply, Tale } from "./talk-examples";
import { Attached, Linked, thumb } from "./TalkMedia";
import { NameInput } from "./TalkWrite";
import { failed, type Talk } from "./useTalk";
import s from "./plaza.module.css";
import t from "./talk.module.css";
import a from "./talk-media.module.css";

const since = (h: number) => h < .05 ? "방금 전" : h < 1 ? Math.round(h * 60) + "분 전" : h < 24 ? Math.floor(h) + "시간 전" : Math.floor(h / 24) + "일 전";
const sinceAt = (at: number) => since((Date.now() - at) / 36e5);
const hours = (x: Tale) => x.at ? (Date.now() - x.at) / 36e5 : x.h;
const ago = (x: Tale) => since(hours(x));
const nameOf = (x: { by?: string; mentor?: boolean; role?: string }) => x.by || (x.mentor || x.role === "mentor" ? "멘토" : x.role === "admin" ? "운영자" : "익명");
/** 별명을 쓴 멘토와 운영자는 이름 옆에 표시한다 */
const badge = (x: { by?: string; role?: string }) => x.by && x.role ? x.role === "mentor" ? "멘토" : "운영자" : "";
const answers = (x: Tale) => x.count ?? x.replies.length;
const stage = (x: Partial<Tale>) => [x.m ? (x.m >= 12 ? "준비 1년 넘게" : "준비 " + x.m + "개월째") : "", x.w, x.l].filter(Boolean).join(" · ");

export function talkMatches(x: Tale, query: string) {
  return matches([x.title, x.body, x.f, BOARD[x.b], ...x.replies.map(r => r.text)].join(" "), query);
}

type Props = {
  talk: Talk;
  /** 글쓰기를 연다. 글을 주면 고치기 */
  compose: (board: number, tale?: Tale) => void;
  /** 로그인이 필요하면 안내하고 false */
  allowed: () => boolean;
  /** 지금 열어 둔 글 (주소의 post) */
  post?: string;
  /** 글을 연다. 비우면 연 자리로 돌아가고, ""이면 목록에 머문다 */
  go: (id?: string) => void;
  /** 광장 홈의 미리 보기일 때만: 제목 줄에서 전체 화면으로 간다 */
  navigate?: (tab: Tab) => void;
};

const orders = [{ best: false, label: "최신" }, { best: true, label: "베스트" }];
const boards = ["전체", ...BOARD].map((label, i) => ({ id: String(i - 1), label }));

/** 고정된 줄 뒤로 올라가 있으면 바로 아래로 내린다. 긴 글을 짧은 글로 바꾸기 전에 불러야 화면이 튀지 않는다 */
function rise(el: HTMLElement | null) {
  if (el && el.getBoundingClientRect().top < parseFloat(getComputedStyle(el).scrollMarginTop)) el.scrollIntoView({ block: "start", behavior: "instant" });
}

/** 댓글과 공감이 많은 글이 위로 온다 */
const heat = (x: Tale) => answers(x) * 6 + x.same;

export function TalkBoard({ talk, compose, allowed, post, go, navigate }: Props) {
  const { tales, load, find } = talk;
  const [board, setBoard] = useState(-1);
  const [best, setBest] = useState(false);
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(12);
  const body = useRef<HTMLDivElement>(null);
  const side = useRef<HTMLDivElement>(null);
  const pane = useRef<HTMLDivElement>(null);
  const page = !navigate;
  const rows = tales.filter(x => (board < 0 || x.b === board) && (!query || talkMatches(x, query)))
    .toSorted((a, b) => best && page ? heat(b) - heat(a) : hours(a) - hours(b));
  const shown = rows.slice(0, navigate ? 5 : limit);
  const chosen = page ? tales.find(x => x.id === post) : undefined;
  // 넓은 화면에서는 오른쪽이 비지 않게 목록의 첫 글을 펼쳐 둔다
  const open = chosen ?? (page ? rows[0] : undefined);

  // 좁은 화면에서는 고른 글이 화면을 덮는다. 뒤로 가면 닫힌다
  const sheet = useSheet(!!chosen, chosen?.id);
  // 넓은 화면에서 글을 바꾸면 그 글의 처음부터 보이고, 목록에서는 고른 줄이 보이는 자리에 온다
  useEffect(() => {
    const box = side.current, row = box?.querySelector<HTMLElement>("li[data-on]");
    if (!pane.current?.offsetParent) return;
    rise(body.current);
    if (!box || !row) return;
    const top = row.offsetTop, low = top + row.offsetHeight - box.clientHeight;
    if (top < box.scrollTop) box.scrollTop = top; else if (low > box.scrollTop) box.scrollTop = low;
  }, [open?.id]);

  // 옛글은 서버에서 찾고, 주소로 바로 연 글이 목록에 없으면 따로 읽는다
  useEffect(() => find(query), [find, query]);
  const absent = page && !!post && !chosen && talk.state === "ready";
  useEffect(() => { if (absent) void load(post!); }, [absent, post, load]);

  function narrow(next: () => void) {
    next(); setLimit(12); if (post) go("");
    if (side.current) side.current.scrollTop = 0;
    rise(body.current);
  }
  const next = chosen && rows[rows.indexOf(chosen) + 1];
  const list = shown.length ? <ul className={t.list}>{shown.map(x => <li key={x.id} data-on={page && x.id === open?.id || undefined}>
    <a href={"/?tab=talk&post=" + x.id} aria-current={page && x.id === post ? "true" : undefined}
      onClick={e => { if (e.button || e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); if (pane.current?.offsetParent) rise(body.current); go(x.id); }}>
      <span className={t.board}>{BOARD[x.b]}</span>
      <span className={t.text} data-thumb={!!thumb(x) || undefined}><strong>{x.title}</strong><span>{x.body || attachedWords(x)}</span>{thumb(x) && <i className={t.thumb} style={{ backgroundImage: `url(${thumb(x)})` }}/>}</span>
      <span className={t.meta}>{!x.real && <em>예시</em>}<span>{nameOf(x)}<i/></span>{ago(x)}<span><i/>공감 {x.same}</span>{x.real && <span><i/><Views item={"talk:" + x.id}/></span>}</span>
      <b className={t.count} data-none={!answers(x) || undefined}>댓글 {answers(x)}</b>
    </a>
  </li>)}</ul> : <p role="status" className={t.none}>{talk.state === "loading" ? "불러오는 중…" : talk.state === "failed" ? <>글을 불러오지 못했습니다. <button type="button" onClick={talk.retry}>다시 읽기</button></> : tales.length ? "해당하는 글이 없습니다." : "아직 글이 없습니다."}</p>;
  const more = !navigate && (rows.length > limit || page && !query && talk.more) && <div className={s.load}><button className={s.more} onClick={() => { if (rows.length <= limit + 12) void talk.older(); setLimit(n => n + 12); }}>글 더 보기 <Icon name="down" size={16}/></button></div>;

  return <>
    {navigate ? <HoloTitle en="COMMUNITY" ko="커뮤니티"><TitleLink tab="talk" navigate={navigate} name="커뮤니티" count={tales.length + (talk.more ? "개 넘음" : "개")}/></HoloTitle> : <div className={t.top}>
      <MenuHead name="커뮤니티" pick={<button type="button" className={s.cta + " " + t.write} onClick={() => compose(board)}>글쓰기<Orb/></button>}
        find={<ToolSearch label="커뮤니티 검색" placeholder="글과 댓글 검색" value={query} onChange={v => narrow(() => setQuery(v))}/>}/>
      <div className={t.boards}><GrantBar line head={<WideTabs bare label="게시판" tabs={boards} value={String(board)} onChange={id => narrow(() => setBoard(+id))}/>}>
        {orders.map(o => <button key={o.label} type="button" aria-pressed={best === o.best} onClick={() => narrow(() => setBest(o.best))}>{o.label}</button>)}
      </GrantBar></div>
    </div>}
    {page && open ? <div className={t.split} ref={body}>
      <div className={t.side} ref={side}>{list}{more}</div>
      <div className={t.pane} ref={pane} role="region" aria-label="글"><Reading key={open.id} tale={open} picked={open === chosen} {...{ talk, compose, allowed }} gone={() => go("")}/></div>
    </div> : <div ref={body}>{list}{more}</div>}

    {page && <dialog ref={sheet} className={s.modal + " " + t.modal + " " + t.sheet} aria-label={chosen?.title}
      onCancel={e => { e.preventDefault(); go(); }} onClick={e => { if (e.target === sheet.current) go(); }}>
      <div className={t.head}>{chosen && <Kind tale={chosen}/>}<button type="button" aria-label="닫기" onClick={() => go()}><Icon name="close"/></button></div>
      <div>
        {chosen && <Reading key={chosen.id} tale={chosen} picked headed {...{ talk, compose, allowed }} gone={() => go()}/>}
        {next && <button type="button" className={t.next} onClick={() => go(next.id)}><span>다음 글</span><strong>{next.title}</strong></button>}
      </div>
    </dialog>}
  </>;
}

/** 글의 아랫줄: 언제, 공감과 댓글의 수 */
export const talkInfo = (x: Tale) => [ago(x), "공감 " + x.same, "댓글 " + answers(x)].join(" · ");

const attachedWords = (x: Tale) => [x.media?.some(m => m.kind === "image") && "사진", x.media?.some(m => m.kind === "video") && "영상", !!x.links?.length && "링크"].filter(Boolean).join(" · ");

/** 어느 게시판의 글인지 */
const Kind = ({ tale: x }: { tale: Tale }) => <p className={t.kind}><span className={t.board}>{BOARD[x.b]}</span>{!x.real && <span className={t.sample}>예시 글</span>}</p>;

/** inside: 제목이 이미 보이는 줄에서 펼칠 때, headed: 게시판 이름이 위에 따로 있을 때, picked: 직접 고른 글 (펼쳐만 둔 첫 글은 조회로 세지 않는다), gone: 글을 지운 뒤 */
export function Reading({ tale: x, talk, compose, allowed, gone, inside = false, headed = false, picked = false }: { tale: Tale; gone?: () => void; inside?: boolean; headed?: boolean; picked?: boolean } & Pick<Props, "talk" | "compose" | "allowed">) {
  useViewed(x.real && (inside || picked) ? "talk:" + x.id : undefined);
  const [to, setTo] = useState<Reply>();
  const [note, setNote] = useState<{ text: string; bad: boolean }>();
  const [busy, setBusy] = useState(false);
  const box = useRef<HTMLTextAreaElement>(null);
  const { load } = talk;
  // 열 때마다 댓글을 새로 읽는다. 예시 글은 가지고 있는 그대로 보인다
  useEffect(() => { if (x.real) void load(x.id); }, [x.real, x.id, load]);

  async function run(work: () => Promise<unknown>, said = "") {
    setBusy(true); setNote(undefined);
    const r = await work();
    setBusy(false);
    setNote(failed(r) ? { text: r.error, bad: true } : said ? { text: said, bad: false } : undefined);
    return !failed(r);
  }
  async function answer(form: HTMLFormElement) {
    const text = String(new FormData(form).get("text")).trim();
    if (!text || busy || !allowed()) return;
    if (await run(() => talk.answer(x.id, text, to?.id))) {
      form.reset(); setTo(undefined);
      // 방금 쓴 댓글이 아래에 붙은 칸에 가리지 않게
      if (!to) requestAnimationFrame(() => form.parentElement?.querySelector(":scope > ul > li:last-child")?.scrollIntoView({ block: "nearest" }));
    }
  }
  const report = (reply?: string) => { if (allowed() && confirm("이 " + (reply ? "댓글을" : "글을") + " 신고할까요?")) void run(() => talk.report(x.id, reply), "신고를 받았습니다."); };

  const form = x.real && !x.hidden;
  const said = note && <p role="status" className={t.warn} data-bad={note.bad || undefined}>{note.text}</p>;
  return <article className={t.reading}>
    {!inside && <>{!headed && <Kind tale={x}/>}<h2>{x.title}</h2></>}
    <p className={t.who}><b data-mentor={x.role || undefined}>{nameOf(x)}</b>{badge(x) && <em>{badge(x)}</em>}<span>{[stage(x), ago(x), x.edited && "고침"].filter(Boolean).join(" · ")}{x.real && <> · <Views item={"talk:" + x.id}/></>}</span></p>
    {x.hidden && <p className={t.held}>신고가 들어와 운영자가 확인하고 있습니다. 다른 사람에게는 보이지 않습니다.</p>}
    {x.body && <p className={t.body}><Linked text={x.body}/></p>}
    {x.real && <Attached media={x.media ?? []} links={x.links ?? []}/>}
    {x.after && <div className={t.after}><strong>그 뒤</strong><p>{x.after}</p></div>}
    <div className={a.acts}>
      {x.real && !x.me ? <button type="button" className={t.same} aria-pressed={!!x.liked} disabled={busy}
        onClick={() => { if (allowed()) void run(() => talk.like(x.id, !x.liked)); }}>
        <Icon name="heart" size={17} filled={!!x.liked}/>공감 <b>{x.same}</b></button> : <span className={t.same}><Icon name="heart" size={17}/>공감 <b>{x.same}</b></span>}
      {x.real && (x.me ? <>
        {!x.hidden && <button type="button" className={a.quiet} onClick={() => compose(x.b, x)}>고치기</button>}
        <button type="button" className={a.quiet} disabled={busy} onClick={() => { if (confirm("이 글과 댓글을 모두 지울까요?")) void run(() => talk.remove(x.id)).then(ok => { if (ok) gone?.(); }); }}>지우기</button>
      </> : <button type="button" className={a.quiet} disabled={busy} onClick={() => report()}>신고</button>)}
    </div>
    <h3 className={t.replies}>댓글 <b>{answers(x)}</b></h3>
    <Replies rows={x.replies} act={x.real && !x.hidden ? r => <p className={a.thread}>
      <button type="button" className={a.quiet} onClick={() => { setTo(r); box.current?.focus(); }}>답글</button>
      {r.me ? <button type="button" className={a.quiet} disabled={busy} onClick={() => { if (confirm("이 댓글을 지울까요?")) void run(() => talk.unanswer(x.id, r.id!)); }}>지우기</button>
        : <button type="button" className={a.quiet} disabled={busy} onClick={() => report(r.id)}>신고</button>}
    </p> : undefined}/>
    {!form && said}
    {form && <form className={a.reply} onSubmit={e => { e.preventDefault(); void answer(e.currentTarget); }}>
      {to && <p className={a.to}>{nameOf(to)}에게 답글<button type="button" className={a.quiet} onClick={() => setTo(undefined)}>취소</button></p>}
      {said}
      <textarea ref={box} name="text" aria-label="댓글" placeholder={to ? "답글 쓰기" : "댓글 쓰기"} rows={2} maxLength={1000} required/>
      <div><NameInput talk={talk}/><button type="submit" disabled={busy}>올리기</button></div>
    </form>}
  </article>;
}

/** 답글은 그 댓글 바로 아래에 붙인다. to는 답글이 달린 댓글 (예시 글은 놓인 순서가 번호) */
function Replies({ rows, act }: { rows: Reply[]; act?: (r: Reply) => React.ReactNode }) {
  if (!rows.length) return null;
  const top = rows.map((r, i) => ({ r, id: r.id ?? String(i) }));
  const known = new Set(top.map(x => x.id));
  const one = ({ r, id }: { r: Reply; id: string }, under = false) => <li key={id} data-under={under || undefined}>
    {r.gone ? <p className={t.who}>지운 댓글입니다.</p> : <>
      <p className={t.who}><b data-mentor={r.mentor || r.role || undefined}>{nameOf(r)}</b>{badge(r) && <em>{badge(r)}</em>}{r.op && <em>글쓴이</em>}{[stage(r), r.at && sinceAt(r.at)].filter(Boolean).join(" · ")}</p>
      <p className={t.say}><Linked text={r.text}/></p>
      {act?.(r)}
    </>}
  </li>;
  return <ul className={t.thread}>{top.filter(x => !x.r.to || !known.has(x.r.to)).flatMap(x => [one(x), ...top.filter(y => y.r.to === x.id).map(y => one(y, true))])}</ul>;
}
