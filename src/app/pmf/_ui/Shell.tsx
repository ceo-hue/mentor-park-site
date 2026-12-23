import Link from "next/link";
import type { ReactNode } from "react";
import { MentoringShell } from "@/app/mentoring/MentoringShell";

export const tone = "#7b4fd6";

/** PMF 쇼룸 화면들의 공통 틀: 사이트의 밝은 하늘색 틀 (머리 메뉴 · 바닥글) */
export function Shell({ children, back }: { children: ReactNode; back?: { href: string; label: string } }) {
  return (
    <MentoringShell>
      <main className="mx-auto max-w-6xl px-5 pb-10 md:px-8">
        {back && <Link href={back.href} className="mt-4 inline-flex min-h-10 items-center text-sm font-bold text-mute hover:text-planet-ink">← {back.label}</Link>}
        {children}
      </main>
    </MentoringShell>
  );
}
