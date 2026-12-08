import type { Metadata } from "next";
import Link from "next/link";
import { eventPath, featuredEvents } from "@/content/events";
import { mentorLoginOptions, mentors } from "@/content/mentors";
import { managementAccess } from "@/lib/mentoring/auth";
import { mentorsReady } from "@/lib/mentoring/store";
import { EventBanner } from "../events/EventBanner";
import { MentorCard } from "../MentorCard";
import { MentorLoginForm } from "../MentorLoginForm";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "멘토 소개 | 온에어플래닛 멘토링" };

export default async function MentorsPage() {
  const [access] = await Promise.all([managementAccess(), mentorsReady()]);
  const featured = featuredEvents();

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
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-mute">멘토의 이력과 전문 분야를 확인하고 멘토링을 요청할 수 있습니다. 프로그램 일정 예약은 안내받은 링크와 비밀번호로 진행합니다.</p>
      </div>

      <div className="mt-8 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
        {mentors.map((m) => (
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
    </main>
  );
}
