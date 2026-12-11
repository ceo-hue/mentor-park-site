import { GROUP_MODE_LABEL, groupWhen, hasGroups, hasOneOnOne, joinModeOf, teamKey, todayKST, type Booking, type GroupSignup, type Project } from "@/lib/mentoring/config";
import { GroupBoard, type BoardGroup } from "./GroupBoard";
import { projectTone } from "@/lib/mentoring/palette";
import { setProjectStatus } from "../project-actions";
import { projectParticipants } from "@/lib/mentoring/participants";
import { ParticipantCards } from "./ParticipantCards";
import { ManagerPanel } from "./ManagerPanel";
import { ProjectTools } from "./ProjectTools";
import { reportPath } from "@/lib/mentoring/report";
import { readSheetPassword } from "@/lib/mentoring/sheetPassword";
import { CreateProjectForm, ProjectPasswordForm } from "./ProjectForms";
import { ShareKit } from "./ShareKit";
import { PendingButton } from "./PendingButton";
import { InvitePanel } from "./InvitePanel";
import { FilesMailPanel } from "./FilesMailPanel";
import { ProjectEditor } from "./ProjectEditor";
import { mailEnabled } from "@/lib/mentoring/mail";
import { findMentor } from "@/content/mentors";
import type { ProfileRecord } from "@/lib/mentoring/profileData";
import { recordMonth } from "@/lib/mentoring/records";
import { RecordButton } from "./RecordButton";
import type { MentorDocument } from "@/lib/mentoring/documents";

type Records = { mentoring: ProfileRecord[]; lecture: ProfileRecord[] };

/** 프로젝트별 팀 진행 현황: 팀마다 회차를 칸으로 보여 주고, 멘토가 진행 완료를 체크한다 */
export function ProjectsPanel({ mentor, mentorName, projects, bookings, groupSignups, records, openProject, places = [], documents = null }: { mentor: string; mentorName: string; projects: Project[]; bookings: Booking[]; groupSignups: GroupSignup[]; records: Records; /** 일정 탭 '설정 ›'에서 온 프로젝트: 펼친 채로 연다 */ openProject?: string; /** 멘토의 대면 장소 목록 */ places?: string[]; /** 설정 → 자료함 (참가자 안내 메일에 함께 보낼 자료) */ documents?: MentorDocument[] | null }) {
  const card = (x: Project) => (
    <ProjectCard key={x.id} open={x.id === openProject} places={places} project={x} mentorName={mentorName} records={records} bookings={bookings.filter((b) => b.project === x.id)} signups={groupSignups.filter((s) => s.project === x.id && s.status === "confirmed")} documents={documents} />
  );
  // 진행 중은 만든 순서대로 위에, 종료된 프로젝트는 최근에 끝난 것부터 아래에 따로
  const active = projects.filter((x) => x.status !== "completed");
  const ended = projects.filter((x) => x.status === "completed").sort((a, b) => (b.completed_at ?? "").localeCompare(a.completed_at ?? ""));
  return (
    <section id="projects" aria-labelledby="projects-heading" className="scroll-mt-24">
      {/* 제목은 화면 읽기용으로만 (탭 이름이 이미 알려 준다). 새 프로젝트 버튼은 목록 바로 위 왼쪽, 카드 사이와 같은 간격 */}
      <h2 id="projects-heading" className="sr-only">{mentorName} 멘토 프로젝트</h2>
      <CreateProjectForm mentor={mentor} />

      {active.length === 0 ? (
        <p className="mt-3 rounded-2xl bg-white px-4 py-6 text-center text-sm text-mute">{ended.length ? "진행 중인 프로젝트가 없습니다." : "아직 프로젝트가 없습니다."}</p>
      ) : (
        <div className="mt-3 grid gap-3">{active.map(card)}</div>
      )}

      {ended.length > 0 && (
        <div className="mt-8">
          <h3 className="flex items-center gap-2 text-sm font-black text-mute">
            종료된 프로젝트 <span className="rounded-full bg-sky-1 px-2 py-0.5 text-xs text-planet-ink">{ended.length}</span>
          </h3>
          <div className="mt-3 grid gap-3">{ended.map(card)}</div>
        </div>
      )}
    </section>
  );
}

function ProjectCard({ open, places, project, mentorName, records, bookings, signups, documents }: { open?: boolean; places: string[]; project: Project; mentorName: string; records: Records; bookings: Booking[]; signups: GroupSignup[]; documents: MentorDocument[] | null }) {
  const tone = projectTone(project.color);
  const done = project.status === "completed";
  const participants = projectParticipants(project, bookings);
  const roundsByEmail = new Map(participants.map((person) => [person.email, person.rounds.map((round) => round.session_no ?? 0).filter(Boolean)]));
  const total = participants.length * project.sessions;
  const finished = participants.reduce((count, person) => count + person.rounds.filter((round) => round.session_done).length, 0);
  const ready = mailEnabled();
  const sheet = `/mentoring/mentors/${project.mentor}?sheet=p-${project.id}`;
  const mentorEmail = findMentor(project.mentor)?.email ?? "";
  // 비밀번호를 바꿀 때마다 함께 저장하므로 지금 비밀번호와 같다 (메일을 보낼 때 서버가 한 번 더 확인)
  const sheetPassword = readSheetPassword(project);
  const mailPassword = sheetPassword.inMail ? (sheetPassword.password ?? "") : "";
  const managers = (project.managers ?? []).map((m) => ({ name: m.name, title: m.title ?? "", org: m.org ?? "", email: m.email, path: reportPath(project, m) }));
  // 그룹 멘토링
  const oneOnOne = hasOneOnOne(project);
  const grouped = hasGroups(project);
  const crew = new Map((project.crew ?? []).map((c) => [c.id, c]));
  const board: BoardGroup[] = (project.groups ?? []).map((g) => ({
    id: g.id,
    name: g.name,
    capacity: g.capacity,
    when: project.group_mode === "session" ? groupWhen(g) : g.mode ? (g.mode === "remote" ? "비대면" : "대면") : "",
    place: g.place ?? "",
    note: g.note ?? "",
    mentors: g.mentors.map((id) => crew.get(id)?.name).filter((n): n is string => Boolean(n)),
    members: signups
      .filter((s) => s.group_id === g.id)
      .map((s) => ({ id: s.id, name: s.name, company: s.company, item: s.item, email: s.email, phone: s.phone, mailed: Boolean(s.mail_log?.length) })),
  }));
  const groupCap = board.reduce((n, g) => n + g.capacity, 0);
  const groupTaken = Object.fromEntries(board.map((g) => [g.id, g.members.length]));
  const joinedKeys = new Set(signups.map((s) => teamKey(s.email)));
  const waiting = (project.roster ?? []).filter((r) => !joinedKeys.has(teamKey(r.email))).map((r) => r.name);
  const barLabel = oneOnOne ? "회차 진행" : "그룹 신청";
  const barDone = oneOnOne ? finished : signups.length;
  const barTotal = oneOnOne ? total : groupCap;
  const barPercent = barTotal ? Math.round((barDone / barTotal) * 100) : 0;
  // 프로필 '기관 멘토링 이력'에 올릴 때 미리 채울 값: 시작한 달 · 담당자 기관 · 프로젝트 이름
  const startedOn = [...(project.plan ?? []).map((p) => p.from ?? ""), ...bookings.map((b) => b.date)].filter(Boolean).sort()[0] ?? project.created_at.slice(0, 10);
  const recordDraft = { date: recordMonth(startedOn), org: managers.find((m) => m.org)?.org ?? "", program: project.name, role: "멘토" };

  return (
    <details id={`project-${project.id}`} open={open} className={`motion-surface group/project scroll-mt-24 overflow-hidden border-t-4 ${tone.line}`}>
      <summary className="flex list-none cursor-pointer flex-wrap items-center justify-between gap-3 p-4 hover:bg-sky-0 sm:px-5 [&::-webkit-details-marker]:hidden">
        <span className="flex min-w-0 flex-wrap items-center gap-2">
          <span className={`max-w-full rounded-full ${tone.solid} px-3 py-1 text-sm font-black wrap-anywhere text-white`}>{project.name}</span>
          {oneOnOne && <span className="rounded-full border border-ink/10 bg-white px-2.5 py-0.5 text-xs font-bold">팀당 {project.sessions}회차</span>}
          {grouped && (
            <span className="rounded-full border border-planet/30 bg-sky-0 px-2.5 py-0.5 text-xs font-bold text-planet-ink">
              그룹 {board.length}개 · {GROUP_MODE_LABEL[project.group_mode!]}
            </span>
          )}
          <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${done ? "bg-[#e7f6ee] text-[#1d7a4a]" : "bg-sky-1 text-planet-ink"}`}>{done ? "완료" : "진행 중"}</span>
        </span>
        <span className="flex items-center gap-3">
          <span className="block w-32 sm:w-40">
            <span className="flex justify-between text-[11px] font-bold text-mute">
              <span>{barLabel}</span>
              <span className="tabular-nums">
                {barDone}/{barTotal} · {barPercent}%
              </span>
            </span>
            <span className="mt-1 block h-2 overflow-hidden rounded-full bg-sky-1" aria-hidden="true">
              <span className={`block h-full ${tone.solid}`} style={{ width: `${barPercent}%` }} />
            </span>
          </span>
          <span aria-hidden="true" className="text-base text-mute transition-transform group-open/project:rotate-180">⌄</span>
        </span>
      </summary>

      <div className="border-t border-ink/10 bg-white/60 p-4 sm:px-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-sm font-black">{oneOnOne ? "참가자 · 회차 진행" : "그룹 멘토링"}</h3>
          <span className="flex flex-wrap items-center justify-end gap-2">
          <RecordButton mentor={project.mentor} kinds={["mentoring"]} draft={recordDraft} records={records} />
          <PendingButton action={setProjectStatus} fields={{ id: project.id, status: done ? "active" : "completed" }} pendingText="저장 중…" className={`rounded-full px-4 py-2 text-xs font-bold disabled:opacity-60 ${done ? "border border-ink/15 bg-white text-mute hover:text-ink" : "bg-planet-ink text-white hover:brightness-110"}`}>
            {done ? "다시 진행" : "프로젝트 완료"}
          </PendingButton>
          </span>
        </div>
        {/* 참가자 명단: 카드를 눌러 정보(아이템명 등)를 고치고, 끝의 '+ 참가자 추가'로 사람을 더한다 */}
        {participants.length === 0 && <p className="mb-2 text-sm text-mute">아직 등록된 참가자가 없습니다. &lsquo;+ 참가자 추가&rsquo;로 명단을 채워 주세요.</p>}
        <ParticipantCards project={{ id: project.id, name: project.name, sessions: project.sessions, status: project.status, mentor: project.mentor, library: documents }} participants={participants} today={todayKST()} mailReady={ready} showRounds={oneOnOne} />
        {grouped && (
          <div className="mt-4 border-t border-ink/10 pt-3">
            <GroupBoard projectId={project.id} modeLabel={GROUP_MODE_LABEL[project.group_mode!]} groups={board} roster={(project.roster ?? []).map((r) => r.name)} waiting={waiting} mailReady={ready} done={done} title={oneOnOne} />
          </div>
        )}
        {!oneOnOne && !grouped && <p className="mt-3 text-sm text-mute">프로젝트 설정 → 프로젝트 정보의 운영 방식·그룹에서 그룹을 만들어 주세요.</p>}
        <div className="mt-3 border-t border-ink/10 pt-3">
          <ProjectTools
            tools={[
              {
                id: "settings",
                label: "프로젝트 설정",
                icon: "✎",
                hint: "프로젝트 정보·참가 방식·운영 방식, 멘토진, 메일 문구, 링크·QR, 시트 비밀번호를 정합니다. 참가자는 위 카드에서 고치고 더합니다.",
                node: (
                  <ProjectEditor
                    embedded
                    id={project.id}
                    name={project.name}
                    sessions={project.sessions}
                    intro={project.intro ?? ""}
                    plan={project.plan ?? []}
                    places={places}
                    instant={Boolean(project.instant)}
                    mail={project.mail ?? {}}
                    roster={project.roster ?? []}
                    joinMode={joinModeOf(project)}
                    bookedEmails={participants.filter((person) => person.rounds.length > 0).map((person) => person.email)}
                    oneOnOne={oneOnOne}
                    groupMode={project.group_mode ?? null}
                    groups={project.groups ?? []}
                    groupPick={project.group_pick ?? 1}
                    crew={project.crew ?? []}
                    groupTaken={groupTaken}
                    extraTabs={[
                      ...(!done
                        ? [{ id: "share", label: "링크·QR", node: (<><p className="mb-3 text-xs text-mute">직접 보낼 메일이나 문자에 넣을 신청 링크, QR, 안내 문구입니다.</p><ShareKit embedded path={sheet} title={project.name} mentorName={mentorName} sessions={project.sessions} fileName={project.id} /></>) }]
                        : []),
                      {
                        id: "password",
                        label: "시트 비밀번호",
                        node: (
                          <>
                            <p className="mb-3 text-xs text-mute">참가자가 신청 페이지를 열 때 쓰는 비밀번호입니다. 안내 메일에 넣을지도 여기서 정합니다.</p>
                            <ProjectPasswordForm id={project.id} password={sheetPassword.password} inMail={sheetPassword.inMail} />
                          </>
                        ),
                      },
                    ]}
                  />
                ),
              },
              ...(project.roster?.length
                ? [{
                    id: "files",
                    label: "자료 보내기",
                    icon: "📎",
                    hint: `자료함의 자료를 명단에서 체크한 참가자(전체 선택 가능)에게 메일로 보냅니다.`,
                    node: <FilesMailPanel mentor={project.mentor} projectId={project.id} projectName={project.name} people={project.roster.map((r) => ({ name: r.name, email: r.email, org: r.item }))} documents={documents} mailReady={ready} />,
                  }]
                : []),
              ...(!done && project.roster?.length
                ? [{
                    id: "invite",
                    label: "참가자 안내 메일",
                    icon: "✉",
                    hint: `명단 ${project.roster.length}명에게 신청 링크·QR·비밀번호를 메일로 보냅니다.`,
                    node: (
                      <InvitePanel
                        embedded
                        mailPassword={mailPassword}
                        projectId={project.id}
                        projectName={project.name}
                        sessions={project.sessions}
                        path={sheet}
                        people={project.roster.map((r) => ({ name: r.name, email: r.email, rounds: roundsByEmail.get(teamKey(r.email)) ?? [] }))}
                        mentorEmail={mentorEmail}
                        mailReady={ready}
                        documents={documents}
                        mentor={project.mentor}
                      />
                    ),
                  }]
                : []),
              {
                id: "report",
                label: "담당자 공유",
                icon: "📊",
                badge: String(managers.length),
                hint: "담당자는 참가자별 회차 현황과 보고 메일에 고른 자료만 봅니다. 연락처·메모는 보이지 않습니다.",
                node: <ManagerPanel embedded projectId={project.id} managers={managers} mailReady={ready} mentorEmail={mentorEmail} />,
              },
            ]}
          />
        </div>
      </div>
    </details>
  );
}
