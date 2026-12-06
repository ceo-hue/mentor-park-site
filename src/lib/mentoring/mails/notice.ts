import { send } from "./send";
import { button, esc, mentorOf, wrap } from "./layout";

/** 참가자 안내 메일과 기관 담당자 진행 현황 보고 */

export function mailParticipant(args: { mentor: string; to: string; subject: string; message: string; scheduleUrl?: string; materialsUrl?: string }) {
  const body = `<div style="white-space:pre-wrap">${esc(args.message)}</div>`
    + (args.scheduleUrl ? button(args.scheduleUrl, "멘토링 일정 보기") : "")
    + (args.materialsUrl ? button(args.materialsUrl, "나에게 공유된 자료 보기") : "");
  return send(args.to, args.subject, wrap(args, body, { title: "멘토링 안내" }), [], mentorOf(args).email);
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
  const tone = { none: "#8a93a8", requested: "#865510", confirmed: "#215a98", done: "#1d6a45" } as const;
  const md = (d?: string) => (d ? ` ${Number(d.slice(5, 7))}/${Number(d.slice(8))}` : "");
  const stat = (title: string, value: string, sub: string) =>
    `<td width="33%" style="padding:12px 10px;background:#f3f6ff;border-radius:12px;vertical-align:top"><div style="font-size:12px;font-weight:700;color:#56607a">${esc(title)}</div><div style="font-size:22px;font-weight:900;color:#0a0f1c">${esc(value)}</div><div style="font-size:12px;color:#56607a">${esc(sub)}</div></td>`;
  const head = Array.from({ length: report.sessions }, (_, i) => `<th style="padding:8px 6px;font-size:12px;color:#56607a;text-align:left">${i + 1}회차</th>`).join("");
  const rows = report.rows
    .map(
      (r) => `<tr><td style="padding:8px 6px;border-top:1px solid #e3e9f6;font-size:13px"><b>${esc(r.name)}</b>${r.company ? `<br/><span style="color:#56607a;font-size:12px">${esc(r.company)}</span>` : ""}</td>${r.sessions
        .map((x) => `<td style="padding:8px 6px;border-top:1px solid #e3e9f6;font-size:12px;font-weight:700;color:${tone[x.state]}">${label[x.state]}${esc(md(x.date))}</td>`)
        .join("")}</tr>`
    )
    .join("");
  const body = `<p style="margin:0 0 6px">${esc(managerCall)}, 안녕하세요.</p>
    <p style="margin:0 0 16px">${esc(report.name)} 멘토링 진행 현황을 ${esc(asOf)} 기준으로 공유드립니다.</p>
    ${args.note ? `<div style="white-space:pre-wrap;margin:0 0 16px">${esc(args.note)}</div>` : ""}
    <table role="presentation" width="100%" cellpadding="0" cellspacing="6" style="margin:0 -6px"><tr>
      ${stat("참가 팀", `${report.totals.teams}팀`, `팀당 ${report.sessions}회차`)}
      ${stat("회차 신청", `${pct(report.totals.booked)}%`, `${report.totals.booked} / ${report.totals.slots}회`)}
      ${stat("진행 완료", `${pct(report.totals.done)}%`, `${report.totals.done} / ${report.totals.slots}회`)}
    </tr></table>
    ${report.rows.length ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:16px;border-collapse:collapse"><tr><th style="padding:8px 6px;font-size:12px;color:#56607a;text-align:left">참가자</th>${head}</tr>${rows}</table>` : ""}
    ${button(args.url, "진행 현황 보기")}
    <p style="margin:6px 0 0;font-size:12px;color:#8a93a8">이 링크는 받으신 분께만 드리는 주소입니다. 언제 열어도 최신 현황이 보입니다.</p>`;
  return send(args.to, `[온에어플래닛] ${report.name} 멘토링 진행 현황 (${asOf} 기준)`, wrap(args, body, { title: "멘토링 진행 현황", sub: report.name }), [], mentorOf(args).email);
}
