import { PolicyLinks } from "@/components/PolicyLinks";
import { LoginLink } from "@/components/member/LoginLink";
import Link from "next/link";
import { BusinessInfo } from "@/components/BusinessInfo";
import { SiteFooter } from "@/components/footer/SiteFooter";
import { BrandLogo } from "@/components/ui/LogoMark";
import { brand } from "@/content/site";
import { ScrollUnlock } from "./ScrollUnlock";
import { PrimaryDock } from "@/app/support/PrimaryNav";
import { MentoringNav } from "./MentoringNav";
import { ShellFooter } from "./ShellFooter";

/** 멘토링 화면의 밝은 틀 (머리 메뉴 · 바닥글). ON AIR 광장도 같은 틀을 쓴다 */
export function MentoringShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-svh bg-sky-0 text-ink">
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
      <ShellFooter
        work={
          <footer className="mx-auto mt-16 flex max-w-6xl flex-col justify-between gap-2 border-t border-ink/10 px-5 py-6 text-xs text-mute md:flex-row md:px-8">
            <div className="grid gap-2 leading-relaxed">
              <p className="font-semibold">{brand.nameKo} ({brand.nameEn}) · {brand.email} · {brand.phone}</p>
              <BusinessInfo />
              <PolicyLinks />
            </div>
            <p className="flex gap-5 md:gap-4">
              <Link href="/universe/project" className="inline-flex min-h-10 items-center hover:text-planet-ink md:min-h-6">프로젝트 의뢰</Link>
              <LoginLink className="inline-flex min-h-10 min-w-10 items-center hover:text-planet-ink md:min-h-6">로그인</LoginLink>
            </p>
            <p>© {new Date().getFullYear()} {brand.nameEn}</p>
          </footer>
        }
      >
        <SiteFooter />
      </ShellFooter>
      <PrimaryDock />
    </div>
  );
}
