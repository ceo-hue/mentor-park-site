"use client";

import { useState } from "react";
import type { FanfanNotice } from "@/lib/support/fanfandaero";
import { getStatus } from "../catalog";
import styles from "../spaces/spaces.module.css";

const groups = ["전체", "최신 게시판", "지난 자료"] as const;
const flat = (value: string) => value.toLowerCase().replace(/[\s∙·ㆍ]/g, "");

export default function Notices({ notices, minute }: { notices: FanfanNotice[]; minute: string }) {
  const [query, setQuery] = useState("");
  const [year, setYear] = useState("");
  const [target, setTarget] = useState("");
  const [group, setGroup] = useState<string>("전체");
  const [limit, setLimit] = useState(20);
  const years = [...new Set(notices.map(p => p.start?.slice(0, 4)).filter(Boolean))].sort().reverse();
  const targetsOf = (p: FanfanNotice) => p.target.split(/[,/]/).map(t => t.trim()).filter(Boolean);
  const targets = [...new Set(notices.flatMap(targetsOf))].sort();
  const terms = query.trim().split(/\s+/).map(flat);
  const matches = notices.filter(p => {
    if (year && !p.start?.startsWith(year)) return false;
    if (target && !targetsOf(p).includes(target)) return false;
    const text = flat([p.name, p.fanfan.code, p.region, p.target, p.fanfan.type, p.host, p.benefit].join("|"));
    return terms.every(word => text.includes(word));
  });
  const select = (key: string) => key === "전체" ? matches :
    matches.filter(p => (p.fanfan.state === "archive") === (key === "지난 자료"));
  const results = select(group);
  return <>
    <div className={styles.filters} role="search">
      <input type="search" value={query} aria-label="사업명, 지역, 기관 또는 사업 코드 검색" placeholder="사업명, 지역, 기관 또는 사업 코드 검색"
        onChange={e => { setQuery(e.target.value); setLimit(20); }} />
      <select aria-label="모집 시작 연도" value={year} onChange={e => { setYear(e.target.value); setLimit(20); }}>
        <option value="">전체 연도</option>
        {years.map(y => <option key={y} value={y}>{y}년</option>)}
      </select>
      <select aria-label="지원 대상" value={target} onChange={e => { setTarget(e.target.value); setLimit(20); }}>
        <option value="">모든 지원 대상</option>
        {targets.map(t => <option key={t}>{t}</option>)}
      </select>
    </div>
    <div className="flex flex-wrap gap-2" role="group" aria-label="자료 구분">
      {groups.map(g => <button key={g} aria-pressed={group === g}
        className="rounded-full border border-[#c3cee3] bg-white px-4 py-2 text-sm font-semibold aria-pressed:bg-[#142854] aria-pressed:text-white"
        onClick={() => { setGroup(g); setLimit(20); }}>{g} {select(g).length}</button>)}
    </div>
    <div className={styles.count}>
      <strong role="status">공고 {results.length}건</strong>
      {(query || target || year || group !== "전체") && <button onClick={() => {
        setGroup("전체"); setQuery(""); setYear(""); setTarget(""); setLimit(20);
      }}>초기화</button>}
    </div>
    {!results.length && <p>조건에 맞는 공고가 없습니다. 검색어나 지원 대상을 바꿔 보세요.</p>}
    {results.slice(0, limit).map(p => <article key={p.id}>
      <a href={p.url} target="_blank" rel="noopener noreferrer" className="block px-5 py-4">
        <div className="mb-2 flex flex-wrap justify-between gap-2 text-sm font-semibold text-[#24549a]">
          <span>{p.fanfan.type} · {p.target}</span>
          <span>{p.fanfan.state === "archive" ? "지난 자료" : getStatus(p, minute)} · 원문 ↗</span>
        </div>
        <strong className="text-lg">{p.name}</strong>
        <div className="mt-1 flex flex-wrap gap-x-5 text-sm text-[#586983]">
          <span>모집 {p.period}</span><span>{p.region} · {p.host}</span><span>사업 코드 {p.fanfan.code}</span>
        </div>
      </a>
    </article>)}
    {limit < results.length && <button className={styles.more} onClick={() => setLimit(limit + 20)}>공고 더 보기 ↓</button>}
  </>;
}
