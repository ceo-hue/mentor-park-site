import Link from "next/link";
import { BrandLogo } from "@/components/ui/LogoMark";
import { brand } from "@/content/site";
import { ScrollUnlock } from "./ScrollUnlock";
import { PrimaryDock } from "@/app/support/PrimaryNav";
import { MentoringNav } from "./MentoringNav";

/** 멘토링 화면의 밝은 틀 (머리 메뉴). ON AIR 광장도 같은 틀을 쓴다 */
export function MentoringShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-svh bg-sky-0 pb-8 text-ink md:pb-14">
      <ScrollUnlock />
      <header id="mentoring-site-header" className="sticky top-0 z-40 border-b border-ink/5 bg-sky-0/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-3 min-[400px]:px-5 md:h-20 md:px-8">
          <Link href="/" aria-label={`${brand.nameKo} 홈`} className="mr-3 inline-flex min-h-11 shrink-0 items-center">
            <BrandLogo className="w-[4.5rem] min-[400px]:w-28 md:w-[8.5rem]" />
          </Link>
          <nav className="flex items-center gap-2.5 whitespace-nowrap text-xs font-semibold min-[400px]:gap-4 min-[400px]:text-[13px] md:gap-6" aria-label="주 메뉴">
            <MentoringNav />
          </nav>
        </div>
      </header>
      {children}
      <PrimaryDock />
    </div>
  );
}
