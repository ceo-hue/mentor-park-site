import Link from "next/link";
import type { ReactNode } from "react";
import { ScrollUnlock } from "@/app/mentoring/ScrollUnlock";
import PrimaryNav from "@/app/support/PrimaryNav";
import { LogoMark } from "@/components/ui/LogoMark";

export const tone = "#e1b4ff";

/** PMF 쇼룸 화면들의 공통 틀 (어두운 보라 배경 · ON AIR · 로그인) */
export function Shell({ children, back }: { children: ReactNode; back?: { href: string; label: string } }) {
  return (
    <main className="min-h-dvh bg-[radial-gradient(ellipse_at_top_left,#2c1d45,transparent_58%)] bg-[#070b19] px-5 pb-20 text-white md:px-12">
      <ScrollUnlock />
      <div className="mx-auto max-w-6xl">
        <header className="flex items-center justify-between gap-3 border-b border-white/15 py-5">
          <Link href="/" className="flex items-center gap-2 font-display text-base sm:text-xl"><LogoMark className="w-8 brightness-0 invert sm:w-11" />ONAIR PLANET</Link>
          <div className="flex items-center gap-3 sm:gap-5">
            {back && <Link href={back.href} className="hidden text-sm font-semibold text-[#c9d7ec] hover:text-white sm:inline">← {back.label}</Link>}
            <PrimaryNav dark />
          </div>
        </header>
        {children}
      </div>
    </main>
  );
}
