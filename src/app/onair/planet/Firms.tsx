import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useViewed } from "@/components/Views";
import { useFirmPrograms } from "../../support/investors/FirmPrograms";
import { fields, initial, money, order, searchText, sinceOf, type Data, type Extras } from "../../support/investors/finder";
import { contactOf, isIn, offerWeight, placeText, programOffers, seatOf, serviceOffers, withIr, withSeats, type Offer } from "../../support/investors/offers";
import { opportunities, sectorsOf, stageOf } from "../../support/investors/profile";
import type { Seats } from "../../support/investors/seats";
import { firmHref, firmId, focusOf, ownOf, type FirmRow } from "../firm-rows";
import { gist } from "../Offers";
import { Card } from "./Card";
import { Book, Choice, Empty, Hero, jump, Pages, Search, Tiles, usePaged, useAt, useKit } from "./kit";
import { branches, branchesOf, sectorArt, vary, type Branch } from "./themes";
import { Where } from "../Where";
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

const kindText = (r: FirmRow) => branchesOf(r.f).map(b => b.name).join(" · ");

/** 창에 띄우는 투자사 */
export function FirmFacts({ row }: { row: FirmRow }) {
  const { f, items, services, stage, sectors } = row, contact = contactOf(f), at = useAt(), seat = seatOf(f);
  useViewed(firmId(f));
  const own = [...items.filter(i => i.status !== "마감").map(i => ({ title: i.title, note: i.status, url: i.url })), ...services.map(x => ({ title: x.title, note: "서비스", url: x.url }))];
  return <>
    <p>{[kindText(row), f.region].filter(Boolean).join(" · ")}</p><h2>{f.name}</h2>
    <dl className={s.facts}>
      {!!own.length && <><dt>프로그램과 서비스</dt><dd>{own.map(x => <span key={x.title + x.url} style={{ display: "block" }}>{x.url.startsWith("/") ? <Link href={at(x.url)} prefetch={false}>{x.title}</Link> : <a href={x.url} target="_blank" rel="noopener noreferrer">{x.title}</a>} · {x.note}</span>)}</dd></>}
      <dt>투자 분야</dt><dd>{sectors.join(" · ") || "분야 미확인"}</dd>
      <dt>투자 단계</dt><dd>{stage.label}{stage.source && ` (${stage.source})`}</dd>
      {!!f.vc?.live && <><dt>운용 펀드</dt><dd>{f.vc.live}개 · {money(f.vc.liveSize)}</dd></>}
      {contact && <><dt>투자 문의</dt><dd>{contact.summary} <a href={contact.url} target="_blank" rel="noopener noreferrer">문의 창구</a></dd></>}
    </dl><Where spots={seat ? [seat] : []}/>
    <div className={s.actions}><Book id={firmId(f)} title={f.name} wide/>{f.home && <a className={s.pill} href={f.home} target="_blank" rel="noopener noreferrer">투자사 홈페이지 ↗</a>}</div>
  </>;
}
export function OfferFacts({ offer: x, row }: { offer: Offer; row?: FirmRow }) {
  const { show } = useKit(), at = useAt(), seat = seatOf(x.firm);
  return <>
    <p>{[x.by, placeText(x.firm), x.badge].filter(Boolean).join(" · ")}</p><h2>{x.title}</h2>
    <dl className={s.facts}>{x.text && <><dt>소개</dt><dd>{x.text}</dd></>}{x.facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl><Where spots={seat ? [seat] : []}/>
    <div className={s.actions}>{row && <button type="button" className={s.soft} onClick={() => show({ of: "firm", row })}>{row.f.name} 보기</button>}
      {x.url.startsWith("/") ? <Link className={s.pill} href={at(x.url)} prefetch={false}>공고 보기</Link> : <a className={s.pill} href={x.url} target="_blank" rel="noopener noreferrer">공식 사이트 ↗</a>}</div>
  </>;
}

/** 분야가 여럿인 곳은 투자사마다 다른 분야의 그림을 쓴다 */
const artOf = (row?: FirmRow) => { const arts = row?.sectors.flatMap(v => sectorArt[v] ?? []) ?? []; return arts.length ? arts[row!.f.id % arts.length] : "invest"; };
type One = { id: string; offer?: Offer; row?: FirmRow };

/** 투자사: 립스, 팁스, AC, VC, 기술지주, 프로그램, 서비스에서 하나를 고르면 그 목록이 놓인다. 지도는 열어 본 내용 안에 있다 */
export function Firms({ firm }: { firm?: string }) {
  const { show } = useKit(), { rows, programs, services, waiting, failed, retry } = useFirms();
  const [view, turn] = useState<Branch | "all">("all"), [query, search] = useState(""), [field, setField] = useState("all"), [region, setRegion] = useState("");
  // 주소에 적힌 투자사는 명단을 받은 뒤 창으로 연다
  const asked = firm ? rows.find(r => String(r.f.id) === firm) : undefined;
  useEffect(() => { if (asked) show({ of: "firm", row: asked }); }, [asked]); // eslint-disable-line react-hooks/exhaustive-deps
  const here = useMemo(() => {
    const term = query.replace(/\s/g, "").toLowerCase(), picked = { region, district: "" }, every = field === "all";
    const fits = (r: FirmRow) => every || r.sectors.includes(field) || r.sectors.includes("전 분야");
    const byFirm = new Map(rows.map(r => [r.f.id, r])), firms = rows.filter(r => fits(r) && (!term || r.text.includes(term)) && isIn(r.f, picked)).map(row => ({ id: firmId(row.f), row, of: branchesOf(row.f).map(b => b.id) }));
    const offers = (list: Offer[]): One[] => list.flatMap(offer => { const row = offer.firm && byFirm.get(offer.firm.id); return (!term || offer.words.includes(term)) && (row ? fits(row) : every) && isIn(offer.firm, picked) ? [{ id: offer.id, offer, row }] : []; });
    const program = offers(programs), service = offers(services), of = (id: Branch) => firms.filter(x => x.of.includes(id));
    return { all: [...firms, ...program, ...service] as One[], lips: of("lips"), tips: of("tips"), ac: of("ac"), vc: of("vc"), lab: of("lab"), program, service };
  }, [rows, programs, services, query, field, region]);
  const pictured = ({ offer, row }: One) => offer && !offer.firm ? "global-flight" : sectorArt[field] ?? artOf(row);
  // 고른 갈래에는 없고 다른 갈래에 있으면 모두 보인다
  const now = here[view].length ? view : "all", sorted = useMemo(() => vary(here[now], pictured, here[now].length), [here, now]); // eslint-disable-line react-hooks/exhaustive-deps
  const { shown, ...pages } = usePaged(sorted, 12, JSON.stringify([view, query, field, region]));
  const regions = [...new Set(rows.map(r => r.f.region).filter(Boolean))].sort() as string[];
  const reset = () => { search(""); setField("all"); setRegion(""); };
  const card = (x: One) => { const { offer: o, row: r } = x; return o
    ? <Card key={x.id} id={x.id} art={pictured(x)} href={o.url} act={() => show({ of: "offer", offer: o, row: r })} top={[o.badge, o.by].filter(Boolean).join(" · ")} title={o.title} text={gist(o.text)} foot={placeText(o.firm)}/>
    : <Card key={x.id} id={x.id} art={pictured(x)} href={firmHref(r!.f)} act={() => show({ of: "firm", row: r! })} top={kindText(r!)} title={r!.f.name} text={ownOf(r!) || focusOf(r!)} foot={placeText(r!.f)}/>; };
  return <>
    <main>
      <Hero of="invest" title={["우리 팀에 맞는", "투자사 찾기."]} slim><Search label="투자사 이름, 투자 분야 검색" value={query} typing={search} done={() => jump("listing")}/></Hero>
      <div className={s.wrap + " " + s.stop} id="listing">
        <Tiles label="투자사 갈래" value={now} options={[{ id: "all" as const, name: "전체", art: "invest" }, ...branches].map(b => ({ ...b, count: waiting ? undefined : here[b.id].length }))} onChange={id => turn((id || "all") as Branch | "all")}/>
        <div className={s.pickers}>
          <Choice label="투자 분야" first="모든 분야" options={[{ id: "all", label: "" }, ...fields.map(id => ({ id, label: id }))]} value={field} onChange={setField}/>
          <Choice label="지역" first="모든 지역" options={[{ id: "", label: "" }, ...regions.map(id => ({ id, label: id }))]} value={region} onChange={setRegion}/>
          {(!!query || field !== "all" || !!region) && <button type="button" className={s.link} onClick={reset}>초기화</button>}
        </div>
        {failed ? <p className={s.summary}>투자사를 불러오지 못했습니다. <button type="button" className={s.link} onClick={retry}>다시 시도</button></p> : waiting ? <p className={s.summary} role="status">불러오는 중…</p>
          : <section className={s.deck} aria-label="투자사"><h2 className={s.srOnly}>투자사</h2><p className={s.srOnly} role="status">총 {sorted.length}곳</p>
            {shown.length ? <div className={s.shelf}>{shown.map(card)}</div> : <Empty><p>검색어를 바꾸거나 조건을 줄여 보세요.</p><button type="button" className={s.pill} onClick={reset}>조건 초기화</button></Empty>}
            <Pages {...pages}/></section>}
      </div>
    </main>
  </>;
}
