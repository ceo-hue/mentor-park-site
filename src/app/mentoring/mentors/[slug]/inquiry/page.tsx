import { currentMember } from "@/lib/mentoring/member";
import { LoginLink } from "@/components/member/LoginLink";
import { BackLink } from "@/components/ui/BackLink";
import { Orb } from "@/components/ui/Orb";
import planet from "@/components/ui/planet.module.css";
import { mentorPageClosed } from "@/lib/site/mentor-closed";
import { randomUUID } from "node:crypto";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { findMentor } from "@/content/mentors";
import { InquiryForm } from "./InquiryForm";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const mentor = findMentor((await params).slug);
  if (!mentor || (await mentorPageClosed(mentor.slug))) notFound();

  return {
    title: `${mentor.name} 상담 신청 | 온에어플래닛`,
    description: `${mentor.name} 멘토에게 상담받고 싶은 내용을 작성해 멘토링을 요청하세요.`,
    alternates: { canonical: `/mentoring/mentors/${mentor.slug}/inquiry` },
  };
}

export default async function MentoringInquiryPage({ params }: { params: Promise<{ slug: string }> }) {
  const mentor = findMentor((await params).slug);
  if (!mentor || (await mentorPageClosed(mentor.slug))) notFound();

  return (
    <main className="mx-auto max-w-3xl px-5 py-8 md:px-8">
      <BackLink href="/onair?tab=mentor" label="멘토 목록" places={[
        { path: "/universe/mentor", label: "3D 멘토 연결망" },
        { path: "/universe/pmf", label: "PMF 자가 진단" },
        { path: "/onair", label: "멘토 목록" },
      ]} className="inline-flex items-center gap-2 rounded-full border border-ink/10 bg-white px-5 py-2.5 text-sm font-bold hover:border-ink" />
      <section className="motion-surface mt-5 overflow-hidden" aria-labelledby="inquiry-heading">
        <header className="holo relative overflow-hidden px-5 py-6 sm:px-8">
          <span aria-hidden="true" className="dots absolute inset-0 opacity-40" />
          <div className="relative flex items-center gap-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={mentor.photo} alt="" width={600} height={800} className="h-16 w-12 shrink-0 rounded-xl object-cover" />
            <div>
              <p className="text-sm font-bold">{mentor.name} 멘토</p>
              <h1 id="inquiry-heading" className="mt-1 text-2xl font-black sm:text-3xl">상담 신청</h1>
            </div>
          </div>
        </header>
        <div className="p-5 sm:p-8">
          {await currentMember() ? <InquiryForm mentor={mentor.slug} mentorName={mentor.name} submissionId={randomUUID()} /> : <>
            <p className="text-sm leading-relaxed text-mute">로그인하면 {mentor.name} 멘토에게 상담을 신청할 수 있습니다. 로그인 후 이 화면에서 신청서를 작성해 주세요.</p>
            <LoginLink className={`mt-5 ${planet.light}`}>로그인하고 상담 신청하기<Orb /></LoginLink>
          </>}
        </div>
      </section>
    </main>
  );
}
