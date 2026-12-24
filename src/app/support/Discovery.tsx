import { useState } from "react";
import { formatCount, initial, regionsOf, relatedTags, stages, type Entry } from "./catalog";
import { Constellation } from "@/components/ui/toggles/Constellation";
import fx from "@/components/ui/toggles/toggles.module.css";
import styles from "./support.module.css";

type Filters = typeof initial;
type Update = (patch: Partial<Filters>) => void;

export function LocationFields({ entries, filters, update }: {
  entries: Entry[]; filters: Filters; update: Update;
}) {
  const regions = [...new Set(entries.flatMap(regionsOf))].sort();
  const districts = [...new Set(entries.filter(p => regionsOf(p).includes(filters.region))
    .map(p => p.district).filter(Boolean))].sort();
  return <>
    <select aria-label="지역" value={filters.region} onChange={e => update({ region: e.target.value, district: "" })}>
      <option value="">전체 지역</option>
      {regions.map(region => <option key={region}>{region}</option>)}
    </select>
    {!!districts.length && <select aria-label="시군구" value={filters.district} onChange={e => update({ district: e.target.value })}>
      <option value="">시·군·구</option>
      {districts.map(district => <option key={district}>{district}</option>)}
    </select>}
    <select aria-label="창업 단계" value={filters.stage} onChange={e => update({ stage: e.target.value })}>
      <option value="">창업 단계</option>
      {stages.map(stage => <option key={stage}>{stage}</option>)}
    </select>
    {filters.region && filters.region !== "전국" && <label>
      <input type="checkbox" className={fx.sunBox} checked={filters.includeWider} onChange={e => update({ includeWider: e.target.checked })} />
      {filters.district ? "광역·전국 사업 포함" : "전국 사업 포함"}
    </label>}
  </>;
}

function toggle<T>(values: T[], item: T) {
  return values.includes(item) ? values.filter(value => value !== item) : [...values, item];
}

export function Suggestions({ results, filters, update }: {
  results: Entry[]; filters: Filters; update: Update;
}) {
  const [page, setPage] = useState(0);
  const selected = filters.tags;
  const choices = relatedTags(results, selected, filters.topics);
  const size = Math.max(1, 5 - selected.length);
  const start = page * size < choices.length ? page * size : 0;
  // keep the row (and so the brain's size) even when there is nothing to suggest
  if (!choices.length && !selected.length) return <div className={styles.suggestions} aria-hidden="true" />;

  function choose(tag: string) {
    setPage(0);
    update({ tags: toggle(selected, tag) });
  }

  return <div className={styles.suggestions} aria-label="추천 해시태그" role="group">
    <div className={`${styles.tagStrip} ${fx.sky}`}>
      {selected.map(tag => <button key={tag} aria-pressed="true" onClick={() => choose(tag)}>
        #{tag} <span aria-hidden="true">×</span>
      </button>)}
      {choices.slice(start, start + size).map(({ tag, count }) =>
        <button key={tag} aria-pressed="false" onClick={() => choose(tag)}>
          #{tag} <small>{formatCount(count)}</small>
        </button>)}
      <Constellation />
    </div>
    {choices.length > size && <button className={styles.rotate} onClick={() => {
      setPage(start + size >= choices.length ? 0 : start / size + 1);
    }}><span aria-hidden="true">↻</span> 다른 추천</button>}
  </div>;
}
