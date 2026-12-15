import type { Metadata } from "next";
import Link from "next/link";
import { BrandLogo } from "@/components/ui/LogoMark";
import { brand } from "@/content/site";
import { ScrollUnlock } from "./ScrollUnlock";
import { MentoringNav } from "./MentoringNav";
import ServiceMenu from "@/app/support/ServiceMenu";

export const metadata: Metadata = {
  title: `멘토링 예약 | ${brand.nameKo}`,
  description: "온에어플래닛 멘토 소개와 프로그램별 멘토링 일정 신청.",
};

export default function MentoringLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-svh bg-sky-0 text-ink">
      <ScrollUnlock />
      <header id="mentoring-site-header" className="sticky top-0 z-40 border-b border-ink/5 bg-sky-0/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-3 min-[400px]:px-5 md:h-20 md:px-8">
          <Link href="/" aria-label={`${brand.nameKo} 홈`} className="mr-3 shrink-0">
            <BrandLogo className="w-[4.5rem] min-[400px]:w-28 md:w-[8.5rem]" />
          </Link>
          <nav className="flex items-center gap-2.5 whitespace-nowrap text-xs font-semibold min-[400px]:gap-4 min-[400px]:text-[13px] md:gap-6" aria-label="주 메뉴">
            <MentoringNav />
            <ServiceMenu />
          </nav>
        </div>
      </header>
      {children}
      <footer className="mx-auto mt-16 flex max-w-6xl flex-col justify-between gap-2 border-t border-ink/10 px-5 py-6 text-xs text-mute md:flex-row md:px-8">
        <p>
          {brand.nameKo} ({brand.nameEn}) · {brand.email}
        </p>
        <p className="flex gap-4">
          <Link href="/mentoring/inquiry" className="hover:text-planet-ink">프로젝트 의뢰</Link>
          <Link href="/mentoring/login" className="hover:text-planet-ink">멘토 로그인</Link>
        </p>
        <p>© {new Date().getFullYear()} {brand.nameEn}</p>
      </footer>
    </div>
  );
}
