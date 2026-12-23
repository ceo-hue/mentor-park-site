import { Orb } from "@/components/ui/Orb";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import type { Metadata } from "next";
import { getStore } from "@/lib/mentoring/store";
import { PROPOSAL_STATUS_LABEL, STATUS_LABEL, bookingTimeLabel, dateLabel, slotLabel, type Proposal } from "@/lib/mentoring/config";
import { MeetingModeBadge } from "../../MeetingModeBadge";
import { defaultMentor, findMentor } from "@/content/mentors";
import { mentorSheetPath } from "@/lib/mentoring/access";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "멘토링 신청 상태 | 온에어플래닛", robots: { index: false, follow: false } };

const STEPS = ["신청 접수", "멘토 확인", "예약 확정"];

export default async function RequestStatusPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const store = getStore();
  const b = store ? await store.getBookingByToken(token) : null;
  if (!b) {
    // 역제안 확인 링크
    const p = store ? await store.getProposalByToken(token) : null;
    if (!p) notFound();
    if (p.status === "accepted" && p.booking_token) redirect(`/mentoring/request/${p.booking_token}`);
    return <ProposalStatusView p={p} />;
  }
  const mentor = findMentor(b.mentor) ?? defaultMentor;
  const project = b.project && store ? (await store.listProjects(b.mentor)).find((x) => x.id === b.project) ?? null : null;

  const step = b.status === "confirmed" ? 3 : b.status === "requested" ? 1 : 0;
  const tone =
    b.status === "confirmed"
      ? "bg-[#e7f6ee] text-[#1d7a4a]"
      : b.status === "requested"
        ? "bg-sky-1 text-planet-ink"
        : "bg-[#fdecec] text-[#b33d3d]";

  return (
    <main className="mx-auto max-w-2xl px-5 pt-10 md:px-8">
      <section className="motion-surface overflow-hidden">
        <div className="holo relative flex h-20 items-end overflow-hidden px-6 pb-2" aria-hidden="true">
          <span className="font-display text-5xl leading-none text-white/90">REQUEST</span>
          <span className="dots absolute inset-0 opacity-40" />
        </div>
        <div className="p-6 md:p-8">
          <p className="motion-kicker">멘토링 신청 상태</p>
          <p className={`mt-2 inline-block rounded-full px-3 py-1 text-sm font-black ${tone}`}>{STATUS_LABEL[b.status]}</p>
          <h1 className="mt-4 text-2xl font-black">
            {dateLabel(b.date)} · {bookingTimeLabel(b)}
          </h1>
          {project && b.session_no && (
            <p className="mt-2 inline-flex flex-wrap items-center gap-2 rounded-full border border-ink/10 bg-white px-3 py-1 text-sm font-bold">
              {project.name}
              <span className="rounded-full bg-ink px-2 py-0.5 text-xs text-white">
                {b.session_no}/{project.sessions}회차
              </span>
              {b.session_done && <span className="text-xs text-[#1d7a4a]">진행 완료</span>}
            </p>
          )}
          <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-mute">
            <p><b className="text-ink">{mentor.name} 멘토</b> · {b.name} · {b.org}</p>
            <MeetingModeBadge mode={b.meeting_mode} />
          </div>

          {(b.status === "requested" || b.status === "confirmed") && (
            <ol className="mt-6 grid grid-cols-3 gap-2">
              {STEPS.map((s, i) => (
                <li key={s} className={`rounded-xl px-3 py-2.5 text-center text-xs font-bold ${i < step || (i === 1 && step >= 1) ? "bg-ink text-white" : "bg-sky-0 text-mute"}`}>
                  <span className="block font-display text-lg leading-none">0{i + 1}</span>
                  {s}
                </li>
              ))}
            </ol>
          )}

          {b.status === "requested" && <p className="mt-5 text-sm leading-relaxed text-mute">멘토가 일정을 확인하고 있습니다. 확정되면 {b.email}로 알려 드립니다.</p>}
          {b.status === "confirmed" && <p className="mt-5 text-sm leading-relaxed">예약이 확정되었습니다. 이 시간에 뵙겠습니다.</p>}
          {b.status === "declined" && <p className="mt-5 text-sm leading-relaxed">신청하신 시간에는 진행이 어렵습니다. 다른 가능한 시간으로 다시 신청해 주세요.</p>}
          {b.status === "confirmed" && (b.meeting_place || b.meeting_link) && (
            <div className="mt-5 overflow-hidden rounded-2xl border border-planet/30">
              <p className="bg-gradient-to-br from-[#3a74e0] to-[#5a63e6] px-4 py-2 font-mono text-[11px] font-semibold tracking-[0.16em] text-white">MEETING · 진행 정보</p>
              <dl className="grid grid-cols-[5.5rem_1fr] gap-x-3 gap-y-3 p-4 text-sm">
                {b.meeting_place && (
                  <>
                    <dt className="font-bold text-mute">대면 장소</dt>
                    <dd>
                      <b className="block">{b.meeting_place}</b>
                      <a href={`https://map.naver.com/p/search/${encodeURIComponent(b.meeting_place)}`} target="_blank" rel="noopener noreferrer" className="mt-1 inline-block text-xs font-bold text-planet-ink underline underline-offset-4">
                        지도에서 보기 ↗
                      </a>
                    </dd>
                  </>
                )}
                {b.meeting_link && (
                  <>
                    <dt className="font-bold text-mute">접속 링크</dt>
                    <dd className="min-w-0">
                      <a href={b.meeting_link} target="_blank" rel="noopener noreferrer" className="inline-flex rounded-full bg-ink px-4 py-2 text-sm font-bold text-white hover:bg-planet-ink">
                        비대면 멘토링 접속하기<Orb small />
                      </a>
                      <span className="mt-1 block break-all font-mono text-[11px] text-mute">{b.meeting_link}</span>
                    </dd>
                  </>
                )}
              </dl>
            </div>
          )}
          {b.status === "requested" && b.meeting_mode && (
            <p className="mt-3 text-xs text-mute">확정되면 {b.meeting_mode === "in_person" ? "만날 장소" : "접속 링크"}를 이 페이지와 메일로 알려 드립니다.</p>
          )}
          {b.mentor_note && <p className="mt-4 whitespace-pre-wrap rounded-xl bg-sky-0 p-4 text-sm">{b.mentor_note}</p>}

          {b.message && (
            <div className="mt-6 border-t border-ink/10 pt-4">
              <p className="motion-kicker">신청 내용</p>
              <p className="mt-1 whitespace-pre-wrap text-sm text-mute">{b.message}</p>
            </div>
          )}

          {(b.status === "requested" || b.status === "confirmed") && (
            <div className="mt-6 border-t border-ink/10 pt-4">
              <p className="text-sm text-mute">신청할 때 쓴 이메일로 로그인하면 내 일정에서 예약을 확인할 수 있습니다.</p>
              <Link href="/onair?tab=calendar" className="mt-3 inline-flex rounded-full bg-planet-ink px-5 py-2.5 text-sm font-bold text-white">내 일정 보기<Orb small /></Link>
            </div>
          )}
          <Link href={mentorSheetPath(mentor.slug, project ? `p-${project.id}` : "profile")} className="mt-6 inline-block text-sm font-bold text-planet-ink underline underline-offset-4">
            {project ? "멘토링 일정 보기" : "멘토 프로필 보기"}
          </Link>
        </div>
      </section>
      <p className="mt-3 text-center text-xs text-mute">이 페이지 주소는 신청하신 분만 아는 확인 링크입니다. 다른 사람과 공유하지 마세요.</p>
    </main>
  );
}

function ProposalStatusView({ p }: { p: Proposal }) {
  const mentor = findMentor(p.mentor) ?? defaultMentor;
  const declined = p.status === "declined";
  return (
    <main className="mx-auto max-w-2xl px-5 pt-10 md:px-8">
      <section className="motion-surface overflow-hidden">
        <div className="holo relative flex h-20 items-end overflow-hidden px-6 pb-2" aria-hidden="true">
          <span className="font-display text-5xl leading-none text-white/90">PROPOSAL</span>
          <span className="dots absolute inset-0 opacity-40" />
        </div>
        <div className="p-6 md:p-8">
          <p className="motion-kicker">시간 역제안 상태</p>
          <p className={`mt-2 inline-block rounded-full px-3 py-1 text-sm font-black ${declined ? "bg-[#fdecec] text-[#b33d3d]" : "bg-[#f0e8ff] text-[#4f30b8]"}`}>{PROPOSAL_STATUS_LABEL[p.status]}</p>
          <p className="mt-3 flex flex-wrap items-center gap-2 text-sm text-mute">
            <b className="text-ink">{mentor.name} 멘토</b> · {p.name} · {p.org} <MeetingModeBadge mode={p.meeting_mode} />
          </p>
          <ol className="mt-5 space-y-2">
            {p.options.map((o, i) => (
              <li key={`${o.date}-${o.hour}`} className="flex items-center gap-3 rounded-xl border border-ink/10 bg-white px-4 py-2.5">
                <span className="font-mono text-xs font-semibold text-[#4f30b8]">{i + 1}안</span>
                <b>{dateLabel(o.date)}</b>
                <span className="font-mono text-sm text-planet-ink">{slotLabel(o.hour)}</span>
              </li>
            ))}
          </ol>
          <p className="mt-5 text-sm leading-relaxed text-mute">
            {declined ? "제안하신 시간에는 진행이 어렵습니다. 멘토링 일정에서 열린 시간을 고르거나 다른 시간을 다시 제안해 주세요." : `멘토가 이 중 한 시간을 고르면 예약이 확정되고 ${p.email}로 알려 드립니다.`}
          </p>
          {p.mentor_note && <p className="mt-4 whitespace-pre-wrap rounded-xl bg-sky-0 p-4 text-sm">{p.mentor_note}</p>}
          {p.message && (
            <div className="mt-6 border-t border-ink/10 pt-4">
              <p className="motion-kicker">제안 내용</p>
              <p className="mt-1 whitespace-pre-wrap text-sm text-mute">{p.message}</p>
            </div>
          )}
          <Link href={mentorSheetPath(mentor.slug, p.project ? `p-${p.project}` : "profile")} className="mt-6 inline-block text-sm font-bold text-planet-ink underline underline-offset-4">
            {p.project ? "멘토링 일정 보기" : "멘토 프로필 보기"}
          </Link>
        </div>
      </section>
      <p className="mt-3 text-center text-xs text-mute">이 페이지 주소는 제안하신 분만 아는 확인 링크입니다. 다른 사람과 공유하지 마세요.</p>
    </main>
  );
}
