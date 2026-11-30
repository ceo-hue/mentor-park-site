import type { Metadata } from "next";
import Link from "next/link";
import { mentors } from "@/content/mentors";

export const metadata: Metadata = { title: "멘토 소개 | 온에어플래닛 멘토링" };

export default function MentorsPage() {
  return (
    <main className="mx-auto max-w-6xl px-5 pt-8 md:px-8">
      <p className="motion-kicker">멘토 소개</p>
      <h1 className="motion-heading mt-1">
        <span className="title-gradient">함께할 멘토를 만나 보세요</span>
      </h1>
      <p className="mt-3 max-w-2xl text-sm leading-relaxed text-mute">멘토의 이력과 전문 분야를 확인하고, 일정 예약에서 가능한 시간에 매칭을 신청하세요.</p>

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
              <div className="mt-5 flex gap-2 pt-1 md:mt-auto">
                <Link href={`/mentoring/mentors/${m.slug}`} className="flex-1 rounded-full border border-ink/15 bg-white py-2.5 text-center text-sm font-bold hover:border-planet-ink hover:text-planet-ink">
                  프로필 보기
                </Link>
                <Link href={`/mentoring/schedule?mentor=${m.slug}`} className="flex-1 rounded-full bg-ink py-2.5 text-center text-sm font-bold text-white hover:bg-planet-ink">
                  일정 예약 →
                </Link>
              </div>
            </div>
          </article>
        ))}
      </div>
    </main>
  );
}
