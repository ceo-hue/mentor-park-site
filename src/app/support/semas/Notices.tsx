"use client";

import { useState } from "react";
import type { SemasNotice } from "@/lib/support/semas";
import styles from "../spaces/spaces.module.css";

const normalize = (s: string) => s.toLowerCase().replace(/\s/g, "");

export default function Notices({ notices }: { notices: SemasNotice[] }) {
  const [query, setQuery] = useState("");
  const [year, setYear] = useState("");
  const [type, setType] = useState("");
  const [limit, setLimit] = useState(20);
  const years = [...new Set(notices.map(p => p.semas.receptionYear))].sort().reverse();
  const types = [...new Set(notices.map(p => p.target))].sort((a, b) => a.localeCompare(b, "ko"));
  const words = query.trim().toLowerCase().split(/\s+/);
  const results = notices.filter(p => {
    if (type && !p.target.split("/").includes(type) && p.target !== type) return false;
    if (year && p.semas.receptionYear !== year) return false;
    const text = normalize([p.name, p.target, p.semas.serial, p.region, p.district].join("|"));
    return words.every(word => text.includes(word));
  });

  return <>
    <div className={styles.filters} role="search">
      <input type="search" value={query} aria-label="공고명 또는 공고 일련번호 검색" placeholder="공고명 또는 공고 일련번호 검색"
        onChange={event => { setQuery(event.target.value); setLimit(20); }} />
      <select aria-label="접수 시작 연도" value={year} onChange={event => { setYear(event.target.value); setLimit(20); }}>
        <option value="">전체 연도</option>
        {years.map(y => <option value={y} key={y}>{y}년</option>)}
      </select>
      <select aria-label="모집 유형" value={type} onChange={event => { setType(event.target.value); setLimit(20); }}>
        <option value="">모든 모집 유형</option>
        {types.map(t => <option key={t}>{t}</option>)}
      </select>
    </div>
    <div className={styles.count}>
      <strong role="status">공고 {results.length}건</strong>
      {(type || year || query) && <button onClick={() => { setType(""); setYear(""); setQuery(""); setLimit(20); }}>초기화</button>}
    </div>
    {!results.length && <p>조건에 맞는 공고가 없습니다. 검색어나 모집 유형을 바꿔 보세요.</p>}
    {results.slice(0, limit).map(p => <article key={p.id}>
      <a href={p.url} target="_blank" rel="noopener noreferrer" className="block px-5 py-4">
        <div className="mb-2 flex flex-wrap justify-between gap-2 text-sm font-semibold text-[#24549a]">
          <span>{p.target}</span><span>소상공인24 원문 ↗</span>
        </div>
        <strong className="text-lg">{p.name}</strong>
        <div className="mt-1 flex flex-wrap gap-x-5 text-sm text-[#586983]"><span>접수 {p.period}</span>
          <span>사업 시작일 {p.semas.businessStart}</span><span>일련번호 {p.semas.serial}</span></div>
      </a>
    </article>)}
    {limit < results.length && <button className={styles.more} onClick={() => setLimit(limit + 20)}>공고 더 보기 ↓</button>}
  </>;
}
