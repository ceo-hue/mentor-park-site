import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { findMentor } from "@/content/mentors";
import { orgProjects, orgSession } from "@/lib/mentoring/org-access";
import { mentorsReady } from "@/lib/mentoring/store";
import { orgLogout } from "./actions";
import { OrgInfoForm } from "./OrgInfoForm";
import { Pill, SectionLabel, T, Tag } from "../ui";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "기관 워크스페이스 | 온에어플래닛", robots: { index: false, follow: false }, referrer: "no-referrer" };

/** 기관 워크스페이스: 담당자로 등록된 프로젝트의 진행 현황 보고서로 들어간다 */
export default async function OrgPage() {
  const email = await orgSession();
  if (!email) redirect("/mentoring/login");
  await mentorsReady();
  const list = await orgProjects(email);
  const me = list[0]?.manager;
  return (
    <main className="mx-auto max-w-5xl px-5 pt-6 md:px-8">
      <div className="holo relative flex min-h-24 items-end overflow-hidden rounded-2xl px-5 pb-3 pt-4 md:min-h-28 md:px-7">
        <span aria-hidden="true" className="dots absolute inset-0 opacity-40" />
        <span aria-hidden="true" className="relative font-display text-[clamp(2.75rem,7vw,5rem)] leading-none text-white/90">AGENCY</span>
      </div>
      <div className="mt-6 flex flex-wrap items-end justify-between gap-4 px-1">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2"><Tag>AGENCY</Tag><Pill>{email}</Pill></div>
          <h1 className={`mt-2 ${T.title}`}>{me ? `${me.org ? `${me.org} · ` : ""}${me.name}${me.title ? ` ${me.title}` : ""}` : "기관 워크스페이스"}</h1>
          <p className={`mt-1 ${T.body} text-mute`}>맡으신 프로젝트의 진행 현황, 참여 기업, 보고서와 서류를 볼 수 있습니다.</p>
        </div>
        <form action={orgLogout}>
          <button className={`rounded-full border border-ink/15 bg-white px-4 py-2 text-mute hover:text-ink ${T.strong}`}>로그아웃</button>
        </form>
      </div>

      <section aria-labelledby="org-projects" className="mt-10">
        <SectionLabel id="org-projects" en="PROJECTS" ko="맡은 프로젝트" aside={<Pill>{list.length}건</Pill>} />
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          {list.map(({ project, report }) => (
            <Link key={project.id} href={report} className="motion-surface group block p-5 transition hover:-translate-y-0.5 sm:p-6">
              <div className="flex flex-wrap items-center gap-2">
                <Pill tone={project.status === "active" ? "blue" : "soft"}>{project.status === "active" ? "진행 중" : "완료"}</Pill>
                <span className={`${T.small} text-mute`}>{findMentor(project.mentor)?.name ?? ""} 멘토 · {project.sessions}회차</span>
              </div>
              <h2 className={`mt-3 ${T.heading}`}>{project.name}</h2>
              <p className={`mt-4 ${T.strong} text-planet-ink`}>진행 현황 보고서 열기 <span aria-hidden="true" className="inline-block transition group-hover:translate-x-1">→</span></p>
            </Link>
          ))}
          {!list.length && (
            <p className={`motion-surface p-5 ${T.body} text-mute sm:col-span-2`}>
              아직 담당자로 등록된 프로젝트가 없습니다. 운영자가 프로젝트 담당자로 등록하면 여기에 보입니다.
            </p>
          )}
        </div>
      </section>

      {me && (
        <section aria-labelledby="org-info" className="mt-12 scroll-mt-6">
          <SectionLabel id="org-info" en="PROFILE" ko="내 정보" />
          <p className={`mt-1 ${T.small} text-mute`}>맡은 프로젝트의 진행 현황 보고서와 안내 메일에 이 이름으로 나옵니다. 이메일은 아이디라 바꿀 수 없어요.</p>
          <div className="motion-surface mt-4 p-4 sm:p-6">
            <OrgInfoForm initial={{ name: me.name, org: me.org ?? "", title: me.title ?? "" }} />
          </div>
        </section>
      )}
    </main>
  );
}
