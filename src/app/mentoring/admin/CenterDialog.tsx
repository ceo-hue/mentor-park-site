"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

const outline = "inline-flex min-h-10 items-center justify-center rounded-xl border border-ink/15 bg-white px-3 text-xs font-bold hover:border-planet-ink disabled:opacity-60";

/** 메일 보내기 · 프로젝트 도구 창: 화면 가운데에 뜬다 */
export function CenterDialog({ title, label, hint, wide = false, onClose, children }: { title: ReactNode; label: string; hint?: string; wide?: boolean; onClose: () => void; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { if (dialog.current && !dialog.current.open) dialog.current.showModal(); }, []);
  return (
    <dialog ref={dialog} onClose={onClose} aria-label={label} className={`m-auto max-h-[calc(100dvh-2rem)] ${wide ? "w-[min(60rem,calc(100%-1.5rem))]" : "w-[min(46rem,calc(100%-1.5rem))]"} max-w-none overflow-y-auto rounded-3xl border border-ink/10 bg-white p-0 text-ink shadow-xl backdrop:bg-ink/45`}>
      <header className="holo holo-dots sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-ink/10 px-4 py-3.5 sm:px-6">
        <div className="min-w-0">
          <h3 className="text-lg font-black">{title}</h3>
          {hint && <p className="mt-0.5 text-xs text-ink/70">{hint}</p>}
        </div>
        <button type="button" onClick={() => dialog.current?.close()} className={outline}>닫기</button>
      </header>
      <div className="p-4 sm:p-6">{children}</div>
    </dialog>
  );
}

/** 누르면 화면 가운데 창을 여는 버튼 (프로젝트 제목 옆 '설정' 등). 창은 body에 열려 펼침 줄(summary) 안에서도 안전하다 */
export function DialogButton({ label, heading = label, icon, hint, className = "", children }: { label: string; /** 창 제목 (없으면 버튼 글자) */ heading?: string; icon?: string; hint?: string; className?: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setOpen(true);
        }}
        className={className}
      >
        {icon && <span aria-hidden="true">{icon}</span>}
        {label}
      </button>
      {/* 창은 body로 내보낸다: 펼침 줄(summary) 안에 두면 창 안을 누를 때 프로젝트가 접힌다 */}
      {open && createPortal(
        <CenterDialog wide label={heading} title={<>{icon && <span aria-hidden="true">{icon} </span>}{heading}</>} hint={hint} onClose={() => setOpen(false)}>
          <div className="@container">{children}</div>
        </CenterDialog>,
        document.body,
      )}
    </>
  );
}
