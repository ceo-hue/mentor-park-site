import type { Metadata } from "next";
import Link from "next/link";
import { mentorLoginOptions, mentors } from "@/content/mentors";
import { managementAccess } from "@/lib/mentoring/auth";
import { MentorLoginForm } from "../MentorLoginForm";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "멘토 소개 | 온에어플래닛 멘토링" };

export default async function MentorsPage() {
  const access = await managementAccess();

  return (
    <main className="mx-auto max-w-6xl px-5 pt-10 md:px-8 md:pt-12">
      <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
        <div>
          <p className="motion-kicker">멘토 소개</p>
          <h1 className="motion-heading mt-1">
            <span className="title-gradient">함께할 멘토를 만나 보세요</span>
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-mute">멘토의 이력과 전문 분야를 확인하고 멘토링을 요청할 수 있습니다. 프로그램 일정 예약은 안내받은 링크와 비밀번호로 진행합니다.</p>
        </div>
        {access ? (
          <Link href="/mentoring/admin" className="w-fit shrink-0 rounded-full border border-ink/15 bg-white px-4 py-2 text-sm font-bold hover:border-planet-ink hover:text-planet-ink">
            멘토 관리
          </Link>
        ) : (
          <details className="group w-full max-w-sm shrink-0 md:w-72">
            <summary className="flex w-fit cursor-pointer list-none items-center gap-2 rounded-full border border-ink/15 bg-white px-4 py-2 text-sm font-bold hover:border-planet-ink hover:text-planet-ink md:ml-auto [&::-webkit-details-marker]:hidden">
              멘토 로그인
              <span aria-hidden="true" className="text-mute group-open:hidden">+</span>
              <span aria-hidden="true" className="hidden text-mute group-open:inline">−</span>
            </summary>
            <div className="motion-surface mt-3 p-4">
              <MentorLoginForm mentors={mentorLoginOptions} />
            </div>
          </details>
        )}
      </div>

      <div className="mt-8 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
        {mentors.map((m) => (
          <article key={m.slug} className="motion-surface flex flex-col overflow-hidden">
            <div className="holo relative flex h-16 items-end overflow-hidden px-5 pb-1.5" aria-hidden="true">
              <span className="font-display text-4xl leading-none text-white/90">MENTOR</span>
              <span className="dots absolute inset-0 opacity-40" />
            </div>
            <div className="flex flex-1 flex-col p-5">
              <div className="flex items-center gap-4">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={m.photo} alt={`${m.name} 멘토 사진`} width={600} height={800} className="h-24 w-[4.5rem] shrink-0 rounded-xl object-cover shadow-md" />
                <div>
                  <p className="text-2xl font-black tracking-tight">{m.name}</p>
                  <p className="mt-0.5 text-sm font-bold text-planet-ink">{m.title}</p>
                </div>
              </div>
              <p className="mt-4 text-sm leading-relaxed text-mute">{m.summary}</p>
              <ul className="mt-3 flex flex-wrap gap-1.5">
                {m.tags.map((t) => (
                  <li key={t} className="rounded-full border border-ink/10 bg-sky-0 px-2.5 py-0.5 text-xs font-bold">
                    {t}
                  </li>
                ))}
              </ul>
              <div className="mt-auto grid grid-cols-2 gap-2 pt-5">
                <Link href={`/mentoring/mentors/${m.slug}`} className="inline-flex min-h-11 items-center justify-center rounded-full bg-ink px-2 text-center text-sm font-bold text-white hover:bg-planet-ink">
                  프로필 보기 →
                </Link>
                <Link href={`/mentoring/mentors/${m.slug}/inquiry`} className="inline-flex min-h-11 items-center justify-center rounded-full border border-planet-ink/25 bg-sky-1 px-2 text-center text-sm font-bold text-planet-ink hover:border-planet-ink hover:bg-sky-2">
                  멘토링 요청
                </Link>
              </div>
            </div>
          </article>
        ))}
      </div>
    </main>
  );
}
