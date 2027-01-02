import { useEffect, useMemo, useRef, useState } from "react";
import { useLoginView } from "@/components/member/LoginLink";
import { bySchedule, foldSeries, getStatus, indexCatalog } from "../../support/catalog";
import type { Institution } from "../../support/institutions/institutions";
import { loadGraph, orgKey, type Role } from "../../support/relations";
import { firstTel } from "../../support/institutions/institutions";
import { fieldsOf, withoutNotes } from "../benefits";
import { whoOf, type Item } from "../directory";
import { defaultGrants, filterGrants, grantOrder, grantPreview, grantRows } from "../grantFilters";
import { MapSearch } from "../MapSearch";
import { noticePath } from "../names";
import { originInfo, origins, type Origin } from "../origin-list";
import { pictureOf } from "../pictures";
import { exact, kmText, samePlace, spotsOf, useNear, usePlace } from "../place";
import { useAtlas } from "../useAtlas";
import { useViewed } from "@/components/Views";
import { Book, Choice, Empty, Glyph, Hero, jump, Line, Local, Open, Pages, Quick, Search, Seen, Segments, usePaged, useKit } from "./kit";
import { PlaceMap } from "./PlaceMap";
import { gainOf, leftOf, untilOf } from "./words";
import s from "./planet.module.css";

const dark = /(finance|mobility|media|robot|education|compute)\.webp$/;
type Row = ReturnType<typeof grantRows>[number];
type Near = Row & { km?: number; reach?: string };

/** 샘플의 정사각 그림 카드 */
export function GrantCard({ row }: { row: Row }) {
  const { show } = useKit(), { item, type } = row, art = pictureOf(item.title, type);
  return <article className={s.card} data-night={dark.test(art) || undefined}>
    {/* eslint-disable-next-line @next/next/no-img-element */}
    <img src={art} alt=""/>
    <Open href={noticePath(item.notice!.id)} act={() => show({ of: "notice", item })}><small>{whoOf(item.notice!)}</small><strong>{item.title}</strong></Open>
    <Book id={item.id} title={item.title}/>
  </article>;
}
/** 그림이 겹치지 않게 고른 공고 */
export function usePicks(count: number) {
  const { lists, minute } = useKit();
  return useMemo(() => {
    const used = new Set<string>(), best = grantPreview(grantRows(lists.support, minute), 40);
    const fresh = best.filter(r => { const art = pictureOf(r.item.title, r.type); return !used.has(art) && used.add(art); });
    return [...fresh, ...best.filter(r => !fresh.includes(r))].slice(0, count);
  }, [lists.support, minute, count]);
}

function Rail() {
  const picks = usePicks(9), box = useRef<HTMLDivElement>(null), [at, setAt] = useState({ first: true, last: false });
  const look = () => { const el = box.current; if (el) setAt({ first: el.scrollLeft < 8, last: el.scrollLeft + el.clientWidth > el.scrollWidth - 8 }); };
  const turn = (way: number) => box.current?.scrollBy({ left: way * box.current.clientWidth, behavior: "smooth" });
  return <section className={s.wrap + " " + s.block} id="picks">
    <div className={s.heading}><h2>주목할 공고</h2>
      <button type="button" className={s.circle + " " + s.back} aria-label="이전 공고" disabled={at.first} onClick={() => turn(-1)}><Glyph name="right"/></button>
      <button type="button" className={s.circle} aria-label="다음 공고" disabled={at.last} onClick={() => turn(1)}><Glyph name="right"/></button></div>
    <div ref={box} className={s.rail} onScroll={look}>{picks.map(r => <GrantCard key={r.item.id} row={r}/>)}</div>
  </section>;
}

/** 공고의 자세한 내용: 샘플의 이름표와 설명 */
export function GrantFacts({ item }: { item: Item }) {
  const { minute, dated, save, ready } = useKit(), p = item.notice!, h = p.highlights;
  const [role, setRole] = useState<Role>();
  useViewed(item.id);
  useEffect(() => { let live = true; loadGraph().then(g => { if (live) setRole(g?.roleOf(p)); }); return () => { live = false; }; }, [p]);
  const runs = [...new Map(role?.runs.map(r => [orgKey(r.org.name), r.org.name])).values()], lead = role?.lead?.name || p.host || p.agency, from = originInfo(origins.find(o => o.of.test(p.source))?.id ?? "other");
  const body = withoutNotes(p.benefit ?? "").split("| 개요:")[0].replace(/\s+\/\s+-\s+/g, "\n· ").trim();
  const facts: [string, string | undefined][] = [
    ["접수 기간", p.period], ["지역", [p.region, p.district].filter(Boolean).join(" ")],
    ["지원 내용", h ? [h.items.join(" · "), h.terms.join(" · ")].filter(Boolean).join("\n") || body : body],
    ["자부담", h?.contribution?.join(" · ")], ["지원 분야", p.form && fieldsOf(p)],
    ["지원 대상", h?.eligibility?.join(" · ") || p.target || "공고문 확인"],
    ["주관기관", [lead || "확인 전", p.by].filter(Boolean).join(" · ")],
    ["운영사", runs.length > 4 ? `${runs.slice(0, 3).join(" · ")} 외 ${runs.length - 3}곳` : runs.join(" · ") || (role?.open ? "모집 중" : "확인 전")],
    ["문의", p.contact], ["출처", from ? from.title + (from.by && ` (${from.by})`) : p.source],
  ];
  const on = dated.includes(item.id), when = p.end && p.end >= minute;
  return <>
    <dl className={s.facts}>{facts.filter(f => f[1]).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
    {getStatus(p, minute) === "수시 공고" && <p className={s.small} style={{ paddingBottom: 12 }}>모집 여부와 남은 예산은 주관 기관에서 확인합니다.</p>}
    <div className={s.actions}>
      {(when || on) && <button type="button" className={s.soft} disabled={!ready} aria-pressed={on} onClick={() => save(item.id, "schedule")}>{on ? "내 일정에서 빼기" : "내 일정에 담기"}</button>}
      <Book id={item.id} title={item.title} wide/>
      {p.url.startsWith("http") && <a className={s.pill} href={p.url} target="_blank" rel="noopener noreferrer">{/^https?:\/\/[^/]+\/?$/.test(p.url) ? "기관 홈페이지" : "공고 원문 보기"} ↗</a>}
    </div>
  </>;
}

const size = 10;
/** 정부지원사업: 샘플의 첫 장면, 주목할 공고, 전체 공고. 목록 옆에 지도를 둔다 */
export function Grants({ notice, open }: { notice?: string; open: (id?: string) => void }) {
  const { lists, minute, data, go } = useKit();
  const [conditions, change] = useState(defaultGrants), [query, search] = useState(""), [org, setOrg] = useState<Institution>();
  const [pointed, point] = useState<string>(), [around, setAround] = useState(true);
  useLoginView("planetGrants", { conditions, query }, was => { change({ ...defaultGrants, ...was.conditions }); search(was.query); });
  const catalog = useMemo(() => bySchedule(indexCatalog(foldSeries(data.programs.map(p => ({ ...p, status: getStatus(p, data.minute) })))), data.minute), [data]);
  const atlas = useAtlas(!!org), work = useMemo(() => org && atlas ? atlas.workOf(org, catalog) : undefined, [org, atlas, catalog]);
  const rows = useMemo(() => grantRows(lists.support, minute), [lists.support, minute]);
  const now = org ? defaultGrants : conditions;
  const found = useMemo(() => filterGrants(rows, now, query, work), [rows, now, query, work]);
  const place = usePlace(), mine = around && !org && now.region === "all" ? place : undefined, near = useNear(!!mine);
  const sorted = useMemo(() => {
    const due = grantOrder(found.filtered);
    return mine && near ? near.byDistance(due.map(r => ({ ...r, district: r.item.notice!.district })), mine) : due as Near[];
  }, [found.filtered, mine, near]);
  const on = (set: Row[]) => { const ids = new Set(set.map(r => r.item.id)); return catalog.filter(p => ids.has("support:" + p.id)); };
  const pins = useMemo(() => on(found.everywhere), [found.everywhere, catalog]); // eslint-disable-line react-hooks/exhaustive-deps
  const key = JSON.stringify([now, query, org?.id, !!mine]);
  const { shown, ...pages } = usePaged(sorted, size, key);
  const chosen: Near | undefined = notice ? sorted.find(r => r.item.id === "support:" + notice) ?? rows.find(r => r.item.id === "support:" + notice) : undefined;
  // 주소로 연 공고가 이 쪽에 없으면 맨 앞에 둔다
  const list: Near[] = chosen && !shown.includes(chosen) ? [chosen, ...shown] : shown;
  // 주소로 공고를 열면 목록까지 내려간다
  const arrived = useRef(notice);
  useEffect(() => { if (!arrived.current) return; const f = setTimeout(() => (matchMedia("(max-width:833px)").matches && document.querySelector("#listing li:has(a[aria-expanded=true])") || document.getElementById("listing"))?.scrollIntoView({ behavior: "instant" }), 60); return () => clearTimeout(f); }, []);

  function update(next: Partial<typeof defaultGrants>) { setOrg(undefined); if (org) search(""); change({ ...conditions, ...next }); if (notice) open(); }
  function type(text: string) { setOrg(undefined); search(text); if (notice) open(); }
  function reset() { setOrg(undefined); search(""); change(defaultGrants); if (notice) open(); }
  const site = org && atlas?.placeOf(org);
  const spot = (r?: Row) => r && (exact(r) ?? (r.item.notice!.region !== "전국" && r.areas.length === 1 ? { region: r.areas[0], district: "" } : undefined));
  const at = chosen ? spot(chosen) && { ...spot(chosen)!, name: whoOf(chosen.item.notice!) } : org && site ? { ...site, name: org.name } : undefined;
  const regionValue = now.region === "all" ? "all" : now.region;

  return <>
    <Local of="support"><button type="button" onClick={() => jump("picks")}>주목할 공고</button><button type="button" onClick={() => jump("listing")}>전체 공고</button><button type="button" className={s.pill} onClick={() => go("mine")}>저장한 공고</button></Local>
    <main>
      <Hero of="support" title={["내게 맞는", "정부지원사업."]}><Search label="사업명, 기관명, 키워드 검색" value={query} typing={type} done={() => jump("listing")}/>
        <Quick words={["사업화", "입주 공간", "AI", "해외 진출"]} pick={w => { type(w); jump("listing"); }}/></Hero>
      <Rail/>
      <div className={s.wrap}><section className={s.block + " " + s.rule} id="listing" style={{ scrollMarginTop: 40 }}>
        <div className={s.heading}><h2>전체 공고</h2>{found.active && <button type="button" className={s.link} onClick={reset}>검색 조건 초기화</button>}</div>
        <div className={s.filters}>
          <div className={s.find}><MapSearch value={query} onChange={type} toPlace={p => { type(""); change({ ...conditions, region: p.region as typeof conditions.region, district: p.district, nation: false }); }}
            toOrg={o => { search(atlas?.plainName(o) ?? o.name); setOrg(o); if (notice) open(); }}/></div>
          <Choice label="지역" first="모든 지역" options={found.regionOptions} value={regionValue} onChange={region => update({ region, district: "", nation: false })}/>
          <Choice label="지원 분야" first="모든 분야" options={found.benefitOptions} value={now.benefit} onChange={benefit => update({ benefit })}/>
          <Choice label="지원 대상" first="지원 대상" options={found.audienceOptions} value={now.audience} onChange={audience => update({ audience })}/>
          <Choice label="접수 방식" first="접수 방식" options={[{ id: "all", label: "" }, { id: "rolling", label: "상시·수시", count: found.rollingCount }]} value={now.rolling ? "rolling" : "all"} onChange={v => update({ rolling: v === "rolling" })}/>
        </div>
        {!org && <Segments<Origin | "all"> label="공고를 받아 온 기관" value={now.origin} onChange={origin => update({ origin })}
          options={[{ id: "all", label: "전체" }, ...[...origins, { id: "other" as const, name: "그 외" }].filter(o => found.originCounts.has(o.id)).map(o => ({ id: o.id, label: o.name, count: found.originCounts.get(o.id)! }))]}/>}
        <p className={s.summary} role="status"><span>총 {found.filtered.length}건 · {mine && near ? "가까운 순" : "마감이 가까운 순"}</span>
          {org && <><b>{org.name}</b>{org.home && <a className={s.link} href={org.home} target="_blank" rel="noopener noreferrer">홈페이지</a>}{firstTel(org.tel) && <a className={s.link} href={"tel:" + firstTel(org.tel)}>전화</a>}</>}
          {now.region !== "all" && now.region !== "전국" && found.nationCount > 0 && <button type="button" className={s.link} aria-pressed={now.nation} onClick={() => update({ nation: !now.nation })}>{now.nation ? "전국 사업 빼기" : `전국 사업 ${found.nationCount}건 함께 보기`}</button>}
        </p>
        <div className={s.two}>
          <div>
            {list.length ? <ul className={s.rows}>{list.map(r => {
              const { item } = r, p = item.notice!, left = leftOf(r, minute), open1 = chosen === r;
              return <Line key={item.id} id={item.id} href={noticePath(p.id)} title={item.title} state={left} live={/^오늘|^D-\d$/.test(left)} date={untilOf(p)} get={gainOf(r).replace(/^대상 .*$/, "")}
                small={<>{[whoOf(p), /(?:특별시|광역시|특별자치시|도)$/.test(whoOf(p)) ? "" : item.place, r.reach === "내 지역" ? "내 지역" : r.km !== undefined ? kmText(r.km) : ""].filter(Boolean).join(" · ")}<Seen id={item.id} before=" · "/></>}
                on={open1} press={() => open(open1 ? undefined : String(p.id))} point={over => point(over ? item.id : undefined)}><GrantFacts item={item}/></Line>;
            })}</ul> : <Empty><p>검색어를 바꾸거나 조건을 줄여 보세요.</p><button type="button" className={s.pill} onClick={reset}>조건 초기화</button></Empty>}
            <Pages {...pages} turn={n => { if (notice) open(); pages.turn(n); }}/>
          </div>
          <PlaceMap label="공고 지도" unit="건" pins={pins} picked={{ region: now.region === "all" ? "" : now.region, district: now.district }} around={around} setAround={setAround}
            choose={p => update({ region: (p.region || "all") as typeof conditions.region, district: p.district, nation: !!p.region && p.region === conditions.region && conditions.nation })}
            at={at} lit={spot(rows.find(r => r.item.id === pointed))} mine={near && mine} spots={mine ? spotsOf(sorted) : []}
            pick={p => { const r = sorted.find(x => samePlace(p, exact(x))); if (r) open(String(r.item.notice!.id)); }}/>
        </div>
        <p className={s.summary} style={{ marginBottom: 0 }}><span className={s.from}>출처 {origins.map(o => <a key={o.id} href={o.url} target="_blank" rel="noreferrer">{o.name}</a>)}</span></p>
      </section></div>
    </main>
  </>;
}
