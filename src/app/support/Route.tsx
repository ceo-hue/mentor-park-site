import Link from "next/link";
import { Orb } from "@/components/ui/Orb";
import { backersHref, backersOf, steps, type Step } from "./steps";
import styles from "./route.module.css";

/** 창업 내비게이션: 등록 전은 밤, 등록은 해돋이, 등록 후는 낮. 누른 단계의 사업만 목록에 남는다 */
export function Route({ step, here, choose, clear }: { step: number; /** 답에 맞춰 제안하는 단계 */ here: number; choose: (step: number) => void; clear: () => void }) {
  return <nav className={styles.route} aria-label="창업 내비게이션">
    <p>창업 내비게이션{step ? <button type="button" onClick={() => choose(0)}>{here ? "제안 보기" : "전체 사업"}</button> : !!here && <button type="button" onClick={clear}>전체 사업</button>}</p>
    <ol data-fx="wave">
      {steps.map(s => <li key={s.id} data-after={s.id > 4 || undefined} data-gate={s.id === 4 || undefined} data-here={here === s.id || undefined}>
        <button type="button" aria-current={step === s.id ? "step" : undefined} onClick={() => choose(step === s.id ? 0 : s.id)}>
          <i aria-hidden="true" />
          <span>{s.name[0]}<br />{s.name[1]}</span>{here === s.id && <em>제안</em>}
        </button>
      </li>)}
    </ol>
  </nav>;
}

/** 고른 단계의 목표와 확인 기준, 그 단계에서 만나는 투자사 */
export function StepGoal({ step, local, region, pick, remember }: {
  step: Step; local: boolean; region: string; pick: (local: boolean) => void; remember: () => void;
}) {
  const backers = backersOf(step, local);
  return <div className={styles.goal}>
    <dl>
      <div><dt>시기</dt><dd>{step.when}</dd></div>
      <div><dt>목표</dt><dd>{step.goal}</dd></div>
      <div><dt>확인 기준</dt><dd>{step.pass}</dd></div>
      {backers && <div><dt>투자사</dt><dd><Link href={backersHref(backers, region)} onClick={remember}>
        {backers.label}{(!region || !backers.regional) && ` ${backers.count}곳`}<Orb small /></Link></dd></div>}
    </dl>
    {step.note && <p>{step.note}</p>}
    {step.local && <div className={styles.track} role="group" aria-label="창업 유형" data-local={local || undefined}>
      <button type="button" aria-pressed={!local} onClick={() => pick(false)}>기술창업</button>
      <button type="button" aria-pressed={local} onClick={() => pick(true)}>소상공인 · 로컬</button>
    </div>}
  </div>;
}
