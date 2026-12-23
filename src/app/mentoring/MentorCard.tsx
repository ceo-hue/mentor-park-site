import planet from "@/components/ui/planet.module.css";
import Link from "next/link";
import type { ReactNode } from "react";
import type { Mentor } from "@/content/mentors";
import styles from "./mentor-card.module.css";

type PublicMentor = Pick<Mentor, "slug" | "name" | "photo" | "title" | "summary" | "tags">;

/**
 * 멘토 카드 하나. 머리(얼굴·이름)는 프로필 페이지처럼 은하수가 뜬 밤하늘, 몸은 흰 면이다.
 * 움직이지 않고, 나란한 카드끼리 은하수의 다른 자리를 보여 준다.
 * - corner: 이름 오른쪽 위에 둘 것 (관심 하트)
 * - note: 소개 아래 행사 안내
 */
export function MentorCard({ m, corner, note }: { m: PublicMentor; corner?: ReactNode; note?: ReactNode }) {
  const profile = `/mentoring/mentors/${m.slug}`;
  return (
    <article className="motion-surface relative flex flex-col overflow-hidden has-[details[open]]:overflow-visible">
      <div className={`${styles.head} flex items-start gap-1 p-5`}>
        <Link prefetch={false} href={profile} className="flex min-w-0 flex-1 items-center gap-4 rounded-xl">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img loading="lazy" src={m.photo} alt={`${m.name} 멘토 사진`} width={600} height={800} className="h-24 w-[4.5rem] shrink-0 rounded-xl object-cover ring-2 ring-white/85" />
          <div className="min-w-0">
            <p className="text-2xl font-black tracking-tight text-white">{m.name}</p>
            <p className="mt-0.5 text-sm font-bold text-[#d3dfff]">{m.title}</p>
          </div>
        </Link>
        {corner}
      </div>
      <div className="flex flex-1 flex-col p-5 pt-4">
        <p className="mb-auto break-keep text-sm leading-relaxed text-mute">{m.summary}</p>
        {note && <div className="pt-4">{note}</div>}
        <ul className="mt-3 flex flex-wrap gap-1.5">
          {m.tags.map((t) => (
            <li key={t} className="rounded-full border border-ink/10 bg-sky-0 px-2.5 py-0.5 text-xs font-bold">
              {t}
            </li>
          ))}
        </ul>
        <div className="grid grid-cols-2 gap-2 pt-5">
          <Link prefetch={false} href={profile} className={`${planet.night} inline-flex min-h-11 items-center justify-center rounded-full bg-[#112249] px-2 text-center text-sm font-bold text-white`}>
            프로필 보기
          </Link>
          <Link prefetch={false} href={`${profile}/inquiry`} className="inline-flex min-h-11 items-center justify-center rounded-full border border-[#112249]/20 bg-white px-2 text-center text-sm font-bold text-[#112249] transition-colors hover:border-[#112249]">
            상담 신청
          </Link>
        </div>
      </div>
    </article>
  );
}
