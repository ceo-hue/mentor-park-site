import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Orb } from "@/components/ui/Orb";
import { useViewed, Views } from "@/components/Views";
import { fields, kinds, money, type Firm, type Kind } from "../support/investors/finder";
import type { Offer } from "../support/investors/offers";
import type { Opportunity } from "../support/investors/profile";
import type { Entry } from "../support/catalog";
import { Icon } from "./Icon";
import { ToolSearch } from "./BoardFilters";
import { Chip, frontOf, MapStage, PlaceChip, toCard, type Stage } from "./MapStage";
import { FirmOffers, OfferText } from "./Offers";
import { PlacePicker } from "./PlacePicker";
import { usePlace } from "./place";
import s from "./plaza.module.css";
import m from "./map.module.css";

const KoreaMap = dynamic(() => import("../support/KoreaMap"), { ssr: false });
const none: never[] = [];
export type FirmRow = { f: Firm; items: Opportunity[]; services: Offer[]; stage: { label: string; source: string }; sectors: string[] };
type Props = {
  /** 검색어까지 거른 투자사 */
  rows: FirmRow[];
  /** 모든 투자사: 지도의 별 */
  every: FirmRow[];
  kind: Kind | "all"; select: (kind: Kind | "all") => void;
  /** 검색어까지 거른 프로그램과 서비스 */
  offers: { program: Offer[]; service: Offer[] };
  query: string; search: (text: string) => void;
  heart: (item: { id: string; title: string }) => ReactNode;
  stage: Stage; others: ReactNode;
};
const page = 12;
const views = [{ id: "program", label: "프로그램", unit: "건" }, { id: "service", label: "서비스", unit: "개" }] as const;
type View = "firms" | (typeof views)[number]["id"];
const ownOf = (r: FirmRow) => { const own = [...r.items.filter(i => i.status !== "마감").map(i => i.title), ...r.services.map(x => x.title)]; return own.length ? own[0] + (own.length > 1 ? ` 외 ${own.length - 1}` : "") : ""; };
const steps = ["창업 초기", "스케일업", "단계 미확인"] as const;
type Step = (typeof steps)[number];
const stepOf = (r: FirmRow): Step => /시드|초기/.test(r.stage.label) ? "창업 초기" : r.stage.label === "스케일업" ? "스케일업" : "단계 미확인";
const Seen = ({ id }: { id: string }) => { useViewed(id); return <Views item={id}/>; };

/** 휴대폰의 투자사: 지원사업과 같은 구도. 주소가 없어 시·도까지만 짚는다 */
export function InvestorMap({ rows, every, kind, select, offers, query, search, heart, stage, others }: Props) {
  const { sheet, setSheet } = stage;
  const place = usePlace();
  const [view, setView] = useState<View>("firms");
  const [region, setRegion] = useState(""), [field, setField] = useState("all"), [step, setStep] = useState<Step | "all">("all");
  const [asking, setAsking] = useState(false), [limit, setLimit] = useState(page), [front, setFront] = useState<string>(), [opened, open] = useState<string>();
  const list = useRef<HTMLDivElement>(null), tick = useRef(0);

  const byKind = (r: FirmRow) => kind === "all" || r.f.kinds.includes(kind);
  const byField = (r: FirmRow) => field === "all" || r.sectors.includes(field) || r.sectors.includes("전 분야");
  const byStep = (r: FirmRow) => step === "all" || stepOf(r) === step;
  const byRegion = (r: FirmRow) => !region || r.f.region === region;
  // 프로그램이나 서비스를 볼 때 지도와 고르기의 수는 그것을 운영하는 투자사다
  const list0 = view === "firms" ? undefined : offers[view], hosts = list0 && new Set(list0.map(x => x.firm?.id));
  const base = hosts ? every.filter(r => hosts.has(r.f.id)) : rows;
  const pool = base.filter(byRegion);
  const all = base.filter(r => byKind(r) && byField(r) && byStep(r));
  const results = all.filter(byRegion);
  const filtered = !!region || field !== "all" || step !== "all" || kind !== "all";
  const passed = new Set(results.map(r => r.f.id));
  const found = list0?.filter(x => x.firm ? passed.has(x.firm.id) : !filtered) ?? [];
  const total = list0 ? found.length : results.length;
  const shown = list0 ? [] : results.slice(0, limit), shownOffers = found.slice(0, limit);

  const entries = useMemo(() => every.filter(r => r.f.region).map(r => ({ id: r.f.id, name: r.f.name, links: [], region: r.f.region, district: "" }) as unknown as Entry), [every]);
  const lit = String(all.map(r => r.f.id));
  const everywhere = useMemo(() => { const on = new Set(lit.split(",").map(Number)); return entries.filter(e => on.has(e.id)); }, [entries, lit]);
  const here = useMemo(() => region ? everywhere.filter(e => e.region === region) : everywhere, [everywhere, region]);

  const setting = [view, region, field, step, kind, query].join("|");
  useEffect(() => { list.current?.scrollTo({ left: 0, top: 0, behavior: "instant" }); }, [setting]);
  useEffect(() => { const id = opened ?? front; if (id) toCard(list.current, id, false); }, [sheet, opened]); // eslint-disable-line react-hooks/exhaustive-deps
  function change(run: () => void) { setLimit(page); setFront(undefined); open(undefined); run(); }
  function slide(next: Stage["sheet"]) { if (next === "peek" && opened) { setFront(opened); open(undefined); } setSheet(next); }
  function follow() {
    cancelAnimationFrame(tick.current);
    tick.current = requestAnimationFrame(() => {
      const el = list.current;
      if (!el) return;
      const near = sheet === "peek" ? el.scrollLeft + el.clientWidth * 3 > el.scrollWidth : el.scrollTop + el.clientHeight * 2 > el.scrollHeight;
      if (sheet === "peek") setFront(frontOf(el));
      if (near) setLimit(n => n < total ? n + page : n);
    });
  }
  const options = <T extends string>(first: string, ids: readonly { id: T; label: string }[], base: FirmRow[], has: (r: FirmRow, id: T) => boolean) =>
    [{ id: "all" as T | "all", label: first, count: base.length }, ...ids.map(o => ({ ...o, count: base.filter(r => has(r, o.id)).length }))];
  const active = filtered || !!query || view !== "firms";
  const toFirm = (f: Firm) => { change(() => { setView("firms"); setRegion(""); setField("all"); setStep("all"); select("all"); search(f.name); open("investor:" + f.id); }); setSheet("open"); };

  return <>
    <MapStage label="투자사" tone="violet" sheet={sheet} setSheet={slide} scroll={list} onScroll={follow} switcher={stage.switcher}
      note={<>{region && region + " "}<b>{total}{views.find(v => v.id === view)?.unit ?? "곳"}</b></>}
      map={() => <div className={m.nation}><KoreaMap even spread flat catalog={entries} schools={none} campuses={none} results={here} everywhere={everywhere} quiet={false}
        region={region} district="" select={p => change(() => setRegion(entries.find(e => e.id === p.id)?.region ?? ""))} covered={false} choose={r => change(() => setRegion(r))}/></div>}
      search={<ToolSearch label="투자사 검색" placeholder="투자사·분야·단계 검색" value={query} onChange={v => change(() => search(v))}/>}
      chips={<>
        <PlaceChip name={place?.region} on={!!place && region === place.region} press={() => place ? change(() => setRegion(region === place.region ? "" : place.region)) : setAsking(true)}/>
        {views.map(v => <button key={v.id} type="button" className={m.chip} data-on={view === v.id || undefined} aria-pressed={view === v.id}
          onClick={() => change(() => setView(view === v.id ? "firms" : v.id))}><span>{v.label}</span></button>)}
        <Chip label="유형" unit="곳" options={options("전체", kinds, pool.filter(r => byField(r) && byStep(r)), (r, id) => r.f.kinds.includes(id))} value={kind} onChange={id => change(() => select(id))}/>
        <Chip label="분야" unit="곳" options={options("전체", fields.map(id => ({ id, label: id })), pool.filter(r => byKind(r) && byStep(r)), (r, id) => r.sectors.includes(id) || r.sectors.includes("전 분야"))} value={field} onChange={id => change(() => setField(id))}/>
        <Chip label="단계" unit="곳" options={options("전체", steps.map(id => ({ id, label: id })), pool.filter(r => byKind(r) && byField(r)), (r, id) => stepOf(r) === id)} value={step} onChange={id => change(() => setStep(id))}/>
      </>}
      tools={active && <button type="button" className={m.also} onClick={() => change(() => { setRegion(""); setField("all"); setStep("all"); select("all"); setView("firms"); search(""); })}>초기화</button>}>
      {!total ? <div className={m.empty}><p role="status">조건에 맞는 {views.find(v => v.id === view)?.label ?? "투자사"}{view === "program" ? "이" : "가"} 없습니다.</p>{others}</div> : <ul>
        {shownOffers.map(x => {
          const on = opened === x.id, at = x.firm ? x.firm.region || "지역 확인 전" : "해외";
          if (sheet === "peek") return <li key={x.id} data-id={x.id} className={m.card}>
            <button type="button" onClick={() => { open(x.id); setSheet("open"); }}>
              <span className={m.line}><i>{x.badge || views.find(v => v.id === view)?.label}</i></span>
              <strong>{x.title}</strong>
              <span className={m.get}>{x.text}</span>
              <span className={m.at}><Icon name="pin" size={15}/><b>{at}</b><span>{x.by}</span></span>
            </button></li>;
          return <li key={x.id} data-id={x.id} className={m.row} data-on={on || undefined}>
            <div data-offer=""><button type="button" aria-expanded={on} onClick={() => open(on ? undefined : x.id)}>
              <span className={m.side}><b>{x.firm ? x.firm.region || "확인 전" : "해외"}</b></span>
              <span className={m.text}><strong>{x.title}</strong><span className={m.get}>{x.by}{x.badge && x.badge !== "해외" && " · " + x.badge.replace("해외 · ", "")}</span></span>
            </button></div>
            {on && <div className={m.inside}><OfferText offer={x} show={toFirm}/></div>}
          </li>;
        })}
        {shown.map(r => {
          const { f, items, services, stage: step, sectors } = r;
          const id = "investor:" + f.id, on = opened === id;
          const kindsOf = kinds.filter(k => f.kinds.includes(k.id)).map(k => k.label), focus = sectors.slice(0, 3).join(" · ") || "분야 미확인";
          const heartOf = heart({ id, title: f.name });
          if (sheet === "peek") return <li key={id} data-id={id} className={m.card}>
            <button type="button" onClick={() => { open(id); setSheet("open"); }}>
              <span className={m.line}>{kindsOf.slice(0, 2).map(k => <i key={k}>{k}</i>)}</span>
              <strong>{f.name}</strong>
              <span className={m.get}>{ownOf(r) || focus}</span>
              <span className={m.at}><Icon name="pin" size={15}/><b>{f.region || "지역 확인 전"}</b><span>{step.label}</span></span>
            </button>{heartOf}</li>;
          return <li key={id} data-id={id} className={m.row} data-on={on || undefined}>
            <div>
              <button type="button" aria-expanded={on} onClick={() => open(on ? undefined : id)}>
                <span className={m.side}><b>{f.region || "확인 전"}</b></span>
                <span className={m.text}><strong>{f.name}</strong><span className={m.get}>{ownOf(r) || focus}</span></span>
              </button>{heartOf}
            </div>
            {on && <div className={m.inside}>
              <p className={m.host}><span>{kindsOf.join(" · ")}</span><Seen id={id}/></p>
              <FirmOffers firm={f} items={items} services={services}/>
              <dl>
                <div><dt>투자 분야</dt><dd>{sectors.join(" · ") || "분야 미확인"}</dd></div>
                <div><dt>투자 단계</dt><dd>{step.label}{step.source && <small>{step.source}</small>}</dd></div>
                {!!f.vc?.live && <div><dt>운용 펀드</dt><dd>{f.vc.live}개 · {money(f.vc.liveSize)}</dd></div>}
              </dl>
              <Link className={s.cta} href={"/support/investors?firm=" + f.id} prefetch={false}>상세 보기<Orb/></Link>
            </div>}
          </li>;
        })}
      </ul>}
      {!!total && sheet === "open" && others}
    </MapStage>
    {asking && <PlacePicker place={place} close={() => setAsking(false)} done={next => change(() => setRegion(next?.region ?? ""))}/>}
  </>;
}
