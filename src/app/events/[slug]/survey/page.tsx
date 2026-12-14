import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { eventName } from "@/content/events";
import { findEventIn } from "@/lib/site/custom-events";
import { eventHidden, surveyModeOf } from "@/lib/site/overrides";
import { siteSettings } from "@/lib/site/settings";
import { surveyQuestions } from "@/lib/site/survey-form";
import { eventDate } from "../../../mentoring/events/format";
import { SurveyForm } from "./SurveyForm";

/** 사이트 관리에서 설문 방식을 바꾸면 바로 따른다 */
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const settings = await siteSettings();
  const e = findEventIn((await params).slug, settings);
  if (!e || eventHidden(e.slug, settings)) return { title: "만족도 조사" };
  return { title: `만족도 조사 · ${eventName(e)}`, robots: { index: false } };
}

export default async function SurveyPage({ params }: { params: Promise<{ slug: string }> }) {
  const settings = await siteSettings();
  const e = findEventIn((await params).slug, settings);
  if (!e || eventHidden(e.slug, settings)) notFound();
  // 구글 · 네이버 폼을 쓰기로 한 행사는 그 설문으로 보낸다
  if (surveyModeOf(e, settings) === "link" && e.wrapUp?.survey) redirect(e.wrapUp.survey);

  return (
    <div className="relative overflow-x-clip">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_-10%,#2f2f9e_0%,#1b1863_42%,#16134d_75%)]" />
      <main className="relative mx-auto w-full max-w-2xl px-4 pb-20 pt-8 sm:px-6 sm:pt-12">
        <Link href={`/events/${encodeURIComponent(e.slug)}`} className="inline-flex min-h-10 items-center gap-1 text-sm font-bold text-white/70 hover:text-white">
          <span aria-hidden="true">←</span> 행사 안내
        </Link>
        <p className="mt-4 font-display text-sm tracking-[0.12em] text-[#3fc8f4]">SURVEY</p>
        <h1 className="mt-1 text-[clamp(1.6rem,6vw,2.25rem)] font-black leading-tight">{eventName(e)} 만족도 조사</h1>
        <p className="mt-2 text-[15px] font-bold text-white/70">
          {eventDate(e.date)} · {e.subtitle}
        </p>
        <p className="mt-4 rounded-2xl bg-white/[0.06] px-4 py-3 text-[15px] leading-relaxed text-white/85 ring-1 ring-white/10">
          참여해 주셔서 감사합니다. 1~2분이면 끝나요. 이름이나 연락처는 묻지 않습니다.
        </p>
        <SurveyForm slug={e.slug} eventName={eventName(e)} questions={surveyQuestions(e)} />
      </main>
    </div>
  );
}
