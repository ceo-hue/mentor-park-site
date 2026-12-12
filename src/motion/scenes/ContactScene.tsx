"use client";

import { brand, cta } from "../content";
import { gsap, useScene } from "../engine";
import Link from "next/link";
import { BrandLogo } from "@/components/ui/LogoMark";

const pageGutter = "px-6 md:px-14 lg:px-20";

/** 실무 가이드 카드에 쓰는 홀로그램 띠와 같은 색, 점무늬, 글자 크기. */
function HoloBand({ label }: { label: string }) {
  return (
    <div className="holo relative flex h-28 items-end overflow-hidden px-6 pb-3 md:h-32 md:px-8" aria-hidden="true">
      <span className="font-display text-[clamp(3.75rem,7vw,5.5rem)] leading-none text-white/90 drop-shadow-[0_8px_20px_rgba(40,80,160,0.25)]">
        {label}
      </span>
      <span className="dots absolute inset-0 opacity-40" />
    </div>
  );
}

export function ContactScene() {
  const ref = useScene((root) => {
    const q = gsap.utils.selector(root);
    gsap.from(q("[data-cta] [data-line]"), {
      yPercent: 110,
      stagger: 0.12,
      duration: 0.9,
      ease: "expo.out",
      scrollTrigger: { trigger: q("[data-cta]")[0], start: "top 80%" },
    });
    gsap.from(q("[data-up]"), {
      y: 30,
      opacity: 0,
      stagger: 0.1,
      duration: 0.8,
      ease: "power3.out",
      scrollTrigger: { trigger: q("[data-up]")[0], start: "top 85%" },
    });
  });


  return (
    <footer id="m-contact" ref={ref} className={`scroll-mt-24 pb-6 md:pb-8 ${pageGutter}`}>
      <div className="motion-surface overflow-hidden">
        <section aria-labelledby="contact-heading">
          <HoloBand label="CONTACT" />
          <div className="px-6 pt-7 pb-5 md:px-10 md:pt-9 md:pb-6">
            <h2 id="contact-heading" data-cta aria-label={cta.title.join(" ")} className="motion-heading">
              {cta.title.map((line) => (
                <span key={line} className="block overflow-hidden pb-1 last:text-planet-ink">
                  <span data-line className="title-gradient block">{line}</span>
                </span>
              ))}
            </h2>
          </div>
          <div className="px-6 pb-6 md:px-10 md:pb-10">
            <p data-up className="max-w-lg text-base leading-relaxed text-mute">{cta.body}</p>
            <div data-up className="mt-7 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
              <a
                href={`tel:${brand.phone.replace(/\./g, "")}`}
                className="inline-flex items-center justify-center gap-2 rounded-full border border-ink/15 bg-white px-5 py-3 text-base font-bold tabular-nums transition-colors hover:border-planet-ink hover:text-planet-ink"
              >
                <span aria-hidden="true">☎</span>
                {brand.phone}
              </a>
              <a
                href={`mailto:${brand.email}`}
                className="inline-flex items-center justify-center gap-2 rounded-full border border-ink/15 bg-white px-5 py-3 text-base font-bold transition-colors hover:border-planet-ink hover:text-planet-ink"
              >
                <span aria-hidden="true">✉</span>
                {brand.email}
              </a>
              <a
                href="/mentoring/inquiry"
                className="inline-flex items-center justify-center gap-3 rounded-full bg-ink px-6 py-3 text-base font-bold text-white transition-colors hover:bg-planet-ink"
              >
                {cta.button}
                <span aria-hidden="true">→</span>
              </a>
            </div>
          </div>
        </section>
        <div className="holo relative border-t border-ink/10 px-6 py-5 md:px-10">
          <span className="dots pointer-events-none absolute inset-0 opacity-40" aria-hidden="true" />
          <div className="relative flex flex-wrap items-center justify-between gap-x-8 gap-y-3">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <a href="#m-intro" className="inline-flex shrink-0" aria-label={`${brand.nameKo} 처음으로`}><BrandLogo className="w-24 sm:w-28" /></a>
              <p className="text-xs font-semibold text-ink/70">© {new Date().getFullYear()} {brand.nameEn}</p>
            </div>
            <nav aria-label="하단 메뉴" className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs font-bold text-ink/80 sm:text-sm">
              <Link href="/mentoring/mentors" className="py-2 underline-offset-4 hover:text-planet-ink hover:underline">멘토 보기</Link>
              <a href="#m-guides" className="py-2 underline-offset-4 hover:text-planet-ink hover:underline">실무 가이드</a>
              <a href="#m-intro" className="py-2 underline-offset-4 hover:text-planet-ink hover:underline">맨 위로 <span aria-hidden="true">↑</span></a>
            </nav>
          </div>
        </div>
      </div>
    </footer>
  );
}
