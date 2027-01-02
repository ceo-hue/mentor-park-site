import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Orb } from "@/components/ui/Orb";
import { useViewed, Views } from "@/components/Views";
import { fields, kinds, regions, type Firm, type Kind } from "../support/investors/finder";
import { placeText, seatOf, type Offer } from "../support/investors/offers";
import { benefitOf, symbols } from "./benefits";
import { FirmText } from "./FirmText";
import { firmHref, firmId, focusOf, ownOf, type FirmRow } from "./firm-rows";
import { BoardFilters } from "./BoardFilters";
import { Icon } from "./Icon";
import { GrantBar, WideTabs } from "./Origins";
import { Row, useHeld } from "./Row";
import { Beside, Where } from "./Where";
import g from "./grants.module.css";
import m from "./map.module.css";
import o from "./offers.module.css";
import s from "./plaza.module.css";
import w from "./rows.module.css";

export const offerViews = [{ id: "program", label: "프로그램", unit: "건" }, { id: "service", label: "서비스", unit: "개" }] as const;
export type OfferView = (typeof offerViews)[number]["id"];

export type FirmView = OfferView | "firms";
const firmViews = ["program", "service", "firms"] as const satisfies readonly FirmView[];
const kindMarks: Record<Kind, string> = { tips: symbols.biz, ac: "M12 21v-9M12 12q0-7-8-7q0 7 8 7M12 15q0-6 8-6q0 6-8 6M7 21h10", vc: symbols.investment };
/** 공고문에서 온 긴 설명은 첫 토막만 줄에 둔다 */
export const gist = (text: string) => text.replace(/^[\s\-·○❍□■▪•*]+/, "").split(/\s*[□■❍▪]\s*/)[0].replace(/[‧･ㆍ]/g, "·").replace(/\s+(?:\/\s*)?-\s+/g, " · ").replace(/(?:[\s,]*·\s+)+/g, " · ").trim();
const Seen = ({ id }: { id: string }) => { useViewed(id); return <Views item={id}/>; };

const steps = ["창업 초기", "스케일업", "단계 미확인"] as const;
type Step = (typeof steps)[number];
const stepOf = (r: FirmRow): Step => /시드|초기/.test(r.stage.label) ? "창업 초기" : r.stage.label === "스케일업" ? "스케일업" : "단계 미확인";
const inField = (r: FirmRow, field: string) => r.sectors.includes(field) || r.sectors.includes("전 분야");

type BoardProps = {
  /** 검색어까지 거른 것 */
  offers: Record<OfferView, Offer[]>; firms: FirmRow[]; every: FirmRow[];
  /** 검색하는 중 */ wide: boolean; clear: () => void; waiting: boolean; retry?: () => void;
  view: FirmView; setView: (view: FirmView) => void;
  region: string; choose: (region: string) => void;
  kind: Kind | "all"; select: (kind: Kind | "all") => void;
  heart: (item: { id: string; title: string }) => ReactNode;
  /** 주소로 연 투자사 */ start?: Firm; /** 펼친 투자사를 주소에 남긴다 */ tell: (firm?: Firm) => void;
};
const page = 12;

/** 투자사: 위는 프로그램, 서비스, 투자사 탭과 고르기, 아래는 한 줄씩. 누르면 내용과 지도가 그 자리에서 펼쳐진다 */
export function OfferBoard({ offers, firms, every, wide, clear, waiting, retry, view, setView, region, choose, kind, select, heart, start, tell }: BoardProps) {
  const [opened, open] = useState(start && firmId(start)), [limit, setLimit] = useState(page);
  const [field, setField] = useState("all"), [step, setStep] = useState<Step | "all">("all");
  // 프로그램에서 넘어온 투자사는 목록의 맨 앞에 둔다
  const [lead, setLead] = useState(start);
  const body = useRef<HTMLDivElement>(null), hold = useHeld(body, opened);
  const told = every.find(r => firmId(r.f) === opened)?.f;
  useEffect(() => tell(told), [told]); // eslint-disable-line react-hooks/exhaustive-deps

  // 프로그램과 서비스는 그것을 운영하는 투자사로 고른다
  const byId = new Map(every.map(r => [r.f.id, r]));
  const checks = {
    region: (r?: FirmRow, v: string = region) => !v || r?.f.region === v,
    kind: (r?: FirmRow, v: Kind | "all" = kind) => v === "all" || !!r?.f.kinds.includes(v),
    field: (r?: FirmRow, v: string = field) => v === "all" || !!r && inField(r, v),
    step: (r?: FirmRow, v: Step | "all" = step) => v === "all" || !!r && stepOf(r) === v,
  };
  type Check = keyof typeof checks;
  const keys = Object.keys(checks) as Check[];
  const fits = (r?: FirmRow, but?: Check) => keys.every(k => k === but || checks[k](r));
  const rowOf = (x: Offer) => x.firm && byId.get(x.firm.id);
  const found = { program: offers.program.filter(x => fits(rowOf(x))), service: offers.service.filter(x => fits(rowOf(x))), firms: firms.filter(r => fits(r)) };
  // 검색한 말이 다른 쪽에만 있으면 그쪽을 보인다
  const size = { program: offers.program.length, service: offers.service.length, firms: firms.length };
  const now = wide && !waiting && !size[view] ? firmViews.find(v => size[v]) ?? view : view;
  const unit = now === "firms" ? "곳" : offerViews.find(v => v.id === now)!.unit;
  const pool = now === "firms" ? firms : offers[now].map(rowOf);
  function options<T extends string>(key: Check, all: T, ids: readonly { id: T; label: string }[]) {
    const base = pool.filter(r => fits(r, key)), has = checks[key] as (r: FirmRow | undefined, v: T) => boolean;
    return [{ id: all, label: "전체", count: base.length }, ...ids.map(x => ({ ...x, count: base.filter(r => has(r, x.id)).length }))];
  }
  const named = <T extends string>(list: readonly T[]) => list.map(id => ({ id, label: id as string }));
  const results = lead ? [...every.filter(r => r.f.id === lead.id), ...found.firms.filter(r => r.f.id !== lead.id)] : found.firms;
  const ids = now === "firms" ? results.map(r => firmId(r.f)) : found[now].map(x => x.id);
  // 펼친 것은 뒤에 있어도 보이게 한다
  const shown = Math.min(ids.length, Math.max(limit, 1 + ids.indexOf(opened ?? "")));
  const held = now === "program" && (waiting || !!retry);

  function change(run: () => void) { open(undefined); setLead(undefined); setLimit(page); run(); }
  function show(firm: Firm) { change(() => setView("firms")); setLead(firm); open(firmId(firm)); }
  function press(id: string, row: HTMLElement) { hold(id, row); open(opened === id ? undefined : id); }
  const narrowed = !!region || kind !== "all" || field !== "all" || step !== "all";
  const label = now === "firms" ? "투자사" : offerViews.find(v => v.id === now)!.label;

  return <>
    <GrantBar violet head={<WideTabs bare label="프로그램, 서비스, 투자사 전환" value={now} onChange={next => change(() => setView(next))}
      tabs={[...offerViews.map(v => ({ id: v.id as FirmView, label: v.label, count: v.id === "program" && (waiting || retry) ? undefined : found[v.id].length })), { id: "firms", label: "투자사", count: found.firms.length }]}/>}>
      <BoardFilters art="resonance" slim label="지역" unit={unit} options={options("region", "", named(regions))} value={region} onChange={next => change(() => choose(next))}/>
      <BoardFilters art="resonance" slim label="유형" unit={unit} options={options<Kind | "all">("kind", "all", kinds)} value={kind} onChange={next => change(() => select(next))}/>
      <BoardFilters art="resonance" slim label="분야" unit={unit} options={options("field", "all", named(fields))} value={field} onChange={next => change(() => setField(next))}/>
      <BoardFilters art="resonance" slim label="단계" unit={unit} options={options<Step | "all">("step", "all", named(steps))} value={step} onChange={next => change(() => setStep(next))}/>
      {(narrowed || wide) && <button type="button" aria-label="초기화" title="초기화" onClick={() => change(() => { choose(""); select("all"); setField("all"); setStep("all"); clear(); })}><Icon name="close" size={16}/></button>}
    </GrantBar>
    <div ref={body} className={g.body}>
      <section className={w.panel} data-violet data-firms={now === "firms" || undefined} aria-label={label + " 목록"} aria-live="polite">
        {held ? <p className={w.blank} role="status">{waiting ? "프로그램을 불러오는 중…" : <>프로그램을 불러오지 못했습니다. <button type="button" onClick={retry}>다시 시도</button></>}</p>
          : !ids.length ? <p className={w.blank} role="status">조건에 맞는 {label}{now === "program" ? "이" : "가"} 없습니다.</p>
          : <ul className={w.rows}>
            {now !== "firms" ? found[now].slice(0, shown).map(x => <Row key={x.id} id={x.id} href={x.url} title={x.title} mark={symbols[benefitOf({ name: x.title, form: "", benefit: x.text }).type]} get={gist(x.text)}
              badge={x.badge} tone={x.badge === "접수 중" ? "live" : undefined} place={placeText(x.firm)} who={x.by} on={opened === x.id}
              press={row => press(x.id, row)}><OfferText offer={x} show={show}/></Row>)
            : results.slice(0, shown).map(r => {
              const id = firmId(r.f), on = opened === id, mine = kinds.filter(k => r.f.kinds.includes(k.id));
              return <Row key={id} id={id} href={firmHref(r.f)} title={r.f.name} mark={kindMarks[mine[0]?.id ?? "ac"]} get={ownOf(r) || focusOf(r)} badge={r.stage.source ? r.stage.label : undefined}
                place={r.f.region || "지역 확인 전"} who={mine.map(k => k.label).join(" · ")} views={on ? <Seen id={id}/> : <Views item={id}/>} on={on}
                press={row => press(id, row)} heart={heart({ id, title: r.f.name })}><FirmText row={r}/></Row>;
            })}
          </ul>}
        {!held && ids.length > shown && <button type="button" className={w.more} onClick={() => setLimit(shown + page)}>더 보기<small>{shown} / {ids.length}</small></button>}
      </section>
    </div>
  </>;
}

/** 펼친 내용: 설명, 대상과 일정, 공식 안내와 운영하는 투자사 */
export function OfferText({ offer: x, show }: { offer: Offer; show: (firm: Firm) => void }) {
  const firm = x.firm, seat = seatOf(firm);
  return <div className={m.inside}><Beside>
    {/* 줄에 다 보인 설명은 되풀이하지 않는다 */}
    {x.text.replace(/\s/g, "") !== gist(x.text).replace(/\s/g, "") && <p className={o.about}>{x.text}</p>}
    {!!x.facts.length && <dl className={o.facts}>{x.facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>}
    {seat && <Where spots={[seat]}/>}
    <div className={o.act}>
      {x.url.startsWith("/") ? <Link className={s.cta} href={x.url} prefetch={false}>공고 보기<Orb/></Link>
        : <a className={s.cta} href={x.url} target="_blank" rel="noopener noreferrer">공식 사이트<Orb/></a>}
      {firm && <button type="button" onClick={() => show(firm)}>{firm.name} 보기</button>}
    </div>
  </Beside></div>;
}
