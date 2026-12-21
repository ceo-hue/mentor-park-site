"use client";

import { useEffect, useId, useMemo, useState } from "react";
import { askedTerm, loadGlossary, matcher, pieces, type Glossary, type Matcher, type Term } from "./glossary";
import styles from "./terms.module.css";

/** 용어사전을 한 번만 읽어 모든 글이 같이 쓴다 */
export function useGlossary() {
  const [glossary, setGlossary] = useState<Glossary | null>(null);
  useEffect(() => { let live = true; loadGlossary().then(g => { if (live) setGlossary(g); }); return () => { live = false; }; }, []);
  const m = useMemo(() => glossary ? matcher(glossary.terms) : null, [glossary]);
  return { glossary, matcher: m };
}

/** 용어 카드: 한 줄 뜻 · 쉬운 설명 · 실전 팁 · 연관 용어 (누르면 그 용어로 바뀜) */
export function TermCard({ term, m, onPick, onClose, id }: {
  term: Term; m: Matcher | null; onPick: (t: Term) => void; onClose?: () => void; id?: string;
}) {
  const related = term.rel.map(r => m?.byName.get(r.toLowerCase())).filter((t): t is Term => !!t && t !== term);
  return <aside className={styles.card} id={id} aria-label={`용어 ${term.term}`}>
    <header>
      <small>용어사전</small>
      <b>{term.term}</b>{term.en && term.en !== term.term && <span>{term.en}</span>}
      {onClose && <button type="button" onClick={onClose} aria-label="용어 설명 닫기">×</button>}
    </header>
    <p className={styles.summary}>{term.summary}</p>
    <p>{term.desc}</p>
    {term.tip && <p className={styles.tip}><em>실전 팁</em>{term.tip}</p>}
    {!!related.length && <div className={styles.rel}>{related.map(t =>
      <button type="button" key={t.term} onClick={() => onPick(t)}>{t.term}</button>)}</div>}
  </aside>;
}

/** 글 속 용어에 점선 밑줄. 누르면 글 바로 아래에 뜻이 열린다 */
export function Terms({ text, limit }: { text: string; limit?: number }) {
  const { matcher: m } = useGlossary();
  const [open, setOpen] = useState<Term | null>(null);
  const id = useId();
  const parts = useMemo(() => m ? pieces(text, m, limit) : [text], [text, m, limit]);
  return <>
    {parts.map((p, i) => typeof p === "string" ? p
      : <button key={i} type="button" className={styles.term} aria-expanded={open === p.term} aria-controls={id}
        onClick={() => setOpen(open === p.term ? null : p.term)}>{p.text}</button>)}
    {open && <TermCard id={id} term={open} m={m} onPick={setOpen} onClose={() => setOpen(null)} />}
  </>;
}

/** 검색창에 "SAFE가 뭐야"처럼 용어를 물으면 목록 맨 위에 답 카드 */
export function AskedTerm({ query }: { query: string }) {
  const { matcher: m } = useGlossary();
  const asked = useMemo(() => m ? askedTerm(query, m) : undefined, [query, m]);
  const [picked, setPicked] = useState<{ query: string; term: Term } | null>(null);
  const term = picked?.query === query ? picked.term : asked;
  if (!term) return null;
  return <div className={styles.asked}><TermCard term={term} m={m} onPick={t => setPicked({ query, term: t })} /></div>;
}
