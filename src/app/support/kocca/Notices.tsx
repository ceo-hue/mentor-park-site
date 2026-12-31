"use client";

import { useState } from "react";
import type { KoccaNotice } from "@/lib/support/kocca";
import { getStatus, statuses } from "../catalog";
import styles from "../spaces/spaces.module.css";

const flat = (s: string) => s.toLowerCase().replace(/[\s-]/g, "");

export default function Notices({ notices, minute }: { notices: KoccaNotice[]; minute: string }) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [status, setStatus] = useState("");
  const categories = [...new Set(notices.map(p => p.kocca.category).filter(Boolean))];
  const terms = query.trim().split(/\s+/).map(flat);
  const results = notices.filter(p => {
    if (category && p.kocca.category !== category) return false;
    if (status && getStatus(p, minute) !== status) return false;
    const text = flat([p.name, p.kocca.number, p.kocca.category, p.form, p.target, p.benefit].join("|"));
    return terms.every(term => text.includes(term));
  });

  return <>
    <div className={styles.filters} role="search">
      <input type="search" value={query} aria-label="공고명 또는 사업번호 검색" placeholder="공고명 또는 사업번호 검색"
        onChange={e => setQuery(e.target.value)} />
      <select aria-label="공고 분류" value={category} onChange={e => setCategory(e.target.value)}>
        <option value="">전체 분류</option>
        {categories.map(value => <option key={value}>{value}</option>)}
      </select>
      <select aria-label="접수 상태" value={status} onChange={e => setStatus(e.target.value)}>
        <option value="">모든 접수 상태</option>
        {statuses.map(value => <option key={value}>{value}</option>)}
      </select>
    </div>
    <div className={styles.count}>
      <strong role="status">공고 {results.length}건</strong>
      {(query || category || status) && <button onClick={() => { setQuery(""); setCategory(""); setStatus(""); }}>초기화</button>}
    </div>
    {!results.length && <p>{notices.length ? "조건에 맞는 공고가 없습니다. 검색어나 필터를 바꿔 보세요." : "현재 게시된 지원사업 공고가 없습니다."}</p>}
    {results.map(p => <article key={p.id}>
      <a href={p.url} target="_blank" rel="noopener noreferrer" className="block px-5 py-4">
        <div className="mb-2 flex flex-wrap justify-between gap-2 text-sm font-semibold text-[#24549a]">
          <span>{p.kocca.category} · {p.kocca.number}</span><span>{getStatus(p, minute)} · 원문 ↗</span>
        </div>
        <strong className="text-lg">{p.name}</strong>
        <div className="mt-1 flex flex-wrap gap-x-5 text-sm text-[#586983]">
          <span>접수 {p.period}{p.end && !p.kocca.time && " · 마감 시각은 원문 확인"}</span>
          {p.kocca.posted && <span>공고일 {p.kocca.posted}</span>}
        </div>
      </a>
    </article>)}
  </>;
}
