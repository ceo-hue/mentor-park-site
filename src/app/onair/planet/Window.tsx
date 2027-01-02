import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { LoginLink } from "@/components/member/LoginLink";
import { useViewed } from "@/components/Views";
import type { PlazaMentor } from "@/lib/site/onair";
import { BOARD } from "@/lib/talk/talk";
import { matches, whoOf, type Item } from "../directory";
import { firmPath, noticePath, postPath, programPath } from "../names";
import { getStatus } from "../../support/catalog";
import { Reading, talkMatches } from "../Talk";
import { Book, Empty, Glyph, names, Open, Search, Segments, useKit, type Shown, type Spot } from "./kit";
import { SpaceFacts } from "./Centers";
import { FirmFacts, OfferFacts } from "./Firms";
import { GrantFacts } from "./Grants";
import { mentorHit } from "./Pages";
import s from "./planet.module.css";

/** 샘플의 창 하나로 모든 것을 읽는다 */
export function Window({ shown, close }: { shown?: Shown; close: () => void }) {
  const box = useRef<HTMLDialogElement>(null), open = !!shown;
  useEffect(() => { const el = box.current!; if (open && !el.open) el.showModal(); else if (!open && el.open) el.close(); }, [open]);
  useEffect(() => { if (box.current) box.current.scrollTop = 0; }, [shown]);
  return <dialog ref={box} className={s.modal} data-lenis-prevent="" aria-label="자세히 보기" onClose={close} onKeyDown={e => { if (e.key === "Escape" && !e.nativeEvent.isComposing) { e.preventDefault(); close(); } }} onClick={e => { if (e.target === box.current) close(); }}>
    <button type="button" className={s.circle + " " + s.close} aria-label="닫기" onClick={close}><Glyph name="cross"/></button>
    <div className={s.detail}>{shown && <Inside shown={shown} close={close}/>}</div>
  </dialog>;
}

function Inside({ shown, close }: { shown: Shown; close: () => void }) {
  const { data, talk, compose, allowed, minute } = useKit();
  if (shown.of === "space") return <SpaceFacts key={shown.space.id} space={shown.space}/>;
  if (shown.of === "notice") return <><p>{whoOf(shown.item.notice!)} · {getStatus(shown.item.notice!, minute)}</p><h2>{shown.item.title}</h2><GrantFacts item={shown.item}/></>;
  if (shown.of === "event") return <Program item={shown.item}/>;
  if (shown.of === "firm") return <FirmFacts key={shown.row.f.id} row={shown.row}/>;
  if (shown.of === "offer") return <OfferFacts offer={shown.offer} row={shown.row}/>;
  if (shown.of === "find") return <Find key={shown.query} start={shown.query}/>;
  if (shown.of === "mentor") { const m = data.mentors.find(x => x.slug === shown.slug); return m ? <Mentor m={m}/> : null; }
  if (shown.of === "post") {
    const x = talk.tales.find(t => t.id === shown.id);
    return x ? <><p>{[!x.real && "예시", BOARD[x.b]].filter(Boolean).join(" · ")}</p><h2>{x.title}</h2><div className={s.read}><Reading key={x.id} tale={x} talk={talk} compose={(b, t) => { close(); compose(b, t); }} allowed={allowed} gone={close} inside/></div></>
      : <p role="status">{talk.state === "loading" ? "불러오는 중…" : "글을 찾지 못했습니다."}</p>;
  }
  return <><h2>로그인이 필요합니다</h2><p>저장 목록, 내 일정, 글쓰기와 댓글은 로그인한 뒤에 쓸 수 있습니다.</p><div className={s.actions}><LoginLink className={s.pill}>로그인</LoginLink></div></>;
}

function Mentor({ m }: { m: PlazaMentor }) {
  const { data } = useKit(), events = data.events.filter(e => e.mentors.includes(m.slug));
  return <>
    {/* eslint-disable-next-line @next/next/no-img-element */}
    <img className={s.face} src={m.photo} alt={m.name + " 멘토"}/><p>{m.title}</p><h2>{m.name}</h2>
    <dl className={s.facts}><dt>전문 분야</dt><dd>{m.tags.join(" · ")}</dd><dt>멘토 소개</dt><dd>{m.summary}</dd>{!!events.length && <><dt>참여 프로그램</dt><dd>{events.map(e => e.name).join(" · ")}</dd></>}</dl>
    <div className={s.actions}><Book id={"mentor:" + m.slug} title={m.name + " 멘토"} wide/><Link className={s.pill} href={"/mentoring/mentors/" + m.slug} prefetch={false}>멘토 상세와 상담 신청</Link></div>
  </>;
}

function Program({ item }: { item: Item }) {
  const { data, dated, save, ready } = useKit(), e = item.event!, crew = e.mentors.flatMap(x => data.mentors.find(m => m.slug === x)?.name ?? []), on = dated.includes(item.id);
  useViewed(item.id);
  return <>
    <p>{item.kind}</p><h2>{item.title}</h2>
    {/* eslint-disable-next-line @next/next/no-img-element */}
    {e.poster && <img src={e.poster} alt={item.title + " 포스터"} className={s.poster}/>}
    <dl className={s.facts}>{e.line && <><dt>소개</dt><dd>{e.line}</dd></>}<dt>일시</dt><dd>{e.when}</dd>{e.place && <><dt>장소</dt><dd>{e.place}</dd></>}
      {e.tickets?.open && <><dt>멘토링 접수</dt><dd>{e.tickets.left !== null && e.tickets.left + "장 남음 · "}{e.tickets.until} 마감</dd></>}{!!crew.length && <><dt>참여 멘토·연사</dt><dd>{crew.join(" · ")}</dd></>}</dl>
    <div className={s.actions}>{(!e.ended || on) && <button type="button" className={s.soft} disabled={!ready} aria-pressed={on} onClick={() => save(item.id, "schedule")}>{on ? "내 일정에서 빼기" : "내 일정에 담기"}</button>}<Book id={item.id} title={item.title} wide/>
      {e.external ? <a className={s.pill} href={item.href} target="_blank" rel="noopener noreferrer">{item.action} ↗</a> : <Link className={s.pill} href={item.href + (e.tickets?.open ? "#request" : "")} prefetch={false}>{e.tickets?.open ? "멘토링 요청하기" : item.action}</Link>}</div>
  </>;
}

type Hit = { id: string; of: Spot; title: string; small: string; href: string; to: Shown };
type FirmLite = { id: number; name: string; region?: string; fields?: string[]; focus?: string };
/** 통합 검색 */
function Find({ start }: { start: string }) {
  const { data, lists, talk, show } = useKit(), { find } = talk, [query, search] = useState(start), [whole, setWhole] = useState<Spot>();
  const [firms, setFirms] = useState<FirmLite[]>([]);
  useEffect(() => { const c = new AbortController(); fetch("/support/investors.json", { signal: c.signal }).then(r => r.json()).then(d => setFirms(d.firms)).catch(() => {}); return () => c.abort(); }, []);
  useEffect(() => find(query), [find, query]);
  const groups = useMemo(() => {
    if (!query.trim()) return [];
    const notices: Hit[] = lists.support.filter(i => { const p = i.notice!; return matches([i.title, i.place, i.body, p.target, p.agency, p.host, p.form, p.highlights?.items.join(" ")].join(" "), query); }).map(i => ({ id: i.id, of: "support", title: i.title, small: whoOf(i.notice!) + "　·　" + i.date, href: noticePath(i.notice!.id), to: { of: "notice", item: i } }));
    const events: Hit[] = [...lists.events, ...lists.past].filter(i => matches([i.title, i.body, i.place, i.date].join(" "), query)).map(i => ({ id: i.id, of: "event", title: i.title, small: i.kind + "　·　" + i.date, href: programPath(i.event!), to: { of: "event", item: i } }));
    const people: Hit[] = data.mentors.filter(m => mentorHit(m, query)).map(m => ({ id: "mentor:" + m.slug, of: "mentor", title: m.name, small: m.tags.join(" · "), href: "/mentoring/mentors/" + m.slug, to: { of: "mentor", slug: m.slug } }));
    const tales: Hit[] = talk.tales.filter(x => talkMatches(x, query)).map(x => ({ id: "talk:" + x.id, of: "talk", title: x.title, small: BOARD[x.b] + "　·　" + (x.by || "익명"), href: postPath(x.id), to: { of: "post", id: x.id } }));
    return ([["support", notices], ["event", events], ["mentor", people], ["talk", tales]] as [Spot, Hit[]][]).filter(g => g[1].length);
  }, [query, lists, data, talk.tales]);
  const houses = query.trim() ? firms.filter(f => matches([f.name, f.region, f.focus, ...f.fields ?? []].join(" "), query)) : [];
  return <><h2>통합 검색</h2><Search autoFocus label="공고, 투자사, 멘토, 커뮤니티 검색" value={query} typing={t => { search(t); setWhole(undefined); }}/>
    <div className={s.matches} aria-live="polite">
      {!query.trim() ? <><div className={s.bar}><h3>추천 검색어</h3></div><Segments label="추천 검색어" value="" onChange={search} options={["AI", "투자", "사업화", "마케팅", "브랜딩"].map(id => ({ id, label: id }))}/></>
        : !groups.length && !houses.length ? <Empty><p>검색어를 바꿔 보세요.</p></Empty> : <>
          {groups.map(([of, hits]) => <section key={of}><div className={s.bar}><h3>{names[of]} {hits.length}</h3>{hits.length > 3 && whole !== of && <button type="button" className={s.link} onClick={() => setWhole(of)}>모두 보기</button>}</div>
            <ul className={s.rows}>{hits.slice(0, whole === of ? 60 : 3).map(h => <li key={h.id}><div className={s.row}><Open href={h.href} act={() => show(h.to)}><span className={s.small}>{h.small}</span><strong>{h.title}</strong></Open><Book id={h.id} title={h.title}/></div></li>)}</ul></section>)}
          {!!houses.length && <section><div className={s.bar}><h3>투자사 {houses.length}</h3>{houses.length > 3 && whole !== "invest" && <button type="button" className={s.link} onClick={() => setWhole("invest")}>모두 보기</button>}</div>
            <ul className={s.rows}>{houses.slice(0, whole === "invest" ? 60 : 3).map(f => <li key={f.id}><div className={s.row}><Link className={s.open} href={firmPath(f.id)} prefetch={false}><span className={s.small}>{[f.region, f.fields?.slice(0, 2).join(" · ")].filter(Boolean).join("　·　")}</span><strong>{f.name}</strong></Link><Book id={"investor:" + f.id} title={f.name}/></div></li>)}</ul></section>}
        </>}
    </div></>;
}
