import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { LoginLink } from "@/components/member/LoginLink";
import { useWorkspaceLists } from "@/app/universe/useWorkspaceLists";
import type { Member } from "@/components/member/useMember";
import type { PlazaMentor } from "@/lib/site/onair";
import { BOARD } from "@/lib/talk/talk";
import { benefitOf } from "../benefits";
import { fieldsOf, matches, mentorFields, whoOf, type Item } from "../directory";
import { noticePath, postPath, programPath } from "../names";
import { Views } from "@/components/Views";
import { talkMatches } from "../Talk";
import type { Tale } from "../talk-examples";
import { arts, Book, Empty, Glyph, Hero, Here, hrefs, jump, Local, names, Open, Quick, Search, Seen, Segments, useAt, useKit, type Spot } from "./kit";
import { GrantCard, usePicks } from "./Grants";
import { dayText } from "./words";
import s from "./planet.module.css";

/* ── 광장 ── */
export function Front() {
  const { go, show, talk, lists } = useKit(), picks = usePicks(3);
  const tales = [...talk.tales].sort((a, b) => hours(a) - hours(b)).slice(0, 3);
  const doors = Object.keys(arts) as (keyof typeof arts)[];
  return <main>
    <section className={s.space}><div className={s.wrap}>
      <div className={s.intro}><h1>창업의 모든 순간을<br/>한곳에서.</h1><Search label="지원사업, 투자사, 멘토 통합 검색" done={query => show({ of: "find", query })}/><Quick lead={false} words={["사업화", "AI", "TIPS", "브랜딩"]} pick={query => show({ of: "find", query })}/></div>
      <div className={s.planet} aria-hidden="true"/></div></section>
    <nav className={s.wrap + " " + s.doors} aria-label="바로가기">{doors.map(d => <Here key={d} href={hrefs[d]} act={() => go(d)} data-big={d === "support" || undefined}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`/planet/${arts[d]}.webp`} alt=""/><strong>{names[d]}<Glyph name="right"/></strong></Here>)}</nav>
    {!!picks.length && <section className={s.fog}><div className={s.wrap + " " + s.block}><div className={s.heading}><h2>주목할 공고</h2><Here className={s.arrow} href={hrefs.support} act={() => go("support")}>전체 공고 {lists.support.length}<Glyph name="right"/></Here></div>
      <div className={s.front}>{picks.map(r => <GrantCard key={r.item.id} row={r}/>)}</div></div></section>}
    <section className={s.wrap + " " + s.block}><div className={s.heading}><h2>창업자들의 이야기</h2><Here className={s.arrow} href={hrefs.talk} act={() => go("talk")}>커뮤니티<Glyph name="right"/></Here></div>
      {tales.length ? tales.map(x => <Thread key={x.id} tale={x}/>) : <p className={s.small}>{talk.state === "loading" ? "불러오는 중…" : "아직 글이 없습니다."}</p>}</section>
  </main>;
}

/* ── 커뮤니티 ── */
const hours = (x: Tale) => x.at ? (Date.now() - x.at) / 36e5 : x.h, answers = (x: Tale) => x.count ?? x.replies.length;
const ago = (x: Tale) => { const h = hours(x); return h < .05 ? "방금 전" : h < 1 ? Math.round(h * 60) + "분 전" : h < 24 ? Math.floor(h) + "시간 전" : Math.floor(h / 24) + "일 전"; };
export function Thread({ tale: x }: { tale: Tale }) {
  const { show } = useKit();
  return <article className={s.thread}><Open href={postPath(x.id)} act={() => show({ of: "post", id: x.id })}>
    <small>{[!x.real && "예시", BOARD[x.b], x.by || "익명", ago(x)].filter(Boolean).join("　·　")}</small><strong>{x.title}</strong><p>{x.body}</p>
    <span>공감 {x.same}　댓글 {answers(x)}{x.real && <>　<Views item={"talk:" + x.id}/></>}</span></Open></article>;
}
export function Community() {
  const { talk, compose, show } = useKit(), { find } = talk;
  const [board, setBoard] = useState("all"), [sort, setSort] = useState("new"), [query, setQuery] = useState(""), [limit, setLimit] = useState(10);
  useEffect(() => find(query), [find, query]);
  const rows = talk.tales.filter(x => (board === "all" || BOARD[x.b] === board) && (!query || talkMatches(x, query)))
    .sort((a, b) => sort === "like" ? b.same - a.same : sort === "reply" ? answers(b) - answers(a) : hours(a) - hours(b));
  const best = [...talk.tales].filter(x => x.same).sort((a, b) => b.same - a.same).slice(0, 3);
  return <>
    <Local of="talk"><button type="button" onClick={() => jump("listing")}>게시글</button><button type="button" className={s.pill} onClick={() => compose()}>글쓰기</button></Local>
    <main>
      <Hero of="talk" title={["창업자의 고민,", "함께 나눠요."]}><p>첫 고객을 찾는 일부터 팀을 꾸리는 일까지.<br/>다른 창업자들은 어떻게 해냈을까요?</p><button type="button" className={s.pill} onClick={() => compose()}>이야기 쓰기</button></Hero>
      <section className={s.wrap + " " + s.block} id="listing" style={{ scrollMarginTop: 40 }}>
        <div className={s.heading}><h2>커뮤니티</h2><div className={s.find}><Search bare label="글과 댓글 검색" value={query} typing={setQuery}/></div></div>
        <div className={s.talk}><div>
          <div className={s.talkHead}><Segments label="게시판" value={board} onChange={setBoard} options={[{ id: "all", label: "전체" }, ...BOARD.map(id => ({ id, label: id }))]}/>
            <select className={s.pick} aria-label="순서" value={sort} onChange={e => setSort(e.target.value)}><option value="new">최신순</option><option value="like">공감순</option><option value="reply">댓글순</option></select></div>
          {rows.length ? rows.slice(0, limit).map(x => <Thread key={x.id} tale={x}/>) : talk.state === "loading" ? <p className={s.small}>불러오는 중…</p> : talk.state === "failed" ? <p className={s.small}>글을 불러오지 못했습니다. <button type="button" className={s.link} onClick={talk.retry}>다시 시도</button></p>
            : <Empty art="empty-inbox" title={talk.tales.length ? "해당하는 글이 없습니다" : "아직 글이 없습니다"}><p/><button type="button" className={s.pill} onClick={() => compose()}>이야기 쓰기</button></Empty>}
          {(rows.length > limit || talk.more) && <div className={s.pages}><button type="button" className={s.pill} onClick={() => { if (rows.length <= limit + 10) void talk.older(); setLimit(limit + 10); }}>더 보기</button></div>}
        </div>{!!best.length && <aside className={s.aside}><h3>공감이 많은 글</h3>{best.map((x, i) => <button key={x.id} type="button" onClick={() => show({ of: "post", id: x.id })}><b>{i + 1}</b>{x.title}</button>)}</aside>}</div>
      </section>
    </main>
  </>;
}

/* ── 프로그램 ── */
const groups = { all: "전체", own: "온에어플래닛", training: "교육·상담", event: "행사·네트워크" } as const;
type Group = keyof typeof groups;
type Date8 = { item: Item; day: string; group: Group; small: string; who: string; href: string };
/** 신청할 수 있는 프로그램: 우리 프로그램과, 교육 · 상담 · 행사를 주는 공고 */
function useDates() {
  const { lists, minute } = useKit();
  return useMemo(() => [
    ...lists.events.filter(i => !i.event!.ended || i.event!.tickets?.open).map((item): Date8 => { const e = item.event!, day = (e.tickets?.open ? e.tickets.until : e.date).replaceAll("-", "").slice(0, 8);
      return { item, day: day.length === 8 ? day : "", group: "own", small: [e.tickets?.open ? "멘토링 접수" : e.when, e.place].filter(Boolean).join("　·　"), who: e.line, href: programPath(e) }; }),
    ...lists.support.flatMap((item): Date8[] => { const p = item.notice!, { type } = benefitOf(p);
      // 창업자가 참여하는 것만. 사업을 맡을 기관을 찾는 공고는 뺀다
      return !/(?:기관|공급기업|사업자)\S*\s*(?:모집|선정|공모)/.test(p.name) && (type === "training" || type === "event") && p.end && p.end >= minute ? [{ item, day: p.end.slice(0, 8), group: type, small: [dayText(p.end) + " 마감", groups[type], item.place].filter(Boolean).join("　·　"), who: whoOf(p), href: noticePath(p.id) }] : []; }),
  ].sort((a, b) => a.day.localeCompare(b.day)), [lists, minute]);
}
export function Events() {
  const { lists, minute, show, go } = useKit(), all = useDates();
  const now = +minute.slice(0, 4) * 12 + +minute.slice(4, 6) - 1;
  const [group, setGroup] = useState<Group>("all"), [month, setMonth] = useState(now), [day, setDay] = useState(""), [limit, setLimit] = useState(8);
  const year = Math.floor(month / 12), m = month % 12, prefix = year + String(m + 1).padStart(2, "0");
  const list = all.filter(x => group === "all" || x.group === group), dated = new Set(list.map(x => x.day));
  const rows = list.filter(x => day ? x.day === day : x.day.startsWith(prefix) || !x.day && month === now);
  const first = new Date(Date.UTC(year, m, 1)).getUTCDay(), size = new Date(Date.UTC(year, m + 1, 0)).getUTCDate();
  const last = Math.max(now, ...all.filter(x => x.day).map(x => +x.day.slice(0, 4) * 12 + +x.day.slice(4, 6) - 1));
  const turn = (next: number) => { setMonth(next); setDay(""); setLimit(8); };
  return <>
    <Local of="event"><button type="button" onClick={() => jump("listing")}>모집 일정</button><button type="button" onClick={() => jump("archive")}>지난 프로그램</button><button type="button" className={s.pill} onClick={() => go("mine")}>저장 목록</button></Local>
    <main>
      <Hero of="event" title={["배우고, 만나고,", "함께 성장하기."]}><p>부트캠프부터 투자 상담까지.<br/>지금 참여할 수 있는 프로그램을 살펴보세요.</p><button type="button" className={s.pill} onClick={() => jump("listing")}>모집 일정 보기</button></Hero>
      <section className={s.wrap + " " + s.block} id="listing" style={{ scrollMarginTop: 40 }}>
        <div className={s.heading}><h2>모집 일정</h2><Segments<Group> label="프로그램 종류" value={group} onChange={g => { setGroup(g); setDay(""); setLimit(8); }} options={(Object.keys(groups) as Group[]).filter(id => id === "all" || all.some(x => x.group === id)).map(id => ({ id, label: groups[id] }))}/></div>
        <div className={s.schedule}>
          <div className={s.month}><div className={s.bar}><h3>{year}년 {m + 1}월</h3><button type="button" className={s.circle + " " + s.back} aria-label="이전 달" disabled={month <= now} onClick={() => turn(month - 1)}><Glyph name="right"/></button><button type="button" className={s.circle} aria-label="다음 달" disabled={month >= last} onClick={() => turn(month + 1)}><Glyph name="right"/></button></div>
            <div className={s.days}>{[..."일월화수목금토"].map(d => <small key={d}>{d}</small>)}{first > 0 && <span style={{ gridColumn: "span " + first }}/>}{Array.from({ length: size }, (_, i) => { const d = prefix + String(i + 1).padStart(2, "0"); return <button key={d} type="button" aria-pressed={day === d} aria-label={dayText(d)} disabled={!dated.has(d)} onClick={() => setDay(day === d ? "" : d)}>{i + 1}</button>; })}</div>
            <p>파란 날짜는 신청 마감일이나 행사일입니다.</p></div>
          <div><div className={s.bar + " " + s.agenda}><span>{day ? dayText(day) : `${m + 1}월`} · {rows.length}건</span>{day && <button type="button" className={s.link} onClick={() => setDay("")}>날짜 초기화</button>}</div>
            {rows.length ? <ul className={s.rows}>{rows.slice(0, limit).map(x => <li key={x.item.id}><div className={s.row}><Open href={x.href} act={() => show({ of: x.item.event ? "event" : "notice", item: x.item })}><span className={s.line}><span>{x.small}</span></span><strong>{x.item.title}</strong><span className={s.small}>{x.who}</span></Open><Book id={x.item.id} title={x.item.title}/></div></li>)}</ul> : <Empty art="empty-inbox" title="이달의 일정이 없습니다"/>}
            {rows.length > limit && <div className={s.pages}><button type="button" className={s.pill} onClick={() => setLimit(limit + 8)}>더 보기</button></div>}</div>
        </div>
      </section>
      {!!lists.past.length && <div className={s.wrap}><section className={s.block + " " + s.rule} id="archive" style={{ scrollMarginTop: 40 }}><div className={s.heading}><h2>지난 프로그램</h2></div>
        <ul className={s.past}>{lists.past.map(i => <li key={i.id}><Open href={programPath(i.event!)} act={() => show({ of: "event", item: i })}><small>{i.date}</small><strong>{i.title}</strong><span>{i.event!.line || "프로그램 기록"}<Glyph name="right"/></span></Open></li>)}</ul></section></div>}
    </main>
  </>;
}

/* ── 멘토링 ── */
const wordsOf = (m: PlazaMentor) => [m.name, m.title, m.summary, ...m.tags].join(" ");
export const mentorHit = (m: PlazaMentor, q: string) => matches(wordsOf(m), q);
export function Mentors() {
  const { data, show, go } = useKit(), [query, search] = useState(""), [field, setField] = useState("all");
  const hits = data.mentors.filter(m => mentorHit(m, query)), list = field === "all" ? hits : hits.filter(m => fieldsOf(m.tags).includes(field));
  const pick = (w: string) => { search(w); setField("all"); jump("listing"); };
  return <>
    <Local of="mentor"><button type="button" onClick={() => jump("listing")}>전체 멘토</button><button type="button" className={s.pill} onClick={() => go("mine")}>저장 목록</button></Local>
    <main>
      <Hero of="mentor" title={["막막한 순간,", "멘토와 함께."]}><Search label="멘토 이름, 전문 분야 검색" value={query} typing={search} done={() => jump("listing")}/><Quick words={["사업계획서", "IR", "브랜딩"]} pick={pick}/></Hero>
      <section className={s.wrap + " " + s.block} id="listing" style={{ scrollMarginTop: 40 }}>
        <div className={s.heading}><h2>분야별 멘토</h2>{(!!query || field !== "all") && <button type="button" className={s.link} onClick={() => { search(""); setField("all"); }}>초기화</button>}</div>
        <div className={s.filters}><div className={s.find}><Search bare label="멘토 검색" value={query} typing={search}/></div></div>
        <Segments label="전문 분야" value={field} onChange={setField} options={[{ id: "all", label: "전체" }, ...mentorFields.map(f => ({ id: f.label as string, label: f.label, count: hits.filter(m => fieldsOf(m.tags).includes(f.label)).length }))]}/>
        <p className={s.summary} role="status">총 {list.length}명</p>
        {list.length ? <div className={s.people}>{list.map(m => <article key={m.slug} className={s.person}><Open href={"/mentoring/mentors/" + m.slug} act={() => show({ of: "mentor", slug: m.slug })}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={m.photo} alt="" loading="lazy"/><strong>{m.name}</strong><small>{m.title}</small><p>{m.tags.slice(0, 2).join(" · ")}</p></Open><Book id={"mentor:" + m.slug} title={m.name + " 멘토"}/></article>)}</div> : <Empty><p>검색어를 바꾸거나 조건을 줄여 보세요.</p></Empty>}
      </section>
    </main>
  </>;
}

/* ── 저장 목록 ── */
const spotOfKind: Record<string, Spot> = { support: "support", mentor: "mentor", investor: "invest", event: "event" };
export function Saved({ member, version }: { member: Member | null | undefined; version: string }) {
  const { go } = useKit(), { lists, error, retry } = useWorkspaceLists(!!member, true, version);
  const [view, turn] = useState<"saved" | "calendar">("saved"), rows = lists?.[view], at = useAt();
  return <>
    <Local of="mine"><button type="button" onClick={() => go("home")}>광장으로</button></Local>
    <main className={s.wrap + " " + s.block}><div className={s.heading}><h2>저장 목록</h2>{member && <Segments label="저장한 것" value={view} onChange={turn} options={[{ id: "saved", label: "저장", count: lists?.saved.length }, { id: "calendar", label: "내 일정", count: lists?.calendar.length }]}/>}</div>
      {member === null ? <Empty art="bookmark" title="로그인하면 저장한 것을 모아 봅니다"><p>공고, 투자사, 멘토, 프로그램을 담을 수 있습니다.</p><LoginLink className={s.pill}>로그인</LoginLink></Empty>
        : error ? <p className={s.summary}>{error} <button type="button" className={s.link} onClick={retry}>다시 시도</button></p> : !rows ? <p className={s.summary} role="status">불러오는 중…</p>
        : rows.length ? <ul className={s.rows}>{rows.map((r, i) => { const of = spotOfKind[r.id?.split(":")[0] ?? ""]; return <li key={r.id ?? i}><div className={s.row}><Link className={s.open} href={at(r.href ?? (of ? hrefs[of] : "/"))} prefetch={false}><span className={s.line}><span>{[r.kind, r.status, r.info].filter(Boolean).join("　·　")}</span></span><strong>{r.title}</strong></Link>{r.id && view === "saved" && <Book id={r.id} title={r.title}/>}</div></li>; })}</ul>
        : <Empty art="bookmark" title="아직 저장한 항목이 없습니다"><p>공고, 투자사, 멘토에서 책갈피를 눌러 보세요.</p><button type="button" className={s.pill} onClick={() => go("home")}>광장 둘러보기</button></Empty>}
    </main>
  </>;
}
export { Seen };
