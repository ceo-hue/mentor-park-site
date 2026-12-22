import { randomUUID } from "node:crypto";
import type { Metadata } from "next";
import Link from "next/link";
import { publicExperts } from "@/lib/mentoring/project-pool";
import { requesterContact } from "@/lib/mentoring/requester-contact";
import { brand } from "@/content/site";
import { ProjectInquiryForm } from "./ProjectInquiryForm";
import SpaceLink from "@/app/universe/SpaceLink";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "프로젝트 의뢰 | 온에어플래닛",
  description: "사업개발 분야와 협업 방식을 선택하고 전문가를 추천받으세요.",
  alternates: { canonical: "/mentoring/inquiry" },
};

export default async function ProjectInquiryPage() {
  const [experts,contact]=await Promise.all([publicExperts(),requesterContact()]);
  return (
    <main className="mx-auto max-w-3xl px-5 py-8 md:px-8">
      <nav aria-label="현재 위치" className="mb-4 text-sm font-semibold text-mute">
        <Link href="/universe/project" className="hover:text-planet-ink">사업개발 프로젝트</Link>
        <span aria-hidden="true" className="mx-2">›</span>
        <span aria-current="page" className="text-ink">프로젝트 의뢰</span>
      </nav>
      <section className="motion-surface overflow-hidden" aria-labelledby="project-inquiry-heading">
        <header className="holo relative overflow-hidden px-5 pb-5 pt-6 sm:px-8">
          <span aria-hidden="true" className="dots absolute inset-0 opacity-40" />
          <span aria-hidden="true" className="relative block font-display text-[clamp(2.75rem,8vw,4.5rem)] leading-none text-white/90 drop-shadow-[0_8px_20px_rgba(40,80,160,0.25)]">CONTACT</span>
          <div className="relative mt-3 flex items-center gap-3">
            <div>
              <h1 id="project-inquiry-heading" className="text-2xl font-black sm:text-3xl">프로젝트 의뢰</h1>
              <p className="text-sm font-semibold text-ink/70">온에어플래닛 운영팀이 의뢰 내용을 확인하고 담당 멘토와 팀을 조율합니다.</p>
            </div>
          </div>
        </header>
        <div className="p-5 sm:p-8">
          <SpaceLink to="project" label="필요한 일을 3D로 설계하고 채우기" className="mb-6" />
          <ProjectInquiryForm submissionId={randomUUID()} experts={experts} contact={contact} />
        </div>
      </section>
      <p className="mt-4 text-center text-xs text-mute">
        급한 문의는 <a href={`tel:${brand.phone.replace(/\./g, "")}`} className="font-bold text-planet-ink">{brand.phone}</a> 또는{" "}
        <a href={`mailto:${brand.email}`} className="font-bold text-planet-ink">{brand.email}</a>로 연락해 주세요.
      </p>
    </main>
  );
}
