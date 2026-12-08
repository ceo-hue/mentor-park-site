"use client";

import { Fragment, useEffect, useState } from "react";

type Session = { start: string; end: string; title: string };

/** 한국 시간 { 날짜 YYYY-MM-DD, 시각 HH:MM:SS } */
function kst(now: number) {
  const iso = new Date(now + 9 * 3600_000).toISOString();
  return { date: iso.slice(0, 10), time: iso.slice(11, 19) };
}

/** 지금 행사 상태 한 줄: 남은 날 · 곧 시작 · 진행 중 순서 · 종료 */
function statusLine(date: string, sessions: Session[], now: { date: string; time: string }) {
  const hm = now.time.slice(0, 5);
  if (now.date < date) {
    const days = Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${now.date}T00:00:00Z`)) / 86_400_000);
    return `D-${days} · 곧 만나요`;
  }
  if (now.date > date) return "행사 종료 · 함께해 주셔서 감사합니다";
  const first = sessions[0];
  const last = sessions[sessions.length - 1];
  if (first && hm < first.start) return `오늘 ${first.start} ${first.title} 시작`;
  if (last && hm >= last.end) return "행사 종료 · 함께해 주셔서 감사합니다";
  const live = sessions.find((s) => s.start <= hm && hm < s.end);
  return live ? `지금 진행 중 · ${live.title}` : "오늘 진행 중";
}

/**
 * 첫 화면 아래 실시간 띠.
 * 모바일 입장권처럼 시계가 초 단위로 가고, 행사 정보가 옆으로 흐르고, 빛이 지나간다.
 * 화면 캡처가 아니라 '지금 열린 진짜 행사 화면'이라는 느낌을 준다.
 */
export function EventTicker({ date, sessions, items, top = false }: { date: string; sessions: Session[]; items: string[]; top?: boolean }) {
  const [now, setNow] = useState<{ date: string; time: string } | null>(null);
  useEffect(() => {
    const tick = () => setNow(kst(Date.now()));
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);

  // 맨 위 띠는 행사 소개만 흐르고, 아래 띠는 지금 상황을 맨 앞에 둔다
  const withStatus = !top && now !== null;
  const line = withStatus ? [statusLine(date, sessions, now), ...items] : items;
  const run = (copy: number) => (
    <div aria-hidden={copy > 0 || undefined} className="flex shrink-0 items-center">
      {line.map((t, i) => (
        <Fragment key={i}>
          <span className={`whitespace-nowrap px-4 text-sm font-black tracking-tight sm:text-[15px] ${i === 0 && withStatus ? "text-[#3fc8f4]" : "text-white"}`}>{t}</span>
          <span aria-hidden="true" className="text-xs text-[#4d58d8]">▶▶▶</span>
        </Fragment>
      ))}
    </div>
  );

  return (
    <div className={top ? "relative border-b border-[#3fc8f4]/35 bg-[#0e0b36]/90" : "relative border-y border-[#3fc8f4]/35 bg-[#0e0b36]/90"}>
      <div className={`flex items-stretch ${top ? "h-10" : "h-12"}`}>
        {/* 흐르는 행사 정보 + 마우스를 올리면 지나가는 유리 빛 */}
        <div className="group relative flex-1 overflow-hidden">
          <div className="marquee flex w-max items-center" style={{ height: "100%", animationDuration: top ? "40s" : "32s", animationDirection: top ? "reverse" : undefined }}>
            {run(0)}
            {run(1)}
          </div>
          <span aria-hidden="true" className="event-shine pointer-events-none absolute inset-y-0 left-0 w-16 opacity-0 transition-opacity duration-300 group-hover:opacity-100 bg-gradient-to-r from-transparent via-white/25 to-transparent" />
        </div>
      </div>
      {!top && <p className="sr-only">{now ? statusLine(date, sessions, now) : ""}</p>}
    </div>
  );
}

/**
 * 첫 화면 오른쪽 위 상태 표시 (바탕 없음).
 * 행사 당일: 깜박이는 빨간 점 + LIVE + 초 단위 시계 + "오늘 진행".
 * 다른 날: D-n · 지난 행사만.
 */
export function LiveStatus({ date, label }: { date: string; label: string }) {
  const [now, setNow] = useState<{ date: string; time: string } | null>(null);
  useEffect(() => {
    const tick = () => setNow(kst(Date.now()));
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);

  const live = now?.date === date;
  if (!live) {
    return (
      <span className="inline-flex min-h-8 shrink-0 items-center rounded-full px-3 text-xs font-black text-[#3fc8f4] ring-1 ring-[#3fc8f4]/50">
        {label}
      </span>
    );
  }
  return (
    <span className="inline-flex min-h-8 shrink-0 items-center gap-1.5 rounded-full py-1 pl-2.5 pr-3 sm:gap-2 ring-1 ring-[#e5304c]/60 shadow-[0_0_18px_-4px_rgba(229,48,76,0.7)]">
      <span className="relative flex h-2.5 w-2.5" aria-hidden="true">
        <span className="absolute inset-0 animate-ping rounded-full bg-[#e5304c] opacity-70" />
        <span className="relative h-2.5 w-2.5 rounded-full bg-[#ff3b5c]" />
      </span>
      <span className="text-[13px] font-black tracking-[0.12em] text-[#ff5a74] sm:tracking-[0.16em]">LIVE</span>
      <time className="text-[13px] font-bold tabular-nums text-white" aria-label="지금 시각 (한국 시간)">
        {now.time}
      </time>
      <span aria-hidden="true" className="h-3 w-px bg-white/25" />
      <span className="text-xs font-black text-[#3fc8f4]">{label}</span>
    </span>
  );
}
