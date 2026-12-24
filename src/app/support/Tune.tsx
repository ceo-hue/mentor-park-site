"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import planet from "@/components/ui/planet.module.css";
import styles from "./tune.module.css";

/** 초기화 · 다른 추천: 한 바퀴 도는 표시 */
export function Turn() {
  return <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M13.5 8a5.5 5.5 0 1 1-1.7-4M12.2 1.2v3h-3" />
  </svg>;
}

/** 고르는 칸 하나. on: 조건이 걸려 있으면 켜진다 */
export function Field({ label, value, on = !!value, disabled, onChange, children }: {
  label: string; value: string; on?: boolean; disabled?: boolean; onChange: (value: string) => void; children: ReactNode;
}) {
  return <label className={styles.field} data-on={on ? "" : undefined}>
    <span aria-hidden="true">{label}</span>
    <select aria-label={label} value={value} disabled={disabled} onChange={e => onChange(e.target.value)}>{children}</select>
    <svg viewBox="0 0 12 12" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m2.5 4.5 3.5 3.5 3.5-3.5" /></svg>
  </label>;
}

/**
 * 검색창 왼쪽의 조건 버튼. 누르면 검색창 위로 조건 창이 열린다 (AI 채팅창의 도구 메뉴처럼).
 * count: 지금 걸린 조건 수 · done: 아래 버튼 글자 (예: "결과 421건 보기") · reset: 조건 초기화
 */
export function Tune({ count, title, done, reset, children }: {
  count: number; title: string; done: string; reset?: () => void; children: ReactNode | ((close: () => void) => ReactNode);
}) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const id = useId();
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [open]);

  return (
    <div ref={box} className={styles.box}
      onKeyDown={e => { if (e.key === "Escape" && open) { e.stopPropagation(); setOpen(false); } }}>
      <button type="button" className={styles.toggle} data-fx="wave" aria-expanded={open} aria-controls={id}
        aria-label={`${title}${count ? ` · ${count}개 적용 중` : ""}`} title={title} onClick={() => setOpen(o => !o)}>
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
          <path d="M4 7h9M17 7h3M4 12h3M11 12h9M4 17h11M19 17h1" />
          <circle cx="15" cy="7" r="2" /><circle cx="9" cy="12" r="2" /><circle cx="17" cy="17" r="2" />
        </svg>
        {count > 0 && <b aria-hidden="true">{count}</b>}
      </button>
      {open && <div id={id} className={styles.panel} role="group" aria-label={title}>
        <div className={styles.top}>
          <p>{title}</p>
          {reset && count > 0 && <button type="button" className={styles.again} onClick={reset}><Turn />초기화</button>}
        </div>
        <div className={styles.body}>{typeof children === "function" ? children(() => setOpen(false)) : children}</div>
        <button type="button" className={`${planet.sky} ${planet.wide} ${styles.done}`} onClick={() => setOpen(false)}>{done}</button>
      </div>}
    </div>
  );
}
