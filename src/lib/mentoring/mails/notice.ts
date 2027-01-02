import { send } from "./send";
import { brandSubject, button, C, card, chip, esc, ghostButton, hint, mentorOf, myMentoringUrl, sectionLabel, SPACE, stats, TYPE, wrap } from "./layout";
import { lead, paragraphs } from "./compose";

/** 참가자 안내 메일과 기관 담당자 진행 현황 보고 */

export function mailParticipant(args: { mentor: string; to: string; subject: string; message: string; /** 사이트 주소. 있으면 MY의 내 멘토링 단추를 넣는다 */ site?: string; scheduleUrl?: string; materialsUrl?: string }) {
  const body = paragraphs(args.message, true)
    + (args.scheduleUrl ? button(args.scheduleUrl, "멘토링 일정 보기") : "")
    + (args.materialsUrl ? button(args.materialsUrl, "나에게 공유된 자료 보기") : "")
    + (args.site ? ghostButton(myMentoringUrl(args.site), "내 멘토링 보기") : "");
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
  /** 멘토가 골라 넣은 참가자 자료 (참가자별, 담당자용 내려받기 주소) */
  files?: { name: string; company: string; files: { name: string; size: number; url?: string }[] }[];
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
  const tone = { none: "none", requested: "wait", confirmed: "in_person", done: "done" } as const;
  const md = (d?: string) => (d ? `${Number(d.slice(5, 7))}/${Number(d.slice(8))}` : "");
  // 회차가 3개 이상이면 휴대폰 폭에 맞게 알약 대신 색 점 + 범례로 줄인다
  const compact = report.sessions >= 3;
  const dotColor = { none: "", requested: "#e0a030", confirmed: "#3a74e0", done: "#2f9e63" } as const;
  const dot = (st: keyof typeof dotColor) =>
    `<span style="display:inline-block;width:10px;height:10px;border-radius:50%;vertical-align:middle;${st === "none" ? `border:1px dashed ${C.faint};width:8px;height:8px` : `background:${dotColor[st]}`}"></span>`;
  const legend = compact
    ? `<p style="margin:0 0 ${SPACE.m}px;${TYPE.caption};color:${C.muted}">${(["done", "confirmed", "requested", "none"] as const).map((st) => `<span style="white-space:nowrap">${dot(st)}&nbsp;${label[st]}</span>`).join("&nbsp;&nbsp; ")}</p>`
    : "";
  const th = (s: string, w?: string) => `<td${w && !compact ? ` width="${w}"` : ""} style="padding:0 ${SPACE.xs}px ${SPACE.s}px 0;border-bottom:1px solid ${C.line};${TYPE.small};color:${C.muted};vertical-align:bottom">${s}</td>`;
  const head = `<tr>${th("참가자", "34%")}${Array.from({ length: report.sessions }, (_, i) => th(`${i + 1}회차`)).join("")}</tr>`;
  const rows = report.rows
    .map(
      (r, i) => `<tr><td style="padding:${SPACE.m}px ${SPACE.xs}px ${SPACE.m}px 0;${i ? `border-top:1px solid ${C.line};` : ""}vertical-align:top">
          <p style="margin:0;${TYPE.strong};color:${C.ink}">${esc(r.name)}</p>${r.company ? `<p style="margin:2px 0 0;${TYPE.caption};color:${C.muted}">${esc(r.company)}</p>` : ""}</td>${r.sessions
        .map(
          (x) => `<td style="padding:${SPACE.m}px ${SPACE.xs}px ${SPACE.m}px 0;${i ? `border-top:1px solid ${C.line};` : ""}vertical-align:top;white-space:nowrap">${compact ? `<p style="margin:0;line-height:22px">${dot(x.state)}</p>` : chip(label[x.state], tone[x.state])}${x.date ? `<p style="margin:${compact ? 0 : SPACE.xs}px 0 0 ${compact ? 0 : 2}px;${TYPE.caption};color:${C.muted}">${esc(md(x.date))}</p>` : ""}</td>`
        )
        .join("")}</tr>`
    )
    .join("");
  const body = `${lead(`${managerCall}, 안녕하세요.`, `${report.name} 멘토링 진행 현황을 ${asOf} 기준으로 공유드립니다.`)}
    ${args.note ? paragraphs(args.note) : ""}
    ${sectionLabel("한눈에 보기")}
    ${stats([
      { tag: "TEAMS", label: "참가 팀", value: String(report.totals.teams), unit: "팀", sub: `팀당 ${report.sessions}회차` },
      { tag: "BOOKED", label: "회차 신청", value: String(pct(report.totals.booked)), unit: "%", pct: pct(report.totals.booked), sub: `${report.totals.booked} / ${report.totals.slots}회` },
      { tag: "DONE", label: "진행 완료", value: String(pct(report.totals.done)), unit: "%", pct: pct(report.totals.done), sub: `${report.totals.done} / ${report.totals.slots}회` },
    ])}
    ${report.rows.length ? `${sectionLabel("참가자별 현황")}${card(`${legend}<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${head}${rows}</table>`, { tone: "white" })}` : ""}
    ${fileSection(args.files ?? [])}
    ${button(args.url, "진행 현황 보기")}
    ${hint("이 링크는 받으신 분께만 드리는 주소입니다. 언제 열어도 최신 현황이 보입니다.")}`;
  return send(args.to, brandSubject(`${report.name} 멘토링 진행 현황 (${asOf} 기준)`), wrap(args, body, { word: "REPORT", title: "멘토링 진행 현황", sub: report.name }), [], mentorOf(args).email);
}

/** 파일 크기: 1.2MB · 340KB */
const fileSize = (bytes: number) => (bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)}MB` : `${Math.max(1, Math.round(bytes / 1024))}KB`);

/** 보고 메일의 참가자 자료: 참가자마다 파일 이름을 누르면 바로 내려받는다 */
function fileSection(groups: { name: string; company: string; files: { name: string; size: number; url?: string }[] }[]) {
  if (!groups.length) return "";
  const count = groups.reduce((n, g) => n + g.files.length, 0);
  const rows = groups
    .map(
      (g, i) => `<tr><td style="padding:${SPACE.m}px 0;${i ? `border-top:1px solid ${C.line};` : ""}vertical-align:top">
        <p style="margin:0;${TYPE.strong};color:${C.ink}">${esc(g.name)}${g.company ? ` <span style="${TYPE.caption};color:${C.muted};font-weight:400">${esc(g.company)}</span>` : ""}</p>
        ${g.files
          .map(
            (f) => `<p style="margin:${SPACE.xs}px 0 0;${TYPE.small}">${f.url ? `<a href="${esc(f.url)}" style="color:${C.brand};text-decoration:none;font-weight:700">&#8595; ${esc(f.name)}</a>` : esc(f.name)} <span style="color:${C.muted}">${fileSize(f.size)}</span></p>`
          )
          .join("")}
      </td></tr>`
    )
    .join("");
  return `${sectionLabel(`참가자 자료 ${count}개`)}${card(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${rows}</table>`, { tone: "white" })}
    ${hint("파일 이름을 누르면 바로 내려받습니다. 받으신 분께만 열리는 주소입니다.")}`;
}
