import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useViewed } from "@/components/Views";
import { useFirmPrograms } from "../../support/investors/FirmPrograms";
import { fields, initial, kinds, money, order, searchText, sinceOf, type Data, type Extras, type Firm, type Kind } from "../../support/investors/finder";
import { contactOf, isIn, offerWeight, pinsOf, placeText, programOffers, seatOf, serviceOffers, withIr, withSeats, type Offer } from "../../support/investors/offers";
import { opportunities, sectorsOf, stageOf } from "../../support/investors/profile";
import type { Seats } from "../../support/investors/seats";
import { firmHref, firmId, focusOf, ownOf, type FirmRow } from "../firm-rows";
import { gist, type FirmView } from "../Offers";
import { usePlace } from "../place";
import { Book, Choice, Empty, Hero, jump, Local, Open, Pages, Quick, Search, Seen, Segments, usePaged, useAt, useKit } from "./kit";
import { PlaceMap } from "./PlaceMap";
import s from "./planet.module.css";

/** 투자사, 그들의 프로그램과 서비스. 자료와 차례는 지금 화면과 같다 */
function useFirms() {
  const { index, failed: noPrograms } = useFirmPrograms(true);
  const [data, setData] = useState<Data & Pick<Extras, "tools">>(), [failed, setFailed] = useState(false);
  useEffect(() => {
    if (data || failed) return;
    const control = new AbortController(), get = <T,>(url: string) => fetch(url, { signal: control.signal }).then(r => r.ok ? r.json() as Promise<T> : null).catch(() => null);
    Promise.all([fetch("/support/investors.json", { signal: control.signal }).then(r => { if (!r.ok) throw Error(); return r.json() as Promise<Data>; }), get<Extras>("/support/investor-extras.json"), get<Seats>("/support/programs?view=seats")])
      .then(([d, more, seats]) => { if (!control.signal.aborted) setData({ ...d, firms: withSeats(withIr(d.firms, more), seats), tools: more?.tools ?? [] }); })
      .catch(() => { if (!control.signal.aborted) setFailed(true); });
    return () => control.abort();
  }, [data, failed]);
  const services = useMemo(() => data ? serviceOffers(data.tools, data.firms) : [], [data]);
  const rows = useMemo(() => data ? order(data.firms, initial, sinceOf(data.meta.built)).map(f => {
    const items = opportunities(f, index ?? {}), own = services.filter(x => x.firm === f), stage = stageOf(f);
    return { f, items, services: own, stage, sectors: sectorsOf(f), weight: offerWeight(f, items, own),
      text: [searchText(f), stage.label, ...items.map(i => i.title), ...own.map(x => x.title)].join(" ").replace(/\s/g, "").toLowerCase() };
  }).sort((a, b) => b.weight - a.weight) : [], [data, index, services]);
  const programs = useMemo(() => programOffers(rows), [rows]);
  return { rows, programs, services, waiting: !data || !index && !noPrograms, failed, retry: () => setFailed(false) };
}

const kindText = (r: FirmRow) => kinds.filter(k => r.f.kinds.includes(k.id)).map(k => k.label).join(" · ");

/** 창에 띄우는 투자사 */
export function FirmFacts({ row }: { row: FirmRow }) {
  const { f, items, services, stage, sectors } = row, contact = contactOf(f), at = useAt();
  useViewed(firmId(f));
  const own = [...items.filter(i => i.status !== "마감").map(i => ({ title: i.title, note: i.status, url: i.url })), ...services.map(x => ({ title: x.title, note: "서비스", url: x.url }))];
  return <>
    <p>{[kindText(row), f.region].filter(Boolean).join(" · ")}</p><h2>{f.name}</h2>
    <dl className={s.facts}>
      <dt>투자 분야</dt><dd>{sectors.join(" · ") || "분야 미확인"}</dd>
      <dt>투자 단계</dt><dd>{stage.label}{stage.source && ` (${stage.source})`}</dd>
      {!!f.vc?.live && <><dt>운용 펀드</dt><dd>{f.vc.live}개 · {money(f.vc.liveSize)}</dd></>}
      {!!own.length && <><dt>프로그램과 서비스</dt><dd>{own.map(x => <span key={x.title + x.url} style={{ display: "block" }}>{x.url.startsWith("/") ? <Link href={at(x.url)} prefetch={false}>{x.title}</Link> : <a href={x.url} target="_blank" rel="noopener noreferrer">{x.title}</a>} · {x.note}</span>)}</dd></>}
      {contact && <><dt>투자 문의</dt><dd>{contact.summary} <a href={contact.url} target="_blank" rel="noopener noreferrer">문의 창구</a></dd></>}
    </dl>
    <div className={s.actions}><Book id={firmId(f)} title={f.name} wide/><Link className={s.pill} href={firmHref(f)} prefetch={false}>투자사 상세 보기</Link></div>
  </>;
}
export function OfferFacts({ offer: x, row }: { offer: Offer; row?: FirmRow }) {
  const { show } = useKit(), at = useAt();
  return <>
    <p>{[x.by, placeText(x.firm), x.badge].filter(Boolean).join(" · ")}</p><h2>{x.title}</h2>
    <dl className={s.facts}>{x.text && <><dt>소개</dt><dd>{x.text}</dd></>}{x.facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
    <div className={s.actions}>{row && <button type="button" className={s.soft} onClick={() => show({ of: "firm", row })}>{row.f.name} 보기</button>}
      {x.url.startsWith("/") ? <Link className={s.pill} href={at(x.url)} prefetch={false}>공고 보기</Link> : <a className={s.pill} href={x.url} target="_blank" rel="noopener noreferrer">공식 사이트 ↗</a>}</div>
  </>;
}

const nowhere = { region: "", district: "" };
/** 투자사: 프로그램과 서비스가 먼저, 옆에는 운영하는 곳의 지도 */
export function Firms() {
  const { go, show } = useKit(), { rows, programs, services, waiting, failed, retry } = useFirms();
  const [view, turn] = useState<FirmView>("program"), [query, search] = useState(""), [kind, setKind] = useState<Kind | "all">("all"), [field, setField] = useState("all");
  const [picked, pick] = useState(nowhere), [pointed, point] = useState<string>(), [around, setAround] = useState(false);
  const place = usePlace();
  const term = query.replace(/\s/g, "").toLowerCase();
  const fits = (r: FirmRow) => (kind === "all" || r.f.kinds.includes(kind)) && (field === "all" || r.sectors.includes(field) || r.sectors.includes("전 분야"));
  const narrowed = kind !== "all" || field !== "all", fitting = new Set(rows.filter(fits).map(r => r.f.id));
  const offer = (list: Offer[]) => list.filter(x => (!term || x.words.includes(term)) && (x.firm ? fitting.has(x.firm.id) : !narrowed));
  const wide = { program: offer(programs), service: offer(services), firms: rows.filter(r => fits(r) && (!term || r.text.includes(term))) };
  const here = { program: wide.program.filter(x => isIn(x.firm, picked)), service: wide.service.filter(x => isIn(x.firm, picked)), firms: wide.firms.filter(r => isIn(r.f, { region: picked.region, district: "" })) };
  // 검색한 말이 다른 쪽에만 있으면 그쪽을 보인다
  const now = term && !waiting && !here[view].length ? (["program", "service", "firms"] as const).find(v => here[v].length) ?? view : view;
  const whole = now === "firms" ? wide.firms.map(r => ({ firm: r.f })) : wide[now], hostKey = now + whole.map(x => x.firm?.id ?? 0).join();
  const pins = useMemo(() => pinsOf(whole), [hostKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const cards: { id: string; firm?: Firm; offer?: Offer; row?: FirmRow }[] = now === "firms" ? here.firms.map(row => ({ id: firmId(row.f), firm: row.f, row, offer: undefined })) : here[now].map(x => ({ id: x.id, firm: x.firm, offer: x, row: undefined }));
  const { shown, ...pages } = usePaged(cards, 8, JSON.stringify([now, query, kind, field, picked]));
  const regions = [...new Set(rows.map(r => r.f.region).filter(Boolean))].sort() as string[];
  const reset = () => { search(""); setKind("all"); setField("all"); pick(nowhere); };
  const type = (text: string) => { search(text); pick(nowhere); };
  const lit = seatOf(shown.find(c => c.id === pointed)?.firm);
  return <>
    <Local of="invest"><button type="button" onClick={() => { turn("program"); jump("listing"); }}>프로그램</button><button type="button" onClick={() => { turn("firms"); jump("listing"); }}>전체 투자사</button><button type="button" className={s.pill} onClick={() => go("mine")}>저장 목록</button></Local>
    <main>
      <Hero of="invest" title={["우리 팀에 맞는", "투자사 찾기."]}><Search label="투자사 이름, 투자 분야 검색" value={query} typing={type} done={() => jump("listing")}/>
        <Quick words={["TIPS", "바이오", "AI", "소비재"]} pick={w => { type(w); jump("listing"); }}/></Hero>
      <section className={s.wrap + " " + s.block} id="listing" style={{ scrollMarginTop: 40 }}>
        <div className={s.heading}><h2>투자사 둘러보기</h2>{(!!query || narrowed || !!picked.region) && <button type="button" className={s.link} onClick={reset}>초기화</button>}</div>
        <div className={s.filters}>
          <div className={s.find}><Search bare label="투자사 검색" value={query} typing={type}/></div>
          <Choice label="투자사 유형" first="투자사 유형" options={[{ id: "all" as const, label: "" }, ...kinds.map(k => ({ id: k.id, label: k.label }))]} value={kind} onChange={setKind}/>
          <Choice label="투자 분야" first="모든 분야" options={[{ id: "all", label: "" }, ...fields.map(id => ({ id, label: id }))]} value={field} onChange={setField}/>
          <Choice label="지역" first="모든 지역" options={[{ id: "", label: "" }, ...regions.map(id => ({ id, label: id }))]} value={picked.region} onChange={region => pick({ region, district: "" })}/>
        </div>
        <Segments<FirmView> label="프로그램, 서비스, 투자사" value={now} onChange={v => { turn(v); if (v === "firms") pick({ ...picked, district: "" }); }} options={[
          { id: "program", label: "프로그램", count: waiting ? undefined : here.program.length }, { id: "service", label: "서비스", count: waiting ? undefined : here.service.length }, { id: "firms", label: "투자사", count: waiting ? undefined : here.firms.length }]}/>
        <div className={s.two} style={{ marginTop: 24 }}>
          <div>
            {failed ? <p className={s.summary}>투자사를 불러오지 못했습니다. <button type="button" className={s.link} onClick={retry}>다시 시도</button></p> : waiting ? <p className={s.summary} role="status">불러오는 중…</p>
              : shown.length ? <div className={s.firms}>{shown.map(({ id, offer: x, row: r }) => <article key={id} className={s.firm} onPointerEnter={() => point(id)} onPointerLeave={() => point(undefined)}>
                {x ? <Open href={x.url} act={() => show({ of: "offer", offer: x, row: rows.find(o => o.f === x.firm) })}><small>{[x.badge, x.by].filter(Boolean).join(" · ")}</small><strong>{x.title}</strong><p>{gist(x.text)}</p></Open>
                  : <><Open href={firmHref(r!.f)} act={() => show({ of: "firm", row: r! })}><small>{[r!.f.region, kindText(r!)].filter(Boolean).join(" · ")}</small><strong>{r!.f.name}</strong><p>{ownOf(r!) || focusOf(r!)}</p><small style={{ marginTop: 6 }}><Seen id={id}/></small></Open><Book id={id} title={r!.f.name}/></>}
              </article>)}</div> : <Empty><p>검색어를 바꾸거나 조건을 줄여 보세요.</p><button type="button" className={s.pill} onClick={reset}>조건 초기화</button></Empty>}
            <Pages {...pages}/>
          </div>
          <PlaceMap label="운영하는 곳 지도" firms unit={now === "program" ? "건" : now === "service" ? "개" : "곳"} coarse={now === "firms"} pins={pins} picked={picked} choose={p => pick(now === "firms" ? { ...p, district: "" } : p)} lit={lit} spots={[]}
            around={around} setAround={on => { setAround(on); if (on && place) pick({ region: place.region, district: "" }); }}/>
        </div>
      </section>
    </main>
  </>;
}
