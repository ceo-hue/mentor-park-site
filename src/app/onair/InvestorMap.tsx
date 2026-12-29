import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Orb } from "@/components/ui/Orb";
import { useViewed, Views } from "@/components/Views";
import { fields, kinds, money, type Firm, type Kind } from "../support/investors/finder";
import { FirmPrograms } from "../support/investors/FirmPrograms";
import type { Opportunity } from "../support/investors/profile";
import type { Entry } from "../support/catalog";
import { Icon } from "./Icon";
import { ToolSearch } from "./BoardFilters";
import { Chip, frontOf, MapStage, PlaceChip, toCard, type Stage } from "./MapStage";
import { PlacePicker } from "./PlacePicker";
import { usePlace } from "./place";
import s from "./plaza.module.css";
import m from "./map.module.css";

const KoreaMap = dynamic(() => import("../support/KoreaMap"), { ssr: false });
const none: never[] = [];
export type FirmRow = { f: Firm; items: Opportunity[]; stage: { label: string; source: string }; sectors: string[] };
type Props = {
  /** 검색어까지 거른 투자사 */
  rows: FirmRow[];
  /** 모든 투자사: 지도의 별 */
  every: FirmRow[];
  kind: Kind | "all"; select: (kind: Kind | "all") => void;
  programOnly: boolean; setProgramOnly: (on: boolean) => void;
  query: string; search: (text: string) => void;
  heart: (item: { id: string; title: string }) => ReactNode;
  stage: Stage; others: ReactNode;
};
const page = 12;
const steps = ["창업 초기", "스케일업", "단계 미확인"] as const;
type Step = (typeof steps)[number];
const stepOf = (r: FirmRow): Step => /시드|초기/.test(r.stage.label) ? "창업 초기" : r.stage.label === "스케일업" ? "스케일업" : "단계 미확인";
const Seen = ({ id }: { id: string }) => { useViewed(id); return <Views item={id}/>; };

/** 휴대폰의 투자사: 지원사업과 같은 구도. 주소가 없어 시·도까지만 짚는다 */
export function InvestorMap({ rows, every, kind, select, programOnly, setProgramOnly, query, search, heart, stage, others }: Props) {
  const { sheet, setSheet } = stage;
  const place = usePlace();
  const [region, setRegion] = useState(""), [field, setField] = useState("all"), [step, setStep] = useState<Step | "all">("all");
  const [asking, setAsking] = useState(false), [limit, setLimit] = useState(page), [front, setFront] = useState<string>(), [opened, open] = useState<string>();
  const list = useRef<HTMLDivElement>(null), tick = useRef(0);

  const byKind = (r: FirmRow) => kind === "all" || r.f.kinds.includes(kind);
  const byField = (r: FirmRow) => field === "all" || r.sectors.includes(field) || r.sectors.includes("전 분야");
  const byStep = (r: FirmRow) => step === "all" || stepOf(r) === step;
  const byProgram = (r: FirmRow) => !programOnly || !!r.items.length;
  const byRegion = (r: FirmRow) => !region || r.f.region === region;
  const pool = rows.filter(r => byProgram(r) && byRegion(r));
  const all = rows.filter(r => byProgram(r) && byKind(r) && byField(r) && byStep(r));
  const inRegion = all.filter(byRegion);
  const results = programOnly ? inRegion.toSorted((a, b) => Number(b.items[0]?.status === "접수 중") - Number(a.items[0]?.status === "접수 중")) : inRegion;
  const shown = results.slice(0, limit);

  const entries = useMemo(() => every.filter(r => r.f.region).map(r => ({ id: r.f.id, name: r.f.name, links: [], region: r.f.region, district: "" }) as unknown as Entry), [every]);
  const lit = String(all.map(r => r.f.id));
  const everywhere = useMemo(() => { const on = new Set(lit.split(",").map(Number)); return entries.filter(e => on.has(e.id)); }, [entries, lit]);
  const here = useMemo(() => region ? everywhere.filter(e => e.region === region) : everywhere, [everywhere, region]);

  const setting = [region, field, step, kind, programOnly, query].join("|");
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
      if (near) setLimit(n => n < results.length ? n + page : n);
    });
  }
  const options = <T extends string>(first: string, ids: readonly { id: T; label: string }[], base: FirmRow[], has: (r: FirmRow, id: T) => boolean) =>
    [{ id: "all" as T | "all", label: first, count: base.length }, ...ids.map(o => ({ ...o, count: base.filter(r => has(r, o.id)).length }))];
  const active = !!(region || query) || field !== "all" || step !== "all" || kind !== "all" || programOnly;

  return <>
    <MapStage label="투자사" tone="violet" sheet={sheet} setSheet={slide} scroll={list} onScroll={follow} switcher={stage.switcher}
      note={<>{region && region + " "}<b>{results.length}곳</b></>}
      map={() => <div className={m.nation}><KoreaMap even spread flat catalog={entries} schools={none} campuses={none} results={here} everywhere={everywhere} quiet={false}
        region={region} district="" select={p => change(() => setRegion(entries.find(e => e.id === p.id)?.region ?? ""))} covered={false} choose={r => change(() => setRegion(r))}/></div>}
      search={<ToolSearch label="투자사 검색" placeholder="투자사·분야·단계 검색" value={query} onChange={v => change(() => search(v))}/>}
      chips={<>
        <PlaceChip name={place?.region} on={!!place && region === place.region} press={() => place ? change(() => setRegion(region === place.region ? "" : place.region)) : setAsking(true)}/>
        <Chip label="유형" unit="곳" options={options("전체", kinds, pool.filter(r => byField(r) && byStep(r)), (r, id) => r.f.kinds.includes(id))} value={kind} onChange={id => change(() => select(id))}/>
        <Chip label="분야" unit="곳" options={options("전체", fields.map(id => ({ id, label: id })), pool.filter(r => byKind(r) && byStep(r)), (r, id) => r.sectors.includes(id) || r.sectors.includes("전 분야"))} value={field} onChange={id => change(() => setField(id))}/>
        <Chip label="단계" unit="곳" options={options("전체", steps.map(id => ({ id, label: id })), pool.filter(r => byKind(r) && byField(r)), (r, id) => stepOf(r) === id)} value={step} onChange={id => change(() => setStep(id))}/>
        <button type="button" className={m.chip} data-on={programOnly || undefined} aria-pressed={programOnly} onClick={() => change(() => setProgramOnly(!programOnly))}><span>프로그램</span></button>
      </>}
      tools={active && <button type="button" className={m.also} onClick={() => change(() => { setRegion(""); setField("all"); setStep("all"); select("all"); setProgramOnly(false); search(""); })}>초기화</button>}>
      {!shown.length ? <div className={m.empty}><p role="status">조건에 맞는 투자사가 없습니다.</p>{others}</div> : <ul>
        {shown.map(({ f, items, stage: step, sectors }) => {
          const id = "investor:" + f.id, on = opened === id;
          const kindsOf = kinds.filter(k => f.kinds.includes(k.id)).map(k => k.label), focus = sectors.slice(0, 3).join(" · ") || "분야 미확인";
          const heartOf = heart({ id, title: f.name });
          if (sheet === "peek") return <li key={id} data-id={id} className={m.card}>
            <button type="button" onClick={() => { open(id); setSheet("open"); }}>
              <span className={m.line}>{kindsOf.slice(0, 2).map(k => <i key={k}>{k}</i>)}</span>
              <strong>{f.name}</strong>
              <span className={m.get}>{focus}</span>
              <span className={m.at}><Icon name="pin" size={15}/><b>{f.region || "지역 확인 전"}</b><span>{step.label}</span></span>
            </button>{heartOf}</li>;
          return <li key={id} data-id={id} className={m.row} data-on={on || undefined}>
            <div>
              <button type="button" aria-expanded={on} onClick={() => open(on ? undefined : id)}>
                <span className={m.side}><b>{f.region || "확인 전"}</b></span>
                <span className={m.text}><strong>{f.name}</strong><span className={m.get}>{focus}</span></span>
              </button>{heartOf}
            </div>
            {on && <div className={m.inside}>
              <p className={m.host}><span>{kindsOf.join(" · ")}</span><Seen id={id}/></p>
              <dl>
                <div><dt>투자 분야</dt><dd>{sectors.join(" · ") || "분야 미확인"}</dd></div>
                <div><dt>투자 단계</dt><dd>{step.label}{step.source && <small>{step.source}</small>}</dd></div>
                {!!f.vc?.live && <div><dt>운용 펀드</dt><dd>{f.vc.live}개 · {money(f.vc.liveSize)}</dd></div>}
              </dl>
              {!!items.length && <><h4>프로그램</h4><FirmPrograms items={items}/></>}
              <Link className={s.cta} href={"/support/investors?firm=" + f.id} prefetch={false}>상세 보기<Orb/></Link>
            </div>}
          </li>;
        })}
      </ul>}
      {!!shown.length && sheet === "open" && others}
    </MapStage>
    {asking && <PlacePicker place={place} close={() => setAsking(false)} done={next => change(() => setRegion(next?.region ?? ""))}/>}
  </>;
}
