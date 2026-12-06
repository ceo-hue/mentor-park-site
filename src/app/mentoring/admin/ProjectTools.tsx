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
              className={`inline-flex min-h-10 items-center gap-1.5 rounded-xl px-3.5 text-xs font-bold transition-colors ${on ? "holo text-planet-ink shadow-sm" : "bg-sky-0 text-ink hover:bg-sky-1"}`}
            >
              <span aria-hidden="true">{t.icon}</span>
              {t.label}
              {t.badge && <span className={`rounded-full px-1.5 text-[10px] tabular-nums ${on ? "bg-white/80" : "bg-white text-mute"}`}>{t.badge}</span>}
            </button>
          );
        })}
      </div>
      {current ? (
        <div id={`tool-panel-${current.id}`} role="tabpanel" aria-label={current.label} className="@container border-t border-ink/10">
          <div className="holo holo-dots flex flex-wrap items-start justify-between gap-3 border-b border-ink/10 px-3 py-3 sm:px-4">
            <div className="min-w-0">
              <p className="text-sm font-black"><span aria-hidden="true">{current.icon}</span> {current.label}</p>
              <p className="mt-0.5 text-xs text-ink/70">{current.hint}</p>
            </div>
            <button type="button" onClick={() => setActive(null)} className="inline-flex min-h-9 items-center rounded-xl border border-ink/15 bg-white px-3 text-xs font-bold hover:border-planet-ink">닫기</button>
          </div>
          <div className="p-3 sm:p-4">{current.node}</div>
        </div>
      ) : (
        <p className="border-t border-ink/10 px-4 py-2.5 text-xs text-mute">필요한 도구를 누르면 여기에 펼쳐집니다.</p>
      )}
    </div>
  );
}
