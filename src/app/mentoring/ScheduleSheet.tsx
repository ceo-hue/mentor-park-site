import Link from "next/link";
import type { Mentor } from "@/content/mentors";
import { getStore, publicSlots } from "@/lib/mentoring/store";
import { accessKey, hasScheduleAccess } from "@/lib/mentoring/access";
import { groupSections, groupWhen, hasGroups, hasOneOnOne, isGroupRound, joinModeOf, ROUND_KIND_LABEL, teamKey, todayKST, usesRoundKinds, type Project } from "@/lib/mentoring/config";
import { companyProfile, companySession } from "@/lib/mentoring/company-access";
import { JoinProjectForm, type JoinPrefill } from "./JoinProjectForm";
import { GroupSignup, type SheetGroup, type SheetSection } from "./GroupSignup";
import { BookingPanel } from "./BookingPanel";
import { RosterBooking } from "./RosterBooking";
import { AccessForm } from "./schedule/AccessForm";
import { ProposalForm } from "./ProposalForm";
import { Pill, T, Tag } from "./ui";

/** 프로젝트 시트의 예약 일정: 비밀번호 확인 → 달력과 신청서. 일반 일정은 멘토 전용이라 여기서 다루지 않는다 */
/** 멘티 시트 아래: 멘토·멘티끼리 PMF 인터뷰를 요청하는 네트워크 안내 */
function PmfInvite() {
  return (
    <Link href="/mentoring/pmf" className="group flex flex-wrap items-center gap-3 rounded-3xl border border-ink/10 bg-white px-5 py-4 hover:border-planet-ink sm:px-6">
      <span className="font-display text-[28px] font-normal leading-none text-planet-ink">PMF</span>
      <span className="min-w-0 flex-1">
        <b className={`block ${T.strong}`}>PMF 인터뷰 네트워크</b>
        <span className={`block ${T.small} text-mute`}>참여에 동의한 멘토·멘티끼리 서로의 경력을 보고, 내 아이템의 시장성을 확인할 인터뷰를 요청할 수 있습니다.</span>
      </span>
      <span className={`${T.strong} text-planet-ink group-hover:underline`}>참여하기 ›</span>
    </Link>
  );
}

/** 회차마다 1:1인지 그룹인지 한눈에 (회차별 형태를 정한 프로젝트만) */
function RoundOverview({ project }: { project: Project }) {
  if (!usesRoundKinds(project)) return null;
  const short = (d?: string) => (d ? `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}` : "");
  return (
    <section className="rounded-3xl border border-ink/10 bg-white px-5 py-4 sm:px-6">
      <p className="font-mono text-[11px] font-semibold tracking-[0.16em] text-planet-ink">ROUNDS · 회차 안내</p>
      <ol className="mt-2 grid gap-1.5">
        {Array.from({ length: project.sessions }, (_, i) => {
          const p = project.plan?.find((x) => x.no === i + 1);
          const group = isGroupRound(p);
          const how = !group ? "시간을 골라 예약" : p?.group_type === "slot" ? "그룹 하나를 골라 신청" : "고른 팀으로 진행";
          const dates = p?.from || p?.until ? `${short(p.from) || "?"} ~ ${short(p.until) || "?"}` : "";
          return (
            <li key={i} className="flex flex-wrap items-center gap-2 text-sm">
              <b className="font-mono text-xs text-planet-ink">{i + 1}회차</b>
              <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${group ? "bg-[#efe9ff] text-[#5b3fb5]" : "bg-sky-0 text-planet-ink"}`}>{group ? `${ROUND_KIND_LABEL.group}${p?.group_type === "slot" ? " · 시간대" : " · 팀"}` : ROUND_KIND_LABEL.one_on_one}</span>
              <span className="min-w-0 flex-1 truncate font-bold">{p?.title || "내용 미정"}</span>
              {dates && <span className="text-xs tabular-nums text-mute">{dates}</span>}
              <span className="text-xs text-mute">{how}</span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

export async function ScheduleSheet({ mentor, project, me }: { mentor: Mentor; project: Project; me?: number | null }) {
  const store = getStore();
  const passwordHash = store ? project.password_hash || null : null;
  const unlocked = Boolean(store && passwordHash && (await hasScheduleAccess(accessKey(mentor.slug, project?.id), passwordHash)));

  if (project?.status === "completed") {
    return (
      <section className="rounded-3xl border border-ink/10 bg-white px-5 py-8 text-center sm:p-10">
        <Tag>PROJECT COMPLETE</Tag>
        <h2 className="mt-2 text-2xl font-bold tracking-tight">{project.name} 프로젝트가 완료되었습니다</h2>
        <p className={`mt-2 ${T.body} text-mute`}>{hasOneOnOne(project) ? `팀당 ${project.sessions}회차 멘토링을` : "그룹 멘토링을"} 모두 마쳤습니다. 함께해 주셔서 감사합니다.</p>
        <div className="mx-auto mt-5 max-w-xl text-left"><PmfInvite /></div>
      </section>
    );
  }

  if (store && unlocked) {
    const roster = project.roster ?? [];
    const open = joinModeOf(project) === "open";
    // 본인: 방금 참가 등록한 순번(?me=) 또는 로그인한 기업의 이메일로 찾는다
    const session = await companySession();
    const sessionAt = session ? roster.findIndex((r) => teamKey(r.email) === teamKey(session)) : -1;
    const self = me !== null && me !== undefined && roster[me] ? me : sessionAt >= 0 ? sessionAt : null;
    // 1:1 회차는 명단이 있거나 공개 참가면 이름을 골라 신청한다
    const namesBooking = Boolean(hasOneOnOne(project) && project.plan?.length && (roster.length || open));
    const groupNames = hasGroups(project) && roster.length > 0;
    let joinPart: React.ReactNode = null;
    if (open && self === null && (namesBooking || groupNames)) {
      // 로그인한 기업이면 기업 정보로 미리 채운다
      let prefill: JoinPrefill | undefined;
      if (session) {
        const c = await companyProfile(store, session);
        prefill = { name: c.person, email: session, phone: c.phone, company: c.company, item: c.item };
      }
      joinPart = <JoinProjectForm key={`join-${project.id}`} mentor={mentor.slug} projectId={project.id} startOpen={!roster.length || Boolean(session)} prefill={prefill} />;
    }
    // 그룹 멘토링: 그룹을 골라 신청. 1:1 회차 예약도 받으면 그 아래에 이어서 보인다
    let groupPart: React.ReactNode = null;
    if (hasGroups(project)) {
      const signups = (await store.listGroupSignups(mentor.slug)).filter((s) => s.project === project.id && s.status === "confirmed");
      const crew = new Map((project.crew ?? []).map((c) => [c.id, c]));
      const groups: SheetGroup[] = project.groups!.map((g) => ({
        id: g.id,
        name: g.name,
        capacity: g.capacity,
        taken: signups.filter((s) => s.group_id === g.id).length,
        when: project.group_mode === "session" || g.round ? groupWhen(g) : "",
        mode: g.mode,
        place: g.place ?? "",
        note: g.note ?? "",
        mentors: g.mentors.map((id) => crew.get(id)).filter(Boolean).map((c) => `${c!.name}${c!.org ? ` (${c!.org})` : ""}`),
      }));
      const byId = new Map(groups.map((g) => [g.id, g]));
      const sections: SheetSection[] = groupSections(project).map((sec) => ({ ...sec, groups: sec.groupIds.map((id) => byId.get(id)!).filter(Boolean) }));
      const names = groupNames ? roster : null;
      groupPart = sections.length ? (
        <GroupSignup
          key={`group-${project.id}-${self ?? ""}`}
          mentor={mentor.slug}
          projectId={project.id}
          projectName={project.name}
          sections={sections}
          names={names ? names.map((r) => r.name) : null}
          joined={names ? names.map((r) => signups.filter((s) => teamKey(s.email) === teamKey(r.email)).map((s) => s.group_id)) : []}
          initialPerson={self}
        />
      ) : null;
    }
    if (!hasOneOnOne(project)) {
      return (
        <div className="space-y-4">
          {project.intro && <p className={`whitespace-pre-wrap rounded-3xl border border-ink/10 bg-white px-5 py-4 ${T.body} text-mute sm:px-6`}>{project.intro}</p>}
          <RoundOverview project={project} />
          {joinPart}
          {groupPart ?? (
            <section className="rounded-3xl border border-ink/10 bg-white px-5 py-6 sm:p-8">
              <h2 className={T.heading}>아직 신청을 받고 있지 않습니다</h2>
              <p className={`mt-1.5 ${T.body} text-mute`}>멘토가 그룹을 열면 이곳에서 신청할 수 있습니다.</p>
            </section>
          )}
          <PmfInvite />
        </div>
      );
    }
    const oneOnOneHeading = groupPart ? (
      <div className="flex items-center gap-3 pt-4">
        <span className="h-px flex-1 bg-ink/10" />
        <Pill tone="ink" className="px-4 py-1">1:1 회차 멘토링 신청</Pill>
        <span className="h-px flex-1 bg-ink/10" />
      </div>
    ) : null;
    const groupHeading = groupPart ? (
      <div className="flex items-center gap-3">
        <span className="h-px flex-1 bg-ink/10" />
        <Pill tone="blue" className="px-4 py-1">그룹 멘토링 신청</Pill>
        <span className="h-px flex-1 bg-ink/10" />
      </div>
    ) : null;
    const [slots, { place }] = await Promise.all([publicSlots(store, mentor.slug, project?.id ?? null), store.getMeetingDefaults(mentor.slug)]);

    // 참가자 명단이 있거나 공개 참가인 프로젝트: 이름을 골라 회차별로 바로 신청 (연락처는 화면에 보내지 않는다)
    if (namesBooking && project.plan) {
      const bookings = (await store.listBookings(mentor.slug)).filter((b) => b.project === project.id && (b.status === "requested" || b.status === "confirmed"));
      const booked = roster.map((r) =>
        bookings.filter((b) => teamKey(b.email) === teamKey(r.email) && b.session_no).map((b) => ({ no: b.session_no!, date: b.date, hour: b.hour, minute: b.minute ?? 0, minutes: b.minutes ?? 60 }))
      );
      return (
        <div className="space-y-4">
          {project.intro && <p className={`whitespace-pre-wrap rounded-3xl border border-ink/10 bg-white px-5 py-4 ${T.body} text-mute sm:px-6`}>{project.intro}</p>}
          <RoundOverview project={project} />
          {joinPart}
          {groupHeading}
          {groupPart}
          {oneOnOneHeading}
          <RosterBooking
            key={`${project.id}-${self ?? ""}`}
            mentor={mentor.slug}
            projectId={project.id}
            projectName={project.name}
            names={roster.map((r) => r.name)}
            booked={booked}
            initialPerson={self}
            plan={[...project.plan].filter((p) => !isGroupRound(p)).sort((a, b) => a.no - b.no)}
            slots={slots}
            place={place}
          />
          <PmfInvite />
        </div>
      );
    }
    const sessionNote = project ? `이 프로젝트는 팀당 ${project.sessions}회차입니다. 신청할 때마다 다음 회차로 자동 기록됩니다.` : "";
    return (
      <div className="space-y-4">
        {joinPart}
        {groupHeading}
        {groupPart}
        {oneOnOneHeading}
        <BookingPanel key={`${mentor.slug}-${project?.id ?? ""}`} mentor={mentor.slug} mentorName={mentor.name} slots={slots} place={place} project={project?.id ?? ""} sessionNote={sessionNote} />
        <ProposalForm mentor={mentor.slug} mentorName={mentor.name} today={todayKST()} startOpen={!slots.some((s) => s.state === "open")} project={project?.id ?? ""} />
        <PmfInvite />
      </div>
    );
  }

  return (
    <section className="rounded-3xl border border-ink/10 bg-white px-5 py-6 sm:p-8">
      {passwordHash ? (
        <div className="grid max-w-4xl items-start gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] md:gap-10">
          <div>
            <Tag>ACCESS</Tag>
            <h2 className="mt-2 text-xl font-bold tracking-tight">비밀번호 확인</h2>
            <span aria-hidden="true" className="mt-3 block h-1 w-9 rounded-full bg-gradient-to-r from-[#3a74e0] to-[#5a63e6]" />
            <p className={`mt-3 max-w-sm ${T.body} text-mute`}>안내받은 비밀번호를 입력하면 이 프로젝트의 신청 일정이 열립니다.</p>
          </div>
          <AccessForm key={`${mentor.slug}-${project?.id ?? ""}`} mentor={mentor.slug} project={project?.id ?? ""} />
        </div>
      ) : (
        <div className="border-l-2 border-planet/60 pl-4">
          <h2 className={T.heading}>{store ? "아직 예약 가능한 일정이 없습니다" : "예약 시스템을 준비 중입니다"}</h2>
          <p className={`mt-1.5 ${T.body} text-mute`}>{store ? "멘토가 예약을 열면 이곳에서 일정을 확인할 수 있습니다." : "잠시 후 다시 확인해 주세요."}</p>
        </div>
      )}
    </section>
  );
}
