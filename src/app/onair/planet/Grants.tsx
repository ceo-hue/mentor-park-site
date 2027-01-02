import { useEffect, useMemo, useState } from "react";
import { useLoginView } from "@/components/member/LoginLink";
import { bySchedule, foldSeries, getStatus, indexCatalog } from "../../support/catalog";
import type { Institution } from "../../support/institutions/institutions";
import { loadGraph, orgKey, type Role } from "../../support/relations";
import { firstTel } from "../../support/institutions/institutions";
import { fieldsOf, withoutNotes } from "../benefits";
import { useAllNotices } from "../collections";
import { closedCards, whoOf, type Item } from "../directory";
import { defaultGrants, filterGrants, grantOrder, grantPreview, grantRows, pastOrder, regions } from "../grantFilters";
import { MapSearch } from "../MapSearch";
import { noticePath } from "../names";
import { originInfo, origins, type Origin } from "../origin-list";
import { useAtlas } from "../useAtlas";
import { useViewed } from "@/components/Views";
import { Card } from "./Card";
import { Book, Choice, Empty, Hero, jump, Pages, Tiles, usePaged, useKit } from "./kit";
import { iconOf, inTheme, originArt, themes } from "./themes";
import { dayText, gainOf, leftOf } from "./words";
import { Where } from "./Where";
import s from "./planet.module.css";

type Row = ReturnType<typeof grantRows>[number];

/** 공고 카드 */
export function GrantCard({ row }: { row: Row }) {
  const { show, minute } = useKit(), { item, type } = row, p = item.notice!, who = whoOf(p);
  return <Card id={item.id} art={iconOf(item.title, type)} href={noticePath(p.id)} act={() => show({ of: "notice", item })} title={item.title} text={gainOf(row).replace(/^대상 .*$/, "")}
    top={<><b>{leftOf(row, minute)}</b> {who}</>} foot={[/(?:특별시|광역시|특별자치시|도)$/.test(who) ? "" : item.place, p.end && leftOf(row, minute) !== "마감" ? dayText(p.end) + "까지" : ""].filter(Boolean).join(" · ")}/>;
}
/** 그림이 겹치지 않게 고른 공고 */
export function usePicks(count: number) {
  const { lists, minute } = useKit();
  return useMemo(() => {
    const used = new Set<string>(), best = grantPreview(grantRows(lists.support, minute), 40);
    const fresh = best.filter(r => { const art = iconOf(r.item.title, r.type); return !used.has(art) && used.add(art); });
    return [...fresh, ...best.filter(r => !fresh.includes(r))].slice(0, count);
  }, [lists.support, minute, count]);
}

/** 공고의 자세한 내용: 샘플의 이름표와 설명 */
export function GrantFacts({ item }: { item: Item }) {
  const { minute, dated, save, ready } = useKit(), p = item.notice!, h = p.highlights;
  const [role, setRole] = useState<Role>();
  useViewed(item.id);
  useEffect(() => { let live = true; loadGraph().then(g => { if (live) setRole(g?.roleOf(p)); }); return () => { live = false; }; }, [p]);
  const runs = [...new Map(role?.runs.map(r => [orgKey(r.org.name), r.org.name])).values()], lead = role?.lead?.name || p.host || p.agency, from = originInfo(origins.find(o => o.of.test(p.source))?.id ?? "other");
  const body = withoutNotes(p.benefit ?? "").split("| 개요:")[0].replace(/\s+\/\s+-\s+/g, "\n· ").trim();
  // 시·도를 아는 공고는 지도 칸이 지역을 말한다
  const spots = p.region.split(/\s*·\s*/).filter(r => r !== "전국" && (regions as readonly string[]).includes(r)).map((region, _, all) => ({ region, district: all.length === 1 ? p.district : "" }));
  const first: [string, string | undefined][] = [
    ["지원 내용", h ? [h.items.join(" · "), h.terms.join(" · ")].filter(Boolean).join("\n") || body : body],
    ["지원 대상", h?.eligibility?.join(" · ") || p.target || "공고문 확인"],
    ["접수 기간", p.period], ["지역", spots.length ? "" : [p.region, p.district].filter(Boolean).join(" ")],
  ], rest: [string, string | undefined][] = [
    ["자부담", h?.contribution?.join(" · ")], ["지원 분야", p.form && fieldsOf(p)],
    ["주관기관", [lead || "확인 전", p.by].filter(Boolean).join(" · ")],
    ["운영사", runs.length > 4 ? `${runs.slice(0, 3).join(" · ")} 외 ${runs.length - 3}곳` : runs.join(" · ") || (role?.open ? "모집 중" : "확인 전")],
    ["문의", p.contact], ["출처", from ? from.title + (from.by && ` (${from.by})`) : p.source],
  ];
  const list = (rows: typeof first) => <dl className={s.facts}>{rows.filter(f => f[1]).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>;
  const on = dated.includes(item.id), when = p.end && p.end >= minute;
  return <>
    {list(first)}<Where spots={spots}/>{list(rest)}
    {getStatus(p, minute) === "수시 공고" && <p className={s.small} style={{ paddingBottom: 12 }}>모집 여부와 남은 예산은 주관 기관에서 확인합니다.</p>}
    <div className={s.actions}>
      {(when || on) && <button type="button" className={s.soft} disabled={!ready} aria-pressed={on} onClick={() => save(item.id, "schedule")}>{on ? "내 일정에서 빼기" : "내 일정에 담기"}</button>}
      <Book id={item.id} title={item.title} wide/>
      {p.url.startsWith("http") && <a className={s.pill} href={p.url} target="_blank" rel="noopener noreferrer">{/^https?:\/\/[^/]+\/?$/.test(p.url) ? "기관 홈페이지" : "공고 원문 보기"} ↗</a>}
    </div>
  </>;
}

/** 공고를 받아 오는 기관. 탭은 이 차례 */
const sources: { id: Origin | "all"; name: string; art: string }[] = [{ id: "all", name: "전체", art: "support-search" }, ...origins.map(o => ({ id: o.id, name: o.name, art: originArt[o.id] })), { id: "other", name: "그 외", art: originArt.other }];

/** 정부지원사업: 받아 온 기관을 고르면 그 공고가 마감이 가까운 순서로 놓인다. 지도는 공고를 열면 그 안에 있다 */
export function Grants() {
  const { lists, minute, data } = useKit();
  const [conditions, change] = useState(defaultGrants), [theme, setTheme] = useState("all"), [query, search] = useState(""), [org, setOrg] = useState<Institution>();
  useLoginView("planetGrants", { conditions, query, theme }, was => { change({ ...defaultGrants, ...was.conditions }); search(was.query); setTheme(was.theme || "all"); });
  const catalog = useMemo(() => bySchedule(indexCatalog(foldSeries(data.programs.map(p => ({ ...p, status: getStatus(p, data.minute) })))), data.minute), [data]);
  const atlas = useAtlas(!!org), work = useMemo(() => org && atlas ? atlas.workOf(org, catalog) : undefined, [org, atlas, catalog]);
  const past = conditions.past, { extra, failed } = useAllNotices(past), closed = useMemo(() => past && extra ? closedCards(extra, minute) : undefined, [past, extra, minute]);
  const all = useMemo(() => grantRows(past ? closed ?? [] : lists.support, minute), [past, closed, lists.support, minute]);
  // 전국 공고는 어느 지역에서나 신청할 수 있어 늘 함께 센다
  const now = useMemo(() => ({ ...(org ? { ...defaultGrants, past } : conditions), nation: true }), [org, past, conditions]), kind = org ? "all" : theme;
  const { found, at, counts } = useMemo(() => {
    const has = inTheme(kind), rows = kind === "all" ? all : all.filter(r => has(r.offers)), mine = filterGrants(rows, now, query, work);
    // 고른 기관에는 없고 다른 기관에 있으면 모두 보인다
    const at = mine.filtered.length ? now.origin : "all", found = at === now.origin ? mine : filterGrants(rows, { ...now, origin: at }, query, work);
    const any = kind === "all" ? found : filterGrants(all, { ...now, origin: at }, query, work);
    return { found, at, counts: new Map(themes.map(t => { const has = inTheme(t.id); return [t.id, any.filtered.filter(r => has(r.offers)).length]; })) };
  }, [all, kind, now, query, work]);
  const sorted = useMemo(() => {
    const rows = past ? pastOrder(found.filtered) : grantOrder(found.filtered), here = (r: Row) => r.areas.includes(now.region);
    return now.region === "all" ? rows : [...rows.filter(here), ...rows.filter(r => !here(r))];
  }, [found, past, now.region]);
  const { shown, ...pages } = usePaged(sorted, 12, JSON.stringify([now, kind, query, org?.id]));
  const total = [...found.originCounts.values()].reduce((a, b) => a + b, 0);

  function leave() { setOrg(undefined); if (org) search(""); }
  function update(next: Partial<typeof defaultGrants>) { leave(); change({ ...conditions, ...next }); }
  function reset() { setOrg(undefined); search(""); setTheme("all"); change(defaultGrants); }
  /** 상시 공고나 마감된 공고만 모아 보기 */
  function gather(next: { rolling?: boolean; past?: boolean }) { update({ rolling: false, past: false, ...next }); jump("listing"); }
  const narrowed = !org && (kind !== "all" || now.region !== "all" || now.audience !== "all");
  const title = org?.name ?? (past ? "마감된 공고" : now.rolling ? "상시·수시 공고" : "");
  const wait = past && !closed ? failed ? "마감된 공고를 불러오지 못했습니다." : "불러오는 중…" : "";

  return <>
    <main>
      <Hero of="support" title={["내게 맞는", "정부지원사업."]} slim><div className={s.find}><MapSearch value={query} onChange={text => { setOrg(undefined); search(text); }} toPlace={p => { setOrg(undefined); search(""); change({ ...conditions, region: p.region as typeof conditions.region, district: p.district }); }}
        toOrg={o => { search(atlas?.plainName(o) ?? o.name); setOrg(o); }}/></div></Hero>
      <div className={s.wrap + " " + s.stop} id="listing">
        <Tiles label="공고를 받아 온 기관" value={at} unit="건" options={sources.map(o => ({ ...o, count: o.id === "all" ? total : found.originCounts.get(o.id) ?? 0 }))} onChange={id => update({ origin: (id || "all") as Origin | "all" })}/>
        <div className={s.pickers}>
          <Choice label="지역" first="모든 지역" options={found.regionOptions} value={now.region} onChange={region => update({ region, district: "" })}/>
          <Choice label="지원 대상" first="지원 대상" options={found.audienceOptions} value={now.audience} onChange={audience => update({ audience })}/>
          <Choice label="지원 종류" first="지원 종류" options={[{ id: "all", label: "" }, ...themes.map(t => ({ id: t.id, label: t.name, count: counts.get(t.id)! }))]} value={kind} onChange={id => { leave(); setTheme(id); }}/>
          {narrowed && <button type="button" className={s.link} onClick={() => { setTheme("all"); update({ region: "all", district: "", audience: "all" }); }}>초기화</button>}
        </div>
        {wait ? <p className={s.summary} role="status">{wait}</p> : <section className={s.deck} aria-label="공고">
          {title ? <div className={s.heading}><h2>{title}<span>{sorted.length.toLocaleString()}건</span></h2><button type="button" className={s.link} onClick={() => org ? reset() : gather({})}>전체 공고 보기</button></div> : <h2 className={s.srOnly}>공고</h2>}
          <p className={s.srOnly} role="status">총 {sorted.length}건</p>
          {org && <p className={s.summary}>{org.home && <a className={s.link} href={org.home} target="_blank" rel="noopener noreferrer">홈페이지</a>}{firstTel(org.tel) && <a className={s.link} href={"tel:" + firstTel(org.tel)}>전화</a>}</p>}
          {shown.length ? <div className={s.shelf}>{shown.map(r => <GrantCard key={r.item.id} row={r}/>)}</div>
            : <Empty><p>검색어를 바꾸거나 조건을 줄여 보세요.</p><button type="button" className={s.pill} onClick={reset}>조건 초기화</button></Empty>}
          <Pages {...pages}/>
        </section>}
        <p className={s.summary}>{!title && <>{!!found.rollingCount && <button type="button" className={s.link} onClick={() => gather({ rolling: true })}>상시·수시 공고 {found.rollingCount}건</button>}<button type="button" className={s.link} onClick={() => gather({ past: true })}>마감된 공고</button></>}<span className={s.from}>출처 {origins.map(o => <a key={o.id} href={o.url} target="_blank" rel="noreferrer">{o.name}</a>)}</span></p>
      </div>
    </main>
  </>;
}
