import { send } from "./send";
import { brandSubject, button, C, esc, hint, mentorOf, stats, TYPE, wrap } from "./layout";
import { lead, paragraphs } from "./compose";

/** 참가자 안내 메일과 기관 담당자 진행 현황 보고 */

export function mailParticipant(args: { mentor: string; to: string; subject: string; message: string; scheduleUrl?: string; materialsUrl?: string }) {
  const body = paragraphs(args.message, true)
    + (args.scheduleUrl ? button(args.scheduleUrl, "멘토링 일정 보기") : "")
    + (args.materialsUrl ? button(args.materialsUrl, "나에게 공유된 자료 보기") : "");
  return send(args.to, brandSubject(args.subject), wrap(args, body, { title: "멘토링 안내", preheader: args.message.split("\n").find((l) => l.trim())?.trim() }), [], mentorOf(args).email);
}
/** 기관 담당자에게 보내는 진행 현황 보고 (요약 수치 + 참가자별 회차 상태 + 보고서 링크) */
export function mailReport(args: {
  mentor: string;
  to: string;
  /** 부르는 말: 이름 + 직책 + 님 (예: 양효정 팀장님) */
  managerCall: string;
  asOf: string;
  url: string;
  note?: string;
  report: {
    name: string;
    sessions: number;
    rows: { name: string; company: string; sessions: { state: "none" | "requested" | "confirmed" | "done"; date?: string }[] }[];
    totals: { teams: number; slots: number; booked: number; confirmed: number; done: number };
  };
}) {
  const { report, managerCall, asOf } = args;
  const pct = (a: number) => (report.totals.slots ? Math.round((a / report.totals.slots) * 100) : 0);
  const label = { none: "미신청", requested: "대기", confirmed: "예정", done: "완료" } as const;
  const tone = { none: C.faint, requested: "#865510", confirmed: C.brand, done: "#1d6a45" } as const;
  const md = (d?: string) => (d ? ` ${Number(d.slice(5, 7))}/${Number(d.slice(8))}` : "");
  const head = Array.from({ length: report.sessions }, (_, i) => `<th style="padding:8px 6px;${TYPE.caption};font-weight:700;color:${C.muted};text-align:left">${i + 1}회차</th>`).join("");
  const rows = report.rows
    .map(
      (r) => `<tr><td style="padding:8px 6px;border-top:1px solid ${C.line};${TYPE.small};color:${C.ink}"><b>${esc(r.name)}</b>${r.company ? `<br/><span style="${TYPE.caption};color:${C.muted}">${esc(r.company)}</span>` : ""}</td>${r.sessions
        .map((x) => `<td style="padding:8px 6px;border-top:1px solid ${C.line};${TYPE.caption};font-weight:700;color:${tone[x.state]}">${label[x.state]}${esc(md(x.date))}</td>`)
        .join("")}</tr>`
    )
    .join("");
  const body = `${lead(`${managerCall}, 안녕하세요.`, `${report.name} 멘토링 진행 현황을 ${asOf} 기준으로 공유드립니다.`)}
    ${args.note ? paragraphs(args.note) : ""}
    <div style="height:16px;line-height:0;font-size:0">&nbsp;</div>
    ${stats([
      { label: "참가 팀", value: `${report.totals.teams}팀`, sub: `팀당 ${report.sessions}회차` },
      { label: "회차 신청", value: `${pct(report.totals.booked)}%`, sub: `${report.totals.booked} / ${report.totals.slots}회` },
      { label: "진행 완료", value: `${pct(report.totals.done)}%`, sub: `${report.totals.done} / ${report.totals.slots}회` },
    ])}
    ${report.rows.length ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:16px;border-collapse:collapse"><tr><th style="padding:8px 6px;${TYPE.caption};font-weight:700;color:${C.muted};text-align:left">참가자</th>${head}</tr>${rows}</table>` : ""}
    ${button(args.url, "진행 현황 보기")}
    ${hint("이 링크는 받으신 분께만 드리는 주소입니다. 언제 열어도 최신 현황이 보입니다.")}`;
  return send(args.to, brandSubject(`${report.name} 멘토링 진행 현황 (${asOf} 기준)`), wrap(args, body, { word: "REPORT", title: "멘토링 진행 현황", sub: report.name }), [], mentorOf(args).email);
}
