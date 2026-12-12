"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { BrandLogo } from "@/components/ui/LogoMark";
import { brand, chapters } from "./content";
import { ScrollTrigger } from "./engine";
import { managementLogout } from "@/app/mentoring/auth-actions";
import { useSignedIn } from "@/app/mentoring/useSignedIn";

/** 고정 UI: 상단 로고·메뉴와 진행 막대 */
export function Chrome() {
  const [active, setActive] = useState(0);
  // 관리 화면에 로그인한 멘토에게는 관리페이지 · 로그아웃을 더 보여 준다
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
      <header className={`fixed inset-x-0 top-0 z-40 flex h-16 items-center justify-between gap-3 bg-gradient-to-b px-4 transition-colors sm:px-6 duration-300 md:h-20 md:px-14 lg:px-20 ${dark ? "from-[#03050a] to-[#03050a]/0" : "from-sky-0 to-sky-0/40"}`}>
        <a href="#m-intro" className="shrink-0" aria-label={`${brand.nameKo} 처음으로`}>
          <BrandLogo className="w-24 sm:w-28 md:w-[8.5rem]" />
        </a>
        <nav className="flex items-center gap-2.5 text-[13px] font-semibold sm:gap-4 md:gap-7" aria-label="주 메뉴">
          {chapters.filter((c) => c.nav).map((c) => (
            <a key={c.id} href={`#${c.id}`} aria-current={chapter.id === c.id ? "location" : undefined} className={`hidden underline-offset-8 transition-colors hover:text-planet-ink lg:inline ${chapter.id === c.id ? (dark ? "text-planet-soft underline" : "text-planet-ink underline") : dark ? "text-white/70" : "text-mute"}`}>
              {c.label}
            </a>
          ))}
          {/* 멘토 목록 (모든 화면 크기에서 보인다) */}
          <Link
            href="/mentoring/mentors"
            className={`whitespace-nowrap rounded-full border px-3 py-1.5 text-sm sm:px-3.5 font-bold transition-colors ${dark ? "border-white/30 text-white hover:border-white" : "border-planet-ink/30 text-planet-ink hover:border-planet-ink"}`}
          >
            멘토 보기
          </Link>
          {/* 로그인한 멘토: 관리페이지 · 로그아웃을 더한다 (휴대폰은 자리가 좁아 로그아웃은 관리페이지 안에서) */}
          {signedIn && (
            <>
              <a href="/mentoring/admin" className={`whitespace-nowrap transition-colors hover:text-planet-ink ${dark ? "text-white/80" : "text-mute"}`}>
                <span className="sm:hidden">관리</span>
                <span className="hidden sm:inline">관리페이지</span>
              </a>
              <form action={managementLogout} className="hidden sm:contents">
                <button className={`whitespace-nowrap transition-colors hover:text-planet-ink ${dark ? "text-white/80" : "text-mute"}`}>로그아웃</button>
              </form>
            </>
          )}
          {/* 프로젝트 문의는 늘 보인다 */}
          <a href="#m-contact" className={`whitespace-nowrap rounded-full px-3.5 py-2 text-sm font-bold transition-colors sm:px-4 ${dark ? "bg-white text-ink hover:bg-planet-soft" : "bg-planet-ink text-white hover:brightness-110"}`}>
            프로젝트 문의
          </a>
        </nav>
      </header>
    </>
  );
}
