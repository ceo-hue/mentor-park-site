import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Constellation } from "@/components/ui/toggles/Constellation";
import { Orb } from "@/components/ui/Orb";
import fx from "@/components/ui/toggles/toggles.module.css";
import { formatCount } from "./catalog";
import { ages, doorLabel, elementLabel, fields, focusOf, holds, lives, needsPeople, people, proofs, questions, reactions, type Guide, type Place } from "./compass";
import { regions } from "./investors/finder";
import { backersHref, stepOf } from "./steps";
import styles from "./compass.module.css";

type Ask = "hold" | "reaction" | "age" | "region" | "district" | "field" | "more";
const titles: Record<Ask, string> = {
  hold: "손에 있는 것", reaction: "고객이 한 일", age: "사업자 등록", region: "지역", district: "시 · 군 · 구", field: "분야", more: "나이와 갖춘 것",
};
const toggle = (list: string[] | undefined, id: string) => list?.includes(id) ? list.filter(x => x !== id) : [...list ?? [], id];

type Props = {
  place?: Place; region: string; district: string; districtsOf: (region: string) => string[]; guide?: Guide;
  set: (place: Place) => void; go: (region: string, district: string) => void; clear: () => void; remember: () => void;
};

/** 창업 내비게이션의 질문. 한 번에 하나씩 묻고, 답에 맞춰 필요한 요소를 제안한다 */
export function Compass({ place = {}, region, district, districtsOf, guide, set, go, clear, remember }: Props) {
  const districts = districtsOf(region);
  const focus = focusOf(place);
  const order: Ask[] = ["hold", ...place.hold === 0 ? [] : ["reaction" as const], "age", "region", ...region && districts.length ? ["district" as const] : [], "field", "more"];
  const [asked, setAsk] = useState<Ask | undefined>(() => focus.length && place.age !== undefined ? undefined
    : place.hold === undefined ? "hold" : focus.length ? "age" : "reaction");
  // 답을 모두 지우면 첫 질문으로 돌아간다
  const ask = asked ?? (Object.values(place).some(v => v !== undefined) ? undefined : "hold");
  const title = useRef<HTMLHeadingElement>(null);
  const shown = useRef(ask);
  useEffect(() => {
    if (shown.current === ask) return;
    shown.current = ask;
    title.current?.focus({ preventScroll: true });
    title.current?.scrollIntoView({ block: "nearest" });
  }, [ask]);

  /** 답을 적고 다음 질문으로. 지역을 고르면 그 지역의 시·군·구를 이어서 묻는다 */
  function next(from: Ask, skipTo?: Ask) {
    setAsk(skipTo ?? order[order.indexOf(from) + 1]);
  }
  const answer = (patch: Partial<Place>, from: Ask, skipTo?: Ask) => { set({ ...place, door: undefined, kind: undefined, ...patch }); next(from, skipTo); };

  const trail: [Ask, string | undefined][] = [
    ["hold", place.hold === undefined ? undefined : place.hold ? holds[place.hold] : "아이템 없음"],
    ["reaction", place.hold === 0 || place.reaction === undefined ? undefined : place.reaction ? reactions[place.reaction] : "고객 반응 없음"],
    ["age", place.age === undefined ? undefined : ages[place.age]],
    ["region", region ? [region, district].filter(Boolean).join(" ") : undefined],
    ["field", fields.find(f => f.id === place.field)?.label],
    ["more", [place.life === undefined ? "" : lives[place.life], ...people.filter(p => place.who?.includes(p.id)).map(p => p.label),
      ...proofs.filter(p => place.proof?.includes(p.id)).map(p => p.label)].filter(Boolean).join(" · ") || undefined],
  ];
  const path = trail.filter(([key, label]) => label && key !== ask);

  if (!ask) return <Bearing {...{ place, region, guide, set, remember, focus, title }}>
    <div className={styles.trail} role="group" aria-label="내 답">
      {path.map(([key, label]) => <button key={key} type="button" onClick={() => setAsk(key)}>{label}</button>)}
      {order.filter(k => k !== "district" && !trail.find(([key]) => key === k)?.[1]).map(k =>
        <button key={k} type="button" data-empty onClick={() => setAsk(k)}>＋ {titles[k]}</button>)}
      <button type="button" className={styles.reset} onClick={() => { clear(); setAsk("hold"); }}>처음부터</button>
    </div>
  </Bearing>;

  const one = <T,>(list: readonly T[], label: (x: T) => string, on: (x: T, i: number) => boolean, pick: (x: T, i: number) => void, wide = false) =>
    <div className={styles.picks} data-fx="wave" data-wide={wide || undefined}>
      {list.map((x, i) => <button key={label(x)} type="button" aria-pressed={on(x, i)} onClick={() => pick(x, i)}>{label(x)}</button>)}
    </div>;
  const many = (label: string, list: readonly { id: string; label: string }[], value: string[] | undefined, put: (ids: string[]) => void) =>
    <div className={styles.many}>
      <h4>{label}</h4>
      <div className={`${styles.picks} ${fx.sky}`}>
        {list.map(x => <button key={x.id} type="button" aria-pressed={!!value?.includes(x.id)} onClick={() => put(toggle(value, x.id))}>{x.label}</button>)}
        <Constellation />
      </div>
    </div>;
  const at = order.indexOf(ask);
  const ready = !!focus.length && place.age !== undefined;

  return <section className={styles.compass} aria-label="필요한 요소 찾기">
    {path.length ? <div className={styles.trail} role="group" aria-label="내 답">
      {path.map(([key, label]) => <button key={key} type="button" onClick={() => setAsk(key)}>{label}</button>)}
    </div> : <p className={styles.eyebrow}>필요한 요소 찾기</p>}
    <h3 ref={title} tabIndex={-1}>{titles[ask]}</h3>
    {ask === "hold" && one(holds, x => x, (_, i) => place.hold === i, (_, i) => answer({ hold: i }, "hold", i ? "reaction" : "age"))}
    {ask === "reaction" && <>
      <div className={styles.side} role="group" aria-label="고객" data-right={place.biz || undefined}>
        <button type="button" aria-pressed={!place.biz} onClick={() => set({ ...place, biz: false })}>개인 고객</button>
        <button type="button" aria-pressed={!!place.biz} onClick={() => set({ ...place, biz: true })}>기업 · 기관 고객</button>
      </div>
      {one(reactions, x => x, (_, i) => place.reaction === i, (_, i) => answer({ reaction: i }, "reaction"))}
    </>}
    {ask === "age" && one(ages, x => x, (_, i) => place.age === i, (_, i) => answer({ age: i }, "age"), true)}
    {ask === "region" && one(regions, x => x, x => x === region, x => { go(x, ""); setAsk(districtsOf(x).length ? "district" : "field"); })}
    {ask === "district" && one(districts, x => x, x => x === district, x => { go(region, x); setAsk("field"); })}
    {ask === "field" && one(fields, x => x.label, x => place.field === x.id, x => answer({ field: x.id }, "field"), true)}
    {ask === "more" && <>
      <div className={styles.many}><h4>대표 나이</h4>{one(lives, x => x, (_, i) => place.life === i, (_, i) => set({ ...place, door: undefined, kind: undefined, life: place.life === i ? undefined : i }))}</div>
      {many("해당하는 사람", people, place.who, who => set({ ...place, door: undefined, kind: undefined, who }))}
      {many("갖춘 것", proofs.filter(p => place.age || p.id !== "site" && p.id !== "hire"), place.proof, proof => set({ ...place, door: undefined, kind: undefined, proof }))}
    </>}
    <div className={styles.move}>
      {at > 0 && <button type="button" onClick={() => setAsk(order[at - 1])}>이전</button>}
      {ask === "more" ? <button type="button" className={styles.see} onClick={() => { set({ ...place, who: place.who ?? [], proof: place.proof ?? [] }); setAsk(undefined); }}>
        결과 {formatCount(guide?.list.length ?? 0)}건 보기</button> : <>
        <button type="button" onClick={() => next(ask, ask === "district" ? "field" : undefined)}>건너뛰기</button>
        {ready && <button type="button" className={styles.see} onClick={() => setAsk(undefined)}>결과 보기</button>}
      </>}
    </div>
  </section>;
}

/** 결과: 필요한 요소, 함께 살필 질문, 만날 사람. 요소를 누르면 그 사업만 남는다 */
function Bearing({ place, region, guide, set, remember, focus, title, children }: Pick<Props, "region" | "guide" | "set" | "remember"> & {
  place: Place; focus: ReturnType<typeof focusOf>; title: React.RefObject<HTMLHeadingElement | null>; children: ReactNode;
}) {
  const small = place.field === "local" || place.field === "food";
  const later = stepOf(place.age === 2 ? 6 : place.age! > 2 ? 7 : 5)!;
  const backers = focus.includes("expands") && place.age ? (small && later.localInvestors) || later.investors : undefined;
  const crew = <Link key="crew" href="/onair?tab=mentor#crew" onClick={remember}>멘토 상담<Orb small /></Link>;
  return <section className={styles.compass} aria-label="필요한 요소">
    <h3 ref={title} tabIndex={-1}>필요한 요소</h3>
    {!!focus.length && !!guide?.elements.length && <div className={styles.elements} data-fx="wave">
      {guide.elements.map(({ id, count }) => <button key={id} type="button" aria-pressed={place.kind === id}
        onClick={() => set({ ...place, door: undefined, kind: place.kind === id ? undefined : id })}>{elementLabel[id]} <b>{formatCount(count)}</b></button>)}
    </div>}
    {!!focus.length && <p className={styles.ask}><span>함께 살필 질문</span>{focus.map(q => questions[q].label).join(" · ")}</p>}
    {children}
    <div className={styles.ways}>
      {needsPeople(focus) ? <>{crew}<Link href="/universe/pmf" onClick={remember}>PMF 자가 진단<Orb small /></Link></>
        : backers ? <><Link href={backersHref(backers, region)} onClick={remember}>{backers.label}<Orb small /></Link>{crew}</> : crew}
    </div>
  </section>;
}

/** 하나 갖추면 열리는 길. 누르면 그 사업들이 목록에 나온다 */
export function Doors({ place, guide, set }: { place: Place; guide: Guide; set: (place: Place) => void }) {
  if (!guide.doors.length || !focusOf(place).length) return null;
  return <section className={`${styles.compass} ${styles.doors}`} aria-label="갖추면 열리는 사업">
    <h4>갖추면 열리는 사업</h4>
    <div>{guide.doors.slice(0, 6).map(({ id, count }) => <button key={id} type="button" aria-pressed={place.door === id}
      data-before={id === "before" || undefined} onClick={() => set({ ...place, kind: undefined, door: place.door === id ? undefined : id })}>
      {doorLabel[id]} <b>{formatCount(count)}</b></button>)}</div>
    {place.age === 0 && (place.door === "reg" || place.door === "before") && <p>{stepOf(4)!.note}</p>}
  </section>;
}
