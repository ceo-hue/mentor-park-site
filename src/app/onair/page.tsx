import type { Metadata } from "next";
import Link from "next/link";
import { eventPath } from "@/content/events";
import { findMentor, type Mentor } from "@/content/mentors";
import { EventBanner } from "@/app/mentoring/events/EventBanner";
import { eventDate } from "@/app/mentoring/events/format";
import { MentorCard } from "@/app/mentoring/MentorCard";
import SpaceLink from "@/app/universe/SpaceLink";
import { formatCount } from "@/app/support/catalog";
import { plaza, type PlazaEvent } from "@/lib/site/onair";
import { CardCorner, Crew } from "./Crew";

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
  const byKey = new Map(p.events.map((e) => [e.key, e]));
  const live = p.events.filter((e) => e.state === "live");
  const past = p.events.filter((e) => e.state === "past").sort((a, b) => b.date.localeCompare(a.date));
  const stats = [
    { value: p.stats.mentors, unit: "명", label: "활동 멘토" },
    { value: live.length, unit: "개", label: "지금 열린 행사" },
    { value: p.stats.requestsWeek, unit: "건", label: "이번 주 멘토 상담 · 요청" },
    { value: p.stats.activeProjects, unit: "개", label: "진행 중인 멘토링 프로젝트" },
    { value: p.stats.openPrograms, unit: "건", label: "지금 접수 중인 지원사업", href: "/support" },
  ].filter((s): s is typeof s & { value: number } => s.value !== null);

  // 멘토마다 함께하는 행사, 그리고 만날 수 있는 곳 (지금 열린 행사 → 다가올 행사)
  const eventsOf = new Map<string, PlazaEvent[]>();
  for (const e of p.events) for (const s of e.mentors) eventsOf.set(s, [...(eventsOf.get(s) ?? []), e]);
  const chips = [...live, ...p.events.filter((e) => e.state === "upcoming"), ...past]
    .filter((e) => e.mentors.length > 0)
    .map((e) => ({ key: e.key, name: e.name, live: e.state === "live", mentors: e.mentors }));
  const shown = p.mentors.map((m) => findMentor(m.slug)).filter((m): m is Mentor => Boolean(m));

  return (
    <main className="mx-auto max-w-6xl px-5 pt-10 md:px-8 md:pt-12">
      {/* ON AIR: 오늘 광장의 숫자 (이름 · 연락처 없이) */}
      <section aria-labelledby="onair-title">
        <p className="inline-flex items-center gap-2 rounded-full bg-white px-3 py-1 text-xs font-black tracking-[0.12em] text-[#d93a48] shadow-sm ring-1 ring-ink/10">
          <span className="relative flex size-2"><span className="absolute inline-flex size-full animate-ping rounded-full bg-[#e5484d] opacity-70 motion-reduce:animate-none" /><span className="relative inline-flex size-2 rounded-full bg-[#e5484d]" /></span>
          ON AIR 광장 · {eventDate(p.today)}
        </p>
        <h2 id="onair-title" className="sr-only">오늘의 광장 소식</h2>
        <ul className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-5">
          {stats.map((s) => {
            const body = (
              <>
                <span className="block text-2xl font-black tracking-tight md:text-3xl">{formatCount(s.value)}<span className="ml-0.5 text-sm font-bold text-mute">{s.unit}</span></span>
                <span className="mt-1 block break-keep text-xs font-semibold text-mute">{s.label}</span>
              </>
            );
            return (
              <li key={s.label} className="motion-surface p-4">
                {s.href ? <Link href={s.href} className="block hover:text-planet-ink">{body}</Link> : body}
              </li>
            );
          })}
        </ul>
      </section>

      {/* 지금 열린 행사 · 다가올 행사: 예전 행사 배너 그대로, 아래에 남은 티켓 */}
      {p.banners.length > 0 && (
        <div id="live" className="mt-8 scroll-mt-28 space-y-4">
          {p.banners.map((e) => {
            const t = byKey.get(e.slug)?.tickets;
            return (
              <div key={e.slug}>
                <EventBanner event={e} href={eventPath(e.slug)} />
                {t && t.open && (
                  <Link href={eventPath(e.slug)} className="mx-3 -mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-b-2xl border border-t-0 border-ink/10 bg-white px-4 pb-3 pt-4 text-sm hover:text-planet-ink">
                    <span className="inline-flex items-center gap-1.5 font-black text-[#d93a48]"><span aria-hidden="true" className="size-1.5 rounded-full bg-[#e5484d]" />ON AIR · 멘토 요청 티켓</span>
                    <span className="font-bold">{t.left === null ? `${t.total}장` : <><b className="text-base">{t.left}</b> / {t.total}장 남음</>}</span>
                    <span className="text-xs text-mute">{t.until.slice(5).replace("-", ".")} 마감</span>
                    {t.left !== null && (
                      <span aria-hidden="true" className="h-1.5 min-w-24 flex-1 overflow-hidden rounded-full bg-sky-1">
                        <span className="block h-full rounded-full bg-planet-ink" style={{ width: `${(t.left / t.total) * 100}%` }} />
                      </span>
                    )}
                  </Link>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* 멘토단: 예전 멘토 보기 그대로 + 어디서 만날 수 있는지 */}
      <section id="crew" aria-labelledby="crew-title" className="mt-10 scroll-mt-28">
        <h1 id="crew-title" className="motion-heading">
          <span className="title-gradient">함께할 멘토를 만나 보세요</span>
        </h1>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-mute">멘토의 이력과 전문 분야를 확인하고 상담을 신청할 수 있습니다. 만나고 싶은 멘토가 있다면 그 멘토가 함께하는 행사에 참여하세요. 행사를 고르면 그 행사의 멘토가 보입니다.</p>
        <SpaceLink to="mentor" label="고민에 맞는 멘토를 3D로 찾기" className="mt-4" />
        <Crew
          chips={chips}
          items={shown.map((m) => {
            const mine = eventsOf.get(m.slug) ?? [];
            const meet = mine.find((e) => e.state === "live") ?? mine.find((e) => e.state === "upcoming");
            const note = (meet || mine.length > 0) && (
              <div className="rounded-xl bg-sky-0 px-3 py-2.5 text-xs ring-1 ring-ink/5">
                {meet && (
                  <p className="flex flex-wrap items-center gap-1.5">
                    {meet.state === "live" && <span className="rounded-full bg-[#fde8e9] px-2 py-0.5 text-[11px] font-black text-[#c0313d]">지금 만날 수 있어요</span>}
                    <Link href={meet.href} className="font-black text-planet-ink hover:underline">{meet.name}에서 만나기 →</Link>
                  </p>
                )}
                {mine.length > 0 && <p className={`${meet ? "mt-1.5 " : ""}leading-relaxed text-mute`}>함께한 행사 · {mine.map((e) => e.name).join(", ")}</p>}
              </div>
            );
            return { slug: m.slug, card: <MentorCard m={m} corner={<CardCorner slug={m.slug} />} note={note || undefined} /> };
          })}
        />
      </section>

      {/* 지나온 기록 */}
      {past.length > 0 && (
        <section aria-labelledby="record-title" className="mt-14">
          <h2 id="record-title" className="text-2xl font-black tracking-tight">지나온 기록</h2>
          <p className="mt-2 text-sm text-mute">온에어플래닛이 함께해 온 행사와 강의예요.</p>
          <ul className="motion-surface mt-5 divide-y divide-ink/10 px-5">
            {past.map((e) => (
              <li key={e.key}>
                <Link href={e.href} target={e.external ? "_blank" : undefined} rel={e.external ? "noopener noreferrer" : undefined}
                  className="grid gap-1 py-4 hover:text-planet-ink sm:grid-cols-[9rem_1fr_auto] sm:items-center sm:gap-4">
                  <span className="text-xs font-bold text-planet-ink">{e.when}</span>
                  <span className="min-w-0"><b className="break-keep">{e.name}</b><span className="mt-0.5 block truncate text-sm text-mute">{e.line}</span></span>
                  <span className="text-xs text-mute">{e.mentors.length > 0 ? `멘토 ${e.mentors.length}명 · ` : ""}{e.external ? "기록 보기 ↗" : "기록 보기 →"}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* 광장에서 시작하기 */}
      <section aria-labelledby="start-title" className="mt-14">
        <h2 id="start-title" className="text-2xl font-black tracking-tight">광장에서 시작하기</h2>
        <ul className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {ROLES.map((r) => (
            <li key={r.name}>
              <a href={r.href} className="motion-surface block h-full p-5 transition hover:ring-planet-ink/40">
                <p className="text-xs font-semibold text-mute">{r.line}</p>
                <p className="mt-1 text-lg font-black">{r.name}</p>
                <p className="mt-3 text-sm font-bold text-planet-ink">{r.next} →</p>
              </a>
            </li>
          ))}
        </ul>
        <p className="mt-4 text-xs text-mute">처음이신가요? 로그인 화면에서 회원가입도 할 수 있어요. 행사 참가 신청은 로그인 없이 할 수 있어요.</p>
      </section>
    </main>
  );
}
