import { useState } from "react";
import { InstitutionName } from "./institutions/InstitutionCards";
import { orgKey, proof, type Org, type Role } from "./relations";
import type { Campus } from "./schools";
import styles from "./operators.module.css";

/** 처음에 보이는 운영사 수 */
const few = 12;

/**
 * 상세의 운영사 칸. 서너 곳까지는 한 곳씩(누르면 연락처 카드), 많으면 알약으로.
 * 대학은 그 대학 화면으로, 다른 기관은 그 기관이 맡은 사업으로 이어진다. 모르면 "확인 전"
 */
export function Operators({ role, region, campuses, others, open, seek }: {
  role: Role; region: string; campuses: Campus[]; others: (org: Org) => boolean; open: (c: Campus) => void; seek: (name: string) => void;
}) {
  const [all, setAll] = useState(false);
  const runs = [...new Map(role.runs.map(r => [r.org, r])).values()];
  const campusOf = (org: Org) => campuses.find(c => c.id === org.site);
  if (!runs.length) return <>{role.open ? "모집 중" : "확인 전"}{role.place && !role.open && <small className={styles.note}>{role.place}</small>}</>;

  if (runs.length < 5) return <ul className={styles.few}>{runs.map(run => {
    const campus = campusOf(run.org), notes = [run.part, run.place && !orgKey(run.org.name).includes(orgKey(run.place)) ? run.place : "", run.lead && run.lead !== role.lead ? `주관 ${run.lead.name}` : "", proof(run)];
    return <li key={run.org.id}>
      {campus ? <button type="button" className={styles.link} onClick={() => open(campus)}>{run.org.name}</button> : <InstitutionName name={run.org.name} region={run.org.region ?? region} />}
      {notes.some(Boolean) && <small>{notes.filter(Boolean).join(" · ")}</small>}
      {!campus && others(run.org) && <button type="button" className={styles.more} onClick={() => seek(run.org.name)}>맡은 사업 보기</button>}
    </li>;
  })}</ul>;

  const kinds = new Set(runs.map(proof)), shown = all ? runs : runs.slice(0, few);
  return <div className={styles.many}>
    <p><b>{runs.length}</b>곳{kinds.size === 1 && <small>{[...kinds][0]}</small>}</p>
    <div>
      {shown.map(({ org }) => { const campus = campusOf(org); return <button type="button" key={org.id} onClick={() => campus ? open(campus) : seek(org.name)}>{org.name}{org.region && org.region !== "전국" && <small>{org.region}</small>}</button>; })}
      {runs.length > few && <button type="button" className={styles.more} aria-expanded={all} onClick={() => setAll(!all)}>{all ? "접기" : "더 보기"}</button>}
    </div>
  </div>;
}
