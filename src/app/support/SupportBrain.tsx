"use client";

import { PolicyLinks } from "@/components/PolicyLinks";
import { Orb } from "@/components/ui/Orb";
import { useLoginView } from "@/components/member/LoginLink";
import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useSearchSheet } from "./useSearchSheet";
import { useAboveKeyboard } from "./useAboveKeyboard";
import { useSearchLog } from "./useSearchLog";
import KoreaMap from "./KoreaMap";
import { suggestService, worlds } from "./worlds";
import { journeyKey } from "./journey";
import ClaudeSearch from "./ClaudeSearch";
import { HashTags, LocationFields } from "./Discovery";
import { groupOf, topicTags } from "./tags";
import { link, loadGraph, orgKey, runnerLine, type Graph, type Org } from "./relations";
import { Operators } from "./Operators";
import { PlanSheet, PlanMark } from "./PlanSheet";
import { distance, search, understand } from "./find";
import { blank, cellOf, fill, loadFits, loadPlan, savePlan, tally, type Cell, type Fits, type Plan } from "./plan";
import {
  bySchedule, filterCatalog, formatCount, indexCatalog, initial, intentFilters, koreaMinute, statuses,
  historyOf, noticeMonth, regionsOf, topics, yearOf, type Entry, type Program,
} from "./catalog";
import { campusesIn, campusesOf, hostsOf, loadSchools, runnerOf, type Campus, type School } from "./schools";
import { SchoolChips, SchoolDetail, SchoolStrip } from "./SchoolViews";
import glass from "./glass.module.css";
import styles from "./support.module.css";
import Link from "next/link";
import { CollectionLogin } from "@/components/member/MyMenu";
import { useCollections } from "@/app/onair/collections";
import { useAccountMenu } from "./Account";
import { SiteNav } from "./SiteNav";
import { Field, Tune } from "./Tune";
import planStyles from "./plan.module.css";
import tune from "./tune.module.css";
import { SubBrand } from "./SubBrand";
import { backersHref, operatorsOf } from "./backers";
import { regions } from "./investors/finder";
import { AskedTerm, Terms } from "./glossary/Terms";
import { InstitutionName, InstitutionStrip, LocalDesk } from "./institutions/InstitutionCards";

type Journey = {
  notice?: string;
  subject?: string;
  suggestion?: ReturnType<typeof suggestService>;
  filters: typeof initial;
  selected?: number;
  limit: number;
  listY: number;
  pageY: number;
  previousY: number;
};

/** 관심 표시: 투자자 찾기 · 광장과 같은 하트 */
function Heart({ on }: { on: boolean }) {
  return <svg width="19" height="19" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.7"
    fill={on ? "currentColor" : "none"} strokeLinejoin="round" aria-hidden="true">
    <path d="M12 20.5s-7.5-4.6-9.2-9.4C1.7 7.8 3.9 4.5 7.3 4.5c2 0 3.6 1.1 4.7 2.8 1.1-1.7 2.7-2.8 4.7-2.8 3.4 0 5.6 3.3 4.5 6.6-1.7 4.8-9.2 9.4-9.2 9.4Z" />
  </svg>;
}

function schedule(entry: Entry) {
  if (!entry.end) return entry.period;
  const year = entry.end.slice(0, 4);
  const date = [year, entry.end.slice(4, 6), entry.end.slice(6, 8)].join(".");
  return date + (entry.status === "마감" ? "" : "까지");
}

function Status({ entry, history }: { entry: Entry; history?: number }) {
  return <div className={styles.meta}>
    <span data-status={entry.status}>{entry.status}</span>
    <span>{entry.region} {entry.district}</span>
    {!!history && history > 1 && <span>이력 {history}건</span>}
    {(entry.end || entry.status === "접수 예정") && <time>{schedule(entry)}</time>}
  </div>;
}

const investing = topics.findIndex(t => t.label === "투자 유치");

function Detail({ entry, history, open, remember, campuses, others, seek, tag, children }: {
  entry: Entry; history: Entry[]; open: (entry: { id: number }) => void; remember: () => void; children: ReactNode;
  campuses: Campus[]; /** 같은 곳이 운영하는 다른 사업이 있는지 */ others: (org: Org) => boolean; seek: (name: string) => void; tag: (tag: string) => void;
}) {
  const operators = operatorsOf(entry.name);
  const region = regions.includes(entry.region) ? entry.region : "";
  const role = entry.role?.lead ? entry.role : undefined;
  const fields = [
    ["게시일", entry.msit?.posted || ""],
    ["담당 부서", entry.msit?.department || ""],
    [noticeMonth(entry) ? "공고 시기" : "신청 기간", entry.period || "공고문 참고"],
    ["사업 시작일", entry.semas?.businessStart || ""],
    ["지원 대상", entry.target || "공고문 참고"],
    ["지원 내용", entry.benefit.replace(/\s*\| 개요: 신청방법 및 대상.*/, "").replace(" | 개요: ", "\n")],
    ["주관기관", role?.lead?.name ?? entry.host], ["운영사", role ? "" : entry.agency],
    ["운영 기관 위치", entry.seat && (!role || role.runs.length === 1 && orgKey(entry.agency).includes(orgKey(role.runs[0].org.name))) ? [...new Set(entry.seat.slice(0, 2))].join(" ").replace("세종 세종시", "세종") : ""], ["문의", entry.contact],
    ["자료 출처", entry.source],
  ];
  return (
    <article className={styles.detail}>
      <Status entry={entry} />
      <h2>{entry.name}</h2>
      <div className={styles.tags}>{entry.tags.map(name => <button type="button" key={name} onClick={() => tag(name)}>#{name}</button>)}</div>
      <dl>{fields.filter(([label, value]) => value || label === "운영사" && role).map(([label, value]) =>
        <div key={label}><dt>{label}</dt><dd>{label === "지원 대상" || label === "지원 내용" ? <Terms text={value} />
          : label === "운영사" && role ? <Operators role={role} region={entry.region} campuses={campuses} others={others} open={open} seek={seek} />
          : label === "주관기관" || label === "운영사" ? <InstitutionName name={value} region={entry.region} /> : value}</dd></div>)}</dl>
      {children}
      {history.length > 1 && <section className={styles.history}>
        <h3>사업 이력 <b>{history.length}</b>건</h3>
        <ol>{history.map(p => <li key={p.id}><button type="button" disabled={p.id === entry.id} aria-current={p.id === entry.id || undefined} onClick={() => open(p)}>
          <time>{yearOf(p) || "상시"}</time><span><b>{p.name}</b><small>{p.status}{p.period && ` · ${p.period}`}</small></span></button></li>)}</ol>
      </section>}
      {entry.district && <LocalDesk region={entry.region} district={entry.district} />}
      {entry.url && <a className={styles.open} href={entry.url} target="_blank" rel="noopener noreferrer">공고·기관 사이트 열기<Orb /></a>}
      {(operators || entry.links.includes(investing)) && <Link className={styles.investorLink} onClick={remember}
        href={operators ? backersHref(operators, region) : `/support/investors${region ? `?region=${encodeURIComponent(region)}` : ""}`}>
        {operators ? `${operators.label} 찾기` : "이 사업과 함께 볼 투자사 찾기"}<Orb small />
      </Link>}
    </article>
  );
}

function options(values: readonly string[]) {
  return values.map(v => <option value={v} key={v}>{v}</option>);
}

export default function SupportBrain() {
  const [data, setData] = useState<Program[]>([]);
  const [schools, setSchools] = useState<School[]>([]);
  const [fits, setFits] = useState<Fits>();
  const [graph, setGraph] = useState<Graph>();
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [minute, setMinute] = useState("");
  const [filters, setFilters] = useState(initial);
  const [plan, setPlan] = useState<Plan>(blank);
  const [selected, setSelected] = useState<number>();
  const [hover, setHover] = useState<number>();
  const { member, liked, schedule, activity, toggle, busy, ready, loginRequired, setLoginRequired, error: syncError, refresh } = useCollections();
  const { myDialog, dialogs, paused } = useAccountMenu(member, { mine: { liked, schedule, activity }, remember });
  const saved = useMemo(() => liked.filter(id => id.startsWith("support:")).map(id => Number(id.slice(8))), [liked]);
  const [limit, setLimit] = useState(30);
  const panel = useRef<HTMLElement>(null);
  const page = useRef<HTMLElement>(null);
  const head = useRef<HTMLElement>(null);
  const { edge, covered } = useSearchSheet(page, head, .62);
  const bar = useAboveKeyboard();
  const list = useRef<HTMLDivElement>(null);
  const back = useRef<HTMLButtonElement>(null);
  const lastFocus = useRef<HTMLButtonElement | null>(null);
  const offset = useRef(0);
  const resume = useRef<Journey | null>(null);
  useLoginView("brain",{filters,selected,limit},saved=>{
    setFilters({ ...initial, ...saved.filters, tags: (saved.filters?.tags ?? []).filter(tag => groupOf(tag) >= 0), cell: cellOf(String(saved.filters?.cell)) ? saved.filters.cell : "" });
    setSelected(saved.selected);
    setLimit(saved.limit);
  },!!data.length);
  function remember() {
    const journey: Journey = { filters, selected, notice: detail?.name, subject: detail?.name || interest, suggestion, limit, listY: list.current?.scrollTop ?? 0,
      pageY: window.scrollY, previousY: offset.current };
    try {
      sessionStorage.setItem(journeyKey, JSON.stringify(journey));
    } catch { /* Browser storage may be disabled. */ }
  }

  function restoreJourney() {
    try {
      const journey: Journey = JSON.parse(sessionStorage.getItem(journeyKey) || "null");
      const f = journey?.filters;
      if (!f || ![f.query, f.region, f.district, f.stage, f.status].every(s => typeof s === "string")
        || !Array.isArray(f.topics) || !f.topics.every(i => Number.isInteger(i) && topics[i])
        || ![f.tags, f.keywords].every(a => Array.isArray(a) && a.every(s => typeof s === "string"))) return;
      resume.current = journey;
      setFilters({ ...initial, ...f, tags: f.tags.filter(tag => groupOf(tag) >= 0), cell: cellOf(String(f.cell)) ? f.cell : "" });
      setSelected(journey.selected);
      setLimit(journey.limit);
      offset.current = journey.previousY;
    } catch { /* Fall back to a fresh search. */ }
  }

  useEffect(() => {
    const journey = resume.current;
    if (!data.length || !journey) return;
    const frame = requestAnimationFrame(() => {
      if (list.current) list.current.scrollTop = journey.listY;
      window.scrollTo(0, journey.pageY);
      resume.current = null;
    });
    return () => cancelAnimationFrame(frame);
  }, [data]);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/support/programs", { signal: controller.signal })
      .then(response => {
        if (!response.ok) throw Error();
        return response.json();
      })
      .then(async items => {
        if (!Array.isArray(items) || !items.length) throw Error();
        // 지도를 한 번에 그리도록 대학까지 받은 뒤에 연다
        const universities = await loadSchools();
        if (controller.signal.aborted) return;
        setSchools(universities);
        // Links from other pages: ?topic=투자 유치 or ?q=엔젤 open the finder already filtered.
        const params = new URLSearchParams(location.search);
        const topic = topics.findIndex(t => t.label === params.get("topic"));
        const query = params.get("q")?.trim().slice(0, 40);
        const notice = items.find((p: Program) => String(p.id) === params.get("notice"));
        if (notice) {
          resume.current = null;
          setFilters(initial);
          setSelected(notice.id);
          requestAnimationFrame(() => {
            if (matchMedia("(max-width: 900px)").matches) panel.current?.scrollIntoView({block:"start"});
          });
        } else if (topic >= 0 || query) {
          resume.current = null;
          setFilters({ ...initial, tags: topicTags[topic] ?? [], query: query ?? "" });
          setSelected(undefined);
          const url = new URL(location.href);
          url.searchParams.delete("topic");
          url.searchParams.delete("q");
          window.history.replaceState(null, "", url);
        } else {
          restoreJourney();
        }
        setPlan(loadPlan());
        setMinute(koreaMinute());
        setData(items);
      })
      .catch(() => { if (!controller.signal.aborted) setError(true); });
    return () => controller.abort();
  }, [retry]);

  // 자격 정보가 없으면 사업계획서만 숨기고, 검색은 그대로 쓴다
  useEffect(() => { loadFits().then(setFits, () => {}); void loadGraph().then(setGraph); }, [retry]);

  useEffect(() => {
    const updateTime = () => setMinute(koreaMinute());
    const timer = setInterval(updateTime, 30000);
    return () => clearInterval(timer);
  }, []);

  const catalog = useMemo(() => indexCatalog(data), [data]);
  // 주관기관 · 운영사 · 다른 이름 · 해시태그를 잇는다 (지도는 이 정보가 필요 없어 catalog를 그대로 쓴다)
  const linked = useMemo(() => graph || fits ? link(catalog, graph, fits) : catalog, [catalog, graph, fits]);
  const scheduled = useMemo(() => bySchedule(linked, minute), [linked, minute]);
  // 사업계획서의 칸을 고르면 그 칸을 채워 주는 사업만 남는다
  const cell = fits ? cellOf(filters.cell) : undefined;
  const asked = useMemo(() => filters.query.trim() ? understand(filters.query, scheduled, graph) : undefined, [filters.query, scheduled, graph]);
  // 검색창에 적은 지역은 지도에서 고른 지역과 같다
  const named = !!(asked?.region || asked?.district);
  const view = useMemo(() => named && asked ? { ...filters, region: asked.region, district: asked.district } : filters, [filters, named, asked]);
  const filled = useMemo(() => cell && fits ? fill(scheduled, fits, view.cell as Cell, plan, view.region, view.district) : undefined,
    [cell, fits, scheduled, plan, view.cell, view.region, view.district]);
  const pool = filled?.list ?? scheduled;
  const { results, exact, notes: found } = useMemo(() => search(pool, view, saved, fits, asked), [pool, view, saved, fits, asked]);
  const notes = filled?.notes ?? found;
  /** 제목과 조건 창의 버튼에 적는 건수: 딱 맞는 사업이 있으면 비슷한 사업은 세지 않는다 */
  const total = asked && exact ? exact : results.length;
  const cellCounts = useMemo(() => fits && tally(filterCatalog(scheduled, view, saved, true).results, fits, plan), [fits, scheduled, view, saved, plan]);
  // 지도 이름표의 건수: 지역만 빼고 같은 조건
  const everywhere = useMemo(() => search(pool, { ...view, region: "", district: "" }, saved, fits, asked).results, [pool, view, saved, fits, asked]);
  // 지난 공고는 목록에 없어도 이력과 링크로 열린다
  const detail = selected === undefined ? undefined : results.find(p => p.id === selected) ?? scheduled.find(p => p.id === selected);
  const ended = useMemo(() => cell || filters.savedOnly || filters.status ? 0 : search(scheduled, { ...view, status: "마감" }, saved, fits, asked).results.length,
    [cell, scheduled, filters.savedOnly, filters.status, view, saved, fits, asked]);
  /** 해시태그 창: 이 조건이면 남는 사업들 */
  const within = useCallback((next: typeof initial) => search(pool, named ? { ...next, region: view.region, district: view.district } : next, saved, fits, asked).results,
    [pool, named, view.region, view.district, saved, fits, asked]);
  const runsMore = (org: Org) => scheduled.some(p => p.id !== selected && p.status !== "마감" && p.role?.runs.some(r => r.org === org));
  const campuses = useMemo(() => campusesOf(schools, scheduled), [schools, scheduled]);
  const shownCampuses = useMemo(() => campusesIn(campuses, { ...view, query: asked?.plain ?? "" }), [campuses, view, asked]);
  const listed = useMemo(() => new Set(schools.flatMap(s => s.insts ?? [])), [schools]);
  // 지역이나 태그로 좁힌 것과 상관없이, 그 말만으로 몇 건을 찾았는지
  const log = useSearchLog(filters.query, !!data.length && !!graph && !!fits, query => {
    const heard = understand(query, scheduled, graph);
    return search(scheduled, { ...initial, query, region: heard.region, district: heard.district }, [], fits, heard).exact;
  });
  const campus = campuses.find(c => c.id === selected);
  const hosts = detail && hostsOf(detail, campuses), runner = detail && runnerOf(detail, campuses);
  const opened = !!(detail || campus);
  const focused = detail ?? campus ?? results.find(p => p.id === hover);
  const loading = !data.length && !error;
  const interest = [...filters.topics.map(i => topics[i].label), ...filters.tags, ...filters.keywords,
    filters.query].filter(Boolean).join(" · ");
  const suggestion = suggestService(interest) ?? (detail && (
    suggestService(detail.name) ?? suggestService(detail.links.map(i => topics[i].label).join(" "))));
  function update(changes: Partial<typeof initial>) {
    clearNotice();
    // 지역을 새로 고르면 검색창에 적은 지역 이름을 대신한다
    if (named && !("query" in changes) && ("region" in changes || "district" in changes)) {
      changes = { region: view.region, district: view.district, ...changes, query: asked?.rest ?? "" };
    }
    setFilters(prev => ({ ...prev, ...changes }));
    setSelected(undefined);
    setHover(undefined);
    setLimit(30);
    if (list.current) list.current.scrollTop = 0;
  }

  function showSearch(next: typeof initial) {
    update(next);
    if (window.matchMedia("(max-width: 900px)").matches) {
      requestAnimationFrame(() => panel.current?.scrollIntoView({ block: "start" }));
    }
  }

  function save(entry: Entry) {
    if (filters.savedOnly && saved.includes(entry.id)) setSelected(undefined);
    void toggle("support:" + entry.id);
  }

  function open(entry: { id: number }, trigger?: HTMLButtonElement) {
    log.flush();
    // 상세에서 상세로 옮겨 갈 때는 목록에서 보던 자리를 그대로 기억한다
    if (!opened) {
      offset.current = list.current?.scrollTop ?? 0;
      lastFocus.current = trigger ?? null;
    }
    setSelected(entry.id);
    setHover(undefined);
    requestAnimationFrame(() => {
      back.current?.focus({ preventScroll: true });
      if (list.current) list.current.scrollTop = 0;
      if (window.matchMedia("(max-width: 900px)").matches) panel.current?.scrollIntoView({ block: "start" });
    });
  }

  function clearNotice() {
    const url = new URL(location.href);
    if (url.searchParams.has("notice")) {
      url.searchParams.delete("notice");
      window.history.replaceState(null, "", url);
    }
  }

  function close() {
    clearNotice();
    setSelected(undefined);
    requestAnimationFrame(() => {
      if (list.current) list.current.scrollTop = offset.current;
      lastFocus.current?.focus({ preventScroll: true });
    });
  }

  function saveButton(entry: Entry) {
    const on = saved.includes(entry.id);
    return <button className={styles.save} data-fx="star" disabled={!ready || busy} onClick={() => save(entry)} aria-pressed={on}
      aria-label={entry.name + (on ? " 관심 해제" : " 관심사업 저장")}><Heart on={on} /></button>;
  }

  /** 지역 말고 다른 조건으로 좁혔는지 */
  const narrowed = !!(view.stage || view.status || view.savedOnly || view.recommended || view.topics.length || view.tags.length || asked?.rest);
  /** 사업계획서는 지역 말고 다른 조건이 없을 때와 칸을 고른 동안에만 */
  const planning = !!cellCounts && !filters.savedOnly && (!!cell || !interest && !filters.stage && !filters.status);
  // 지역을 고르면 목록을 고른 곳과 전국으로 나눈다: 지도의 "전남 9"를 누르면 "전남 9건"부터 나온다
  const bands = useMemo(() => {
    if (!view.region || view.region === "전국" || cell || asked?.rest || filters.recommended) return undefined;
    const sizes = [0, 0, 0], at = results.map(p => { const d = distance(p, view.region, view.district); sizes[d]++; return d; });
    return { at, sizes, names: [view.district, view.region, "전국"] };
  }, [results, view.region, view.district, cell, asked, filters.recommended]);
  const districtsOf = (region: string) => region ? [...new Set(scheduled.filter(p => p.status !== "마감" && regionsOf(p).includes(region))
    .map(p => p.district).filter(Boolean))].sort() : [];
  const sheet = planning && <>
    <PlanSheet plan={plan} cell={filters.cell} counts={cellCounts} region={view.region} district={view.district} districtsOf={districtsOf} remember={remember}
      set={next => { setPlan(next); savePlan(next); }} open={cell => update({ cell })} go={(region, district) => update({ region, district })} />
    {!cell && !bands && <h3 className={planStyles.all}>{[view.region || "전체", view.district].filter(Boolean).join(" ")} 지원사업 <b>{formatCount(results.length)}</b>건</h3>}
  </>;
  // 고른 시·군·구가 지금 신청받는 사업이 없으면 지난 사업부터 연다
  const resting = !!view.district && !narrowed && !cell && !results.some(p => p.district === view.district);
  const own = useMemo(() => resting ? search(scheduled, { ...view, status: "마감", includeWider: false }, saved, fits, asked).results.length : 0, [resting, scheduled, view, saved, fits, asked]);
  const past = resting ? !!own && <button className={styles.more} onClick={() => update({ status: "마감", includeWider: false })}>{view.district} 지난 사업 {formatCount(own)}건</button> : !!ended && <button className={styles.more} onClick={() => update({ status: "마감" })}>지난 사업 {formatCount(ended)}건</button>;
  const institutions = !cell && <InstitutionStrip region={view.region} district={view.district} query={asked?.plain ?? ""} skip={listed} />;
  const schoolStrip = !cell && <SchoolStrip list={shownCampuses} place={[view.region, view.district].filter(Boolean).join(" ")} open={open} />;
  /** 적은 말을 다르게 읽었을 때만: "용인 목업" → 경기 용인시 · 시제품 · MVP */
  const plain = (text: string) => text.toLowerCase().replace(/[\s·]/g, "");
  const heard = asked?.read.length && plain(asked.read.join("")) !== plain(filters.query) ? asked.read.join(" · ") : "";

  return (
    <main ref={page} className={`${styles.page} ${glass.frame} ${glass.sky}`} onKeyDown={e => { if (e.key === "Escape" && opened && !paused && !loginRequired) close(); }}>
      <header ref={head} className={styles.header}>
        <SubBrand current="support" />
        <h1 className="sr-only">정부지원사업 찾기</h1>
        <SiteNav member={member} remember={remember} myDialog={myDialog} />
      </header>

      <div className={styles.workspace}>
        <section className={styles.explorer} aria-label="전국 지원사업 지도">
          {/* 휴대폰에서 위로 끌어올리는 손잡이 (이름은 머리 로고 자리) */}
          <div ref={edge} className={styles.heading} aria-hidden="true" />
          {!!data.length && <KoreaMap catalog={catalog} schools={schools} campuses={shownCampuses} results={results} everywhere={everywhere} quiet={!cell && !narrowed}
            region={view.region} district={view.district} choose={(region, district) => update({ region, district, ...(filters.status === "마감" ? { status: "", includeWider: true } : {}) })}
            focus={focused} select={open} covered={covered || paused || loginRequired} />}
          {/* 검색이 이 화면의 중심이라 AI 검색처럼 아래에 둔다 (휴대폰은 화면 맨 아래에 고정) */}
          <div ref={bar} className={`${styles.search} ${styles.composer}`} role="search">
            {/* 지역 · 모집 상태 · 해시태그는 검색창 안 조건 버튼에서 */}
            <Tune title="검색 조건" count={[filters.region, filters.stage, filters.status].filter(Boolean).length + filters.topics.length + filters.tags.length}
              done={`결과 ${formatCount(total)}건 보기`}
              reset={() => update({ ...initial, query: filters.query, savedOnly: filters.savedOnly })}>
              {close => <>
              {!!fits && !!data.length && <button type="button" className={tune.ask}
                onClick={() => { close(); showSearch({ ...initial, region: filters.region, district: filters.district }); }}>
                <PlanMark />
                <span><b>사업계획서</b><small>문제 인식 · 실현 가능성 · 성장 전략 · 팀 구성</small></span>
              </button>}
              <LocationFields entries={scheduled} filters={view} update={update}>
                <Field label="모집 상태" value={filters.status} onChange={status => update({ status })}>
                  <option value="">전체</option>{options(statuses)}
                </Field>
              </LocationFields>
              <HashTags filters={filters} update={update} within={within} />
              </>}
            </Tune>
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
              <circle cx="10.5" cy="10.5" r="7.5" /><path d="m16 16 5 5" />
            </svg>
            <input type="search" enterKeyHint="search" value={filters.query} aria-label="사업명, 지역, 기관, 지원 내용 검색"
              onChange={e => {
                log.type(e.target.value);
                const query = e.target.value, next = understand(query, scheduled, graph), place = !!(next.region || next.district);
                // 칸을 고른 채 다른 것을 찾으면 전체에서 찾는다. 지역만 적으면 그 칸을 그 지역으로 좁힌다
                update({ query, keywords: [], recommended: false, ...(place ? { region: "", district: "" } : {}), ...(next.rest ? { cell: "" } : {}) });
              }}
              onKeyDown={e => { if (e.key === "Enter" && !e.nativeEvent.isComposing) log.flush(); }}
              placeholder="사업명, 기관, 지역 검색" />
            {!!data.length && <ClaudeSearch
              apply={intent => showSearch(intentFilters(intent, catalog))}
              choose={topic => showSearch({ ...initial, region: filters.region, district: filters.district,
                includeWider: filters.includeWider, stage: filters.stage, tags: topicTags[topic] })} />}
          </div>
        </section>

        <section ref={panel} className={`${styles.panel} ${glass.pane} ${glass.read}`} aria-label="검색 결과">
          <div className={styles.panelTop}>
            {opened ? <>
              <button ref={back} className={styles.back} onClick={close}>← 목록으로</button>
              {detail && saveButton(detail)}
            </> : <>
              {!planning && !!cellCounts && <button className={styles.home} aria-label="창업 내비게이션으로" title="창업 내비게이션"
                onClick={() => update({ ...initial, region: view.region, district: view.district, query: "" })}>←</button>}
              <h2 aria-live="polite">{planning && !cell ? "창업 내비게이션" : <>{filters.savedOnly ? "관심사업" : cell?.label ?? (filters.topics.length && !asked?.rest ? filters.topics.map(i => topics[i].label).join(" · ") : "검색 결과")} <strong>{formatCount(total)}</strong>건</>}</h2>
              <button className={styles.saved} data-fx="wave" aria-pressed={filters.savedOnly} disabled={!ready} onClick={() => member ? update({ savedOnly: !filters.savedOnly }) : setLoginRequired(true)}
                aria-label={`관심사업 ${saved.length}개만 보기`} title="관심사업">
                <Heart on={filters.savedOnly} /><b>{saved.length}</b>
              </button>
            </>}
          </div>
          {!opened && filters.recommended && <div className={styles.applied}>
            <div><b>✦ Claude 검색 조건</b><button onClick={() => update(initial)}>전체 보기</button></div>
            <p>{[filters.region, filters.district, filters.stage, filters.status,
              ...filters.topics.map(i => topics[i].label), ...filters.tags.map(tag => "#" + tag), ...filters.keywords].filter(Boolean).join(" · ")}</p>
            {!!results.length && !!filters.keywords.length && !exact &&
              <p>일치하는 검색어 없음 · 같은 분야 사업</p>}
          </div>}
          {!opened && !!heard && <p className={planStyles.heard}>{heard}</p>}
          {!opened && !filters.recommended && !!filters.tags.length && <div className={`${styles.tags} ${styles.chosen}`} role="group" aria-label="고른 해시태그">
            {filters.tags.map(name => <button type="button" key={name} aria-label={`#${name} 빼기`} onClick={() => update({ tags: filters.tags.filter(tag => tag !== name) })}>#{name} <span aria-hidden="true">×</span></button>)}
          </div>}
          <div className={styles.list} ref={list}>
            {campus ? <SchoolDetail campus={campus} entries={scheduled} open={open} /> : detail ? <>
              <div className={styles.shortcuts}>
                <Link href="/?tab=support">← 광장 지원사업</Link>
                <Link href="/?tab=mentor#crew">사업계획서 상담<Orb small /></Link>
              </div>
              <Detail key={detail.id} entry={detail} history={historyOf(detail, scheduled)} open={open} remember={remember} campuses={campuses} others={runsMore}
                seek={query => showSearch({ ...initial, query })} tag={name => showSearch({ ...initial, tags: [name] })}>
                {detail.role?.runs.length ? null : hosts ? <SchoolChips title={`${hosts.year}년 운영 대학`} list={hosts.list} open={open} /> : runner && <SchoolChips title="운영 대학" list={[runner]} open={open} />}
              </Detail>
              <Link className={styles.nextStep} href={suggestion ? worlds[suggestion.id].href : "/"} onClick={remember}>
                <b>{suggestion ? worlds[suggestion.id].name + " 추천" : "온에어플래닛 서비스"}<Orb small /></b>
                <span>{suggestion?.reason ?? "프로그램 · 커뮤니티 · 멘토"}</span>
              </Link>
            </> : loading ? <p role="status">지원사업 불러오는 중…</p> : error ?
              <div role="alert">자료를 불러오지 못했습니다.<button onClick={() => { setError(false); setRetry(n => n + 1); }}>다시 시도</button></div>
              : !results.length ? <>
                {sheet}
                <AskedTerm query={filters.query} />
                {schoolStrip}
                {institutions}
                <div>{filters.savedOnly && !saved.length ? "관심사업이 없습니다." : "선택한 조건에 맞는 사업이 없습니다."}
                  <button onClick={() => update(initial)}>전체 사업 보기</button>
                  {past}</div></>
                : <>
                  {sheet}
                  <AskedTerm query={filters.query} />
                  {schoolStrip}
                  {institutions}
                  {resting && past}
                  {results.slice(0, limit).map((entry, i) => <Fragment key={entry.id}>
                    {!!bands && bands.at[i] !== bands.at[i - 1] && <h3 className={planStyles.all}>{bands.names[bands.at[i]]} <b>{formatCount(bands.sizes[bands.at[i]])}</b>건</h3>}
                    {!!asked && i === exact && <h3 className={planStyles.all}>비슷한 사업 <b>{formatCount(results.length - exact)}</b>건</h3>}
                    <article className={styles.row} onMouseEnter={() => setHover(entry.id)} onMouseLeave={() => setHover(undefined)}>
                      <button className={styles.item} onClick={e => open(entry, e.currentTarget)}
                        onFocus={() => setHover(entry.id)} onBlur={() => setHover(undefined)}>
                        <Status entry={entry} history={historyOf(entry, scheduled).length} />
                        <strong>{entry.name}</strong>
                        {notes?.get(entry.id)?.get ? <>
                            <span className={styles.caption}>{notes.get(entry.id)!.get}</span>
                            {!!notes.get(entry.id)!.check.length && <span className={planStyles.check}>확인할 조건 · {notes.get(entry.id)!.check.join(" · ")}</span>}
                          </> :
                          <span className={styles.caption}>{entry.links.slice(0, 2).map(i => topics[i].label).join(" · ") || entry.form || entry.host}</span>}
                        {!!(found?.get(entry.id)?.via || runnerLine(entry)) && <span className={planStyles.runner}>{found?.get(entry.id)?.via || runnerLine(entry)}</span>}
                      </button>
                      {saveButton(entry)}
                    </article></Fragment>)}
                  {limit < results.length && <button className={styles.more} onClick={() => setLimit(n => n + 30)}>더 보기 ↓</button>}
                  {!resting && past}
                </>}
          </div>
          <footer>{syncError ? <button onClick={refresh}>{syncError} 다시 시도</button> :
            (data.some(p => p.source.startsWith("K-Startup (자동 수집")) ? "K-Startup 공고 포함" : "2026. 12. 23. 수집 자료 기준") +
            " · 신청 전 공고 확인 · 지도 통계청"}<PolicyLinks/></footer>
        </section>
      </div>
      {loginRequired && <CollectionLogin onClose={() => setLoginRequired(false)} remember={remember} />}
      {dialogs}
    </main>
  );
}
