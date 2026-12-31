"use client";

import { useEffect, useMemo, useState } from "react";
import type { Building, Room } from "@/lib/support/spaces";
import { regions } from "../investors/finder";
import styles from "./spaces.module.css";

function Rooms({ building }: { building: Building }) {
  const [rooms, setRooms] = useState<Room[]>();
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    fetch("/support/spaces/rooms?building=" + building.id, { signal: controller.signal })
      .then(response => {
        if (!response.ok) throw Error();
        return response.json();
      })
      .then(data => setRooms(data))
      .catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [building.id, retry]);

  return <div className={styles.rooms}>
    <div className={styles.links}>
      <a href={"https://map.naver.com/p/search/" + encodeURIComponent(building.address)} target="_blank" rel="noreferrer">지도에서 보기 ↗</a>
      {building.home && <a href={building.home} target="_blank" rel="noreferrer">센터 홈페이지 ↗</a>}
    </div>
    {failed ? <p role="alert">공간 정보를 불러오지 못했어요. <button onClick={() => { setFailed(false); setRetry(retry + 1); }}>다시 시도</button></p>
      : !rooms ? <p role="status">공간 정보를 불러오는 중…</p>
      : !rooms.length ? <p>등록된 공간이 없습니다.</p>
      : <>
        <p>입주 가능 여부와 실제 비용은 센터에 확인해 주세요.</p>
        <div className={styles.table}>
          <table>
            <caption className="sr-only">{building.name} {building.building} 공간 목록</caption>
            <thead><tr><th>공간명</th><th>전용면적</th><th>임대료</th><th>보증금</th><th>예약 상태</th></tr></thead>
            <tbody>{rooms.map(room => <tr key={room.id}>
              <th scope="row">{room.name || "이름 미등록"}<small>{room.type}</small></th>
              <td>{room.area == null ? "—" : room.area + "㎡"}</td>
              <td>{won(room.rent)}</td><td>{won(room.deposit)}</td>
              <td>{room.status || "미등록"}</td>
            </tr>)}</tbody>
          </table>
        </div>
      </>}
  </div>;
}

const won = (n: number | null) => n == null ? "—" : n.toLocaleString("ko-KR") + "원";
const normalize = (s: string) => s.toLowerCase().replace(/\s/g, "");

export default function Finder({ items, initialRegion }: { items: Building[]; initialRegion: string }) {
  const [query, setQuery] = useState("");
  const [region, setRegion] = useState(initialRegion);
  const [category, setCategory] = useState("");
  const [opened, setOpened] = useState<number>();
  const [limit, setLimit] = useState(20);
  const categories = useMemo(() => [...new Set(items.map(b => b.category).filter(Boolean))], [items]);
  const results = useMemo(() => {
    const words = query.trim().toLowerCase().split(/\s+/);
    return items.filter(b => {
      if (region && b.region !== region || category && b.category !== category) return false;
      const text = normalize([b.region, b.name, b.building, b.address, b.category].join("|"));
      return words.every(word => text.includes(word));
    });
  }, [items, query, region, category]);

  function resetList() {
    setOpened(undefined);
    setLimit(20);
  }

  return <>
    <div className={styles.filters} role="search">
      <input type="search" aria-label="센터명, 건물명, 주소 검색" placeholder="센터명, 건물명, 주소 검색" value={query}
        onChange={e => { setQuery(e.target.value); resetList(); }} />
      <select aria-label="지역" value={region} onChange={e => { setRegion(e.target.value); resetList(); }}>
        <option value="">전국</option>
        {regions.map(r => <option key={r}>{r}</option>)}
      </select>
      <select aria-label="센터 유형" value={category} onChange={e => { setCategory(e.target.value); resetList(); }}>
        <option value="">모든 센터 유형</option>
        {categories.map(c => <option key={c}>{c}</option>)}
      </select>
    </div>
    <div className={styles.count}>
      <strong role="status">센터 {new Set(results.map(b => b.centerId)).size}곳 · 건물 {results.length}개</strong>
      {(query || region || category) && <button onClick={() => { setQuery(""); setRegion(""); setCategory(""); resetList(); }}>초기화</button>}
    </div>
    {!results.length && <p>조건에 맞는 센터가 없습니다. 다른 지역이나 검색어를 선택해 주세요.</p>}
    {results.slice(0, limit).map(b => <article key={b.id}>
      <button className={styles.summary} aria-expanded={opened === b.id} onClick={() => setOpened(opened === b.id ? undefined : b.id)}>
        <span className={styles.place}>{b.region}</span>
        <span>
          <strong>{b.name}</strong>
          {b.building && b.building !== b.name && <span>{b.building}</span>}
          <small>{b.address}</small>
        </span>
        <span className={styles.amount}>{b.count == null ? "공간 보기" : "등록 공간 " + b.count + "개"}</span>
        <span aria-hidden="true">{opened === b.id ? "−" : "+"}</span>
      </button>
      {opened === b.id && <Rooms building={b} />}
    </article>)}
    {limit < results.length && <button className={styles.more} onClick={() => setLimit(limit + 20)}>건물 더 보기 ↓</button>}
  </>;
}
