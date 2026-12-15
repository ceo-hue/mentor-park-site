import type { Metadata } from "next";
import Link from "next/link";
import { eventPath, todayKST } from "@/content/events";
import { mentorLoginOptions, mentors } from "@/content/mentors";
import { managementAccess } from "@/lib/mentoring/auth";
import { mentorsReady } from "@/lib/mentoring/store";
import { EventBanner } from "../events/EventBanner";
import { siteSettings } from "@/lib/site/settings";
import { mentorHidden } from "@/lib/site/overrides";
import { publicFeaturedEvents } from "@/lib/site/custom-events";
import { MentorCard } from "../MentorCard";
import { MentorLoginForm } from "../MentorLoginForm";
import SpaceLink from "@/app/universe/SpaceLink";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "멘토 소개 | 온에어플래닛",
  description: "온에어플래닛 멘토의 이력과 전문 분야를 살펴보고 PMF 검증, IR 피칭, MVP 제작 멘토링을 요청하세요.",
  alternates: { canonical: "/mentoring/mentors" },
};

export default async function MentorsPage() {
  const [access, , settings] = await Promise.all([managementAccess(), mentorsReady(), siteSettings()]);
  const featured = publicFeaturedEvents(todayKST(), settings);
  // 사이트 관리에서 숨긴 멘토는 목록에서 뺀다 (관리자와 그 멘토 본인에게는 '숨김'으로 보인다)
  const shown = mentors.filter((m) => access?.role === "admin" || (access?.role === "mentor" && access.mentor.slug === m.slug) || !mentorHidden(m.slug, settings));

  return (
    <main className="mx-auto max-w-6xl px-5 pt-10 md:px-8 md:pt-12">
      {/* 안내 기간 중인 행사가 있으면 맨 위에 먼저 보여 준다 */}
      {featured.length > 0 && (
        <div className="mb-10 space-y-4">
          {featured.map((e) => (
            <EventBanner key={e.slug} event={e} href={eventPath(e.slug)} />
          ))}
        </div>
      )}

      <div>
        <h1 className="motion-heading">
          <span className="title-gradient">함께할 멘토를 만나 보세요</span>
        </h1>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-mute">멘토의 이력과 전문 분야를 확인하고 상담을 신청할 수 있습니다. 프로그램 일정 예약은 안내받은 링크와 비밀번호로 진행합니다.</p>
        <SpaceLink to="mentor" label="고민에 맞는 멘토를 3D로 찾기" className="mt-4" />
      </div>

      <div id="apply" className="mt-8 grid scroll-mt-28 gap-5 md:grid-cols-2 lg:grid-cols-3">
        {shown.map((m) => (
          <MentorCard
            key={m.slug}
            m={m}
            corner={
              // 멘토 관리: 로그인했고 이 멘토를 관리할 수 있으면 바로 가기, 아니면 이 멘토로 로그인
              access && (access.role === "admin" || access.mentor.slug === m.slug) ? (
                <Link
                  href={`/mentoring/admin?mentor=${m.slug}`}
                  className="relative mb-1 inline-flex min-h-8 items-center gap-1 rounded-full bg-white/85 px-3 text-xs font-black text-ink shadow-sm backdrop-blur hover:bg-white hover:text-planet-ink"
                >
                  {mentorHidden(m.slug, settings) && <span className="rounded-full bg-[#865510] px-1.5 text-[10px] text-white">숨김</span>}
                  멘토 관리 <span aria-hidden="true">→</span>
                </Link>
              ) : (
                <details className="group/login relative mb-1 self-end">
                  <summary className="inline-flex min-h-8 cursor-pointer list-none items-center gap-1 rounded-full bg-white/70 px-3 text-xs font-bold text-ink/70 shadow-sm backdrop-blur hover:bg-white hover:text-ink [&::-webkit-details-marker]:hidden">
                    <span aria-hidden="true">🔒</span> 멘토 로그인
                  </summary>
                  <div className="absolute right-0 top-full z-20 mt-2 w-72 rounded-2xl border border-ink/10 bg-white p-4 shadow-xl">
                    <p className="mb-2 text-xs font-bold text-mute">{m.name} 멘토 관리 화면으로 들어갑니다.</p>
                    <MentorLoginForm mentors={mentorLoginOptions.filter((x) => x.slug === m.slug)} selectedMentor={m.slug} />
                  </div>
                </details>
              )
            }
          />
        ))}
      </div>

      {/* 목록에서 숨긴 멘토도 들어올 수 있게: 카드와 상관없는 로그인 입구 */}
      {!access && (
        <p className="mt-8 text-center text-xs text-mute">
          멘토이신가요?{" "}
          <Link href="/mentoring/admin" className="font-bold text-ink underline underline-offset-4 hover:text-planet-ink">
            멘토 로그인
          </Link>
        </p>
      )}
    </main>
  );
}
