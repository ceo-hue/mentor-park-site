import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Orb } from "@/components/ui/Orb";
import { useViewed, Views } from "@/components/Views";
import { fields, kinds, money, type Firm, type Kind } from "../support/investors/finder";
import { isIn, pinsOf, placeText, type Offer } from "../support/investors/offers";
import type { Opportunity } from "../support/investors/profile";
import { Icon } from "./Icon";
import { ToolSearch } from "./BoardFilters";
import { Chip, frontOf, MapStage, PlaceChip, toCard, type Stage } from "./MapStage";
import { FirmMap, FirmOffers, offerViews as views, OfferText, type OfferView } from "./Offers";
import { PlacePicker } from "./PlacePicker";
import { usePlace } from "./place";
import s from "./plaza.module.css";
import m from "./map.module.css";

export type FirmRow = { f: Firm; items: Opportunity[]; services: Offer[]; stage: { label: string; source: string }; sectors: string[] };
type Props = {
  /** 검색어까지 거른 투자사 */
  rows: FirmRow[];
  /** 모든 투자사: 지도의 별 */
  every: FirmRow[];
  kind: Kind | "all"; select: (kind: Kind | "all") => void;
  /** 검색어까지 거른 프로그램과 서비스 */
  offers: Record<OfferView, Offer[]>; waiting: boolean;
  query: string; search: (text: string) => void;
  heart: (item: { id: string; title: string }) => ReactNode;
  stage: Stage; others: ReactNode;
};
const page = 12;
type View = "firms" | OfferView;
const nowhere = { region: "", district: "" };
const ownOf = (r: FirmRow) => { const own = [...r.items.filter(i => i.status !== "마감").map(i => i.title), ...r.services.map(x => x.title)]; return own.length ? own[0] + (own.length > 1 ? ` 외 ${own.length - 1}` : "") : ""; };
const steps = ["창업 초기", "스케일업", "단계 미확인"] as const;
type Step = (typeof steps)[number];
const stepOf = (r: FirmRow): Step => /시드|초기/.test(r.stage.label) ? "창업 초기" : r.stage.label === "스케일업" ? "스케일업" : "단계 미확인";
const Seen = ({ id }: { id: string }) => { useViewed(id); return <Views item={id}/>; };

/** 휴대폰의 투자사: 지원사업과 같은 구도. 처음에는 프로그램과 그것을 운영하는 곳을 보인다 */
export function InvestorMap({ rows, every, kind, select, offers, waiting, query, search, heart, stage, others }: Props) {
  const { sheet, setSheet } = stage;
  const place = usePlace();
  const [want, setView] = useState<View>("program");
  const [picked, pick] = useState(nowhere), [field, setField] = useState("all"), [step, setStep] = useState<Step | "all">("all");
  const [asking, setAsking] = useState(false), [limit, setLimit] = useState(page), [front, setFront] = useState<string>(), [opened, open] = useState<string>();
  const list = useRef<HTMLDivElement>(null), tick = useRef(0);

  const byKind = (r: FirmRow) => kind === "all" || r.f.kinds.includes(kind);
  const byField = (r: FirmRow) => field === "all" || r.sectors.includes(field) || r.sectors.includes("전 분야");
  const byStep = (r: FirmRow) => step === "all" || stepOf(r) === step;
  // 검색한 말이 다른 쪽에만 있으면 그쪽을 보인다
  const has = (v: View) => v === "firms" ? rows.length : offers[v].length;
  const view = query && !waiting && !has(want) ? (["program", "service", "firms"] as const).find(has) ?? want : want;
  // 투자사는 시·도까지만, 프로그램과 서비스는 아는 곳이면 시·군·구까지 고른다
  const { region, district } = picked;
  const byRegion = (r: FirmRow) => isIn(r.f, picked);
  // 프로그램이나 서비스를 볼 때 지도와 고르기의 수는 그것을 운영하는 투자사다
  const list0 = view === "firms" ? undefined : offers[view], hosts = list0 && new Set(list0.map(x => x.firm?.id));
  const base = hosts ? every.filter(r => hosts.has(r.f.id)) : rows;
  const pool = base.filter(byRegion);
  const all = base.filter(r => byKind(r) && byField(r) && byStep(r));
  const results = all.filter(byRegion);
  const narrowed = field !== "all" || step !== "all" || kind !== "all";
  const filtered = !!region || narrowed;
  const allowed = new Set(all.map(r => r.f.id));
  const wide = list0?.filter(x => x.firm ? allowed.has(x.firm.id) : !narrowed) ?? [];
  const found = wide.filter(x => isIn(x.firm, picked));
  const total = list0 ? found.length : results.length;
  const firmCount = rows.filter(r => byKind(r) && byField(r) && byStep(r) && isIn(r.f, { region, district: "" })).length;
  const loading = waiting && view === "program";
  const shown = list0 ? [] : results.slice(0, limit), shownOffers = found.slice(0, limit);

  const hostKey = String(list0 ? wide.map(x => x.firm?.id ?? 0) : all.map(r => r.f.id));
  const pins = useMemo(() => { const by = new Map(every.map(r => [r.f.id, r.f])); return pinsOf(hostKey.split(",").map(id => ({ firm: by.get(Number(id)) }))); }, [every, hostKey]);
  const firmOf = (id?: string) => id ? found.find(x => x.id === id)?.firm ?? every.find(r => "investor:" + r.f.id === id)?.f : undefined;
  const facing = front ?? shownOffers[0]?.id ?? (shown[0] && "investor:" + shown[0].f.id);

  const setting = [view, region, district, field, step, kind, query].join("|");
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
  const active = filtered || !!query || want !== "program";
  const toFirm = (f: Firm) => { change(() => { setView("firms"); pick(nowhere); setField("all"); setStep("all"); select("all"); search(f.name); open("investor:" + f.id); }); setSheet("open"); };

  return <>
    <MapStage label="투자사" tone="violet" sheet={sheet} setSheet={slide} scroll={list} onScroll={follow} switcher={stage.switcher}
      note={loading ? null : <>{region && (district || region) + " "}<b>{total}{views.find(v => v.id === view)?.unit ?? "곳"}</b></>}
      map={low => <FirmMap pins={pins} unit={views.find(v => v.id === view)?.unit ?? "곳"} coarse={view === "firms"} covered={low ? 0 : 108}
        picked={picked} choose={next => change(() => pick(view === "firms" ? { ...next, district: "" } : next))} opened={firmOf(opened)} lit={firmOf(facing)}/>}
      search={<ToolSearch label="투자사 검색" placeholder="투자사·분야·단계 검색" value={query} onChange={v => change(() => search(v))}/>}
      chips={<>
        <PlaceChip name={place?.region} on={!!place && region === place.region} press={() => place ? change(() => pick(region === place.region ? nowhere : { region: place.region, district: "" })) : setAsking(true)}/>
        {views.map(v => <button key={v.id} type="button" className={m.chip} data-on={view === v.id || undefined} aria-pressed={view === v.id}
          onClick={() => change(() => { setView(view === v.id ? "firms" : v.id); if (district) pick({ region, district: "" }); })}><span>{v.label}</span></button>)}
        <Chip label="유형" unit="곳" options={options("전체", kinds, pool.filter(r => byField(r) && byStep(r)), (r, id) => r.f.kinds.includes(id))} value={kind} onChange={id => change(() => select(id))}/>
        <Chip label="분야" unit="곳" options={options("전체", fields.map(id => ({ id, label: id })), pool.filter(r => byKind(r) && byStep(r)), (r, id) => r.sectors.includes(id) || r.sectors.includes("전 분야"))} value={field} onChange={id => change(() => setField(id))}/>
        <Chip label="단계" unit="곳" options={options("전체", steps.map(id => ({ id, label: id })), pool.filter(r => byKind(r) && byField(r)), (r, id) => stepOf(r) === id)} value={step} onChange={id => change(() => setStep(id))}/>
      </>}
      tools={<>{view !== "firms" && firmCount > 0 && <button type="button" className={m.also} onClick={() => change(() => { setView("firms"); if (district) pick({ region, district: "" }); })}>투자사 <b>{firmCount}곳</b></button>}
        {active && <button type="button" className={m.also} onClick={() => change(() => { pick(nowhere); setField("all"); setStep("all"); select("all"); setView("program"); search(""); })}>초기화</button>}</>}>
      {loading ? <div className={m.empty}><p role="status">불러오는 중…</p></div> : !total ? <div className={m.empty}><p role="status">조건에 맞는 {views.find(v => v.id === view)?.label ?? "투자사"}{view === "program" ? "이" : "가"} 없습니다.</p>{others}</div> : <ul>
        {shownOffers.map(x => {
          const on = opened === x.id, at = placeText(x.firm);
          if (sheet === "peek") return <li key={x.id} data-id={x.id} className={m.card}>
            <button type="button" onClick={() => { open(x.id); setSheet("open"); }}>
              <span className={m.line}><i>{x.badge || views.find(v => v.id === view)?.label}</i></span>
              <strong>{x.title}</strong>
              <span className={m.get}>{x.text}</span>
              <span className={m.at}><Icon name="pin" size={15}/><b>{at}</b><span>{x.by}</span></span>
            </button></li>;
          return <li key={x.id} data-id={x.id} className={m.row} data-on={on || undefined}>
            <div data-offer=""><button type="button" aria-expanded={on} onClick={() => open(on ? undefined : x.id)}>
              <span className={m.side}><b>{x.firm?.seat || x.firm?.region || (x.firm ? "확인 전" : "해외")}</b></span>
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
    {asking && <PlacePicker place={place} close={() => setAsking(false)} done={next => change(() => pick(next ? { region: next.region, district: "" } : nowhere))}/>}
  </>;
}
