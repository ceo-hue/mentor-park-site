import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { findMentor } from "@/content/mentors";
import { dateLabel, GROUP_MODE_LABEL, sessionModeLabel, groupWhen, hasGroups, hasOneOnOne, isGroupRound, managerCall, slotLabel, usesRoundKinds } from "@/lib/mentoring/config";
import { getStore } from "@/lib/mentoring/store";
import { buildReport, percent, reportAccess, SESSION_STATE_LABEL, type ReportSession } from "@/lib/mentoring/report";
import { PrintButton } from "./PrintButton";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "멘토링 진행 현황 | 온에어플래닛", robots: { index: false, follow: false }, referrer: "no-referrer" };

const STATE_TONE: Record<ReportSession["state"], string> = {
  none: "bg-sky-0 text-mute",
  requested: "bg-[#fff5e4] text-[#865510]",
  confirmed: "bg-sky-1 text-planet-ink",
  done: "bg-[#e7f6ee] text-[#1d6a45]",
};
const md = (d: string) => `${Number(d.slice(5, 7))}. ${Number(d.slice(8))}.`;
const period = (p: { from?: string; until?: string }) =>
  p.from && p.until ? (p.from === p.until ? md(p.from) : `${md(p.from)} ~ ${md(p.until)}`) : p.until ? `${md(p.until)}까지` : p.from ? `${md(p.from)}부터` : "";

/** 기관 담당자용 진행 현황 (읽기 전용) */
export default async function ProjectReportPage({ params }: { params: Promise<{ project: string; token: string }> }) {
  const { project: id, token } = await params;
  const access = await reportAccess(id, token);
  if (!access) notFound();
  const report = buildReport(access.project, access.bookings, access.signups);
  const mentor = findMentor(report.mentor);
  const { totals } = report;
  // 그룹 멘토링: 그룹별 정원·신청자·담당 멘토 (연락처는 넣지 않는다)
  const p = access.project;
  // 회차별 형태를 정한 프로젝트는 그룹 회차도 회차 표에 나온다
  const oneOnOne = hasOneOnOne(p) || usesRoundKinds(p);
  const signups = hasGroups(p) ? ((await getStore()?.listGroupSignups(p.mentor)) ?? []).filter((s) => s.project === p.id && s.status === "confirmed") : [];
  const crew = new Map((p.crew ?? []).map((c) => [c.id, c]));
  const groups = hasGroups(p)
    ? p.groups!.map((g) => ({
        ...g,
        name: g.round ? `${g.round}회차 · ${g.name}` : g.name,
        when: p.group_mode === "session" || g.round ? groupWhen(g) : "",
        mentorNames: g.mentors.map((id) => crew.get(id)).filter(Boolean).map((c) => `${c!.name}${c!.org ? ` (${c!.org})` : ""}`),
        members: signups.filter((s) => s.group_id === g.id),
      }))
    : [];
  const groupCap = groups.reduce((n, g) => n + g.capacity, 0);
  const asOf = new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", month: "long", day: "numeric", weekday: "short", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date());
  const stats = [
    { label: "참가 팀", value: `${totals.teams}팀`, sub: `${totals.started}팀 신청 시작` },
    { label: "회차 신청", value: `${percent(totals.booked, totals.slots)}%`, sub: `${totals.booked} / ${totals.slots}회` },
    { label: "확정·완료", value: `${totals.confirmed}회`, sub: `${percent(totals.confirmed, totals.slots)}%` },
    { label: "진행 완료", value: `${percent(totals.done, totals.slots)}%`, sub: `${totals.done} / ${totals.slots}회` },
  ];

  return (
    <main className="mx-auto max-w-6xl px-4 pb-14 pt-6 sm:px-6 print:max-w-none print:p-0">
      {!access.manager && (
        <p className="mb-3 rounded-xl border border-[#f0dfc1] bg-[#fff5e4] px-4 py-2 text-xs font-semibold text-[#865510] print:hidden">
          멘토 미리 보기입니다. 담당자에게는 담당자별 링크로 이 화면이 보입니다.
        </p>
      )}
      <section className="motion-surface overflow-hidden">
        <div className="holo relative flex min-h-24 items-end justify-between gap-4 overflow-hidden px-5 pb-3 pt-4 md:px-7">
          <span aria-hidden="true" className="dots absolute inset-0 opacity-40" />
          <span aria-hidden="true" className="relative font-display text-[clamp(2.75rem,7vw,5rem)] leading-none text-white/90 drop-shadow-[0_8px_20px_rgba(40,80,160,0.25)]">REPORT</span>
          <span className="relative print:hidden"><PrintButton /></span>
        </div>
        <div className="p-5 md:p-7">
          <p className="motion-kicker">멘토링 진행 현황</p>
          <h1 className="mt-1 text-2xl font-black tracking-tight md:text-3xl">{report.name}</h1>
          <p className="mt-2 text-sm text-mute">
            {mentor ? `${mentor.name} 멘토 · ` : ""}
            {[oneOnOne ? `팀당 ${report.sessions}회차` : "", groups.length ? `그룹 멘토링 ${groups.length}개 그룹` : ""].filter(Boolean).join(" · ")} · {report.status === "completed" ? "프로젝트 완료" : "진행 중"}
            <span className="ml-2 whitespace-nowrap font-semibold">{asOf} 기준</span>
          </p>
          {access.manager && <p className="mt-1 text-xs text-mute">{[access.manager.org, managerCall(access.manager)].filter(Boolean).join(" · ")}께 공유된 화면입니다.</p>}

          {oneOnOne && (<>
          <dl className="mt-5 grid grid-cols-2 gap-2 md:grid-cols-4">
            {stats.map((s) => (
              <div key={s.label} className="rounded-2xl border border-ink/10 bg-white px-4 py-3">
                <dt className="text-xs font-bold text-mute">{s.label}</dt>
                <dd className="mt-1 text-2xl font-black tabular-nums">{s.value}</dd>
                <dd className="text-xs font-semibold tabular-nums text-mute">{s.sub}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-3" aria-hidden="true">
            <div className="flex h-2.5 overflow-hidden rounded-full bg-sky-1">
              <span className="bg-[#2f9a64]" style={{ width: `${percent(totals.done, totals.slots)}%` }} />
              <span className="bg-planet-ink" style={{ width: `${percent(totals.confirmed - totals.done, totals.slots)}%` }} />
              <span className="bg-[#e3b25f]" style={{ width: `${percent(totals.booked - totals.confirmed, totals.slots)}%` }} />
            </div>
            <p className="mt-1.5 flex flex-wrap gap-3 text-[11px] font-semibold text-mute">
              <span><i className="mr-1 inline-block size-2 rounded-full bg-[#2f9a64]" />완료</span>
              <span><i className="mr-1 inline-block size-2 rounded-full bg-planet-ink" />예정</span>
              <span><i className="mr-1 inline-block size-2 rounded-full bg-[#e3b25f]" />신청 대기</span>
              <span><i className="mr-1 inline-block size-2 rounded-full bg-sky-1" />미신청</span>
            </p>
          </div>

          {report.plan.length > 0 && (
            <ul className="mt-5 grid gap-2 md:grid-cols-2">
              {report.plan.map((p) => {
                const cells = report.rows.map((r) => r.sessions[p.no - 1]).filter(Boolean);
                const done = cells.filter((c) => c.state === "done").length;
                const booked = cells.filter((c) => c.state !== "none").length;
                return (
                  <li key={p.no} className="rounded-2xl bg-sky-0 px-4 py-3 text-sm">
                    <b>{p.no}회차</b> <span className="text-mute">· {isGroupRound(p) ? `그룹 · ${p.group_type === "slot" ? "시간대" : "팀"}` : sessionModeLabel(p)}{period(p) ? ` · ${period(p)}` : ""}</span>
                    <p className="mt-0.5 font-semibold">{p.title}</p>
                    <p className="mt-1 text-xs font-semibold tabular-nums text-mute">신청 {booked}/{cells.length}팀 · 완료 {done}/{cells.length}팀</p>
                  </li>
                );
              })}
            </ul>
          )}
          </>)}
          {groups.length > 0 && (
            <dl className="mt-5 grid grid-cols-2 gap-2 md:grid-cols-3">
              <div className="rounded-2xl border border-ink/10 bg-white px-4 py-3">
                <dt className="text-xs font-bold text-mute">그룹</dt>
                <dd className="mt-1 text-2xl font-black tabular-nums">{groups.length}개</dd>
                <dd className="text-xs font-semibold text-mute">{GROUP_MODE_LABEL[p.group_mode!]}</dd>
              </div>
              <div className="rounded-2xl border border-ink/10 bg-white px-4 py-3">
                <dt className="text-xs font-bold text-mute">그룹 신청</dt>
                <dd className="mt-1 text-2xl font-black tabular-nums">{percent(signups.length, groupCap)}%</dd>
                <dd className="text-xs font-semibold tabular-nums text-mute">{signups.length} / {groupCap}명</dd>
              </div>
              <div className="rounded-2xl border border-ink/10 bg-white px-4 py-3">
                <dt className="text-xs font-bold text-mute">마감된 그룹</dt>
                <dd className="mt-1 text-2xl font-black tabular-nums">{groups.filter((g) => g.members.length >= g.capacity).length}개</dd>
                <dd className="text-xs font-semibold text-mute">정원이 찬 그룹</dd>
              </div>
            </dl>
          )}
        </div>
      </section>

      {groups.length > 0 && (
        <section aria-label="그룹별 현황" className="motion-surface mt-4 overflow-hidden">
          <h2 className="border-b border-ink/10 px-5 py-3 text-base font-black md:px-7">그룹별 현황</h2>
          <div className="grid gap-3 p-5 md:grid-cols-2 md:px-7 xl:grid-cols-3">
            {groups.map((g) => (
              <div key={g.id} className="rounded-2xl border border-ink/10 bg-white">
                <div className="bg-sky-0 px-4 py-3">
                  <div className="flex items-center justify-between gap-2">
                    <b>{g.name}</b>
                    <span className="text-xs font-black tabular-nums text-planet-ink">{g.members.length}/{g.capacity}명</span>
                  </div>
                  {g.when && <p className="mt-0.5 text-xs font-semibold">{g.when}</p>}
                  <p className="mt-0.5 text-xs text-mute">{g.mentorNames.length ? `담당 ${g.mentorNames.join(", ")}` : "담당 멘토 미배정"}</p>
                </div>
                {g.members.length === 0 ? (
                  <p className="px-4 py-3 text-xs text-mute">아직 신청한 사람이 없습니다.</p>
                ) : (
                  <ol className="divide-y divide-ink/10 text-sm">
                    {g.members.map((m, i) => (
                      <li key={m.id} className="flex gap-2 px-4 py-2">
                        <span className="w-5 font-mono text-xs text-mute">{i + 1}</span>
                        <span>
                          <b>{m.name}</b>
                          {(m.company || m.item) && <span className="text-xs text-mute"> · {[m.company, m.item].filter(Boolean).join(" · ")}</span>}
                        </span>
                      </li>
                    ))}
                  </ol>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {oneOnOne && (
      <section aria-label="참가자별 현황" className="motion-surface mt-4 overflow-hidden">
        <h2 className="border-b border-ink/10 px-5 py-3 text-base font-black md:px-7">참가자별 현황</h2>
        {report.rows.length === 0 ? (
          <p className="px-5 py-6 text-sm text-mute md:px-7">아직 등록된 참가자가 없습니다.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[36rem] text-left text-sm">
              <thead className="bg-sky-0 text-xs font-bold text-mute">
                <tr>
                  <th scope="col" className="w-10 px-3 py-2 text-center md:pl-7">#</th>
                  <th scope="col" className="px-3 py-2">참가자</th>
                  {Array.from({ length: report.sessions }, (_, i) => <th key={i} scope="col" className="px-3 py-2">{i + 1}회차</th>)}
                </tr>
              </thead>
              <tbody className="divide-y divide-ink/10">
                {report.rows.map((r, i) => (
                  <tr key={i} className="align-top">
                    <td className="px-3 py-2.5 text-center font-mono text-xs text-mute md:pl-7">{i + 1}</td>
                    <td className="px-3 py-2.5">
                      <b className="block">{r.name}</b>
                      <span className="block text-xs text-mute">{[r.company, r.item].filter(Boolean).join(" · ") || "-"}</span>
                    </td>
                    {r.sessions.map((s) => (
                      <td key={s.no} className="px-3 py-2.5">
                        <span className={`inline-block rounded-md px-2 py-0.5 text-xs font-bold ${STATE_TONE[s.state]}`}>{SESSION_STATE_LABEL[s.state]}</span>
                        {s.group && <span className="mt-0.5 block text-[11px] font-semibold text-[#5b3fb5]">{s.group}</span>}
                        {s.date && <span className="mt-0.5 block text-[11px] tabular-nums text-mute">{dateLabel(s.date)}{s.hour !== undefined ? ` ${slotLabel(s.hour).slice(0, 5)}` : s.group ? "까지" : ""}</span>}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      )}
      <p className="mt-3 text-center text-xs text-mute print:hidden">이 화면은 담당자에게만 공유된 링크입니다. 다른 사람과 공유하지 마세요.</p>
    </main>
  );
}
