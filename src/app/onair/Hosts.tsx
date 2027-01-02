import { useEffect, useState } from "react";
import { openWord, noticeMonth } from "../support/catalog";
import { loadGraph, orgKey, type Role } from "../support/relations";
import { fieldsOf } from "./benefits";
import type { Item } from "./directory";
import g from "./grants.module.css";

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
