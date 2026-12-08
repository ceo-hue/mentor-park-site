import type { Metadata } from "next";
import Link from "next/link";
import { BrandLogo } from "@/components/ui/LogoMark";
import { brand } from "@/content/site";
import { ScrollUnlock } from "./ScrollUnlock";
import { MentoringNav } from "./MentoringNav";

export const metadata: Metadata = {
  title: `멘토링 예약 | ${brand.nameKo}`,
  description: "온에어플래닛 멘토 소개와 프로그램별 멘토링 일정 신청.",
};

export default function MentoringLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-svh bg-sky-0 text-ink">
      <ScrollUnlock />
      <header id="mentoring-site-header" className="sticky top-0 z-40 border-b border-ink/5 bg-sky-0/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5 md:h-20 md:px-8">
          <Link href="/" aria-label={`${brand.nameKo} 홈`} className="mr-3 shrink-0">
            <BrandLogo className="w-24 sm:w-28 md:w-[8.5rem]" />
          </Link>
          <nav className="flex items-center gap-2.5 text-[13px] font-semibold sm:gap-4 md:gap-6" aria-label="주 메뉴">
            <MentoringNav />
          </nav>
        </div>
      </header>
      {children}
      <footer className="mx-auto mt-16 flex max-w-6xl flex-col justify-between gap-2 border-t border-ink/10 px-5 py-6 text-xs text-mute md:flex-row md:px-8">
        <p>
          {brand.nameKo} ({brand.nameEn}) · {brand.email}
        </p>
        <p>© {new Date().getFullYear()} {brand.nameEn}</p>
      </footer>
    </div>
  );
}
