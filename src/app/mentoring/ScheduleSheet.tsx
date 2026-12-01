import type { Mentor } from "@/content/mentors";
import { getStore, publicSlots } from "@/lib/mentoring/store";
import { accessKey, hasScheduleAccess } from "@/lib/mentoring/access";
import { teamKey, todayKST, type Project } from "@/lib/mentoring/config";
import { BookingPanel } from "./BookingPanel";
import { RosterBooking } from "./RosterBooking";
import { AccessForm } from "./schedule/AccessForm";
import { ProposalForm } from "./ProposalForm";

/** 한 시트의 예약 일정: 비밀번호 확인 → 달력과 신청서. project가 있으면 그 프로젝트 시트 */
export async function ScheduleSheet({ mentor, project = null }: { mentor: Mentor; project?: Project | null }) {
  const store = getStore();
  const passwordHash = !store ? null : project ? project.password_hash || null : await store.getSchedulePasswordHash(mentor.slug);
  const unlocked = Boolean(store && passwordHash && (await hasScheduleAccess(accessKey(mentor.slug, project?.id), passwordHash)));

  if (project?.status === "completed") {
    return (
      <section className="rounded-3xl border border-ink/10 bg-white px-5 py-8 text-center sm:p-10">
        <p className="font-mono text-[11px] font-semibold tracking-[0.16em] text-mute">PROJECT COMPLETE</p>
        <h2 className="mt-2 text-2xl font-black tracking-tight">{project.name} 프로젝트가 완료되었습니다</h2>
        <p className="mt-2 text-sm text-mute">팀당 {project.sessions}회차 멘토링을 모두 마쳤습니다. 함께해 주셔서 감사합니다.</p>
      </section>
    );
  }

  if (store && unlocked) {
    const [slots, { place }] = await Promise.all([publicSlots(store, mentor.slug, project?.id ?? null), store.getMeetingDefaults(mentor.slug)]);

    // 참가자 명단이 있는 프로젝트: 이름을 골라 회차별로 바로 신청 (연락처는 화면에 보내지 않는다)
    if (project?.roster?.length && project.plan?.length) {
      const bookings = (await store.listBookings(mentor.slug)).filter((b) => b.project === project.id && (b.status === "requested" || b.status === "confirmed"));
      const booked = project.roster.map((r) =>
        bookings.filter((b) => teamKey(b.email) === teamKey(r.email) && b.session_no).map((b) => ({ no: b.session_no!, date: b.date, hour: b.hour }))
      );
      return (
        <div className="space-y-4">
          {project.intro && <p className="whitespace-pre-wrap rounded-3xl border border-ink/10 bg-white px-5 py-4 text-sm leading-relaxed text-mute sm:px-6">{project.intro}</p>}
          <RosterBooking
            key={project.id}
            mentor={mentor.slug}
            projectId={project.id}
            projectName={project.name}
            names={project.roster.map((r) => r.name)}
            booked={booked}
            plan={[...project.plan].sort((a, b) => a.no - b.no)}
            slots={slots}
            place={place}
          />
        </div>
      );
    }
    const sessionNote = project ? `이 프로젝트는 팀당 ${project.sessions}회차입니다. 신청할 때마다 다음 회차로 자동 기록됩니다.` : "";
    return (
      <div className="space-y-4">
        <BookingPanel key={`${mentor.slug}-${project?.id ?? ""}`} mentor={mentor.slug} mentorName={mentor.name} slots={slots} place={place} project={project?.id ?? ""} sessionNote={sessionNote} />
        <ProposalForm mentor={mentor.slug} mentorName={mentor.name} today={todayKST()} startOpen={!slots.some((s) => s.state === "open")} project={project?.id ?? ""} />
      </div>
    );
  }

  return (
    <section className="rounded-3xl border border-ink/10 bg-white px-5 py-6 sm:p-8">
      {passwordHash ? (
        <div className="grid max-w-4xl items-start gap-5 md:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] md:gap-8">
          <div>
            <h2 className="text-xl font-black tracking-tight sm:text-2xl">비밀번호 확인</h2>
            <p className="mt-2 max-w-sm text-sm leading-relaxed text-mute">
              {project ? `${project.name} 프로젝트 비밀번호를 입력하면 이 프로젝트의 일정을 확인할 수 있습니다.` : "멘토에게 받은 비밀번호를 입력하면 예약 가능한 날짜와 시간을 확인할 수 있습니다."}
            </p>
          </div>
          <AccessForm key={`${mentor.slug}-${project?.id ?? ""}`} mentor={mentor.slug} project={project?.id ?? ""} />
        </div>
      ) : (
        <div className="border-l-2 border-planet/60 pl-4">
          <h2 className="text-lg font-bold tracking-tight">{store ? "아직 예약 가능한 일정이 없습니다" : "예약 시스템을 준비 중입니다"}</h2>
          <p className="mt-1.5 text-sm leading-relaxed text-mute">{store ? "멘토가 예약을 열면 이곳에서 일정을 확인할 수 있습니다." : "잠시 후 다시 확인해 주세요."}</p>
        </div>
      )}
    </section>
  );
}
