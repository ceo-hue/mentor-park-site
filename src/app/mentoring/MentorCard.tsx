import planet from "@/components/ui/planet.module.css";
import Link from "next/link";
import type { ReactNode } from "react";
import type { Mentor } from "@/content/mentors";
import styles from "./mentor-card.module.css";

type PublicMentor = Pick<Mentor, "slug" | "name" | "photo" | "title" | "summary" | "tags">;

/**
 * 멘토 카드 하나. 머리(얼굴·이름)는 밤하늘이고 사진이 곧 별이라 테두리에서 빛이 새어 나온다. 몸은 흰 면이다.
 * 움직이지 않고, 나란한 카드끼리 별빛의 색이 다르다.
 * - corner: 이름 오른쪽 위에 둘 것 (관심 하트)
 * - note: 소개 아래 행사 안내
 * - views: 직함 아래 조회수
 */
export function MentorCard({ m, corner, note, views }: { m: PublicMentor; corner?: ReactNode; note?: ReactNode; views?: ReactNode }) {
  const profile = `/mentoring/mentors/${m.slug}`;
  return (
    <article className="motion-surface relative flex flex-col overflow-hidden has-[details[open]]:overflow-visible">
      <div className={`${styles.head} flex items-start gap-1 p-5`}>
        <Link prefetch={false} href={profile} className="flex min-w-0 flex-1 items-center gap-4 rounded-xl">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <span className={styles.star}><img loading="lazy" src={m.photo} alt={`${m.name} 멘토 사진`} width={600} height={800} /></span>
          <div className="relative min-w-0">
            <p className={styles.name}>{m.name}</p>
            <p className={styles.title}>{m.title}</p>
            {views && <p className="mt-1.5 text-xs font-medium text-white/80">{views}</p>}
          </div>
        </Link>
        {corner}
      </div>
      <div className={`${styles.body} flex flex-1 flex-col p-5 pt-4`}>
        <p className="mb-auto break-keep text-sm leading-[1.75] text-mute">{m.summary}</p>
        {note && <div className="pt-4">{note}</div>}
        <ul className="mt-4 flex flex-wrap gap-1.5">
          {m.tags.map((t) => (
            <li key={t} className="rounded-full bg-[#f1f5fb] px-2.5 py-1 text-xs font-semibold text-[#405678]">
              {t}
            </li>
          ))}
        </ul>
        <div className="grid grid-cols-2 gap-2.5 pt-5">
          <Link prefetch={false} href={profile} className={`${planet.night} inline-flex min-h-11 items-center justify-center rounded-full bg-[#112249] px-2 text-center text-sm font-semibold text-white`}>
            프로필 보기
          </Link>
          <Link prefetch={false} href={`${profile}/inquiry`} className="inline-flex min-h-11 items-center justify-center rounded-full border border-[#d5dfed] bg-white px-2 text-center text-sm font-semibold text-[#223d68] transition-colors hover:border-[#a2b8da] hover:bg-[#f5f8ff]">
            상담 신청
          </Link>
        </div>
      </div>
    </article>
  );
}
