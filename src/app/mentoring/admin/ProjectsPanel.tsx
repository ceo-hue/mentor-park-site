import { dateLabel, slotLabel, teamKey, type Booking, type Project } from "@/lib/mentoring/config";
import { projectTone } from "@/lib/mentoring/palette";
import { markSession, setProjectStatus } from "../actions";
import { CreateProjectForm, ProjectPasswordForm } from "./ProjectForms";
import { ShareKit } from "./ShareKit";
import { InvitePanel } from "./InvitePanel";
import { ProjectEditor } from "./ProjectEditor";
import { mailEnabled } from "@/lib/mentoring/mail";
import { findMentor } from "@/content/mentors";

type Team = { key: string; org: string; name: string; sessions: Booking[] };

/** 프로젝트별 팀 진행 현황: 팀마다 회차를 칸으로 보여 주고, 멘토가 진행 완료를 체크한다 */
export function ProjectsPanel({ mentor, mentorName, projects, bookings }: { mentor: string; mentorName: string; projects: Project[]; bookings: Booking[] }) {
  return (
    <section id="projects" aria-labelledby="projects-heading" className="scroll-mt-24">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="projects-heading" className="text-lg font-black">{mentorName} 멘토 프로젝트</h2>
          <p className="mt-1 text-sm text-mute">프로젝트를 열면 참가자, 회차 진행, 공유 설정을 확인할 수 있습니다.</p>
        </div>
        <CreateProjectForm mentor={mentor} />
      </div>

      {projects.length === 0 ? (
        <p className="mt-3 rounded-2xl bg-white px-4 py-6 text-center text-sm text-mute">아직 프로젝트가 없습니다.</p>
      ) : (
        <div className="mt-3 grid gap-3">
          {projects.map((x) => (
            <ProjectCard key={x.id} project={x} mentorName={mentorName} bookings={bookings.filter((b) => b.project === x.id)} />
          ))}
        </div>
      )}
    </section>
  );
}

function ProjectCard({ project, mentorName, bookings }: { project: Project; mentorName: string; bookings: Booking[] }) {
  const tone = projectTone(project.color);
  const done = project.status === "completed";
  const teams = new Map<string, Team>();
  // 참가자 명단이 있으면 아직 신청하지 않은 사람도 보이게 먼저 채운다
  for (const r of project.roster ?? []) teams.set(teamKey(r.email), { key: teamKey(r.email), org: r.name, name: r.item ?? "", sessions: [] });
  for (const b of bookings) {
    if (b.status !== "requested" && b.status !== "confirmed") continue;
    const key = teamKey(b.email);
    const team = teams.get(key) ?? { key, org: b.org, name: b.name, sessions: [] };
    team.sessions.push(b);
    teams.set(key, team);
  }
  const list = [...teams.values()].map((t) => ({ ...t, sessions: t.sessions.sort((a, b) => (a.session_no ?? 0) - (b.session_no ?? 0)) }));
  const total = list.length * project.sessions;
  const finished = list.reduce((n, t) => n + t.sessions.filter((s) => s.session_done).length, 0);
  const percent = total ? Math.round((finished / total) * 100) : 0;

  return (
    <details className={`motion-surface group/project overflow-hidden border-t-4 ${tone.line}`}>
      <summary className="flex list-none cursor-pointer flex-wrap items-center justify-between gap-3 p-4 hover:bg-sky-0 sm:px-5 [&::-webkit-details-marker]:hidden">
        <span className="flex min-w-0 flex-wrap items-center gap-2">
          <span className={`max-w-full rounded-full ${tone.solid} px-3 py-1 text-sm font-black wrap-anywhere text-white`}>{project.name}</span>
          <span className="rounded-full border border-ink/10 bg-white px-2.5 py-0.5 text-xs font-bold">팀당 {project.sessions}회차</span>
          <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${done ? "bg-[#e7f6ee] text-[#1d7a4a]" : "bg-sky-1 text-planet-ink"}`}>{done ? "완료" : "진행 중"}</span>
        </span>
        <span className="flex items-center gap-3">
          <span className="block w-32 sm:w-40">
            <span className="flex justify-between text-[11px] font-bold text-mute">
              <span>회차 진행</span>
              <span className="tabular-nums">
                {finished}/{total} · {percent}%
              </span>
            </span>
            <span className="mt-1 block h-2 overflow-hidden rounded-full bg-sky-1" aria-hidden="true">
              <span className={`block h-full ${tone.solid}`} style={{ width: `${percent}%` }} />
            </span>
          </span>
          <span aria-hidden="true" className="text-base text-mute transition-transform group-open/project:rotate-180">⌄</span>
        </span>
      </summary>

      <div className="border-t border-ink/10 bg-white/60 p-4 sm:px-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-sm font-black">참가자 · 회차 진행</h3>
          <form action={setProjectStatus}>
            <input type="hidden" name="id" value={project.id} />
            <input type="hidden" name="status" value={done ? "active" : "completed"} />
            <button type="submit" className={`rounded-full px-4 py-2 text-xs font-bold ${done ? "border border-ink/15 bg-white text-mute hover:text-ink" : "bg-ink text-white hover:bg-planet-ink"}`}>
              {done ? "다시 진행" : "프로젝트 완료"}
            </button>
          </form>
        </div>
        {list.length === 0 ? (
          <p className="text-sm text-mute">아직 신청한 팀이 없습니다. 달력에서 이 프로젝트의 시간을 열고 시트 비밀번호를 멘티에게 알려 주세요.</p>
        ) : (
          <ul className="grid gap-2">
            {list.map((t) => (
              <li key={t.key} className="grid gap-2 rounded-xl border border-ink/10 bg-white p-3 md:grid-cols-[12rem_1fr] md:items-center">
                <p className="min-w-0">
                  <b className="block truncate">{t.org}</b>
                  <span className="text-xs text-mute">
                    {t.name} · {t.sessions.filter((s) => s.session_done).length}/{project.sessions}회 완료
                  </span>
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {Array.from({ length: project.sessions }, (_, i) => {
                    const s = t.sessions.find((x) => x.session_no === i + 1);
                    if (!s)
                      return (
                        <span key={i} className="inline-flex min-h-9 items-center rounded-lg border border-dashed border-ink/15 px-2.5 text-xs font-bold text-mute/70">
                          {i + 1}회차 · 미신청
                        </span>
                      );
                    return (
                      <form key={i} action={markSession}>
                        <input type="hidden" name="id" value={s.id} />
                        <input type="hidden" name="done" value={s.session_done ? "0" : "1"} />
                        <button
                          type="submit"
                          disabled={s.status !== "confirmed"}
                          title={s.status === "confirmed" ? (s.session_done ? "진행 완료 해제" : "진행 완료로 체크") : "멘토 확정 전입니다"}
                          className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg border px-2.5 text-left text-xs font-bold transition-colors ${
                            s.session_done
                              ? `${tone.solid} border-transparent text-white`
                              : s.status === "confirmed"
                                ? `${tone.soft} ${tone.text} border-transparent hover:brightness-95`
                                : "border-[#f0dfc1] bg-[#fff5e4] text-[#865510]"
                          }`}
                        >
                          <span aria-hidden="true">{s.session_done ? "✓" : s.status === "confirmed" ? "○" : "…"}</span>
                          {i + 1}회차 · {dateLabel(s.date)} {slotLabel(s.hour).slice(0, 5)}
                          {s.status !== "confirmed" && " · 확인 대기"}
                        </button>
                      </form>
                    );
                  })}
                </div>
              </li>
            ))}
          </ul>
        )}
        <div className="@container mt-3 space-y-3 border-t border-ink/10 pt-3">
          <ProjectEditor
            id={project.id}
            name={project.name}
            sessions={project.sessions}
            intro={project.intro ?? ""}
            plan={project.plan ?? []}
            instant={Boolean(project.instant)}
            mail={project.mail ?? {}}
            roster={project.roster ?? []}
            bookedEmails={[...teams.values()].filter((t) => t.sessions.length > 0).map((t) => t.key)}
          />
          {!done && project.roster?.length ? (
            <InvitePanel
              projectId={project.id}
              projectName={project.name}
              sessions={project.sessions}
              path={`/mentoring/mentors/${project.mentor}?sheet=p-${project.id}`}
              people={project.roster.map((r) => ({ name: r.name, email: r.email, booked: teams.get(teamKey(r.email))?.sessions.length ?? 0 }))}
              mentorEmail={findMentor(project.mentor)?.email ?? ""}
              mailReady={mailEnabled()}
            />
          ) : null}
          {!done && (
            <ShareKit
              path={`/mentoring/mentors/${project.mentor}?sheet=p-${project.id}`}
              title={project.name}
              mentorName={mentorName}
              sessions={project.sessions}
              fileName={project.id}
            />
          )}
          <ProjectPasswordForm id={project.id} />
        </div>
      </div>
    </details>
  );
}
