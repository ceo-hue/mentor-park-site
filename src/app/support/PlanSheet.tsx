import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Dawn, Sunrise } from "@/components/ui/toggles/Marks";
import { Orb } from "@/components/ui/Orb";
import { backersHref, backersOf } from "./backers";
import { formatCount } from "./catalog";
import { InstitutionStrip } from "./institutions/InstitutionCards";
import { regions } from "./investors/finder";
import { ages, cellIds, cells, cellOf, type Cell, type Part, type Plan } from "./plan";
import styles from "./plan.module.css";

type Props = {
  plan: Plan; cell: string; counts: Record<Cell, number>; region: string; district: string; districtsOf: (region: string) => string[];
  set: (plan: Plan) => void; open: (cell: string) => void; go: (region: string, district: string) => void; remember: () => void;
};

/** 사업계획서 한 장: 문제 인식과 실현 가능성이 한 궤도에서 만난다(PMF). 칸을 누르면 그 칸을 채워 주는 사업 · 사람 · 기관이 나온다 */
export function PlanSheet({ plan, cell, counts, region, district, districtsOf, set, open, go, remember }: Props) {
  const [tuning, setTuning] = useState(false);
  const districts = districtsOf(region);
  const row = (part: Part) => cellIds.filter(id => cells[id].part === part).map(id => {
    const ready = plan.have.includes(id);
    return <button key={id} type="button" className={styles.cell} data-ready={ready || undefined} aria-pressed={cell === id} onClick={() => open(cell === id ? "" : id)}>
      {part !== "apply" && <i aria-hidden="true" />}{cells[id].label}{ready ? <span className="sr-only"> 준비함</span> : !!counts[id] && <b>{formatCount(counts[id])}</b>}
    </button>;
  });
  return <section className={styles.plan} aria-label="사업계획서">
    <header className={styles.head}>
      <h3>사업계획서</h3>
      <button type="button" aria-expanded={tuning} onClick={() => setTuning(!tuning)}>
        {ages[plan.age]} · {[region || "전국", district].filter(Boolean).join(" ")}<Dawn size={22} />
      </button>
    </header>
    {tuning && <div className={styles.tune}>
      <div className={styles.ages} data-fx="wave" role="group" aria-label="사업자 등록">
        {ages.map((label, age) => <button key={label} type="button" aria-pressed={plan.age === age} onClick={() => set({ ...plan, age })}>{label}</button>)}
      </div>
      <div className={styles.where}>
        <select aria-label="지역" value={region} onChange={e => go(e.target.value, "")}>
          <option value="">전국</option>{regions.filter(r => r !== "전국").map(r => <option key={r}>{r}</option>)}
        </select>
        {!!districts.length && <select aria-label="시군구" value={district} onChange={e => go(region, e.target.value)}>
          <option value="">시·군·구</option>{districts.map(d => <option key={d}>{d}</option>)}
        </select>}
      </div>
      {!plan.age && <p>예비창업자 대상 사업은 대부분 사업자 등록 전에만 신청할 수 있습니다. 등록 기한은 공고마다 다릅니다.</p>}
    </div>}
    <div className={styles.sheet} data-fx="wave">
      <div className={styles.fit}>
        <svg viewBox="0 0 360 112" preserveAspectRatio="none" aria-hidden="true">
          <defs><linearGradient id="plan-orbit"><stop offset="0" stopColor="#7fb4ff" /><stop offset=".5" stopColor="#ffe6b0" /><stop offset="1" stopColor="#ffb95c" /></linearGradient></defs>
          <ellipse cx="180" cy="47" rx="140" ry="40" /><ellipse cx="180" cy="47" rx="150" ry="45" />
        </svg>
        <span className={styles.pmf}>PMF</span>
        <div className={styles.side} role="group" aria-label="문제 인식"><i className={styles.problem} aria-hidden="true" /><h4>문제 인식</h4><div>{row("problem")}</div></div>
        <div className={styles.meet}>{row("fit")}</div>
        <div className={styles.side} role="group" aria-label="실현 가능성"><i className={styles.solution} aria-hidden="true" /><h4>실현 가능성</h4><div>{row("solution")}</div></div>
      </div>
      <div className={styles.row} role="group" aria-label="성장 전략"><h4>성장 전략</h4><div>{row("growth")}</div></div>
      <div className={styles.row} role="group" aria-label="팀 구성"><h4>팀 구성</h4><div>{row("team")}</div></div>
      <div className={styles.apply} role="group" aria-label="사업계획서로 신청"><h4>사업계획서로 신청</h4><div>{row("apply")}</div></div>
    </div>
    {cell && <Opened key={cell} {...{ plan, region, set, remember }} cell={cell as Cell} count={counts[cell as Cell]} />}
  </section>;
}

/** 고른 칸: 준비함 스위치와 함께 만날 사람 · 기관. 채워 주는 사업은 이 아래 목록에 이어진다 */
function Opened({ plan, cell, count, region, set, remember }: Pick<Props, "plan" | "region" | "set" | "remember"> & { cell: Cell; count: number }) {
  const info = cellOf(cell)!, backers = backersOf(plan.age), ready = plan.have.includes(cell);
  const [near, setNear] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    box.current?.scrollIntoView({ block: "start", behavior: calm ? "auto" : "smooth" });
  }, []);
  return <div ref={box} className={styles.opened}>
    <header>
      <h3>{info.label}</h3>
      {info.part !== "apply" && <button type="button" aria-pressed={ready} onClick={() => set({ ...plan, have: ready ? plan.have.filter(c => c !== cell) : [...plan.have, cell] })}><Sunrise />준비함</button>}
    </header>
    <div className={styles.ways}>
      <Link href="/onair?tab=mentor#crew" onClick={remember}>멘토 상담<Orb small /></Link>
      {(info.part === "problem" || info.part === "fit") && <Link href="/universe/pmf" onClick={remember}>PMF 자가 진단<Orb small /></Link>}
      {cell === "invest" && <Link href={backersHref(backers, regions.includes(region) ? region : "")} onClick={remember}>{backers.label}<Orb small /></Link>}
      {info.place && <button type="button" aria-expanded={near} onClick={() => setNear(!near)}>{info.place}<Dawn size={22} /></button>}
    </div>
    {near && info.place && <InstitutionStrip region={region} district="" query="" kind={info.place} />}
    {!!count && <h4>지원사업 <b>{formatCount(count)}</b>건</h4>}
  </div>;
}
