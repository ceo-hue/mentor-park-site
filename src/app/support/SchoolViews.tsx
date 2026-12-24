import { useState } from "react";
import { Orb } from "@/components/ui/Orb";
import { firstTel } from "./institutions/institutions";
import { roles, type Campus } from "./schools";
import type { Entry } from "./catalog";
import page from "./support.module.css";
import strip from "./institutions/institutions.module.css";
import styles from "./schools.module.css";

const placeOf = (c: Campus) => c.region === "세종" ? "세종" : `${c.region} ${c.district}`;

/** 목록 위의 대학 줄. 누르면 그 대학이 맡은 지원이 열린다 */
export function SchoolStrip({ list, place, open }: { list: Campus[]; place: string; open: (c: Campus, trigger: HTMLButtonElement) => void }) {
  const [more, setMore] = useState<{ list?: Campus[]; n: number }>({ n: 12 });
  const n = more.list === list ? more.n : 12;
  if (!list.length) return null;
  return <section className={strip.strip} aria-label="대학">
    <h3>{place && `${place} `}대학 <span>{list.length}곳</span></h3>
    <ul>
      {list.slice(0, n).map(c => <li key={c.id}><button type="button" className={styles.card} onClick={e => open(c, e.currentTarget)}>
        <small>{placeOf(c)}</small><b>{c.name}</b>
        <span>{[...c.runs.map(r => roles[r].label), ...c.runs.length ? [] : ["자체 사업"]].slice(0, 2).join(" · ")}{c.count > 2 && ` 외 ${c.count - 2}`}</span>
      </button></li>)}
      {n < list.length && <li className={strip.moreItem}><button type="button" onClick={() => setMore({ list, n: n + 24 })}>{list.length - n}곳 더 보기<Orb small /></button></li>}
    </ul>
  </section>;
}

/** 대학 하나: 맡은 지원 → 운영 공고 → 연락처 */
export function SchoolDetail({ campus, entries, open }: { campus: Campus; entries: Entry[]; open: (entry: Entry) => void }) {
  const live = campus.notices.filter(p => p.status !== "마감"), past = campus.notices.length - live.length;
  const tel = campus.tel && firstTel(campus.tel);
  return <article className={page.detail}>
    <div className={page.meta}><span>대학</span><span>{placeOf(campus)}</span></div>
    <h2>{campus.name}</h2>
    {!!campus.runs.length && <section className={`${page.history} ${styles.runs}`}>
      <h3>맡은 지원 <b>{campus.runs.length}</b>건</h3>
      <ul>{campus.runs.map(key => {
        const { label, give, year, notice, kind = "시설" } = roles[key], entry = entries.find(p => p.id === notice);
        const text = <><time>{year ?? kind}</time><span><b>{label}</b><small>{give}</small></span></>;
        return <li key={key}>{entry ? <button type="button" onClick={() => open(entry)}>{text}<em>공고</em></button> : <div>{text}</div>}</li>;
      })}</ul>
    </section>}
    {!!campus.notices.length && <section className={page.history}>
      <h3>운영 공고 <b>{live.length}</b>건{!!past && <small className={styles.past}>지난 사업 {past}건</small>}</h3>
      <ol>{campus.notices.map(p => <li key={p.id}><button type="button" onClick={() => open(p)}>
        <span><b>{p.name}</b><small>{p.status}{p.period && ` · ${p.period}`}</small></span></button></li>)}</ol>
    </section>}
    <dl>
      {!!campus.place?.length && <div><dt>창업 시설</dt><dd>{campus.place.join("\n")}</dd></div>}
      {campus.tel && <div><dt>전화</dt><dd>{tel ? <a className={styles.tel} href={`tel:${tel}`}>{campus.tel}</a> : campus.tel}</dd></div>}
    </dl>
    {campus.home && <a className={page.open} href={campus.home} target="_blank" rel="noopener noreferrer">대학 홈페이지 ↗</a>}
  </article>;
}

/** 전국 사업을 맡은 대학들, 또는 이 공고를 내는 대학 */
export function SchoolChips({ title, list, open }: { title: string; list: Campus[]; open: (c: Campus) => void }) {
  if (!list.length) return null;
  return <section className={styles.hosts}>
    <h3>{title}{list.length > 1 && <> <b>{list.length}</b>곳</>}</h3>
    <div>{list.map(c => <button key={c.id} type="button" onClick={() => open(c)}>{c.name}<small>{c.region}</small></button>)}</div>
  </section>;
}
