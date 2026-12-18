"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Network from "./Network";
import Universe from "./Universe";
import type { createScene } from "./scene";
import { suggestService, worlds } from "./worlds";
import { journeyKey } from "./journey";
import ClaudeSearch from "./ClaudeSearch";
import { Discovery, LocationFields, Suggestions } from "./Discovery";
import {
  bySchedule, filterCatalog, formatCount, indexCatalog, initial, intentFilters, koreaMinute, statuses,
  topics, type Entry, type Program,
} from "./catalog";
import styles from "./support.module.css";
import BackToSpace from "@/app/universe/BackToSpace";
import Link from "next/link";
import SupportTabs from "./SupportTabs";
import { useCollections } from "@/app/onair/collections";
import { loginHref } from "@/components/member/useMember";
import { SiteNav } from "./SiteNav";
import { Tune } from "./Tune";
import tune from "./tune.module.css";
import { SubBrand } from "./SubBrand";
import { FlipSwitch } from "./FlipSwitch";
import { regions } from "./investors/finder";

type Journey = {
  notice?: string;
  filters: typeof initial;
  selected?: number;
  limit: number;
  listY: number;
  pageY: number;
  previousY: number;
};

function Bookmark({ on }: { on: boolean }) {
  return <svg width="19" height="19" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.7"
    fill={on ? "currentColor" : "none"} strokeLinejoin="round" aria-hidden="true">
    <path d="M6 3.5h12a1 1 0 0 1 1 1V21l-7-4.5L5 21V4.5a1 1 0 0 1 1-1Z" />
  </svg>;
}

function schedule(entry: Entry) {
  if (!entry.end) return entry.period;
  const year = entry.end.slice(0, 4);
  const date = [year, entry.end.slice(4, 6), entry.end.slice(6, 8)].join(".");
  return date + (entry.status === "마감" ? "" : "까지");
}

function Status({ entry }: { entry: Entry }) {
  return <div className={styles.meta}>
    <span data-status={entry.status}>{entry.status}</span>
    <span>{entry.region} {entry.district}</span>
    {entry.end && <time>{schedule(entry)}</time>}
  </div>;
}

const investing = topics.findIndex(t => t.label === "투자 유치");

function Detail({ entry }: { entry: Entry }) {
  const fields = [
    ["신청 기간", entry.period || "공고에서 확인해 주세요."],
    ["지원 대상", entry.target || "공고에서 확인해 주세요."],
    ["지원 내용", entry.benefit.replace(/\s*\| 개요: 신청방법 및 대상.*/, "").replace(" | 개요: ", "\n")],
    ["주관 기관", entry.host], ["수행 기관", entry.agency], ["문의", entry.contact],
    ["자료 출처", entry.source],
  ];
  return (
    <article className={styles.detail}>
      <Status entry={entry} />
      <h2>{entry.name}</h2>
      <div className={styles.tags}>{entry.links.map(i => <span key={i}>{topics[i].label}</span>)}</div>
      <dl>{fields.filter(([, value]) => value).map(([label, value]) =>
        <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
      {entry.url && <a href={entry.url} target="_blank" rel="noopener noreferrer">공고·기관 사이트 열기 ↗</a>}
      {entry.links.includes(investing) && <Link className={styles.investorLink}
        href={`/support/investors${regions.includes(entry.region) ? `?region=${encodeURIComponent(entry.region)}` : ""}`}>
        이 사업과 함께 볼 투자사 찾기 →
      </Link>}
    </article>
  );
}

function options(values: readonly string[]) {
  return values.map(v => <option value={v} key={v}>{v}</option>);
}

export default function SupportBrain({ opening = false }: { opening?: boolean }) {
  // 창업자 공간으로 바로 들어올 때: 우주 지도가 열릴 때까지 브레인 화면을 우주 배경으로 가린다
  const [curtain, setCurtain] = useState(opening);
  useEffect(() => {
    if (!curtain) return;
    const stop = setTimeout(() => setCurtain(false), 8000); // 못 열리면 막을 걷는다
    return () => clearTimeout(stop);
  }, [curtain]);
  const [data, setData] = useState<Program[]>([]);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [minute, setMinute] = useState("");
  const [filters, setFilters] = useState(initial);
  const [selected, setSelected] = useState<number>();
  const [hover, setHover] = useState<number>();
  const { liked, member, toggle, busy, ready, error: syncError, refresh } = useCollections();
  const saved = useMemo(() => liked.filter(id => id.startsWith("support:")).map(id => Number(id.slice(8))), [liked]);
  const [askLogin, setAskLogin] = useState(false);
  const [limit, setLimit] = useState(30);
  const panel = useRef<HTMLElement>(null);
  const page = useRef<HTMLElement>(null);
  const head = useRef<HTMLElement>(null);
  /** phones: how far the results card has been pulled up over the fixed brain (0 resting, 1 at the top) */
  const [rise, setRise] = useState(0);
  const list = useRef<HTMLDivElement>(null);
  const back = useRef<HTMLButtonElement>(null);
  const discovery = useRef<{ open: () => void }>(null);
  const lastFocus = useRef<HTMLButtonElement | null>(null);
  const offset = useRef(0);
  const scene = useRef<ReturnType<typeof createScene>>(null);
  const [universe, setUniverse] = useState<ReturnType<typeof createScene> | null>(null);
  const dismiss = useCallback(() => setUniverse(null), []);
  useEffect(() => {
    if (!data.length || new URLSearchParams(location.search).get("view") !== "universe") return;
    const frame = requestAnimationFrame(() => {
      if (scene.current) {
        const url = new URL(location.href);
        url.searchParams.delete("view");
        window.history.replaceState(null, "", url);
        setUniverse(scene.current);
      }
      setCurtain(false);
    });
    return () => cancelAnimationFrame(frame);
  }, [data]);
  const resume = useRef<Journey | null>(null);
  function remember() {
    const journey: Journey = { filters, selected, notice: detail?.name, limit, listY: list.current?.scrollTop ?? 0,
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
      setFilters(f);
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
      .then(items => {
        if (!Array.isArray(items) || !items.length) throw Error();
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
          setFilters({ ...initial, topics: topic >= 0 ? [topic] : [], query: query ?? "" });
          setSelected(undefined);
          const url = new URL(location.href);
          url.searchParams.delete("topic");
          url.searchParams.delete("q");
          window.history.replaceState(null, "", url);
        } else {
          restoreJourney();
        }
        setMinute(koreaMinute());
        setData(items);
      })
      .catch(() => { if (!controller.signal.aborted) setError(true); });
    return () => controller.abort();
  }, [retry]);

  useEffect(() => {
    const updateTime = () => setMinute(koreaMinute());
    const timer = setInterval(updateTime, 30000);
    return () => clearInterval(timer);
  }, []);

  const catalog = useMemo(() => indexCatalog(data), [data]);
  const scheduled = useMemo(() => bySchedule(catalog, minute), [catalog, minute]);
  const { counts, results, matches } = useMemo(() => filterCatalog(scheduled, filters, saved), [scheduled, filters, saved]);
  const detail = results.find(p => p.id === selected);
  const focused = detail ?? results.find(p => p.id === hover);
  const loading = !data.length && !error;
  const interest = [...filters.topics.map(i => topics[i].label), ...filters.tags, ...filters.keywords,
    filters.query].filter(Boolean).join(" · ");
  const suggestion = suggestService(interest) ?? (detail && (
    suggestService(detail.name) ?? suggestService(detail.links.map(i => topics[i].label).join(" "))));
  function explore() {
    setHover(undefined);
    if (scene.current) setUniverse(scene.current);
  }

  function update(changes: Partial<typeof initial>) {
    clearNotice();
    setFilters(prev => ({ ...prev, ...changes }));
    setSelected(undefined);
    setHover(undefined);
    setLimit(30);
    if (list.current) list.current.scrollTop = 0;
  }

  function toggleTopic(i: number) {
    const current = filters.topics;
    update({ topics: current.includes(i) ? current.filter(t => t !== i) : [...current, i],
      keywords: [], recommended: false });
  }

  function showSearch(next: typeof initial) {
    update(next);
    if (window.matchMedia("(max-width: 900px)").matches) {
      requestAnimationFrame(() => panel.current?.scrollIntoView({ block: "start" }));
    }
  }

  function save(entry: Entry) {
    if (member === null) { setAskLogin(true); return; }
    if (!member) return;
    if (filters.savedOnly && saved.includes(entry.id)) setSelected(undefined);
    void toggle("support:" + entry.id);
  }

  function open(entry: Entry, trigger?: HTMLButtonElement) {
    offset.current = list.current?.scrollTop ?? 0;
    lastFocus.current = trigger ?? null;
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
    return <button className={styles.save} disabled={!ready || busy} onClick={() => save(entry)} aria-pressed={on}
      aria-label={entry.name + (on ? " 관심 해제" : " 관심사업 저장")}><Bookmark on={on} /></button>;
  }

  const conditions = <LocationFields entries={scheduled} filters={filters} update={update} />;

  // Phones: the brain stays fixed under the header and the search card scrolls up over it.
  useEffect(() => {
    const root = page.current!, top = head.current!;
    let frame = 0;
    const measure = () => {
      frame = 0;
      const height = top.getBoundingClientRect().height;
      root.style.setProperty("--head", height + "px");
      const rest = innerHeight * .62 - height;
      const value = matchMedia("(max-width: 900px)").matches ? Math.min(1, Math.max(0, scrollY / Math.max(1, rest))) : 0;
      root.style.setProperty("--rise", String(value));
      setRise(value);
    };
    const soon = () => { if (!frame) frame = requestAnimationFrame(measure); };
    const observer = new ResizeObserver(soon);
    observer.observe(top);
    observer.observe(document.documentElement);
    addEventListener("scroll", soon, { passive: true });
    measure();
    return () => { observer.disconnect(); removeEventListener("scroll", soon); cancelAnimationFrame(frame); };
  }, []);

  /** 관심사업만 보기 (책갈피). 넓은 화면은 머리, 휴대폰은 결과 건수 줄 오른쪽 끝 */
  function savedToggle(place: string) {
    return <button className={`${styles.saved} ${place}`} aria-pressed={filters.savedOnly} onClick={() => update({ savedOnly: !filters.savedOnly })}
      aria-label={`관심사업 ${saved.length}개만 보기`} title="관심사업">
      <Bookmark on={filters.savedOnly} /><span className={styles.savedText}>관심사업</span> <b>{saved.length}</b>
    </button>;
  }

  return (
    <main ref={page} className={styles.page} onKeyDown={e => { if (e.key === "Escape" && detail && !universe) close(); }}>
      <header ref={head} className={styles.header}>
        <SubBrand name="SUPPORT BRAIN" />
        <h1 className="sr-only">정부지원사업 찾기</h1>
        {savedToggle(styles.savedHead)}
        <SiteNav member={member} remember={remember} compact className={styles.nav} space={data.length ? explore : undefined} />
      </header>

      <div className={styles.workspace}>
        <section className={styles.explorer} aria-label="지원사업 연결망">
          {/* 휴대폰에서 위로 끌어올리는 손잡이 (이름은 머리 로고 자리, 상황별 찾기는 검색 조건 창 안) */}
          <div className={styles.heading} aria-hidden="true" />
          {!!data.length && <Discovery ref={discovery} entries={scheduled} filters={filters} apply={showSearch} />}
          {!!data.length && <Network catalog={catalog} results={results} counts={counts} active={filters.topics}
            focus={focused} toggle={toggleTopic} select={open} conditions={conditions} scene={scene} explore={explore} />}
          {/* 검색이 이 화면의 중심이라 AI 검색처럼 아래에 둔다 (휴대폰은 화면 맨 아래에 고정) */}
          <div className={`${styles.search} ${styles.composer}`} role="search">
            {/* 지역 · 단계 · 모집 상태 · 추천 키워드는 검색창 안 조건 버튼에서 */}
            <Tune title="검색 조건" count={[filters.region, filters.stage, filters.status].filter(Boolean).length + filters.tags.length}
              done={`결과 ${formatCount(results.length)}건 보기`}
              reset={() => update({ ...initial, query: filters.query, topics: filters.topics, savedOnly: filters.savedOnly })}>
              {close => <>
              {!!data.length && <button type="button" className={tune.ask} aria-haspopup="dialog"
                onClick={() => { close(); discovery.current?.open(); }}>
                <span><b>상황별 찾기</b><small>몇 가지 질문에 답하면 맞는 사업을 골라 드려요</small></span>
                <i aria-hidden="true">→</i>
              </button>}
              <h3>지역 · 창업 단계 · 모집 상태</h3>
              <div className={styles.controls}>
                {conditions}
                <select aria-label="모집 상태" value={filters.status} onChange={e => update({ status: e.target.value })}>
                  <option value="">모집 상태</option>{options(statuses)}
                </select>
              </div>
              <h3>추천 키워드</h3>
              <Suggestions results={results} filters={filters} update={update} />
              </>}
            </Tune>
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
              <circle cx="10.5" cy="10.5" r="7.5" /><path d="m16 16 5 5" />
            </svg>
            <input type="search" value={filters.query} aria-label="사업명, 지역, 기관, 지원 내용 검색"
              onChange={e => update({ query: e.target.value, keywords: [], recommended: false })}
              placeholder="사업명, 지역, 지원 내용 검색" />
            {!!data.length && <ClaudeSearch
              apply={intent => showSearch(intentFilters(intent, catalog))}
              choose={topic => showSearch({ ...initial, region: filters.region, district: filters.district,
                includeWider: filters.includeWider, stage: filters.stage, topics: [topic] })} />}
            <FlipSwitch current="programs" />
          </div>
        </section>

        <section ref={panel} className={styles.panel} aria-label="검색 결과">
          <div className={styles.panelTop}>
            {detail ? <>
              <button ref={back} className={styles.back} onClick={close}>← 목록으로</button>
              {saveButton(detail)}
            </> : <>
              <h2 aria-live="polite">{filters.savedOnly ? "관심사업" : "검색 결과"} <strong>{formatCount(results.length)}</strong>건</h2>
              <SupportTabs current="programs" small />
              {/* 휴대폰: 관심사업 책갈피는 목록의 책갈피와 같은 줄 끝 */}
              {savedToggle(styles.savedTop)}
            </>}
          </div>
          {!detail && filters.recommended && <div className={styles.applied}>
            <div><b>✦ Claude 검색 조건</b><button onClick={() => update(initial)}>전체 보기</button></div>
            <p>{[filters.region, filters.district, filters.stage, filters.status,
              ...filters.topics.map(i => topics[i].label), ...filters.keywords].filter(Boolean).join(" · ")}</p>
            {!!results.length && !!filters.keywords.length && !matches.get(results[0].id)?.length &&
              <p>일치하는 검색어가 없어 같은 분야의 사업을 보여드립니다.</p>}
          </div>}
          <div className={styles.list} ref={list}>
            {detail ? <>
              <div className="flex flex-wrap gap-x-4 gap-y-2 py-3 text-sm font-bold">
                <Link href="/onair?tab=support">← 광장 지원사업</Link>
                <Link href="/onair?tab=mentor#crew">사업계획서 상담 →</Link>
              </div>
              <Detail entry={detail} />
              <button className={styles.nextStep} onClick={explore} aria-haspopup="dialog">
                <b>{suggestion ? worlds[suggestion.id].name + " 추천" : "온에어플래닛 서비스"} ↗</b>
                <span>{suggestion?.reason ?? "멘토링, PMF 매거진, 행사·교육과 프로젝트를 살펴보세요."}</span>
              </button>
            </> : loading ? <p role="status">지원사업을 불러오고 있어요.</p> : error ?
              <div role="alert">자료를 불러오지 못했습니다.<button onClick={() => { setError(false); setRetry(n => n + 1); }}>다시 시도</button></div>
              : !results.length ?
                <div>{filters.savedOnly && !saved.length ? "관심사업이 없습니다. 목록에서 책갈피를 눌러 저장하세요." : "선택한 조건에 맞는 사업이 없습니다."}
                  <button onClick={() => update(initial)}>전체 사업 보기</button></div>
                : <>
                  {results.slice(0, limit).map(entry =>
                    <article key={entry.id} className={styles.row} onMouseEnter={() => setHover(entry.id)} onMouseLeave={() => setHover(undefined)}>
                      <button className={styles.item} onClick={e => open(entry, e.currentTarget)}
                        onFocus={() => setHover(entry.id)} onBlur={() => setHover(undefined)}>
                        <Status entry={entry} />
                        <strong>{entry.name}</strong>
                        {matches.get(entry.id)?.length ?
                          <span className={styles.reason}>일치하는 검색어 · {matches.get(entry.id)?.join(" · ")}</span> :
                          <span className={styles.caption}>{entry.links.slice(0, 2).map(i => topics[i].label).join(" · ") || entry.form || entry.host}</span>}
                      </button>
                      {saveButton(entry)}
                    </article>)}
                  {limit < results.length && <button className={styles.more} onClick={() => setLimit(n => n + 30)}>더 보기 ↓</button>}
                </>}
          </div>
          {askLogin && <div role="status" className={styles.memberAsk}>
            <span>관심사업 저장은 기업 회원 서비스예요. 로그인하면 마음에 드는 사업을 모아 둘 수 있어요.</span>
            <span><Link href={loginHref}>로그인</Link>
              <button type="button" aria-label="안내 닫기" onClick={() => setAskLogin(false)}>×</button></span>
          </div>}
          <footer>{syncError ? <button onClick={refresh}>{syncError} 다시 시도</button> : "2026. 12. 14. 수집 자료 기준 · 신청 전 공고를 확인하세요."}</footer>
        </section>
      </div>
      {curtain && !error && <div className={styles.curtain} role="status" aria-label="온에어 스페이스를 여는 중" />}
      {universe && <Universe brain={universe} suggestion={suggestion}
        subject={detail?.name || interest} dismiss={dismiss} remember={remember} />}
      <BackToSpace show={rise > .6} className={styles.backTo} label="브레인 보기" />
    </main>
  );
}
