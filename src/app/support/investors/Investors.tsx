"use client";

import { PolicyLinks } from "@/components/PolicyLinks";
import { Orb } from "@/components/ui/Orb";
import { useLoginView } from "@/components/member/LoginLink";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchSheet } from "../useSearchSheet";
import { useAboveKeyboard } from "../useAboveKeyboard";
import Helix from "./Helix";
import { FirmPrograms, useFirmPrograms } from "./FirmPrograms";
import { opportunities, stageOf } from "./profile";
import { CollectionLogin } from "@/components/member/MyMenu";
import { useCollections } from "@/app/onair/collections";
import { useAccountMenu } from "../Account";
import { SiteNav } from "../SiteNav";
import { Tune } from "../Tune";
import { SubBrand } from "../SubBrand";
import { AskedTerm, Terms } from "../glossary/Terms";
import { Saturn } from "@/components/ui/toggles/Marks";
import { Satellite } from "@/components/ui/toggles/Satellite";
import fx from "@/components/ui/toggles/toggles.module.css";
import glass from "../glass.module.css";
import styles from "./investors.module.css";
import { firmKey, fields, flags, fromParams, initial, kindLabel, kinds, matches, money, order, regions, searchText, sinceOf, sorts,
  type Data, type Extras, type Filters, type Firm, type Kind, type Tool } from "./finder";

function Badges({ list, lips }: { list: Kind[]; lips?: boolean }) {
  return <span className={styles.badges}>{list.map(k => <span key={k} data-kind={k}>{kindLabel[k]}</span>)}
    {lips && <span data-kind="lips">LIPS 운영사</span>}</span>;
}

function summary(f: Firm) {
  if (f.fields?.includes("전분야")) return "전분야 투자";
  return f.fields?.slice(0, 3).join(" · ") || f.focus || "";
}

/** 창업자 도구함: 투자사가 직접 운영하는 무료 서비스와 글로벌 VC 공개 툴 (가로로 넘김) */
function Toolbox({ tools, firms, onFirm }: { tools: Tool[]; firms: Firm[]; onFirm: (f: Firm, el: HTMLButtonElement) => void }) {
  const byName = new Map(firms.map(f => [firmKey(f.name), f]));
  const host = (url = "") => { try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return ""; } };
  // 운영 투자사: 이름이 같거나, 그 투자사의 자체 서비스와 주소가 같은 곳 (DSC인베스트먼트 → 디에스씨인베스트먼트)
  const owner = (t: Tool) => byName.get(firmKey(t.org.replace(/\(.*\)$/, "")))
    ?? firms.find(f => f.ir?.service && (f.ir.service.name === t.name || host(f.ir.service.url) === host(t.url)));
  return <section className={styles.toolbox} aria-label="창업자 도구함">
    <h3>창업자 도구함 <span>투자사가 여는 무료 서비스 · 글로벌 VC 툴</span></h3>
    <ul>{tools.map(t => {
      const firm = owner(t);
      return <li key={t.name} data-group={t.group}>
        <a href={t.url} target="_blank" rel="noopener noreferrer">
          <small>{t.group === "global" ? "GLOBAL" : "국내 투자사"}{t.free ? " · 무료" : ""}</small>
          <b>{t.name}</b>
          <span>{t.desc}</span>
        </a>
        {firm
          ? <button type="button" onClick={e => onFirm(firm, e.currentTarget)}>{t.org.replace(/\(.*\)$/, "")} 보기 →</button>
          : <em>{t.org}</em>}
      </li>;
    })}</ul>
  </section>;
}

type Heart = { busy: boolean; on: boolean; toggle: () => void };

function Detail({ firm, heart }: { firm: Firm; heart?: Heart }) {
  const {index, failed, retry}=useFirmPrograms(true);
  const programs=opportunities(firm,index??{});
  const stage=stageOf(firm);
  const vc = firm.vc;
  const special = vc ? [vc.early && "창업초기", vc.local && "지방", vc.women && "여성기업"].filter(Boolean).join(" · ") : "";
  const rows: [string, string][] = [
    ["소재지", firm.region ?? ""],
    ["등록된 전문 분야", firm.focus ?? ""],
    ["창업기획자 등록번호", firm.ac ? `${firm.ac} (${firm.ac.slice(0, 4)}년 등록)` : ""],
    ["운용사 구분", vc?.type ?? ""],
    ["운용 중인 펀드", vc ? `${vc.live}개 · ${money(vc.liveSize)}${vc.total > vc.live ? ` (만기된 펀드까지 ${vc.total}개)` : ""}` : ""],
    ["특화 펀드", special],
  ];
  return (
    <article className={styles.detail}>
      <Badges list={firm.kinds} lips={firm.lips} />
      <h2>{firm.name}</h2>
      {!!firm.fields?.length && <div className={styles.fieldTags}>{firm.fields.map(f => <span key={f}>{f}</span>)}</div>}
      {firm.ir && <section className={styles.ir} aria-label="IR 직통 접수">
        <h3>IR 직통 접수</h3>
        {firm.ir.summary && <div className={styles.irText}><Terms text={firm.ir.summary} /></div>}
        {!!firm.ir.tags.length && <div className={styles.irTags}>{firm.ir.tags.map(t => <span key={t}>{t}</span>)}</div>}
        <div className={styles.irLinks}>
          {firm.ir.url && <a href={firm.ir.url} target="_blank" rel="noopener noreferrer">IR 바로 신청 ↗</a>}
          {firm.ir.service?.url && firm.ir.service.url !== firm.ir.url && <a href={firm.ir.service.url} target="_blank" rel="noopener noreferrer" data-service>
            {firm.ir.service.name} 열기 ↗</a>}
        </div>
      </section>}
      <dl><dt>투자 단계</dt><dd>{stage.label} {stage.url
        ? <a href={stage.url} target="_blank" rel="noopener noreferrer" className={styles.stageSource}>{stage.source} ↗</a>
        : stage.source&&<small>· {stage.source}</small>}</dd></dl>
      {!!programs.length&&<section className={styles.funds} aria-label="투자사 프로그램">
        <h3>운영 프로그램 · {programs.length}</h3>
        <FirmPrograms items={programs} dark/>
      </section>}
      {firm.kinds.includes("tips")&&<div className={styles.next}>
        <a href="https://jointips.or.kr/intro/support-process" target="_blank" rel="noopener noreferrer">TIPS 운영사 추천과 기술개발 지원 절차 ↗</a>
      </div>}
      {failed&&<button className={styles.stageSource} onClick={retry}>연계 공고 다시 불러오기</button>}
      <dl>{rows.filter(([, value]) => value).map(([label, value]) =>
        <div key={label}><dt>{label}</dt><dd>{label === "등록된 전문 분야" ? <Terms text={value} /> : value}</dd></div>)}</dl>
      {!!vc?.recent.length && <section className={styles.funds} aria-label="최근 결성한 펀드">
        <h3>최근 결성한 펀드</h3>
        <ul>{vc.recent.map(r => <li key={r.name + r.date}>
          <b>{r.name}</b><span>{r.date.replace("-", ". ")}. · {money(r.size)}{r.joint ? " · 공동운용" : ""}</span>
        </li>)}</ul>
      </section>}
      {firm.home
        ? <a className={styles.primary} href={firm.home} target="_blank" rel="noopener noreferrer">홈페이지 열기<Orb to="out" /></a>
        : <a className={styles.primary} href={`https://search.naver.com/search.naver?query=${encodeURIComponent(firm.name)}`}
          target="_blank" rel="noopener noreferrer">회사 이름으로 검색하기<Orb to="out" /></a>}
      {heart && <button type="button" className={styles.heart} data-fx="star" disabled={heart.busy} aria-pressed={heart.on} onClick={heart.toggle}>
        <span data-heart="">{heart.on ? "♥" : "♡"}</span> {heart.on ? "관심 투자사에서 빼기" : "관심 투자사로 담기"}
      </button>}
      {firm.src === "master" && <p className={styles.note}>
        창업진흥원·한국벤처투자 공개 명단에는 아직 없어, 운영사·등록 명단을 모은 통합마스터 자료(2026-12)로 보완한 회사예요.
      </p>}
      <p className={styles.note}>공개 자료로 정리한 정보예요. 연락하기 전에 회사 홈페이지와 투자 공시에서 최신 정보를 확인하세요.</p>
      <div className={styles.next}>
        <Link href={`/support?topic=${encodeURIComponent("투자 유치")}`}>투자 유치 지원사업 보기 →</Link>
        <Link href="/universe/mentor">IR 준비를 멘토와 상의하기 →</Link>
      </div>
    </article>
  );
}

function HeartIcon({ on }: { on: boolean }) {
  return <svg width="19" height="19" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.7"
    fill={on ? "currentColor" : "none"} strokeLinejoin="round" aria-hidden="true">
    <path d="M12 20.5s-7.5-4.6-9.2-9.4C1.7 7.8 3.9 4.5 7.3 4.5c2 0 3.6 1.1 4.7 2.8 1.1-1.7 2.7-2.8 4.7-2.8 3.4 0 5.6 3.3 4.5 6.6-1.7 4.8-9.2 9.4-9.2 9.4Z" />
  </svg>;
}

export default function Investors() {
  const [data, setData] = useState<Data | null>(null);
  const [tools, setTools] = useState<Tool[]>([]);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [filters, setFilters] = useState(initial);
  const [selected, setSelected] = useState<number>();
  const [limit, setLimit] = useState(40);
  // 개인 공간: 하트로 담은 투자사 (광장과 같은 계정 저장소)
  const { member, liked, schedule, activity, toggle, busy, ready, loginRequired, setLoginRequired, error: syncError, refresh } = useCollections();
  const { myDialog, dialogs, paused } = useAccountMenu(member, { mine: { liked, schedule, activity } });
  const saved = useMemo(() => new Set(liked.filter(id => id.startsWith("investor:")).map(id => Number(id.slice(9)))), [liked]);
  const [mineChoice, setMineChoice] = useState<boolean>();
  // 로그인했고 담은 투자사가 있으면 처음부터 내 투자사만
  useLoginView("dna",{filters,selected,limit},saved=>{
    setMineChoice(false);
    setFilters(saved.filters);
    setSelected(saved.selected);
    setLimit(saved.limit);
  },!!data);
  const mineOnly = !!member && (mineChoice ?? saved.size > 0);
  const panel = useRef<HTMLElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const back = useRef<HTMLButtonElement>(null);
  const lastFocus = useRef<HTMLButtonElement | null>(null);
  const page = useRef<HTMLElement>(null);
  const head = useRef<HTMLElement>(null);
  /** phones: how far the card has been pulled up over the fixed DNA (0 resting, 1 at the top) */
  const { edge, covered } = useSearchSheet(page, head, .58);
  const bar = useAboveKeyboard();

  useEffect(() => {
    const controller = new AbortController();
    const extras = fetch("/support/investor-extras.json", { signal: controller.signal })
      .then(r => r.ok ? r.json() as Promise<Extras> : null).catch(() => null);
    fetch("/support/investors.json", { signal: controller.signal })
      .then(response => {
        if (!response.ok) throw Error();
        return response.json();
      })
      .then(async (json: Data) => {
        if (!Array.isArray(json?.firms) || !json.firms.length) throw Error();
        const more = await extras;
        if (more?.ir) json = { ...json, firms: json.firms.map(f => {
          const ir = more.ir[firmKey(f.name)];
          return ir ? { ...f, ir } : f;
        }) };
        if (more?.tools) setTools(more.tools);
        const linked = fromParams(location.search);
        if (linked) setFilters(linked);
        const firmId = Number(new URLSearchParams(location.search).get("firm"));
        if (firmId && json.firms.some(f => f.id === firmId)) {
          setMineChoice(false);
          show(firmId);
        }
        setData(json);
      })
      .catch(() => { if (!controller.signal.aborted) setError(true); });
    return () => controller.abort();
  }, [retry]);

  const firms = useMemo(() => data?.firms ?? [], [data]);
  const since = data ? sinceOf(data.meta.built) : "9999";
  const texts = useMemo(() => new Map(firms.map(f => [f.id, searchText(f)])), [firms]);
  const { results, shown, bandCounts, kindCounts, fieldCounts } = useMemo(() => {
    const pass = (f: Firm, skip?: "kind" | "field") => matches(f, filters, since, texts.get(f.id) ?? "", skip);
    const results = order(firms.filter(f => pass(f) && (!mineOnly || saved.has(f.id))), filters, since);
    const bandCounts = { ac: 0, tips: 0, vc: 0 };
    for (const f of results) for (const k of f.kinds) bandCounts[k]++;
    const kindCounts = { ac: 0, tips: 0, vc: 0 };
    const fieldCounts = new Map<string, number>();
    for (const f of firms) {
      if (pass(f, "kind")) for (const k of kinds) if (f.kinds.includes(k.id)) kindCounts[k.id]++;
      if (!pass(f, "field")) continue;
      for (const field of fields) {
        if (f.fields?.some(v => v === field || v === "전분야")) fieldCounts.set(field, (fieldCounts.get(field) ?? 0) + 1);
      }
    }
    return { results, shown: new Set(results.map(f => f.id)), bandCounts, kindCounts, fieldCounts };
  }, [firms, filters, since, texts, mineOnly, saved]);
  const detail = firms.find(f => f.id === selected);

  function update(change: Partial<Filters>) {
    setFilters(f => ({ ...f, ...change }));
    setSelected(undefined);
    setLimit(40);
    if (list.current) list.current.scrollTop = 0;
  }
  function show(id: number) {
    setSelected(id);
    requestAnimationFrame(() => {
      if (list.current) list.current.scrollTop = 0;
      if (innerWidth < 901) panel.current?.scrollIntoView({ block: "start", behavior: "smooth" });
      back.current?.focus({ preventScroll: true });
    });
  }
  function open(firm: Firm, from: HTMLButtonElement) {
    lastFocus.current = from;
    show(firm.id);
  }
  function close() {
    setSelected(undefined);
    requestAnimationFrame(() => lastFocus.current?.focus({ preventScroll: innerWidth < 901 }));
  }
  /** 목록 줄 끝과 상세 위의 하트: 관심 투자사로 담기 (로그인하지 않았으면 로그인 창). 처음 담아도 보던 목록은 그대로 둔다 */
  function heartButton(f: Firm) {
    const on = saved.has(f.id);
    return <button type="button" className={styles.save} data-fx="star" disabled={!ready || busy} aria-pressed={on}
      onClick={() => { setMineChoice(mineOnly); if (mineOnly && on && selected === f.id) setSelected(undefined); void toggle("investor:" + f.id); }}
      aria-label={f.name + (on ? " 관심 해제" : " 관심 투자사로 담기")}><HeartIcon on={on} /></button>;
  }

  const dirty = JSON.stringify({ ...filters, sort: "" }) !== JSON.stringify({ ...initial, sort: "" });

  /** 투자사 유형 카드 세 장 (휴대폰: 결과 건수 옆). 넓은 화면은 나선 위 단계 버튼이 같은 일을 한다 */
  function kindCards(extra?: string) {
    return (
      <div className={`${styles.kinds} ${extra ?? ""}`} role="group" aria-label="투자사 유형">
        {kinds.map(k => <button key={k.id} aria-pressed={filters.kind === k.id} data-kind={k.id}
          onClick={() => update({ kind: filters.kind === k.id ? "" : k.id })} disabled={!data}>
          <span><b>{k.label}</b><em>{data ? kindCounts[k.id].toLocaleString("ko-KR") : "–"}</em></span>
          <small>{k.hint}</small>
        </button>)}
        <Satellite at={filters.kind} track tone="#fff" />
      </div>
    );
  }

  return (
    <main ref={page} className={`${styles.page} ${glass.frame} ${glass.sky}`}
      onKeyDown={e => { if (e.key === "Escape" && detail && !paused && !loginRequired) close(); }}>
      <header ref={head} className={styles.header}>
        <SubBrand current="investor" />
        <h1 className="sr-only">투자자 찾기</h1>
        <SiteNav member={member} myDialog={myDialog} />
      </header>

      <div className={styles.workspace}>
        <section className={styles.explorer} aria-label="투자사 DNA와 조건">
          <div ref={edge} className={styles.heading}>
            <p>투자사 가닥과 우리 회사 가닥이 맞물린 나선이에요. 분야를 고르면 단계마다 맞는 투자사가 빛나요.</p>
          </div>

          {/* 넓은 화면: 투자사 유형은 나선 위 단계 버튼(씨앗 · 초기 · 성장)으로 고른다 */}
          {data && <Helix covered={covered || paused || loginRequired} className={styles.dna} firms={firms} shown={shown} kind={filters.kind} field={filters.field}
            recent={filters.recent} since={since} selected={selected} counts={bandCounts}
            pick={id => id === undefined ? setSelected(undefined) : show(id)}
            chooseKind={k => update({ kind: filters.kind === k ? "" : k })} />}
          {/* 검색이 이 화면의 중심이라 AI 검색처럼 아래에 둔다 (휴대폰은 화면 맨 아래에 고정) */}
          <div ref={bar} className={`${styles.search} ${styles.composer}`} role="search">
            {/* 분야 · 지역 · 정렬 · 특화 조건은 검색창 안 조건 버튼에서 */}
            <Tune title="검색 조건" count={[filters.field, filters.region].filter(Boolean).length + flags.filter(f => filters[f.key]).length}
              done={`투자사 ${data ? results.length.toLocaleString("ko-KR") : "–"}곳 보기`}
              reset={dirty ? () => update({ ...initial, query: filters.query, kind: filters.kind, sort: filters.sort }) : undefined}>
              <h3>투자 분야</h3>
              <div className={styles.chips} role="group" aria-label="투자 분야">
                {fields.map(field => <button key={field} aria-pressed={filters.field === field} disabled={!data}
                  onClick={() => update({ field: filters.field === field ? "" : field })}>
                  {field} <span>{data ? (fieldCounts.get(field) ?? 0) : ""}</span>
                </button>)}
                <Satellite at={filters.field} track tone="#9ff3ff" />
              </div>
              <h3>지역 · 정렬 · 특화 조건</h3>
              <div className={styles.controls}>
                <select aria-label="지역" value={filters.region} onChange={e => update({ region: e.target.value })}>
                  <option value="">전체 지역</option>
                  {regions.map(r => <option key={r} value={r}>{r}</option>)}
                </select>
                <select aria-label="정렬" value={filters.sort} onChange={e => update({ sort: e.target.value as Filters["sort"] })}>
                  {sorts.map(s => <option key={s}>{s}</option>)}
                </select>
                {flags.map(({ key, label }) => <label key={key}>
                  <input type="checkbox" className={fx.sunBox} checked={filters[key]} onChange={e => update({ [key]: e.target.checked })} />{label}
                </label>)}
              </div>
              {(filters.field || filters.region) && <p className={styles.hint}>
                {filters.field && "분야를 따로 두지 않고 모든 분야에 투자하는 곳도 함께 보여요. "}
                {filters.region && "벤처캐피탈은 공개된 펀드 자료에 소재지가 없어서, 지역을 고르면 액셀러레이터와 TIPS 운영사만 남아요."}
              </p>}
            </Tune>
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
              <circle cx="10.5" cy="10.5" r="7.5" /><path d="m16 16 5 5" />
            </svg>
            <input type="search" enterKeyHint="search" value={filters.query} aria-label="회사 이름, 분야, 펀드 이름 검색"
              onChange={e => update({ query: e.target.value })} placeholder="회사 이름, 분야, 펀드 이름 검색" />
          </div>
        </section>

        <section ref={panel} className={`${styles.panel} ${glass.pane} ${glass.read}`} aria-label="투자사 목록">
          <div className={styles.panelTop}>
            {detail ? <>
              <button ref={back} className={styles.back} onClick={close}>← 목록으로</button>
              {heartButton(detail)}
            </> : <>
              <h2 aria-live="polite">투자사 <span><strong>{data ? results.length.toLocaleString("ko-KR") : "–"}</strong>곳</span></h2>
              {/* 좁은 화면: 유형 카드를 건수 옆에, 휴대폰은 그 아래 줄에 나란히 */}
              {kindCards(styles.kindsTop)}
              <button type="button" disabled={!ready} className={styles.mineTop} data-fx="wave" aria-pressed={mineOnly}
                onClick={() => { if (!member) return setLoginRequired(true); setMineChoice(!mineOnly); setSelected(undefined); setLimit(40); }}
                aria-label={`관심 투자사 ${saved.size}곳만 보기`} title="관심 투자사">
                <HeartIcon on={mineOnly} /><b>{saved.size}</b>
              </button>
            </>}
          </div>
          <div className={styles.list} ref={list}>
            {detail ? <Detail firm={detail} heart={{ busy: !ready || busy, on: saved.has(detail.id), toggle: () => toggle("investor:" + detail.id) }} />
              : error ? <div role="alert">자료를 불러오지 못했어요.
                <button onClick={() => { setError(false); setRetry(n => n + 1); }}>다시 시도</button></div>
                : !data ? <p role="status">투자사 자료를 불러오고 있어요.</p>
                  : <>
                    <AskedTerm query={filters.query} />
                    {!results.length && (mineOnly
                      ? <div>아직 담은 투자사가 없어요. 투자사를 열고 하트를 누르면 여기에 모여요.
                        <button onClick={() => setMineChoice(false)}>전체 투자사 보기</button></div>
                      : <div>조건에 맞는 투자사가 없어요.
                        <button onClick={() => update(initial)}>전체 투자사 보기</button></div>)}
                    {!!tools.length && !mineOnly && !dirty && <Toolbox tools={tools} firms={firms} onFirm={(f, el) => open(f, el)} />}
                    {results.slice(0, limit).map(f => <article key={f.id} className={styles.row}>
                      <button className={styles.item} onClick={e => open(f, e.currentTarget)}>
                        <Badges list={f.kinds} lips={f.lips} />
                        <strong>{f.name}</strong>
                        <span className={styles.caption}>{[f.region, summary(f)].filter(Boolean).join(" · ")}</span>
                        {!!f.vc?.live && <span className={styles.stat}>운용 중인 펀드 {f.vc.live}개 · {money(f.vc.liveSize)}</span>}
                        {f.ir && <span className={styles.irMark}>IR 직통 접수{f.ir.service ? ` · ${f.ir.service.name}` : ""}</span>}
                      </button>
                      {heartButton(f)}
                    </article>)}
                    {limit < results.length && <button className={styles.more} onClick={() => setLimit(n => n + 40)}>더 보기 ↓</button>}
                    <aside className={styles.angel}>
                      <b>엔젤투자자는 왜 없나요?</b>
                      <p>개인 엔젤투자자 명단은 공개되어 있지 않아요. 엔젤투자매칭펀드, 개인투자조합 같은 제도는 지원사업에서 찾을 수 있어요.</p>
                      <Link href={`/support?q=${encodeURIComponent("엔젤")}`}>엔젤 관련 지원사업 보기 →</Link>
                    </aside>
                    <details className={styles.sources}>
                      <summary>자료 출처<Saturn size={20} /></summary>
                      <ul>{data.meta.sources.map(s => <li key={s.name}>
                        {s.url ? <a href={s.url} target="_blank" rel="noopener noreferrer">{s.name}</a> : s.name}{s.date && <span> · {s.date} 기준</span>}
                      </li>)}</ul>
                      <p>공공데이터포털 자료는 이용 제한이 없는 공개 자료예요. 대표자 이름과 연락처는 담지 않았어요.</p>
                    </details>
                  </>}
          </div>
          <footer>{syncError ? <button type="button" onClick={refresh}>{syncError} 다시 시도</button>
            : "창업진흥원·한국벤처투자 공개 자료 기준 · 투자 문의 전에 최신 정보를 확인하세요."}<PolicyLinks/></footer>
        </section>
      </div>
      {loginRequired && <CollectionLogin onClose={() => setLoginRequired(false)} />}
      {dialogs}
    </main>
  );
}
