import Link from "next/link";
import type { ReactNode } from "react";
import type { Mentor } from "@/content/mentors";

/**
 * 멘토 카드 하나 (멘토 목록과 행사 페이지가 함께 쓴다).
 * - label: 머리 띠의 큰 영문 단어 (MENTOR · SPEAKER)
 * - corner: 머리 띠 오른쪽에 둘 것 (멘토 로그인·관리 바로 가기)
 * - note: 이름 아래 한 줄 (행사에서 맡은 순서 등)
 */
export function MentorCard({ m, label = "MENTOR", corner, note }: { m: Mentor; label?: string; corner?: ReactNode; note?: ReactNode }) {
  return (
    <article className="motion-surface relative flex flex-col overflow-hidden has-[details[open]]:overflow-visible">
      <div className="holo relative flex h-16 items-end justify-between rounded-t-[inherit] px-5 pb-1.5">
        <span aria-hidden="true" className="dots absolute inset-0 rounded-t-[inherit] opacity-40" />
        <span aria-hidden="true" className="relative font-display text-4xl leading-none text-white/90">{label}</span>
        {corner}
      </div>
      <div className="flex flex-1 flex-col p-5">
        <div className="flex items-center gap-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={m.photo} alt={`${m.name} 멘토 사진`} width={600} height={800} className="h-24 w-[4.5rem] shrink-0 rounded-xl object-cover shadow-md" />
          <div className="min-w-0">
            <p className="text-2xl font-black tracking-tight">{m.name}</p>
            <p className="mt-0.5 text-sm font-bold text-planet-ink">{m.title}</p>
          </div>
        </div>
        {note && <div className="mt-4">{note}</div>}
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
  );
}
