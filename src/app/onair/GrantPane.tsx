import dynamic from "next/dynamic";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { indexCatalog, openWord, noticeMonth, regionsOf, type Entry } from "../support/catalog";
import { loadGraph, orgKey, type Role } from "../support/relations";
import { fieldsOf } from "./benefits";
import type { Item } from "./directory";
import g from "./grants.module.css";

const KoreaMap = dynamic(() => import("../support/KoreaMap"), { ssr: false });
const NaverNation = dynamic(() => import("../support/NaverNation"), { ssr: false });
const none: never[] = [];
const idOf = (p: { id: number }) => "support:" + p.id;

type Props = {
  /** 광장에 있는 모든 공고. 지도의 별 */
  catalog: Entry[];
  /** 지금 목록에 있는 공고 */
  shown: Set<string>;
  /** 지역을 빼고 고른 공고: 지역 이름 옆의 건수 */
  everywhere: Set<string>;
  region: string; district: string;
  choose: (region: string, district: string) => void;
  /** 목록에서 가리킨 공고 */
  pointed?: string;
  /** 목록에서 펼친 공고: 지도가 그 자리로 다가간다 */
  chosen?: Item;
  pick: (id: string) => void;
  /** 내 위치를 골랐을 때: 전국 대신 놓는 내 주변 지도 */
  around?: ReactNode;
  /** 고른 기관과 그 자리 */
  org?: { name: string; cat?: string; region: string; district: string };
  beside?: ReactNode;
  /** 지도 위의 단추 */
  tools: ReactNode;
};

/** 지원사업의 오른쪽 칸. 늘 지도이고, 고르기와 위치 알리기를 함께 맡는다 */
export function GrantPane({ catalog, shown, everywhere, region, district, choose, pointed, chosen, pick, around, org, beside, tools }: Props) {
  const results = useMemo(() => catalog.filter(p => shown.has(idOf(p))), [catalog, shown]);
  const all = useMemo(() => catalog.filter(p => everywhere.has(idOf(p))), [catalog, everywhere]);
  const lit = chosen?.id ?? pointed;
  // 전국 사업은 한 곳을 짚지 않고 전국을 켠다
  const notice = chosen?.notice;
  const focus = useMemo(() => (catalog.find(p => idOf(p) === lit) ?? (notice && indexCatalog([notice])[0])), [catalog, lit, notice]);
  const at = chosen?.notice ? { region: chosen.notice.region.split(" · ")[0], district: chosen.notice.district } : org ?? { region, district };
  const pinned = !chosen && org?.region && (org.district || org.region === "세종") ? org : undefined;
  // 펼친 공고가 있는 시·군·구를 다시 누르면 그곳의 공고만 본다
  const pickPlace = (r: string, d: string) => choose(r, !d && chosen && r === at.region && r !== "전국" ? at.district : d);

  return <div className={g.pane} role="region" aria-label="지원사업 지도" data-at={!!chosen || undefined}>
    {around ?? <div className={g.around}><NaverNation desk everywhere={all} region={at.region} district={at.district} covered={0} choose={pickPlace} org={pinned} beside={!chosen && beside}
      lit={!pinned && focus && focus.region !== "전국" ? { region: regionsOf(focus)[0], district: regionsOf(focus).length > 1 ? "" : focus.district } : undefined}>
    {/* 네이버 지도를 받지 못했을 때 */}
    <div className={g.map}>
      <KoreaMap even whole={!!chosen} catalog={catalog} schools={none} campuses={none} results={results} everywhere={all} quiet={false}
        region={at.region} district={at.district} focus={focus?.region === "전국" ? undefined : focus} select={p => pick(String(p.id))} covered={false}
        choose={pickPlace}/>
    </div></NaverNation></div>}
    {tools}
  </div>;
}

/** 공고의 신청 기간, 분야, 주관기관과 운영사. 확인하지 못한 칸은 "확인 전" */
export function Hosts({ notice }: { notice: NonNullable<Item["notice"]> }) {
  const [role, setRole] = useState<Role>();
  useEffect(() => {
    let live = true;
    loadGraph().then(graph => { if (live) setRole(graph?.roleOf(notice)); });
    return () => { live = false; };
  }, [notice]);
  const runs = [...new Map(role?.runs.map(r => [orgKey(r.org.name), r.org.name])).values()];
  const lead = role?.lead?.name || notice.host || notice.agency;
  return <dl className={g.hosts}>
    {(notice.semas || notice.fanfan || notice.kocca) && <div><dt>자료 출처</dt><dd>{notice.source}</dd></div>}
    {notice.kocca && <div><dt>사업번호</dt><dd>{notice.kocca.number}</dd></div>}
    {notice.semas?.businessStart && <div><dt>사업 시작일</dt><dd>{notice.semas.businessStart}</dd></div>}
    <div><dt>{noticeMonth(notice) ? "공고 시기" : "신청 기간"}</dt><dd>{[notice.period, openWord(notice) && openWord(notice) + " 모집"].filter(Boolean).join(" · ")}</dd></div>
    {notice.form && <div><dt>지원 분야</dt><dd>{fieldsOf(notice)}</dd></div>}
    {!notice.highlights && <div><dt>지원 대상</dt><dd>{notice.target || "공고문 확인"}</dd></div>}
    <div><dt>주관기관</dt><dd>{lead || "확인 전"}{lead && notice.by && <small>{notice.by}</small>}</dd></div>
    <div><dt>운영사</dt><dd>{runs.length > 4 ? <>{runs.slice(0, 3).join(" · ")} 외 {runs.length - 3}곳</>
      : runs.join(" · ") || (role?.open ? "모집 중" : "확인 전")}{!runs.length && role?.place && <small>{role.place}</small>}</dd></div>
    {notice.contact && <div><dt>문의</dt><dd>{notice.contact}</dd></div>}
  </dl>;
}
