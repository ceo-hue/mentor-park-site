"use client";

import { useRef, type ReactNode, type Ref } from "react";
import { BoardFilters } from "./BoardFilters";
import c from "./sections.module.css";

/** 다른 우주로 건너가는 워프: 알약이 길게 늘어나고 빛줄기가 뒤따른다. */
function warp(box: HTMLElement, right: boolean) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  box.animate([{ scale: "1" }, { scale: "1.3 .74", offset: .45 }, { scale: "1" }], { duration: 380, easing: "cubic-bezier(.5,0,.2,1)", pseudoElement: "::before" });
  const [from, to] = right ? ["-70%", "170%"] : ["170%", "-70%"];
  box.animate([{ backgroundPositionX: from, opacity: 0 }, { opacity: 1, offset: .35 }, { backgroundPositionX: to, opacity: 0 }], { duration: 520, easing: "ease-out", pseudoElement: "::after" });
}

type Option<T extends string> = { id: T; label: string; /** 아직 모르거나 셀 것이 없으면 비운다 */ count?: number };
type SwitchProps<T extends string> = { label: string; options: readonly Option<T>[]; value: T; onChange: (next: T) => void; /** 고른 쪽에 비치는 하늘 */ sky?: "nebula" };

/** 갈래를 오가는 밤하늘색 알약. 칸의 폭이 모두 같고, 고른 쪽으로 미끄러진다 */
export function Switcher<T extends string>({ label, options, value, onChange, sky }: SwitchProps<T>) {
  const box = useRef<HTMLDivElement>(null);
  const at = (id: T) => options.findIndex(o => o.id === id);
  return <div ref={box} role="group" aria-label={label} className={c.switcher} data-sky={sky} style={{ "--n": options.length, "--at": at(value) } as React.CSSProperties}>
    {options.map(o => <button key={o.id} type="button" aria-pressed={value === o.id} disabled={o.count === 0 && value !== o.id} onClick={() => {
      if (o.id === value) return;
      warp(box.current!, at(o.id) > at(value));
      onChange(o.id);
    }}>{o.label}{!!o.count && <b>{o.count}</b>}</button>)}
  </div>;
}

/** 갈래가 많을 때: 넓으면 이름 길이대로 늘어놓고, 좁으면 눌러서 고르는 단추 하나 */
export function ManySwitch<T extends string>({ label, short, options, value, onChange, unit }: Omit<SwitchProps<T>, "sky" | "options"> & { /** 접은 단추에 보일 이름 */ short: string; options: { id: T; label: string; count: number }[]; unit: "명" | "건" }) {
  return <>
    <div role="group" aria-label={label} className={c.switcher + " " + c.many}>
      {options.map(o => <button key={o.id} type="button" aria-pressed={value === o.id} onClick={() => onChange(o.id)}>{o.label}<b>{o.count}</b></button>)}
    </div>
    <div className={c.fold}><BoardFilters art="brain" slim label={label} short={short} unit={unit} options={options} value={value} onChange={onChange}/></div>
  </>;
}

/** 메뉴의 머리줄: 왼쪽에 갈래나 글쓰기, 바로 옆에 검색창이 오른쪽 끝까지. 화면 이름은 위 메뉴가 대신한다 */
export function MenuHead({ name, pick, find, slot }: {
  /** 화면 읽기용 이름 */ name: string;
  pick: ReactNode; find?: ReactNode;
  /** 검색창을 목록이 직접 넣을 때의 자리 */ slot?: Ref<HTMLDivElement>;
}) {
  return <div className={c.menuHead}>
    <h2 className={c.srOnly}>{name}</h2>
    {pick}
    <div className={c.menuFind} ref={slot}>{find}</div>
  </div>;
}
