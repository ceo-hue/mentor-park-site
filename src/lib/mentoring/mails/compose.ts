import { dateLabel, meetingModeLabel, slotLabel, type Booking } from "../config";
import { fillVars, mailTextFor, type MailKind, type MailTexts } from "../mailText";
import { GRADIENT, chip, esc, mentorOf, sectionLabel } from "./layout";

/** 편집 가능한 문구를 메일 본문으로 그리기, 예약 카드 */


export type Vars = Record<string, string>;
export type ProjectText = { name?: string; intro?: string | null; mail?: MailTexts | null } | null | undefined;

/** 본문 문단: 빈 줄로 문단을 나누고 줄바꿈은 그대로 */
export const paragraphs = (text: string) =>
  text
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => `<p style="margin:12px 0 0;white-space:pre-wrap;color:#33405a">${esc(p)}</p>`)
    .join("");

/** 편집 가능한 글(인사·본문)을 그린다. 값은 자리표시에 넣기 전에 이스케이프하지 않고, 결과 전체를 이스케이프한다 */
export function composed(kind: MailKind, project: ProjectText, vars: Vars) {
  const t = mailTextFor(kind, project?.mail);
  const f = (s: string) => fillVars(s, vars).trim();
  return {
    subject: f(t.subject).replace(/\s+/g, " "),
    title: f(t.title),
    sub: f(t.sub).replace(/^·\s*|\s*·$/g, ""),
    lead: `${t.greeting ? `<p style="margin:0;font-size:17px;font-weight:800">${esc(f(t.greeting))}</p>` : ""}${paragraphs(f(t.body))}`,
  };
}

export const bookingVars = (b: Booking, project: ProjectText): Vars => {
  const m = mentorOf(b);
  return {
    이름: b.name,
    소속: b.org,
    멘토: m.name,
    프로젝트: project?.name || "멘토링",
    소개: project?.intro ?? "",
    일시: `${dateLabel(b.date)} ${slotLabel(b.hour)}`,
    회차: b.session_no ? `${b.session_no}회차` : "",
    방식: meetingModeLabel(b.meeting_mode),
    장소: b.meeting_place,
    접속링크: b.meeting_link,
  };
};

/** 고정 블록: 예약 일정 카드 */
export function bookingCard(b: Booking) {
  const row = (k: string, v: string) =>
    `<tr><td style="padding:7px 0;width:84px;font-size:13px;color:#56607a;vertical-align:top">${k}</td><td style="padding:7px 0;font-size:15px;font-weight:700;color:#0a0f1c">${v}</td></tr>`;
  const mode = b.meeting_mode ? chip(meetingModeLabel(b.meeting_mode), b.meeting_mode) : chip("방식 협의");
  return `${sectionLabel("일정")}
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #e3e9f6;border-radius:16px;background:#f8faff"><tr><td style="padding:10px 18px">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
        ${row("일시", esc(`${dateLabel(b.date)} ${slotLabel(b.hour)}`))}
        ${b.session_no ? row("회차", chip(`${b.session_no}회차`, "ink")) : ""}
        ${row("방식", mode)}
        ${b.meeting_place ? row("장소", `${esc(b.meeting_place)}<br/><a href="https://map.naver.com/p/search/${encodeURIComponent(b.meeting_place)}" style="font-size:12px;color:#215a98">지도에서 보기 ↗</a>`) : ""}
        ${b.meeting_link ? row("접속", `<a href="${esc(b.meeting_link)}" style="display:inline-block;${GRADIENT};color:#ffffff;text-decoration:none;border-radius:10px;padding:8px 14px;font-size:14px;font-weight:800">비대면 멘토링 접속하기 &rarr;</a>`) : ""}
      </table></td></tr></table>`;
}
