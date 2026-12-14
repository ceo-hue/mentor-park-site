"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { BrandLogo } from "@/components/ui/LogoMark";
import ServiceMenu from "@/app/support/ServiceMenu";
import { brand, chapters } from "./content";
import { ScrollTrigger } from "./engine";
import { useSignedIn } from "@/app/mentoring/useSignedIn";

/** 고정 UI: 상단 로고·메뉴와 진행 막대 */
export function Chrome() {
  const [active, setActive] = useState(0);
  // 관리 화면에 로그인한 멘토에게는 관리페이지를 더 보여 준다 (로그아웃은 관리페이지 안에서)
  const signedIn = useSignedIn("/");
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    // 화면 가운데에 걸친 장을 찾는다. 고정(pin)된 장면은 pin-spacer 전체를 장의 범위로 본다
    const findActive = () => {
      const mid = window.innerHeight * 0.5;
      for (let i = chapters.length - 1; i >= 0; i--) {
        const el = document.getElementById(chapters[i].id);
        if (!el) continue;
        const box = el.parentElement?.classList.contains("pin-spacer") ? el.parentElement : el;
        if (box.getBoundingClientRect().top <= mid) return i;
      }
      return 0;
    };
    let frame = 0;
    const syncActive = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        setActive(findActive());
      });
    };
    const total = ScrollTrigger.create({
      start: 0,
      end: "max",
      onUpdate: (self) => setProgress(self.progress),
    });
    window.addEventListener("scroll", syncActive, { passive: true });
    ScrollTrigger.addEventListener("refresh", syncActive);
    syncActive();
    // 모든 장면의 고정 구간이 만들어진 뒤 위치를 다시 계산
    const id = window.setTimeout(() => ScrollTrigger.refresh(), 300);
    return () => {
      window.clearTimeout(id);
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", syncActive);
      ScrollTrigger.removeEventListener("refresh", syncActive);
      total.kill();
    };
  }, []);

  // 첫 화면이 남색으로 반전된 동안 헤더도 어둡게
  const [heroDark, setHeroDark] = useState(false);
  useEffect(() => {
    const on = (e: Event) => setHeroDark(Boolean((e as CustomEvent<boolean>).detail));
    window.addEventListener("hyper-dark", on);
    return () => window.removeEventListener("hyper-dark", on);
  }, []);

  const chapter = chapters[active];
  // 지원 분야도 첫 화면과 같은 어두운 톤이라 헤더를 어둡게
  const dark = heroDark || chapter.id === "m-practice";
  return (
    <>
      <div className="fixed inset-x-0 top-0 z-50 h-[3px] bg-ink/5" aria-hidden="true">
        <div className="h-full origin-left bg-planet" style={{ transform: `scaleX(${progress})` }} />
      </div>
      <header className={`fixed inset-x-0 top-0 z-40 flex h-16 items-center justify-between bg-gradient-to-b px-3 transition-colors duration-300 sm:px-6 md:h-20 md:px-14 lg:px-20 ${dark ? "from-[#03050a] to-[#03050a]/0" : "from-sky-0 to-sky-0/40"}`}>
        <a href="#m-intro" className="shrink-0" aria-label={`${brand.nameKo} 처음으로`}>
          <BrandLogo className="w-20 min-[380px]:w-24 sm:w-28 md:w-[8.5rem]" />
        </a>
        <nav className="flex items-center gap-2 whitespace-nowrap text-[13px] font-semibold sm:gap-3 md:gap-5 xl:gap-7" aria-label="주 메뉴">
          {chapters.filter((c) => c.nav).map((c) => (
            <a key={c.id} href={`#${c.id}`} aria-current={chapter.id === c.id ? "location" : undefined} className={`hidden underline-offset-8 transition-colors hover:text-planet-ink lg:inline ${chapter.id === c.id ? (dark ? "text-planet-soft underline" : "text-planet-ink underline") : dark ? "text-white/70" : "text-mute"}`}>
              {c.label}
            </a>
          ))}
          <a href="/support" className={`hidden min-[420px]:inline ${dark ? "text-white hover:text-planet-soft" : "text-planet-ink hover:text-ink"}`}>
            정부지원사업
          </a>
          <Link
            href="/mentoring/mentors"
            className={`rounded-full border px-2 py-1.5 text-[13px] font-bold transition-colors sm:px-3.5 sm:text-sm ${dark ? "border-white/30 text-white hover:border-white" : "border-planet-ink/30 text-planet-ink hover:border-planet-ink"}`}
          >
            멘토링
          </Link>
          {/* 로그인한 멘토: 관리페이지 (로그아웃은 관리페이지 안의 메뉴에서) */}
          {signedIn && (
            <a href="/mentoring/admin" className={`whitespace-nowrap transition-colors hover:text-planet-ink ${dark ? "text-white/70 hover:text-planet-soft" : "text-mute"}`}>
              <span className="sm:hidden">관리</span>
              <span className="hidden sm:inline">관리페이지</span>
            </a>
          )}
          <a href="#m-contact" className={`rounded-full px-3 py-2 text-[13px] font-bold transition-colors sm:px-4 sm:text-sm ${dark ? "bg-white text-ink hover:bg-planet-soft" : "bg-ink text-white hover:bg-planet-ink"}`}>
            <span className="hidden sm:inline">프로젝트 </span>문의
          </a>
          <ServiceMenu dark={dark} />
        </nav>
      </header>
    </>
  );
}
