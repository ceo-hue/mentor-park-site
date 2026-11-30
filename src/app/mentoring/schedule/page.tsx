import type { Metadata } from "next";
import Link from "next/link";
import { getStore, publicSlots } from "@/lib/mentoring/store";
import { defaultMentor, findMentor, mentors } from "@/content/mentors";
import { BookingPanel } from "../BookingPanel";

// 예약 상태가 바로 보이도록 매번 새로 그린다
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "일정 예약 | 온에어플래닛 멘토링" };

export default async function SchedulePage({ searchParams }: { searchParams: Promise<{ mentor?: string }> }) {
  const mentor = findMentor((await searchParams).mentor) ?? defaultMentor;
  const store = getStore();
  const slots = store ? await publicSlots(store, mentor.slug) : null;

  return (
    <main className="mx-auto max-w-6xl px-5 pt-8 md:px-8">
      <p className="motion-kicker">일정 예약</p>
      <h1 className="motion-heading mt-1">
        <span className="title-gradient">가능한 시간을 골라 매칭을 신청하세요</span>
      </h1>

      {/* 1. 멘토 선택 */}
      <section className="mt-6">
        <p className="text-xs font-bold text-mute">멘토 선택</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {mentors.map((m) => {
            const on = m.slug === mentor.slug;
            return (
              <Link
                key={m.slug}
                href={`/mentoring/schedule?mentor=${m.slug}`}
                aria-current={on ? "true" : undefined}
                className={`flex items-center gap-3 rounded-2xl border py-2 pl-2 pr-4 transition ${on ? "border-ink bg-ink text-white shadow-lg" : "border-ink/10 bg-white hover:border-planet-ink"}`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={m.photo} alt="" width={600} height={800} className="h-12 w-9 rounded-lg object-cover" />
                <span>
                  <b className="block text-sm">{m.name} 멘토</b>
                  <span className={`text-[11px] font-semibold ${on ? "text-planet-soft" : "text-mute"}`}>{m.title}</span>
                </span>
              </Link>
            );
          })}
        </div>
        <Link href={`/mentoring/mentors/${mentor.slug}`} className="mt-2 inline-block text-xs font-bold text-planet-ink underline underline-offset-4">
          {mentor.name} 멘토 프로필 보기
        </Link>
      </section>

      {/* 2. 진행 순서 */}
      <ol className="mt-6 grid gap-2 text-sm sm:grid-cols-3">
        {[
          ["01", "날짜와 시간 선택", "파란 날짜가 멘토 가능일입니다"],
          ["02", "매칭 신청", "신청서를 작성하면 접수됩니다"],
          ["03", "멘토 확정", "확정되면 메일로 알려 드립니다"],
        ].map(([n, t, d]) => (
          <li key={n} className="flex items-center gap-3 rounded-2xl border border-ink/10 bg-white px-4 py-3">
            <span className="font-display text-2xl text-planet">{n}</span>
            <span>
              <b className="block">{t}</b>
              <span className="text-xs text-mute">{d}</span>
            </span>
          </li>
        ))}
      </ol>

      {/* 3. 달력과 신청서 */}
      <section id="booking" className="mt-5 scroll-mt-24">
        {slots ? (
          <BookingPanel key={mentor.slug} mentor={mentor.slug} mentorName={mentor.name} slots={slots} />
        ) : (
          <div className="motion-surface p-8 text-center">
            <p className="text-lg font-black">예약 시스템을 준비하고 있습니다</p>
            <p className="mt-2 text-sm text-mute">급한 일정은 {mentor.email}로 연락해 주세요.</p>
          </div>
        )}
      </section>
    </main>
  );
}
