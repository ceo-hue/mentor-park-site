import { useState, type ReactNode } from "react";
import { formatCount, initial, regionsOf, relatedTags, stages, type Entry } from "./catalog";
import { Constellation } from "@/components/ui/toggles/Constellation";
import fx from "@/components/ui/toggles/toggles.module.css";
import { Field, Turn } from "./Tune";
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
      <Field label="창업 단계" value={filters.stage} onChange={stage => update({ stage })}>
        <option value="">전체</option>
        {stages.map(stage => <option key={stage}>{stage}</option>)}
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

export function Suggestions({ results, filters, update }: {
  results: Entry[]; filters: Filters; update: Update;
}) {
  const [page, setPage] = useState(0);
  const selected = filters.tags;
  const choices = relatedTags(results, selected, filters.topics);
  const size = Math.max(1, 5 - selected.length);
  const start = page * size < choices.length ? page * size : 0;
  if (!choices.length && !selected.length) return null;

  function choose(tag: string) {
    setPage(0);
    update({ tags: toggle(selected, tag) });
  }

  return <>
    <div className={tune.title}>
      <h3>추천 키워드</h3>
      {choices.length > size && <button type="button" className={tune.again} onClick={() => {
        setPage(start + size >= choices.length ? 0 : start / size + 1);
      }}><Turn />다른 추천</button>}
    </div>
    <div className={`${tune.chips} ${fx.sky}`} aria-label="추천 키워드" role="group">
      {selected.map(tag => <button type="button" key={tag} aria-pressed="true" onClick={() => choose(tag)}>
        {tag} <span aria-hidden="true">×</span>
      </button>)}
      {choices.slice(start, start + size).map(({ tag, count }) =>
        <button type="button" key={tag} aria-pressed="false" onClick={() => choose(tag)}>
          {tag} <small>{formatCount(count)}</small>
        </button>)}
      <Constellation />
    </div>
  </>;
}
