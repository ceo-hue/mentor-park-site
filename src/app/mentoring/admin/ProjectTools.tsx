"use client";

import { useState, type ReactNode } from "react";

export type ProjectTool = { id: string; label: string; icon: string; hint: string; badge?: string; node: ReactNode };

/** 프로젝트 카드 아래 도구 모음: 같은 모양의 탭 한 줄, 고른 도구 하나만 아래에 펼친다 */
export function ProjectTools({ tools }: { tools: ProjectTool[] }) {
  const [active, setActive] = useState<string | null>(null);
  const current = tools.find((t) => t.id === active);
  return (
    <div className="rounded-2xl border border-ink/10 bg-white">
      <div role="tablist" aria-label="프로젝트 도구" className="flex flex-wrap gap-1.5 p-2">
        {tools.map((t) => {
          const on = t.id === active;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={on}
              aria-controls={`tool-panel-${t.id}`}
              onClick={() => setActive(on ? null : t.id)}
              className={`inline-flex min-h-10 items-center gap-1.5 rounded-xl px-3.5 text-xs font-bold transition-colors ${on ? "bg-ink text-white" : "bg-sky-0 text-ink hover:bg-sky-1"}`}
            >
              <span aria-hidden="true">{t.icon}</span>
              {t.label}
              {t.badge && <span className={`rounded-full px-1.5 text-[10px] tabular-nums ${on ? "bg-white/20" : "bg-white text-mute"}`}>{t.badge}</span>}
            </button>
          );
        })}
      </div>
      {current ? (
        <div id={`tool-panel-${current.id}`} role="tabpanel" className="@container border-t border-ink/10 p-3 sm:p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-mute">{current.hint}</p>
            <button type="button" onClick={() => setActive(null)} className="text-xs font-bold text-mute hover:text-ink">닫기</button>
          </div>
          {current.node}
        </div>
      ) : (
        <p className="border-t border-ink/10 px-4 py-2.5 text-xs text-mute">필요한 도구를 누르면 여기에 펼쳐집니다.</p>
      )}
    </div>
  );
}
