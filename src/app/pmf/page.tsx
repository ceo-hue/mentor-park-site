import type { Metadata } from "next";
import Link from "next/link";
import { ScrollUnlock } from "@/app/mentoring/ScrollUnlock";
import PrimaryNav from "@/app/support/PrimaryNav";
import SpaceLink from "@/app/universe/SpaceLink";
import { consult } from "@/app/support/hierarchy";
import { pmfQuestions } from "@/app/support/journey";
import { LogoMark } from "@/components/ui/LogoMark";

export const metadata: Metadata = {
  title: "PMF 참여 | 온에어플래닛",
  description: "고객은 어떤 순간에 제품을 선택할까요? 세 질문 자가 진단과 PMF 매거진으로 확인하고, 멘토링 참여자는 PMF 인터뷰 네트워크에 함께하세요.",
  alternates: { canonical: "/pmf" },
};

const tone = "#e1b4ff";

/** PMF 참여: 누구나 하는 자가 진단과 매거진이 먼저, 참여자 전용 인터뷰 네트워크는 그 아래 */
export default function PmfPage() {
  return (
    <main className="min-h-dvh bg-[radial-gradient(ellipse_at_top_left,#2c1d45,transparent_58%)] bg-[#070b19] px-5 pb-16 text-white md:px-12">
      <ScrollUnlock />
      <div className="mx-auto max-w-5xl">
        <header className="flex items-center justify-between border-b border-white/15 py-5">
          <Link href="/" className="flex items-center gap-2 font-display text-base sm:text-xl"><LogoMark className="w-8 brightness-0 invert sm:w-11" />ONAIR PLANET</Link>
          <div className="flex items-center gap-3 sm:gap-5">
            <PrimaryNav dark />
          </div>
        </header>

        <section className="py-16 sm:py-20">
          <p className="font-mono text-xs tracking-[.25em]" style={{ color: tone }}>RESONANCE</p>
          <h1 className="mt-3 text-4xl font-bold tracking-tight md:text-6xl">PMF 참여</h1>
          <p className="mt-5 max-w-2xl break-keep text-sm leading-relaxed text-[#c9cfe6] md:text-lg">
            고객은 어떤 순간에 제품을 선택할까요? 세 가지 질문으로 고객과 제품이 얼마나 맞물리는지 확인해 보세요.
          </p>
        </section>

        <section aria-labelledby="pmf-open" className="grid gap-5 md:max-w-xl">
          <h2 id="pmf-open" className="sr-only">누구나 참여</h2>
          <article className="flex flex-col rounded-3xl border border-white/15 bg-white/[.04] p-6 md:p-8">
            <p className="text-xs font-bold" style={{ color: tone }}>누구나 · 3분</p>
            <h3 className="mt-2 text-2xl font-black">PMF 자가 진단</h3>
            <ol className="mt-4 space-y-2 text-sm leading-relaxed text-[#d5dbef]">
              {pmfQuestions.map((q, i) => <li key={q}><span className="mr-2 font-mono" style={{ color: tone }}>0{i + 1}</span>{q}</li>)}
            </ol>
            <p className="mt-4 text-xs text-[#a9b2cf]">답은 어디에도 저장되지 않아요.</p>
            <SpaceLink to="pmf" label="3D로 진단 시작하기" dark className="mt-6 self-start" />
          </article>
        </section>

        <nav aria-label="PMF 참여 이후" className="mt-10 flex flex-wrap gap-3 text-sm font-bold">
          <Link href={consult.href} className="rounded-full px-5 py-3 text-[#060b18]" style={{ background: tone }}>PMF 검증을 멘토와 상의하기 →</Link>
        </nav>
      </div>
    </main>
  );
}
