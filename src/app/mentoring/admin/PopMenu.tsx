"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

/**
 * 누르면 아래로 열리는 메뉴 (고객관리의 '고객에게 보내기' · '고객리스트').
 * 밖을 누르거나 Esc를 누르면 닫힌다. 메뉴 안에서 고르면 close()로 닫는다.
 * 휴대폰에서는 메뉴가 버튼 줄(relative인 부모) 폭에 맞춰 열려 화면 밖으로 나가지 않는다.
 */
export function PopMenu({ label, active, menuLabel, width = "sm:w-[21rem]", align = "left", direction = "down", children }: {
  label: ReactNode;
  /** 무언가 골라져 있으면 버튼을 파스텔로 칠한다 */
  active: boolean;
  menuLabel: string;
  width?: string;
  align?: "left" | "right";
  /** 화면 아래쪽(떠 있는 막대)에서는 위로 연다 */
  direction?: "down" | "up";
  children: (close: () => void) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);
  return (
    <div ref={box} className="sm:relative">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className={`inline-flex min-h-10 items-center gap-1.5 whitespace-nowrap rounded-xl px-3 text-sm font-bold sm:px-3.5 ${active || open ? "holo text-planet-ink" : "bg-sky-0 text-ink hover:bg-sky-1"}`}
      >
        {label}
        <span aria-hidden="true" className={`text-xs transition-transform ${open ? "rotate-180" : ""} ${direction === "up" ? "-scale-y-100" : ""}`}>▾</span>
      </button>
      {open && (
        <div role="menu" aria-label={menuLabel} className={`absolute inset-x-2 z-30 ${direction === "up" ? "bottom-full mb-1.5" : "top-full mt-1.5"} sm:inset-x-auto ${align === "right" ? "sm:right-0" : "sm:left-0"} ${width} rounded-2xl border border-ink/10 bg-white p-1.5 shadow-[0_18px_40px_-18px_rgba(10,15,28,0.35)]`}>
          {children(() => setOpen(false))}
        </div>
      )}
    </div>
  );
}

/** 메뉴 한 줄 */
export const menuItem = (on: boolean) => `flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left ${on ? "holo text-planet-ink" : "hover:bg-sky-0"}`;
