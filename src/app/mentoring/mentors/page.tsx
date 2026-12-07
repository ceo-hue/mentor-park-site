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
      <div>
        <div>
          <p className="motion-kicker">멘토 소개</p>
          <h1 className="motion-heading mt-1">
            <span className="title-gradient">함께할 멘토를 만나 보세요</span>
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-mute">멘토의 이력과 전문 분야를 확인하고 멘토링을 요청할 수 있습니다. 프로그램 일정 예약은 안내받은 링크와 비밀번호로 진행합니다.</p>
        </div>
      </div>

      <div className="mt-8 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
        {mentors.map((m) => (
          <article key={m.slug} className="motion-surface relative flex flex-col overflow-hidden has-[details[open]]:overflow-visible">
            <div className="holo relative flex h-16 items-end justify-between rounded-t-[inherit] px-5 pb-1.5">
              <span aria-hidden="true" className="dots absolute inset-0 rounded-t-[inherit] opacity-40" />
              <span aria-hidden="true" className="relative font-display text-4xl leading-none text-white/90">MENTOR</span>
              {/* 멘토 관리: 로그인했고 이 멘토를 관리할 수 있으면 바로 가기, 아니면 이 멘토로 로그인 */}
              {access && (access.role === "admin" || access.mentor.slug === m.slug) ? (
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
              )}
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
                <Link href={`/mentoring/mentors/${m.slug}`} className="inline-flex min-h-11 items-center justify-center rounded-full bg-planet-ink px-2 text-center text-sm font-bold text-white hover:brightness-110">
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
