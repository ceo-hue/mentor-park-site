import type { RefObject } from "react";
import { Icon } from "./Icon";
import f from "./search.module.css";

/** 광장 전체 검색. 첫 화면과 검색 결과의 맨 위에 있다 */
export function SearchBox({input, query, search, close}: {
  input: RefObject<HTMLInputElement | null>; query: string; search: (text: string) => void;
  /** 검색 결과를 볼 때만: 찾기 전 화면으로 돌아간다 */
  close?: () => void;
}) {
  return <form className={f.field} role="search"
    onSubmit={e => { e.preventDefault(); if (input.current?.value) search(input.current.value); input.current?.blur(); }}
    onKeyDown={e => { if (e.key === "Escape" && close) { e.preventDefault(); close(); } }}>
    <Icon name="search" size={20}/>
    <input type="search" enterKeyHint="search" ref={input} placeholder="지원사업, 글, 멘토 검색" aria-label="광장 통합 검색"
      defaultValue={query} maxLength={100} onChange={e => search(e.target.value)}/>
    {close && <button type="button" aria-label="검색 닫기" onClick={close}><Icon name="close" size={18}/></button>}
  </form>;
}
