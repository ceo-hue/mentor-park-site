import type { Metadata } from "next";
import Link from "next/link";
import ServiceMenu from "@/app/support/ServiceMenu";
import PrimaryNav from "@/app/support/PrimaryNav";
import { consult } from "@/app/support/hierarchy";
import { mentorActivities } from "@/content/site";
import { ScrollUnlock } from "@/app/mentoring/ScrollUnlock";
import { LogoMark } from "@/components/ui/LogoMark";
import Galaxy from "./Galaxy";
import SpaceLink from "@/app/universe/SpaceLink";

export const metadata: Metadata = {
  title: "행사·교육 | 온에어플래닛",
  description: "온에어플래닛이 참여한 창업 행사와 사업계획서 강의, 실무 가이드입니다.",
  alternates: { canonical: "/events" },
};

const { pmf, workshop, ir, lecture } = mentorActivities;
const records = [pmf, workshop, ir, { ...lecture, linkLabel: "강의 소개 보기" }];

export default function EventsPage() {
  return (
    <main className="min-h-dvh bg-[radial-gradient(ellipse_at_top_right,#271c3a,transparent_60%)] bg-[#060b18] px-5 pb-16 text-white md:px-12">
      <ScrollUnlock />
      <div className="mx-auto max-w-5xl">
        <header className="flex items-center justify-between border-b border-white/15 py-5">
          <Link href="/" className="flex items-center gap-2 font-display text-base sm:text-xl"><LogoMark className="w-8 sm:w-11 brightness-0 invert" />ONAIR PLANET</Link>
          <div className="flex items-center gap-3 sm:gap-5">
            <PrimaryNav dark />
            <ServiceMenu dark />
          </div>
        </header>
        <section className="relative isolate py-16 sm:py-24">
          <Galaxy />
          <p className="font-mono text-xs tracking-[.25em] text-[#ffd5a3]">GALAXY</p>
          <h1 className="mt-3 text-4xl font-bold tracking-tight md:text-6xl">행사·교육</h1>
          <p className="mt-5 max-w-[55%] break-keep text-sm leading-relaxed text-[#c1cde1] md:text-lg">온에어플래닛이 참여한 창업 행사와 강의 기록, 직접 써 볼 수 있는 실무 가이드입니다.</p>
          <SpaceLink to="event" label="행사 은하를 3D로 보기" dark className="mt-6" />
        </section>
        <ul className="border-t border-white/20">
          {records.map(item => (
            <li key={item.title} className="border-b border-white/15">
              <a className="group grid items-center gap-3 py-6 hover:text-[#ffd5a3] sm:grid-cols-[6rem_1fr_auto] md:py-8"
                href={item.url} target="_blank" rel="noopener noreferrer">
                <span className="font-mono text-sm text-[#ffd5a3]">{item.year ?? "온라인"}</span>
                <div><h2 className="text-xl font-bold md:text-2xl">{item.title}</h2>
                  <p className="mt-2 text-sm text-[#b8c9e4] md:text-base">{item.role}</p></div>
                <span className="text-sm text-[#cbd9ed] group-hover:underline">{item.linkLabel} ↗</span>
              </a>
            </li>
          ))}
        </ul>
        <nav aria-label="행사 이후" className="mt-10 flex flex-wrap gap-3 text-sm font-bold">
          <Link href="/events/learn" className="rounded-full bg-[#ffd5a3] px-5 py-3 text-[#060b18]">교육 자료 보기 →</Link>
          <Link href={consult.href} className="rounded-full border border-white/30 px-5 py-3">{consult.label} →</Link>
        </nav>
      </div>
    </main>
  );
}
