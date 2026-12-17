"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { useMember } from "@/components/member/useMember";

export type CrewChip = { key: string; name: string; live: boolean; mentors: string[] };
export type CrewItem = { slug: string; card: ReactNode };

/**
 * 멘토단 목록 (예전 멘토 보기와 같은 카드). 위의 행사 칩을 고르면 그 행사에 함께하는 멘토만 밝게 남는다.
 */
export function Crew({ chips, items }: { chips: CrewChip[]; items: CrewItem[] }) {
  const [picked, setPicked] = useState<string>();
  const on = chips.find((c) => c.key === picked);
  return (
    <>
      {chips.length > 0 && (
        <div className="mt-5 flex gap-2 overflow-x-auto pb-1" role="group" aria-label="행사로 멘토 보기">
          <Chip on={!picked} onClick={() => setPicked(undefined)}>전체 멘토</Chip>
          {chips.map((c) => (
            <Chip key={c.key} on={picked === c.key} live={c.live} onClick={() => setPicked((k) => (k === c.key ? undefined : c.key))}>{c.name}</Chip>
          ))}
        </div>
      )}
      <div id="apply" className="mt-6 grid scroll-mt-28 gap-5 md:grid-cols-2 lg:grid-cols-3">
        {items.map((it) => (
          <div key={it.slug} data-on={!on || on.mentors.includes(it.slug)} className="transition-opacity data-[on=false]:opacity-30">
            {it.card}
          </div>
        ))}
      </div>
    </>
  );
}

function Chip({ on, live, onClick, children }: { on: boolean; live?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={on}
      className={`inline-flex min-h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 text-sm font-bold transition ${
        on ? "border-planet-ink bg-planet-ink text-white" : "border-ink/15 bg-white text-ink/75 hover:border-planet-ink hover:text-planet-ink"}`}>
      {live && <span aria-hidden="true" className={`size-1.5 rounded-full ${on ? "bg-white" : "bg-[#e5484d]"}`} />}
      {children}
    </button>
  );
}

/** 카드 오른쪽 위: 멘토 본인(또는 운영)이 로그인했으면 관리로, 아니면 로그인으로 */
export function CardCorner({ slug }: { slug: string }) {
  const member = useMember();
  const cls = "relative mb-1 inline-flex min-h-8 items-center gap-1 rounded-full px-3 text-xs shadow-sm backdrop-blur";
  if (member && (member.role === "admin" || member.role === "mentor")) {
    return <Link href={member.role === "mentor" ? member.home : `/mentoring/admin?mentor=${slug}`} className={`${cls} bg-white/85 font-black text-ink hover:bg-white hover:text-planet-ink`}>멘토 관리 <span aria-hidden="true">→</span></Link>;
  }
  if (member) return null;
  return <Link href="/mentoring/login" className={`${cls} bg-white/70 font-bold text-ink/70 hover:bg-white hover:text-ink`}><span aria-hidden="true">🔒</span> 멘토 로그인</Link>;
}
