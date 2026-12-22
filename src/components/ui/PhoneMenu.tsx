"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import styles from "./phoneMenu.module.css";

/** 토글 오른쪽의 반짝이는 홀로그램 원 (열리면 화살표가 위로) */
export function FoldOrb({ open }: { open: boolean }) {
  return (
    <i className={`${styles.orb} ${open ? styles.open : ""}`} aria-hidden="true">
      <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="m4 6.3 4 4 4-4" /></svg>
    </i>
  );
}

/** 하나를 열면 열려 있던 다른 토글은 닫는다 */
const OPENED = "phone-menu-opened";

/**
 * 휴대폰에서만 한 줄로 접히는 메뉴 (관리 화면의 멘토 고르기 · 메뉴 · 설정 메뉴).
 * - 휴대폰: 지금 고른 것만 보이는 토글 한 줄. 누르면 아래로 펼쳐지고, 메뉴에서 링크를 고르면 닫힌다.
 * - 넓은 화면(sm 이상): 토글 없이 children이 그대로 보인다. foldWide를 켜면 넓은 화면에서도 접힌다.
 */
export function PhoneMenu({ name, icon, label, note, badge = 0, badgeLabel, foldWide = false, className = "", children }: {
  /** 무엇을 고르는 토글인지 (화면 읽기 프로그램용) */
  name: string;
  icon?: ReactNode;
  /** 지금 고른 것 */
  label: ReactNode;
  /** 옆의 작은 설명 */
  note?: ReactNode;
  /** 접혀 있어도 보여야 할 처리할 일 수 */
  badge?: number;
  badgeLabel?: string;
  /** 넓은 화면에서도 토글로 접는다 */
  foldWide?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    window.dispatchEvent(new CustomEvent(OPENED, { detail: id }));
    const other = (e: Event) => { if ((e as CustomEvent).detail !== id) setOpen(false); };
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      button.current?.focus();
    };
    window.addEventListener(OPENED, other);
    document.addEventListener("keydown", esc);
    return () => {
      window.removeEventListener(OPENED, other);
      document.removeEventListener("keydown", esc);
    };
  }, [open, id]);

  return (
    <div className={className}>
      <button
        ref={button}
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((x) => !x)}
        className={`flex min-h-12 w-full items-center gap-2.5 rounded-2xl bg-white py-1.5 pl-3 pr-2 text-left shadow-[0_6px_20px_-12px_rgba(10,15,28,0.35)] ${foldWide ? "sm:w-80" : "sm:hidden"}`}
      >
        {icon ?? (
          <svg viewBox="0 0 20 20" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true" className="shrink-0 text-planet-ink">
            <path d="M3 5.5h14M3 10h14M3 14.5h9" />
          </svg>
        )}
        <span className="sr-only">{name}: </span>
        <span className="truncate text-[15px] font-black text-ink">{label}</span>
        {note && <span className="shrink-0 text-xs text-mute">{note}</span>}
        <span className="ml-auto flex shrink-0 items-center gap-2">
          {badge > 0 && (
            <span className="grid h-5 min-w-5 place-items-center rounded-full bg-[#ff3d61] px-1.5 text-xs font-black text-white" aria-label={badgeLabel}>{badge}</span>
          )}
          <FoldOrb open={open} />
        </span>
      </button>
      <div
        id={id}
        onClick={(e) => { if ((e.target as Element).closest("a")) setOpen(false); }}
        className={`${open ? "mt-1.5 rounded-2xl bg-white p-2 shadow-[0_18px_40px_-22px_rgba(10,15,28,0.45)]" : "hidden"} ${foldWide ? "sm:p-4" : "sm:mt-0 sm:block sm:rounded-none sm:bg-transparent sm:p-0 sm:shadow-none"}`}
      >
        {children}
      </div>
    </div>
  );
}
