import { useMemo, useState, type ReactNode } from "react";
import { initial, regionsOf, topics, type Entry } from "./catalog";
import { stageTags, tagGroups } from "./tags";
import { Constellation } from "@/components/ui/toggles/Constellation";
import fx from "@/components/ui/toggles/toggles.module.css";
import { Field } from "./Tune";
import tune from "./tune.module.css";

type Filters = typeof initial;
type Update = (patch: Partial<Filters>) => void;

export function LocationFields({ entries, filters, update, children }: {
  entries: Entry[]; filters: Filters; update: Update; children?: ReactNode;
}) {
  const regions = [...new Set(entries.flatMap(regionsOf))].sort();
  const districts = [...new Set(entries.filter(p => regionsOf(p).includes(filters.region))
    .map(p => p.district).filter(Boolean))].sort();
  return <>
    <div className={tune.fields}>
      <Field label="지역" value={filters.region} onChange={region => update({ region, district: "" })}>
        <option value="">전체</option>
        {regions.map(region => <option key={region}>{region}</option>)}
      </Field>
      <Field label="시·군·구" value={filters.district} disabled={!districts.length} onChange={district => update({ district })}>
        <option value="">전체</option>
        {districts.map(district => <option key={district}>{district}</option>)}
      </Field>
      {children}
    </div>
    {filters.region && filters.region !== "전국" && <div className={tune.switches}><label>
      <input type="checkbox" className={fx.sunBox} checked={filters.includeWider} onChange={e => update({ includeWider: e.target.checked })} />
      {filters.district ? "광역·전국 사업 포함" : "전국 사업 포함"}
    </label></div>}
  </>;
}

function toggle<T>(values: T[], item: T) {
  return values.includes(item) ? values.filter(value => value !== item) : [...values, item];
}

/** 처음에는 많이 쓰는 것만 보이고, 나머지는 더 보기로 */
const few = 8;

/** 해시태그 네 묶음. within: 그 조건에 맞는 사업들 (누르면 결과가 없는 태그를 숨긴다) */
export function HashTags({ filters, update, within }: { filters: Filters; update: Update; within: (filters: Filters) => Entry[] }) {
  const [more, setMore] = useState<string[]>([]);
  // AI 검색이나 다른 화면에서 단계로 들어왔으면 그 단계도 고른 태그다
  const known = stageTags.includes(filters.stage);
  const chosen = useMemo(() => known && !filters.tags.includes(filters.stage) ? [...filters.tags, filters.stage] : filters.tags, [known, filters.tags, filters.stage]);
  const groups = useMemo(() => tagGroups.map(({ name, tags }) => {
    const counts = new Map<string, number>();
    const rest = within({ ...filters, stage: known ? "" : filters.stage, tags: chosen.filter(tag => !tags.includes(tag)) });
    for (const p of rest) for (const tag of p.tags) counts.set(tag, (counts.get(tag) ?? 0) + 1);
    const usable = tags.filter(tag => counts.has(tag) || chosen.includes(tag));
    const top = new Set([...usable].sort((a, b) => (counts.get(b) ?? 0) - (counts.get(a) ?? 0)).slice(0, few));
    return { name, usable, top: usable.length > few + 1 ? top : new Set(usable) };
  }), [filters, chosen, known, within]);
  const choose = (tag: string) => update({ tags: toggle(chosen, tag), ...(known ? { stage: "" } : {}) });
  const others = [...filters.topics.map(i => ({ name: topics[i].label, drop: { topics: filters.topics.filter(t => t !== i) } })),
    ...filters.stage && !known ? [{ name: filters.stage, drop: { stage: "" } }] : []];

  return <section className={`${tune.tags} ${fx.sky}`} aria-label="해시태그">
    <h3>해시태그</h3>
    {!!others.length && <div className={tune.chips} role="group" aria-label="고른 분야">
      {others.map(({ name, drop }) => <button type="button" key={name} aria-pressed="true" onClick={() => update(drop)}>{name} <span aria-hidden="true">×</span></button>)}
    </div>}
    {groups.map(({ name, usable, top }) => {
      const open = more.includes(name), shown = usable.filter(tag => open || top.has(tag) || chosen.includes(tag));
      return !!usable.length && <div key={name} className={tune.group} role="group" aria-label={name}>
        <h4>{name}</h4>
        <div className={tune.chips}>
          {shown.map(tag => <button type="button" key={tag} aria-pressed={chosen.includes(tag)} onClick={() => choose(tag)}>#{tag}</button>)}
          {(open || shown.length < usable.length) && <button type="button" className={tune.rest} aria-expanded={open} onClick={() => setMore(toggle(more, name))}>{open ? "접기" : "더 보기"}</button>}
        </div>
      </div>;
    })}
    <Constellation />
  </section>;
}
