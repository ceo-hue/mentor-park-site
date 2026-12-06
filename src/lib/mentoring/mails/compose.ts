import { dateLabel, meetingModeLabel, slotLabel, type Booking } from "../config";
import { fillVars, mailTextFor, type MailKind, type MailTexts } from "../mailText";
import { brandSubject, chip, esc, greeting, infoCard, mentorOf, para, sectionLabel, smallButton, TYPE, C } from "./layout";

/** 편집 가능한 문구를 메일 본문으로 그리기, 예약 카드 */

export type Vars = Record<string, string>;
export type ProjectText = { name?: string; intro?: string | null; mail?: MailTexts | null } | null | undefined;

/** 본문 문단: 빈 줄로 문단을 나누고 줄바꿈은 그대로. first 면 첫 문단 위 여백 없음 */
export const paragraphs = (text: string, first = false) =>
  text
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p, i) => para(`<span style="white-space:pre-wrap">${esc(p)}</span>`, first && i === 0))
    .join("");

/** 인사말 + 문단들 (모든 메일의 첫머리) */
export const lead = (hello: string, text: string) => `${greeting(hello)}${paragraphs(text)}`;

/** 편집 가능한 글(인사·본문)을 그린다. 값은 자리표시에 넣기 전에 이스케이프하지 않고, 결과 전체를 이스케이프한다 */
export function composed(kind: MailKind, project: ProjectText, vars: Vars) {
  const t = mailTextFor(kind, project?.mail);
  const f = (s: string) => fillVars(s, vars).trim();
  const hello = f(t.greeting);
  const body = f(t.body);
  return {
    subject: brandSubject(f(t.subject)),
    title: f(t.title),
    sub: f(t.sub).replace(/^·\s*|\s*·$/g, ""),
    lead: hello ? lead(hello, body) : paragraphs(body, true),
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
  const mode = b.meeting_mode ? chip(meetingModeLabel(b.meeting_mode), b.meeting_mode) : chip("방식 협의");
  const map = `<br/><a href="https://map.naver.com/p/search/${encodeURIComponent(b.meeting_place)}" style="${TYPE.caption};font-weight:700;color:${C.brand};text-decoration:none">지도에서 보기 ↗</a>`;
  return `${sectionLabel("일정")}${infoCard([
    ["일시", esc(`${dateLabel(b.date)} ${slotLabel(b.hour)}`)],
    ["회차", b.session_no ? chip(`${b.session_no}회차`, "ink") : ""],
    ["방식", mode],
    ["장소", b.meeting_place ? `${esc(b.meeting_place)}${map}` : ""],
    ["접속", b.meeting_link ? smallButton(b.meeting_link, "비대면 멘토링 접속하기") : ""],
  ])}`;
}
