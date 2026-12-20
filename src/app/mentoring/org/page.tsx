import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { eventName, eventPath, type MentorEvent } from "@/content/events";
import { findMentor } from "@/content/mentors";
import { orgPrograms, orgProjects, orgSession, type OrgProject } from "@/lib/mentoring/org-access";
import { getStore, mentorsReady } from "@/lib/mentoring/store";
import { programMentoringsOf } from "@/lib/site/overrides";
import { siteSettings } from "@/lib/site/settings";
import { eventStatus, eventWhen } from "../events/format";
import { orgLogout } from "./actions";
import { OrgInfoForm } from "./OrgInfoForm";
import { Pill, SectionLabel, T, Tag } from "../ui";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "기관 워크스페이스 | 온에어플래닛", robots: { index: false, follow: false }, referrer: "no-referrer" };

/** 프로그램 멘토 요청 현황 (신청한 분 이름 · 연락처는 보이지 않고 수만 센다) */
type RequestSummary = { total: number; active: number; waitlist: number; cancelled: number; byMentor: { name: string; count: number }[] };
async function requestSummary(e: MentorEvent): Promise<RequestSummary | null> {
  const store = getStore();
  if (!e.tickets || !store) return null;
  const rows = await store.listEventRequests(e.slug).catch(() => null);
  if (!rows) return null;
  const live = rows.filter((q) => !q.details?.cancelled);
  const byMentor = new Map<string, number>();
  for (const q of live) byMentor.set(q.mentor, (byMentor.get(q.mentor) ?? 0) + 1);
  return {
    total: e.tickets.total,
    active: Math.min(live.length, e.tickets.total),
    waitlist: Math.max(0, live.length - e.tickets.total),
    cancelled: rows.length - live.length,
    byMentor: [...byMentor].map(([slug, count]) => ({ name: findMentor(slug)?.name ?? slug, count })).sort((a, b) => b.count - a.count),
  };
}

/** 기관 워크스페이스: 초대받은 프로그램의 현황과, 담당자로 등록된 멘토링의 진행 현황 보고서 */
export default async function OrgPage() {
  const email = await orgSession();
  if (!email) redirect("/mentoring/login");
  await mentorsReady();
  const [list, programs, settings] = await Promise.all([orgProjects(email), orgPrograms(email), siteSettings()]);
  const reporter = programs[0]?.reporter;
  const me = reporter ? { name: reporter.name, org: reporter.org, title: reporter.title } : list[0]?.manager;
  const summaries = await Promise.all(programs.map(({ event }) => requestSummary(event)));
  // 프로그램 안 멘토링 (내가 보고서를 볼 수 있는 것만)
  const reportOf = new Map(list.map((x) => [x.project.id, x]));
  const inPrograms = programs.map(({ event }) => programMentoringsOf(event.slug, settings).map((id) => reportOf.get(id)).filter((x): x is OrgProject => Boolean(x)));
  const shown = new Set(inPrograms.flat().map((x) => x.project.id));
  const others = list.filter((x) => !shown.has(x.project.id));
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
          <p className={`mt-1 ${T.body} text-mute`}>맡으신 프로그램의 진행 현황, 참여 기업, 보고서와 서류를 볼 수 있습니다.</p>
        </div>
        <form action={orgLogout}>
          <button className={`rounded-full border border-ink/15 bg-white px-4 py-2 text-mute hover:text-ink ${T.strong}`}>로그아웃</button>
        </form>
      </div>

      {programs.length > 0 && (
        <section aria-labelledby="org-programs" className="mt-10">
          <SectionLabel id="org-programs" en="PROGRAMS" ko="초대받은 프로그램" aside={<Pill>{programs.length}건</Pill>} />
          <div className="mt-4 grid gap-4">
            {programs.map(({ event }, i) => {
              const status = eventStatus(event);
              const sum = summaries[i];
              const mentorings = inPrograms[i];
              return (
                <article key={event.slug} className="motion-surface p-5 sm:p-6">
                  <div className="flex flex-wrap items-center gap-2">
                    <Pill tone={status.kind === "done" ? "soft" : "blue"}>{status.label}</Pill>
                    <span className={`${T.small} text-mute`}>{eventWhen(event)}</span>
                  </div>
                  <h2 className={`mt-3 ${T.heading}`}>{`${eventName(event)} ${event.subtitle ?? ""}`.trim()}</h2>
                  <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <Stat label="멘토단" value={`${event.mentors.length}명`} />
                    {sum ? (
                      <>
                        <Stat label="멘토 요청" value={`${sum.active} / ${sum.total}`} />
                        <Stat label="대기" value={`${sum.waitlist}건`} />
                        <Stat label="취소" value={`${sum.cancelled}건`} />
                      </>
                    ) : (
                      <Stat label="멘토링" value={`${mentorings.length}개`} />
                    )}
                  </dl>
                  {sum && sum.byMentor.length > 0 && (
                    <p className={`mt-3 ${T.small} text-mute`}>멘토별 요청 · {sum.byMentor.map((m) => `${m.name} ${m.count}`).join(" · ")}</p>
                  )}
                  {mentorings.length > 0 && (
                    <ul className="mt-4 grid gap-2 border-t border-ink/10 pt-4 sm:grid-cols-2">
                      {mentorings.map(({ project, report }) => (
                        <li key={project.id}>
                          <Link href={report} className="group flex min-h-12 items-center justify-between gap-3 rounded-xl border border-ink/10 px-4 py-2 hover:border-planet-ink">
                            <span className="min-w-0">
                              <span className={`block truncate ${T.strong}`}>{project.name}</span>
                              <span className={`block ${T.caption} text-mute`}>{findMentor(project.mentor)?.name ?? ""} 멘토 · {project.sessions}회차 · {project.status === "active" ? "진행 중" : "완료"}</span>
                            </span>
                            <span className={`shrink-0 ${T.small} font-bold text-planet-ink`}>보고서 <span aria-hidden="true" className="inline-block transition group-hover:translate-x-1">→</span></span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                  <p className="mt-4"><Link href={eventPath(event.slug)} className={`${T.small} font-bold text-planet-ink underline-offset-2 hover:underline`}>프로그램 페이지 보기 →</Link></p>
                </article>
              );
            })}
          </div>
        </section>
      )}

      {(others.length > 0 || !programs.length) && (
      <section aria-labelledby="org-projects" className="mt-10">
        <SectionLabel id="org-projects" en="MENTORING" ko={programs.length ? "그 밖에 맡은 멘토링" : "맡은 멘토링"} aside={<Pill>{others.length}건</Pill>} />
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          {others.map(({ project, report }) => (
            <Link key={project.id} href={report} className="motion-surface group block p-5 transition hover:-translate-y-0.5 sm:p-6">
              <div className="flex flex-wrap items-center gap-2">
                <Pill tone={project.status === "active" ? "blue" : "soft"}>{project.status === "active" ? "진행 중" : "완료"}</Pill>
                <span className={`${T.small} text-mute`}>{findMentor(project.mentor)?.name ?? ""} 멘토 · {project.sessions}회차</span>
              </div>
              <h2 className={`mt-3 ${T.heading}`}>{project.name}</h2>
              <p className={`mt-4 ${T.strong} text-planet-ink`}>진행 현황 보고서 열기 <span aria-hidden="true" className="inline-block transition group-hover:translate-x-1">→</span></p>
            </Link>
          ))}
          {!others.length && (
            <p className={`motion-surface p-5 ${T.body} text-mute sm:col-span-2`}>
              아직 맡은 프로그램이 없습니다. 운영자가 프로그램 보고 담당자로 초대하면 여기에 보입니다.
            </p>
          )}
        </div>
      </section>
      )}

      {me && (
        <section aria-labelledby="org-info" className="mt-12 scroll-mt-6">
          <SectionLabel id="org-info" en="PROFILE" ko="내 정보" />
          <p className={`mt-1 ${T.small} text-mute`}>맡은 프로그램의 진행 현황 보고서와 안내 메일에 이 이름으로 나옵니다. 이메일은 아이디라 바꿀 수 없어요.</p>
          <div className="motion-surface mt-4 p-4 sm:p-6">
            <OrgInfoForm initial={{ name: me.name, org: me.org ?? "", title: me.title ?? "" }} />
          </div>
        </section>
      )}
    </main>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0 rounded-xl bg-sky-0 px-3 py-2">
      <dt className={`${T.caption} text-mute`}>{label}</dt>
      <dd className={`${T.strong} tabular-nums`}>{value}</dd>
    </div>
  );
}
