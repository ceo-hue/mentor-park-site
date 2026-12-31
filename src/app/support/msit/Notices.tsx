"use client";

import { useMemo, useState } from "react";
import type { MsitRecord } from "@/lib/support/msit-page";
import styles from "../spaces/spaces.module.css";

const flat = (s: string) => s.toLowerCase().replace(/[\s·ㆍ-]/g, "");
const pageSize = 25;

export default function Notices({ records }: { records: MsitRecord[] }) {
  const [query, setQuery] = useState("");
  const [year, setYear] = useState("");
  const [dept, setDept] = useState("");
  const [limit, setLimit] = useState(pageSize);
  const data = useMemo(() => ({
    years: [...new Set(records.map(r => r[1].slice(0, 4)))].sort().reverse(),
    departments: [...new Set(records.map(r => r[3]).filter(Boolean))].sort((a, b) => a.localeCompare(b, "ko")),
    words: records.map(row => flat(row.join("|"))),
  }), [records]);
  const terms = query.trim().split(/\s+/).map(flat);
  const results = records.filter(([, posted, , department], i) =>
    (!year || posted.startsWith(year)) && (!dept || department === dept) &&
    terms.every(term => data.words[i].includes(term)));

  return <>
    <div className={styles.filters} role="search">
      <input type="search" value={query} aria-label="공고명, 담당 부서 또는 게시물 번호 검색" placeholder="공고명, 담당 부서 또는 게시물 번호 검색"
        onChange={e => { setQuery(e.target.value); setLimit(pageSize); }} />
      <select aria-label="게시 연도" value={year} onChange={e => { setYear(e.target.value); setLimit(pageSize); }}>
        <option value="">전체 연도</option>
        {data.years.map(y => <option value={y} key={y}>{y}년</option>)}
      </select>
      <select aria-label="담당 부서" value={dept} onChange={e => { setDept(e.target.value); setLimit(pageSize); }}>
        <option value="">모든 담당 부서</option>
        {data.departments.map(value => <option key={value}>{value}</option>)}
      </select>
    </div>
    <div className={styles.count}>
      <strong role="status">공고 {results.length.toLocaleString("ko-KR")}건</strong>
      {(query || year || dept) && <button onClick={() => { setQuery(""); setYear(""); setDept(""); setLimit(pageSize); }}>초기화</button>}
    </div>
    {!results.length && <p>조건에 맞는 공고가 없습니다. 검색어나 필터를 바꿔 보세요.</p>}
    {results.slice(0, limit).map(([id, posted, name, department]) => <article key={id}>
      <a href={"https://www.msit.go.kr/bbs/view.do?sCode=user&mId=311&mPid=121&bbsSeqNo=100&nttSeqNo=" + id}
        target="_blank" rel="noopener noreferrer" className="block px-5 py-4">
        <div className="mb-2 flex flex-wrap justify-between gap-2 text-sm font-semibold text-[#24549a]">
          <span>{department || "과학기술정보통신부"}</span><span>원문 및 첨부파일 ↗</span>
        </div>
        <strong className="text-lg">{name}</strong>
        <div className="mt-1 flex flex-wrap gap-x-5 text-sm text-[#586983]">
          <span>게시일 {posted}</span><span>게시물 번호 {id}</span>
        </div>
      </a>
    </article>)}
    {limit < results.length && <button className={styles.more} onClick={() => setLimit(limit + pageSize)}>공고 더 보기 ↓</button>}
  </>;
}
