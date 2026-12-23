import { useImperativeHandle, useRef, useState, type Ref } from "react";
import { filterCatalog, formatCount, initial, relatedTags, stages, topics, type Entry } from "./catalog";
import { Constellation } from "@/components/ui/toggles/Constellation";
import fx from "@/components/ui/toggles/toggles.module.css";
import styles from "./support.module.css";

type Filters = typeof initial;
type Update = (patch: Partial<Filters>) => void;

const needs = [
  "사업을 시작할 자금이 필요해요",
  "아이디어를 제품으로 만들고 싶어요",
  "일할 공간이 필요해요",
  "투자자를 만나고 싶어요",
  "어디서부터 시작할지 모르겠어요",
  "첫 고객을 찾고 싶어요",
  "대출이나 보증이 필요해요",
  "해외시장에 진출하고 싶어요",
];

const questions = ["지금 무엇이 가장 필요하세요?", "관심 있는 주제가 있나요?", "지역과 창업 단계를 알려 주세요"];

export function LocationFields({ entries, filters, update }: {
  entries: Entry[]; filters: Filters; update: Update;
}) {
  const regions = [...new Set(entries.map(p => p.region))].sort();
  const districts = [...new Set(entries.filter(p => p.region === filters.region)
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

/** 상황별 찾기 질문 창. 여는 버튼은 검색창의 조건 창 안에 있다 (ref.open) */
export function Discovery({ entries, filters, apply, ref }: {
  entries: Entry[]; filters: Filters; apply: (next: Filters) => void; ref?: Ref<{ open: () => void }>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [step, setStep] = useState(0);
  const [draft, setDraft] = useState(initial);
  const update: Update = patch => setDraft(previous => ({ ...previous, ...patch }));
  const { results, counts } = filterCatalog(entries, draft, []);
  const choices = relatedTags(results, draft.tags, draft.topics);
  const first = step === 0;
  const last = step === questions.length - 1;
  const count = formatCount(results.length);

  function open() {
    const { region, district, stage, includeWider } = filters;
    setStep(0);
    setDraft({ ...initial, region, district, stage, includeWider });
    dialog.current?.showModal();
  }

  useImperativeHandle(ref, () => ({ open }));

  function next() {
    if (!last) {
      setStep(step + 1);
      return;
    }
    dialog.current?.close();
    apply(draft);
  }

  return <>
    <dialog className={styles.advisor} ref={dialog} aria-labelledby="discovery-title"
      onKeyDown={e => e.stopPropagation()} onClick={e => { if (e.target === dialog.current) dialog.current.close(); }}>
      <div className={styles.guide}>
        <button type="button" className={styles.dismiss} aria-label="닫기" onClick={() => dialog.current?.close()}>×</button>
        <span className={styles.aiLabel}>상황별 찾기　{step + 1} / {questions.length}</span>
        <h2 id="discovery-title" aria-live="polite">{questions[step]}</h2>
        {first && <>
          <p>여러 항목을 선택하면 모든 조건에 맞는 사업을 찾아요.</p>
          <div className={`${styles.needs} ${fx.sky}`}>
            {needs.map((need, i) => {
              const selected = draft.topics.includes(i);
              return <button key={need} aria-pressed={selected}
                disabled={!selected && !counts[i]}
                onClick={() => update({ topics: toggle(draft.topics, i), tags: [] })}>
                {need}
              </button>;
            })}
            <Constellation />
          </div>
        </>}
        {step === 1 && <>
          <p>단어를 선택하면 검색 범위가 좁아져요. 이 단계는 건너뛸 수 있어요.</p>
          <div className={`${styles.quick} ${fx.sky}`}>
            {draft.tags.map(tag => <button key={tag} aria-pressed="true" onClick={() => update({ tags: toggle(draft.tags, tag) })}>
              #{tag} ×
            </button>)}
            {choices.slice(0, 12).map(({ tag, count }) => <button key={tag} aria-pressed="false"
              onClick={() => update({ tags: [...draft.tags, tag] })}>#{tag} {formatCount(count)}</button>)}
            <Constellation />
          </div>
          {!choices.length && <p>현재 조건에서 더 좁힐 수 있는 추천 단어가 없습니다.</p>}
        </>}
        {last && <>
          <p>지역과 창업 단계는 아는 만큼만 선택하세요.</p>
          <div className={styles.guideFields}>
            <LocationFields entries={entries} filters={draft} update={update} />
          </div>
        </>}
        {!first && <p className={styles.summary}>
          {[...draft.topics.map(i => topics[i].label), ...draft.tags.map(t => "#" + t)].join(" · ")}
        </p>}
        {!results.length && <p role="status">조건이 모두 맞는 사업이 없습니다. 지역이나 창업 단계를 변경해 보세요.</p>}
        {(draft.region || draft.stage) && !last && <button className={styles.widen}
          onClick={() => update({ region: "", district: "", stage: "" })}>
          {[draft.region, draft.district, draft.stage].filter(Boolean).join(" · ")} 조건 해제
        </button>}
        <div className={styles.actions}>
          {!first && <button onClick={() => setStep(step - 1)}>이전</button>}
          <button className={styles.submit} disabled={!draft.topics.length || !results.length} onClick={next}>
            {last ? "지원사업 " + count + "건 보기" : "다음"}
          </button>
        </div>
        {!last && <p aria-live="polite">현재 조건에 맞는 사업 {count}건</p>}
      </div>
    </dialog>
  </>;
}
