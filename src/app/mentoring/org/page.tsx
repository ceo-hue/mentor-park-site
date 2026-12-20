import { eventTickets } from "@/lib/mentoring/event-tickets";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { eventName, eventPath, type MentorEvent } from "@/content/events";
import { findMentor, mentors as allMentors } from "@/content/mentors";
import { todayKST } from "@/lib/mentoring/config";
import { orgAccount, orgPrograms, orgProjects, orgSession, type OrgProject } from "@/lib/mentoring/org-access";
import { customKey, draftOf } from "@/lib/site/custom-events";
import { INVITE_LABEL, pickedOf, REVIEW_LABEL } from "@/lib/site/org-programs";
import { eventHidden, mentorHidden } from "@/lib/site/overrides";
import { EditProgramButton, NewProgramButton } from "./OrgProgramTools";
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
type RequestSummary = { total: number; active: number; held: number; left: number; waitlist: number; cancelled: number; byMentor: { name: string; count: number }[] };
async function requestSummary(e: MentorEvent): Promise<RequestSummary | null> {
  const store = getStore();
  if (!e.tickets || !store) return null;
  const rows = await store.listEventRequests(e.slug).catch(() => null);
  if (!rows) return null;
  const tickets = eventTickets(rows, e.tickets.total);
  const live = tickets.list.filter(r => !r.held && !r.released && !r.waitlist).map(r => r.q);
  const byMentor = new Map<string, number>();
  for (const q of live) byMentor.set(q.mentor, (byMentor.get(q.mentor) ?? 0) + 1);
  return {
    total: e.tickets.total,
    active: tickets.assigned,
    held: tickets.list.filter(r => r.held && !r.waitlist).length,
    left: tickets.left,
    waitlist: tickets.waiting,
    cancelled: tickets.released,
    byMentor: [...byMentor].map(([slug, count]) => ({ name: findMentor(slug)?.name ?? slug, count })).sort((a, b) => b.count - a.count),
  };
}

/** 기관 워크스페이스: 초대받은 프로그램의 현황과, 담당자로 등록된 멘토링의 진행 현황 보고서 */
export default async function OrgPage() {
  const email = await orgSession();
  if (!email) redirect("/mentoring/login");
  await mentorsReady();
  const [list, programs, settings, account] = await Promise.all([orgProjects(email), orgPrograms(email), siteSettings(), orgAccount(email)]);
  const reporter = programs[0]?.reporter;
  const me = account ? { name: account.name, org: account.org, title: account.title } : reporter ? { name: reporter.name, org: reporter.org, title: reporter.title } : list[0]?.manager;
  // 이 기관이 연 프로그램 기록 (내용 고치기 · 검토 상태 · 멘토 초대)
  const ownOf = (slug: string) => {
    const record = settings.events.get(customKey(slug))?.custom;
    return record?.owner && record.owner.email.toLowerCase() === email.toLowerCase() ? record : null;
  };
  const mentorOptions = allMentors.filter((m) => !mentorHidden(m.slug, settings)).map((m) => ({ slug: m.slug, name: m.name }));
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
          <p className={`mt-1 ${T.body} text-mute`}>{account ? "프로그램을 직접 열고, 진행 현황 · 보고서와 서류를 볼 수 있습니다." : "맡으신 프로그램의 진행 현황, 참여 기업, 보고서와 서류를 볼 수 있습니다."}</p>
        </div>
        <form action={orgLogout}>
          <button className={`rounded-full border border-ink/15 bg-white px-4 py-2 text-mute hover:text-ink ${T.strong}`}>로그아웃</button>
        </form>
      </div>

      {(programs.length > 0 || account) && (
        <section aria-labelledby="org-programs" className="mt-10">
          <SectionLabel id="org-programs" en="PROGRAMS" ko={account ? "프로그램" : "초대받은 프로그램"} aside={<Pill>{programs.length}건</Pill>} />
          {account && (
            <div className="mt-4">
              <NewProgramButton today={todayKST()} mentors={mentorOptions} trusted={account.trusted} />
            </div>
          )}
          {account && !programs.length && <p className={`motion-surface mt-4 p-5 ${T.body} text-mute`}>아직 프로그램이 없습니다. 행사 · 교육 · 멘토링 프로그램을 직접 열어 보세요.</p>}
          <div className="mt-4 grid gap-4">
            {programs.map(({ event }, i) => {
              const status = eventStatus(event);
              const sum = summaries[i];
              const mentorings = inPrograms[i];
              const own = ownOf(event.slug);
              const hidden = eventHidden(event.slug, settings);
              const invites = own?.invites ?? [];
              return (
                <article key={event.slug} className="motion-surface p-5 sm:p-6">
                  <div className="flex flex-wrap items-center gap-2">
                    {own?.review && <Pill tone={own.review.status === "approved" ? "ink" : own.review.status === "rejected" ? "violet" : "soft"}>{own.review.status === "approved" && hidden ? "닫힘" : REVIEW_LABEL[own.review.status]}</Pill>}
                    <Pill tone={status.kind === "done" ? "soft" : "blue"}>{status.label}</Pill>
                    <span className={`${T.small} text-mute`}>{eventWhen(event)}</span>
                  </div>
                  <h2 className={`mt-3 ${T.heading}`}>{`${eventName(event)} ${event.subtitle ?? ""}`.trim()}</h2>
                  <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <Stat label="멘토단" value={`${event.mentors.length}명`} />
                    {sum ? (
                      <>
                        <Stat label="멘토 배정" value={`${sum.active} / ${sum.total}`} />
                        <Stat label="멘토 변경 대기" value={sum.held + "명"} />
                        <Stat label="남은 티켓" value={sum.left + "장"} />
                        <Stat label="티켓 대기" value={`${sum.waitlist}건`} />
                        <Stat label="신청 취소" value={`${sum.cancelled}건`} />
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
                  {own?.review?.status === "rejected" && own.review.note && (
                    <p className={`mt-3 rounded-xl border border-[#c9b8ec] bg-[#f6f0ff] px-3 py-2 ${T.small}`}><b>운영자 의견</b> · {own.review.note}<br /><span className="text-mute">내용을 고쳐 저장하면 다시 검토를 요청합니다.</span></p>
                  )}
                  {own?.review?.status === "pending" && <p className={`mt-3 ${T.small} text-mute`}>운영자가 검토하고 있습니다. 승인되면 프로그램 페이지가 열리고 광장에 보입니다.</p>}
                  {invites.length > 0 && (
                    <div className="mt-4 border-t border-ink/10 pt-4">
                      <p className={`${T.caption} font-bold text-mute`}>멘토 초대</p>
                      <ul className="mt-1.5 flex flex-wrap gap-1.5">
                        {invites.map((x) => (
                          <li key={`${x.role}:${x.mentor}`} className={`inline-flex min-h-8 items-center gap-1.5 rounded-full border px-3 ${T.small} ${x.status === "accepted" ? "border-[#a5c6f2] bg-[#e5efff]" : x.status === "declined" ? "border-dashed border-ink/20 text-mute" : "border-ink/10 bg-sky-0"}`}>
                            <span className="font-semibold">{findMentor(x.mentor)?.name ?? x.mentor}</span>
                            <span className="text-mute">{x.role === "speaker" ? "연사" : "멘토"} · {INVITE_LABEL[x.status]}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                  <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
                    {own && (
                      <EditProgramButton
                        draft={{ ...draftOf(event), mentors: pickedOf(invites, "mentor"), speakers: pickedOf(invites, "speaker") }}
                        poster={event.poster}
                        mentors={mentorOptions}
                        invites={Object.fromEntries(invites.map((x) => [`${x.role}:${x.mentor}`, x.status]))}
                      />
                    )}
                    {!hidden && <Link href={eventPath(event.slug)} className={`${T.small} font-bold text-planet-ink underline-offset-2 hover:underline`}>프로그램 페이지 보기 →</Link>}
                  </div>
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
