import type { Metadata } from "next";
import Link from "next/link";
import { ScrollUnlock } from "@/app/mentoring/ScrollUnlock";
import ServiceMenu from "@/app/support/ServiceMenu";
import { consult } from "@/app/support/hierarchy";
import { BrandLogo } from "@/components/ui/LogoMark";
import { specialties } from "@/content/site";
import { GuideArticle, GuideNav } from "./GuideNav";
import { Workbook } from "./Workbook";
import { lessons } from "./lessons";
import Lectures from "./Lectures";
import s from "./guides.module.css";

export const metadata: Metadata = {
  title: "교육 자료 · 실무 가이드 | 온에어플래닛",
  description: "고객 검증 실험부터 투자자 관점의 IR 덱 11장, 첫 MVP, PSST 사업계획서까지. 작성 방법을 살펴보고 직접 초안을 써 보세요. 사업계획서 강의 영상도 함께 볼 수 있습니다.",
  alternates: { canonical: "/events/learn" },
};

/** 행사·교육 > 교육 자료: 실무 가이드 워크북과 강의 영상 */
export default function LearnPage() {
  return <main className={s.page}>
    <ScrollUnlock />
    <header className={s.header}>
      <div className={s.shell}>
        <Link href="/" aria-label="온에어플래닛 홈"><BrandLogo className={s.logo}/></Link>
        <GuideNav topics={lessons.map(({id,title})=>({id,title}))} />
        <Link href="/onair?tab=guides" className={s.back}>← 실무 자료</Link>
        <ServiceMenu dark />
      </div>
    </header>
    {lessons.map((lesson, index) => {
      const specialty = specialties.find(item => item.id === lesson.id);
      return <GuideArticle key={lesson.id} id={lesson.id} title={lesson.title} ids={lessons.map(item=>item.id)}>
        <Workbook lesson={lesson} number={index+1}>
          <div className={s.sources}>
            {lesson.id === "pmf" && <Link href="/pmf/magazine">PMF 매거진 읽기 →</Link>}
            <a href={lesson.source.url} target="_blank" rel="noopener noreferrer">{lesson.source.label} ↗</a>
            {specialty && <details>
              <summary>{lesson.title} 멘토링에서 다루는 내용</summary>
              <p>{specialty.features.join(" · ")}</p>
              <p>결과물　{specialty.deliverable}</p>
              <a href={specialty.reference.url} target="_blank" rel="noopener noreferrer">{specialty.reference.label} ↗</a>
            </details>}
          </div>
        </Workbook>
      </GuideArticle>;
    })}
    <div className={s.shell}><Lectures /></div>
    <nav className={s.end + " " + s.shell} aria-label="교육 자료 다음 단계">
      <Link href="/onair?tab=guides">← 실무 자료</Link>
      <Link href={consult.href}>{consult.label} →</Link>
    </nav>
  </main>;
}
