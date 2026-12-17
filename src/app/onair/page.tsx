import type { Metadata } from "next";
import Link from "next/link";
import ServiceMenu from "@/app/support/ServiceMenu";
import PrimaryNav from "@/app/support/PrimaryNav";
import { ScrollUnlock } from "@/app/mentoring/ScrollUnlock";
import { LogoMark } from "@/components/ui/LogoMark";
import { AccountLinks } from "@/components/member/AccountLinks";
import { formatCount } from "@/app/support/catalog";
import { eventDate } from "@/app/mentoring/events/format";
import { plaza } from "@/lib/site/onair";
import Plaza from "./Plaza";

// 티켓 · 숫자는 들어올 때마다 새로 센다
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "ON AIR 광장 | 온에어플래닛",
  description: "지금 온에어플래닛에서 열리고 있는 행사와 멘토단, 다가올 일정과 지나온 기록을 한곳에서 봅니다.",
  alternates: { canonical: "/onair" },
  openGraph: { title: "ON AIR 광장 | 온에어플래닛", url: "/onair" },
};

/** 광장에서 각자 시작하는 길 */
const ROLES = [
  { name: "방문자", line: "처음 오셨다면", next: "지금 열린 행사 참여하기", href: "#live" },
  { name: "참여 기업", line: "기업 · 예비창업", next: "로그인하고 멘토 상담 요청", href: "/mentoring/login" },
  { name: "멘토단", line: "온에어플래닛 멘토", next: "로그인하고 내 멘토링 관리", href: "/mentoring/login" },
  { name: "함께하는 기관", line: "기관 담당자", next: "로그인하고 진행 현황 보기", href: "/mentoring/login" },
];

export default async function OnAirPage() {
  const p = await plaza();
  const live = p.events.filter((e) => e.state === "live").length;
  const stats = [
    { value: p.stats.mentors, unit: "명", label: "활동 멘토", href: "#crew" },
    { value: live, unit: "개", label: "지금 열린 행사", href: "#live" },
    { value: p.stats.requestsWeek, unit: "건", label: "이번 주 멘토 상담 · 요청", href: "#crew" },
    { value: p.stats.activeProjects, unit: "개", label: "진행 중인 멘토링 프로젝트", href: "#crew" },
    { value: p.stats.openPrograms, unit: "건", label: "지금 접수 중인 지원사업", href: "/support" },
  ].filter((s): s is typeof s & { value: number } => s.value !== null);

  return (
    <main className="min-h-dvh bg-[radial-gradient(ellipse_at_top_left,rgba(255,90,110,0.16),transparent_55%),radial-gradient(ellipse_at_top_right,#271c3a,transparent_60%)] bg-[#060b18] px-5 pb-20 text-white md:px-12">
      <ScrollUnlock />
      <div className="mx-auto max-w-6xl">
        <header className="flex items-center justify-between border-b border-white/15 py-5">
          <Link href="/" className="flex items-center gap-2 font-display text-base sm:text-xl"><LogoMark className="w-8 brightness-0 invert sm:w-11" />ONAIR PLANET</Link>
          <div className="flex items-center gap-3 sm:gap-5">
            <PrimaryNav dark action={false} />
            <AccountLinks role pillClass="whitespace-nowrap rounded-full bg-[#e9f3ff] px-4 py-2 text-sm font-bold text-[#0b1530] transition hover:brightness-110" />
            <ServiceMenu dark />
          </div>
        </header>

        <section className="py-12 sm:py-16">
          <p className="inline-flex items-center gap-2 rounded-full border border-[#ff5a6e]/50 bg-[#ff5a6e]/10 px-3 py-1 font-mono text-xs font-bold tracking-[.2em] text-[#ff9aa6]">
            <span className="relative flex size-2"><span className="absolute inline-flex size-full animate-ping rounded-full bg-[#ff5a6e] opacity-70 motion-reduce:animate-none" /><span className="relative inline-flex size-2 rounded-full bg-[#ff5a6e]" /></span>
            ON AIR · {eventDate(p.today)}
          </p>
          <h1 className="mt-4 text-4xl font-bold tracking-tight md:text-6xl">ON AIR 광장</h1>
          <p className="mt-5 max-w-2xl break-keep text-sm leading-relaxed text-[#c1cde1] md:text-lg">
            지금 온에어플래닛에서 열리고 있는 행사와 멘토단, 다가올 일정과 지나온 기록을 한곳에 모았어요. 만나고 싶은 멘토가 있다면 그 멘토가 함께하는 행사에 참여하세요.
          </p>
          <div className="mt-6 flex flex-wrap gap-2">
            <a href="#live" className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-[#ff5a6e] px-5 text-sm font-black text-white hover:brightness-110">지금 열린 행사 보기 <span aria-hidden="true">↓</span></a>
            <Link href="/universe" className="inline-flex min-h-11 items-center gap-2 rounded-full border border-white/25 bg-white/5 px-4 text-sm font-bold hover:border-[#94f4e3] hover:text-[#94f4e3]">
              <span aria-hidden="true" className="grid size-5 place-items-center rounded-full bg-[conic-gradient(#9eeaff,#e1b4ff,#ffd7a2,#9eeaff)] text-[10px] text-[#0b1427]">3D</span>
              광장을 3D 우주로 보기 <span aria-hidden="true">→</span>
            </Link>
          </div>

          {/* 오늘의 광장 소식: 숫자만 (이름 · 연락처 없이) */}
          <h2 className="sr-only">오늘의 광장 소식</h2>
          <ul className="mt-10 grid grid-cols-2 gap-3 md:grid-cols-5">
            {stats.map((s) => (
              <li key={s.label}>
                <a href={s.href} className="block h-full rounded-2xl border border-white/12 bg-white/[0.04] p-4 transition hover:border-white/35">
                  <span className="block text-2xl font-bold md:text-3xl">{formatCount(s.value)}<span className="ml-0.5 text-sm font-semibold text-[#b9c8df]">{s.unit}</span></span>
                  <span className="mt-1 block break-keep text-xs text-[#a9b9d2]">{s.label}</span>
                </a>
              </li>
            ))}
          </ul>
        </section>

        <Plaza events={p.events} mentors={p.mentors} />

        {/* 광장에서 시작하기: 각자의 다음 걸음 */}
        <section aria-labelledby="start-title" className="border-t border-white/10 py-10">
          <p className="font-mono text-[11px] tracking-[.25em] text-[#ffd27a]">START HERE</p>
          <h2 id="start-title" className="mt-2 text-2xl font-bold tracking-tight md:text-3xl">광장에서 시작하기</h2>
          <ul className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {ROLES.map((r) => (
              <li key={r.name}>
                <a href={r.href} className="block h-full rounded-2xl border border-white/12 bg-white/[0.03] p-5 transition hover:border-white/40">
                  <p className="text-xs text-[#93a6c4]">{r.line}</p>
                  <p className="mt-1 text-lg font-bold">{r.name}</p>
                  <p className="mt-3 text-sm font-bold text-[#ffd27a]">{r.next} →</p>
                </a>
              </li>
            ))}
          </ul>
          <p className="mt-4 text-xs text-[#8fa3c2]">처음이신가요? 로그인 화면에서 회원가입도 할 수 있어요. 행사 참가 신청은 로그인 없이 할 수 있어요.</p>
        </section>
      </div>
    </main>
  );
}
