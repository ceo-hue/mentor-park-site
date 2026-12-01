import type { Mentor } from "@/content/mentors";
import { getStore, publicSlots } from "@/lib/mentoring/store";
import { hasScheduleAccess } from "@/lib/mentoring/access";
import { BookingPanel } from "./BookingPanel";
import { AccessForm } from "./schedule/AccessForm";
import { ProposalForm } from "./ProposalForm";
import { todayKST } from "@/lib/mentoring/config";

/** 멘토 한 명의 예약 일정: 비밀번호 확인 → 달력과 신청서 (멘토 창의 멘토링 일정 시트) */
export async function ScheduleSheet({ mentor }: { mentor: Mentor }) {
  const store = getStore();
  const passwordHash = store ? await store.getSchedulePasswordHash(mentor.slug) : null;
  const slots = store && passwordHash && (await hasScheduleAccess(mentor.slug, passwordHash)) ? await publicSlots(store, mentor.slug) : null;

  if (slots) {
    const { place } = await store!.getMeetingDefaults(mentor.slug);
    return (
      <div className="space-y-4">
        <BookingPanel key={mentor.slug} mentor={mentor.slug} mentorName={mentor.name} slots={slots} place={place} />
        <ProposalForm mentor={mentor.slug} mentorName={mentor.name} today={todayKST()} startOpen={!slots.some((s) => s.state === "open")} />
      </div>
    );
  }

  return (
    <section className="rounded-3xl border border-ink/10 bg-white px-5 py-6 sm:p-8">
      {passwordHash ? (
        <div className="grid max-w-4xl items-start gap-5 md:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] md:gap-8">
          <div>
            <h2 className="text-xl font-black tracking-tight sm:text-2xl">비밀번호 확인</h2>
            <p className="mt-2 max-w-sm text-sm leading-relaxed text-mute">멘토에게 받은 비밀번호를 입력하면 예약 가능한 날짜와 시간을 확인할 수 있습니다.</p>
          </div>
          <AccessForm key={mentor.slug} mentor={mentor.slug} />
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
