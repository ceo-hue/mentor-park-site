import type { Metadata } from "next";
import Link from "next/link";
import { findMentor, mentors, type Mentor } from "@/content/mentors";
import { schedulePath } from "@/lib/mentoring/access";
import { ScheduleSheet } from "../ScheduleSheet";

// 예약 상태가 바로 보이도록 매번 새로 그린다
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "일정 예약 | 온에어플래닛 멘토링" };

function MentorIdentity({ mentor }: { mentor: Mentor }) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={mentor.photo} alt="" width={600} height={800} className="h-14 w-11 shrink-0 rounded-lg bg-sky-1 object-cover" />
      <div className="min-w-0">
        <p className="font-bold">{mentor.name} 멘토</p>
        <p className="mt-0.5 text-xs leading-relaxed text-mute sm:text-sm">{mentor.title}</p>
      </div>
    </div>
  );
}

export default async function SchedulePage({ searchParams }: { searchParams: Promise<{ mentor?: string | string[] }> }) {
  const { mentor: selected } = await searchParams;
  const mentor = findMentor(typeof selected === "string" ? selected : undefined);

  return (
    <main className="mx-auto max-w-6xl px-5 pb-3 pt-9 md:px-8 md:pt-12">
      <h1 className="motion-heading">일정 예약</h1>

      {mentor ? (
        <div className="mt-5 flex flex-wrap items-center justify-between gap-x-5 gap-y-3 rounded-2xl border border-ink/10 bg-white p-3.5 sm:mt-6 sm:px-5">
          <MentorIdentity mentor={mentor} />
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            {mentors.length > 1 && (
              <Link href="/mentoring/schedule" className="inline-flex min-h-10 items-center text-sm font-semibold text-mute hover:text-planet-ink">
                멘토 변경
              </Link>
            )}
            <Link href={`/mentoring/mentors/${mentor.slug}`} aria-label={`${mentor.name} 멘토 프로필 보기`} className="inline-flex min-h-10 items-center gap-2 rounded-lg px-2.5 text-sm font-bold text-planet-ink transition-colors hover:bg-sky-1">
              프로필 보기 <span aria-hidden="true">↗</span>
            </Link>
          </div>
        </div>
      ) : (
        <section aria-labelledby="schedule-mentors" className="mt-6">
          <h2 id="schedule-mentors" className="text-base font-bold">일정을 확인할 멘토를 선택해 주세요.</h2>
          <ul className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {mentors.map((m) => (
              <li key={m.slug}>
                <Link href={schedulePath(m.slug)} className="flex h-full items-center justify-between gap-3 rounded-2xl border border-ink/10 bg-white p-3.5 transition-colors hover:border-planet-ink hover:bg-white/75 sm:p-4">
                  <MentorIdentity mentor={m} />
                  <span aria-hidden="true" className="shrink-0 text-planet-ink">→</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {mentor && (
        <div id="booking" className="mt-4 scroll-mt-24 sm:mt-5">
          <ScheduleSheet mentor={mentor} />
        </div>
      )}
    </main>
  );
}
