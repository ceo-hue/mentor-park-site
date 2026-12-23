import { Orb } from "@/components/ui/Orb";
import Link from "next/link";
import type { ReactNode } from "react";
import type { Mentor } from "@/content/mentors";

type PublicMentor = Pick<Mentor, "slug" | "name" | "photo" | "title" | "summary" | "tags">;

/**
 * 멘토 카드 하나 (멘토 목록과 행사 페이지가 함께 쓴다).
 * - label: 머리 띠의 큰 영문 단어 (MENTOR · SPEAKER)
 * - corner: 머리 띠 오른쪽에 둘 것 (멘토 관리 바로 가기)
 * - note: 소개 아래 행사 안내
 */
export function MentorCard({ m, label = "MENTOR", corner, note }: { m: PublicMentor; label?: string; corner?: ReactNode; note?: ReactNode }) {
  const profile = `/mentoring/mentors/${m.slug}`;
  return (
    <article className="motion-surface relative flex flex-col overflow-hidden has-[details[open]]:overflow-visible">
      <div className="holo relative flex h-16 items-end justify-between rounded-t-[inherit] px-5 pb-1.5">
        <span aria-hidden="true" className="dots absolute inset-0 rounded-t-[inherit] opacity-40" />
        <span aria-hidden="true" className="relative font-display text-4xl leading-none text-white/90">{label}</span>
        {corner}
      </div>
      <div className="flex flex-1 flex-col p-5">
        <Link prefetch={false} href={profile} className="flex items-center gap-4 rounded-xl">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img loading="lazy" src={m.photo} alt={`${m.name} 멘토 사진`} width={600} height={800} className="h-24 w-[4.5rem] shrink-0 rounded-xl object-cover shadow-md" />
          <div className="min-w-0">
            <p className="text-2xl font-black tracking-tight">{m.name}</p>
            <p className="mt-0.5 text-sm font-bold text-planet-ink">{m.title}</p>
          </div>
        </Link>
        <p className="mt-4 mb-auto break-keep text-sm leading-relaxed text-mute">{m.summary}</p>
        {note && <div className="pt-4">{note}</div>}
        <ul className="mt-3 flex flex-wrap gap-1.5">
          {m.tags.map((t) => (
            <li key={t} className="rounded-full border border-ink/10 bg-sky-0 px-2.5 py-0.5 text-xs font-bold">
              {t}
            </li>
          ))}
        </ul>
        <div className="grid grid-cols-2 gap-2 pt-5">
          <Link prefetch={false} href={profile} className="inline-flex min-h-11 items-center justify-center rounded-full bg-[#112249] px-2 text-center text-sm font-bold text-white transition-colors hover:bg-[#1d3a7c]">
            프로필 보기<Orb small />
          </Link>
          <Link prefetch={false} href={`${profile}/inquiry`} className="inline-flex min-h-11 items-center justify-center rounded-full border border-[#112249]/20 bg-white px-2 text-center text-sm font-bold text-[#112249] transition-colors hover:border-[#112249]">
            상담 신청
          </Link>
        </div>
      </div>
    </article>
  );
}
