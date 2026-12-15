import { randomUUID } from "node:crypto";
import type { Metadata } from "next";
import Link from "next/link";
import { defaultMentor } from "@/content/mentors";
import { brand } from "@/content/site";
import { ProjectInquiryForm } from "./ProjectInquiryForm";
import SpaceLink from "@/app/universe/SpaceLink";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "프로젝트 의뢰 | 온에어플래닛",
  description: "극·초기 스타트업의 PMF 검증, IR, MVP 프로젝트를 대표 멘토에게 의뢰하세요.",
  alternates: { canonical: "/mentoring/inquiry" },
};

/** 대표 멘토 페이지의 '프로젝트 의뢰': 접수하면 대표 멘토의 문의함으로 들어간다 */
export default function ProjectInquiryPage() {
  return (
    <main className="mx-auto max-w-3xl px-5 py-8 md:px-8">
      <nav aria-label="현재 위치" className="mb-4 text-sm font-semibold text-mute">
        <Link href="/mentoring/mentors" className="hover:text-planet-ink">멘토링</Link>
        <span aria-hidden="true" className="mx-2">›</span>
        <Link href={`/mentoring/mentors/${defaultMentor.slug}#project`} className="hover:text-planet-ink">{defaultMentor.name} 대표 멘토</Link>
        <span aria-hidden="true" className="mx-2">›</span>
        <span aria-current="page" className="text-ink">프로젝트 의뢰</span>
      </nav>
      <section className="motion-surface overflow-hidden" aria-labelledby="project-inquiry-heading">
        <header className="holo relative overflow-hidden px-5 pb-5 pt-6 sm:px-8">
          <span aria-hidden="true" className="dots absolute inset-0 opacity-40" />
          <span aria-hidden="true" className="relative block font-display text-[clamp(2.75rem,8vw,4.5rem)] leading-none text-white/90 drop-shadow-[0_8px_20px_rgba(40,80,160,0.25)]">CONTACT</span>
          <div className="relative mt-3 flex items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={defaultMentor.photo} alt="" width={600} height={800} className="h-14 w-11 shrink-0 rounded-xl object-cover" />
            <div>
              <h1 id="project-inquiry-heading" className="text-2xl font-black sm:text-3xl">프로젝트 의뢰</h1>
              <p className="text-sm font-semibold text-ink/70">{defaultMentor.name} 멘토가 직접 확인합니다</p>
            </div>
          </div>
        </header>
        <div className="p-5 sm:p-8">
          <SpaceLink to="project" label="필요한 일을 3D로 설계하고 채우기" className="mb-6" />
          <ProjectInquiryForm submissionId={randomUUID()} />
        </div>
      </section>
      <p className="mt-4 text-center text-xs text-mute">
        급한 문의는 <a href={`tel:${brand.phone.replace(/\./g, "")}`} className="font-bold text-planet-ink">{brand.phone}</a> 또는{" "}
        <a href={`mailto:${brand.email}`} className="font-bold text-planet-ink">{brand.email}</a>로 연락해 주세요.
      </p>
    </main>
  );
}
