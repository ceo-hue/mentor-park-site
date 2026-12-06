import { dateLabel, meetingModeLabel, slotLabel, type Booking, type Proposal } from "./config";
import { fillVars, mailTextFor, type MailKind, type MailTexts } from "./mailText";
import { defaultMentor, findMentor } from "@/content/mentors";
import { AsyncLocalStorage } from "node:async_hooks";
import { randomUUID } from "node:crypto";
import type { QueueEffect, QueueSource } from "./mailQueue";
import { getStore } from "./store";

/**
 * 이메일 발송. 아래 순서로 설정된 것을 쓴다. 둘 다 없으면 보내지 않고 서버 로그만 남긴다.
 * 1) Gmail(구글 워크스페이스): SMTP_USER(예: ceo@onairplanet.com) + SMTP_PASS(구글 앱 비밀번호)
 * 2) Resend: RESEND_API_KEY + MAIL_FROM (도메인 인증 필요)
 * MAIL_FROM은 보내는 이름 표시용 (예: "온에어플래닛 멘토링 <ceo@onairplanet.com>")
 */
export type MailAttachment = { filename: string; content: Buffer; cid?: string };

const realMail = () => Boolean((process.env.SMTP_USER && process.env.SMTP_PASS) || (process.env.RESEND_API_KEY && process.env.MAIL_FROM));
/**
 * 개발용 테스트 메일함: 로컬 개발 서버에서 메일 설정이 없으면 실제로 보내지 않고 .data/mail-outbox/ 에 HTML로 남긴다.
 * 운영(NODE_ENV=production, Vercel 미리보기 포함)에서는 절대 켜지지 않는다.
 */
const devOutbox = () => process.env.NODE_ENV !== "production" && !realMail();
export const mailEnabled = () => realMail() || devOutbox();
export const mailSender = () => process.env.MAIL_FROM || (process.env.SMTP_USER ? `온에어플래닛 멘토링 <${process.env.SMTP_USER}>` : "");

let transport: import("nodemailer").Transporter | null = null;
async function smtp() {
  if (!transport) {
    const nodemailer = await import("nodemailer");
    transport = nodemailer.createTransport({
      host: process.env.SMTP_HOST || "smtp.gmail.com",
      port: 465,
      secure: true,
      // 구글 앱 비밀번호는 "abcd efgh ijkl mnop"처럼 띄어 보여 주므로 공백을 지운다
      auth: { user: process.env.SMTP_USER?.trim(), pass: process.env.SMTP_PASS?.replace(/\s+/g, "") },
    });
  }
  return transport;
}

/**
 * 예약 발송: scheduleMails 안에서 보내는 메일은 바로 나가지 않고 예약 메일 목록에 들어간다.
 * 보낼 시각이 되면 /api/mentoring/mail-tick 이 그대로 보낸다.
 */
export type MailHold = { mentor: string; source: QueueSource; label: string; sendAt: string; batch: string; effects?: QueueEffect[] };
const hold = new AsyncLocalStorage<MailHold>();
export function scheduleMails<T>(h: MailHold, fn: () => Promise<T>): Promise<T> {
  return hold.run(h, fn);
}
/** h가 있으면 예약, 없으면 바로 보낸다 */
export function maybeSchedule<T>(h: MailHold | null, fn: () => Promise<T>): Promise<T> {
  return h ? hold.run(h, fn) : fn();
}
/** 이미 예약 중일 때 받는 사람마다 다른 기록을 붙인다 */
export function withEffects<T>(effects: QueueEffect[], fn: () => Promise<T>): Promise<T> {
  const h = hold.getStore();
  return h ? hold.run({ ...h, effects }, fn) : fn();
}

async function enqueue(h: MailHold, to: string, subject: string, html: string, attachments: MailAttachment[], replyTo?: string) {
  const store = getStore();
  if (!store) return false;
  try {
    await store.enqueueMail({
      id: randomUUID(),
      mentor: h.mentor,
      source: h.source,
      label: h.label.slice(0, 200),
      to_email: to,
      subject: subject.slice(0, 300),
      html,
      attachments: attachments.map((a) => ({ filename: a.filename, content: a.content.toString("base64"), ...(a.cid ? { cid: a.cid } : {}) })),
      reply_to: replyTo ?? "",
      send_at: h.sendAt,
      effects: h.effects ?? [],
      job: null,
      dedupe: null,
      batch: h.batch,
    });
    return true;
  } catch (e) {
    console.error("[mentoring mail queue]", e);
    return false;
  }
}

/** 보냈으면 true (예약 중이면 예약 목록에 넣었으면 true) */
export async function send(to: string, subject: string, html: string, attachments: MailAttachment[] = [], replyTo?: string): Promise<boolean> {
  const h = hold.getStore();
  if (h) return enqueue(h, to, subject, html, attachments, replyTo);
  try {
    if (process.env.SMTP_USER && process.env.SMTP_PASS) {
      await (await smtp()).sendMail({
        from: mailSender(),
        to,
        replyTo,
        subject,
        html,
        attachments: attachments.map((a) => ({ filename: a.filename, content: a.content, cid: a.cid })),
      });
      return true;
    }
    const key = process.env.RESEND_API_KEY;
    const from = process.env.MAIL_FROM;
    if (key && from) {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          from,
          to,
          subject,
          html,
          reply_to: replyTo,
          attachments: attachments.map((a) => ({ filename: a.filename, content: a.content.toString("base64"), content_id: a.cid })),
        }),
      });
      if (!res.ok) console.error(`[mentoring mail failed] ${res.status}`);
      return res.ok;
    }
    if (devOutbox()) {
      const { mkdir, writeFile } = await import("node:fs/promises");
      const path = await import("node:path");
      const dir = path.join(process.cwd(), ".data", "mail-outbox");
      await mkdir(dir, { recursive: true });
      // 같은 순간에 여러 통을 보내도 덮어쓰지 않게 꼬리표를 붙인다
      const file = path.join(dir, `${new Date().toISOString().replace(/[:.]/g, "-")}-${Math.random().toString(36).slice(2, 6)}.html`);
      await writeFile(file, `<!-- to: ${esc(to)} | subject: ${esc(subject)} -->\n${html}`, "utf8");
      console.info(`[mentoring mail outbox] to=${to} subject=${subject} → ${path.relative(process.cwd(), file)}`);
      return true;
    }
    console.info(`[mentoring mail skipped] to=${to} subject=${subject}`);
    return false;
  } catch (e) {
    console.error("[mentoring mail error]", e);
    return false;
  }
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const mentorOf = (b: { mentor: string }) => findMentor(b.mentor) ?? defaultMentor;
/** 사이트 주소 (메일 속 이미지·링크용) */
const site = () => (process.env.SITE_URL || "https://onairplanet.com").replace(/\/$/, "");
const FONT = "Pretendard,'Apple SD Gothic Neo','Malgun Gothic','맑은 고딕',sans-serif";
/** 대표 그라데이션: 사이트의 홀로 띠(PROFILE·SCHEDULE·MENTOR)와 같은 파스텔 4색. 지원하지 않는 메일 앱은 연한 단색 */
const HOLO = "background-color:#e3e6ff;background-image:linear-gradient(115deg,#c6d6ff 0%,#f3d3ff 34%,#d2fff1 67%,#fff3c4 100%)";
/** 버튼: 예약 달력의 '신청 가능' 칸과 같은 파랑 그라데이션 */
const GRADIENT = "background-color:#3a74e0;background-image:linear-gradient(135deg,#3a74e0 0%,#5a63e6 100%)";

/** 모든 메일의 틀: 그라데이션 머리 + 흰 카드 + 멘토 서명 */
const wrap = (b: { mentor: string }, body: string, head: { word?: string; title?: string; sub?: string } = {}) => {
  const m = mentorOf(b);
  // 매칭 멘토: 제목 바로 아래에 둔다 (누구와 진행하는지 먼저 보이게)
  const mentorCard = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:16px;border-radius:16px;background:#f3f6ff;border:1px solid #dfe6f5">
      <tr>
        <td width="64" style="padding:12px 0 12px 12px;vertical-align:middle"><img src="${site()}/mentoring/photo.jpg" width="52" height="68" alt="${esc(m.name)} 멘토" style="display:block;width:52px;height:68px;border-radius:10px;object-fit:cover;border:0" /></td>
        <td style="padding:12px 14px;vertical-align:middle;font-size:13px;line-height:1.55;color:#56607a">
          <span style="display:inline-block;background:#ffffff;border:1px solid #c9d9fb;border-radius:999px;padding:1px 9px;font-size:11px;font-weight:800;color:#215a98">매칭 멘토</span><br/>
          <b style="display:inline-block;margin-top:4px;color:#0a0f1c;font-size:16px;font-weight:900">${esc(m.name)} 멘토</b> <span style="color:#33405a">· ${esc(m.title)}</span><br/>
          ${m.phone ? `<a href="tel:${esc(m.phone.replace(/[^\d+]/g, ""))}" style="color:#215a98;text-decoration:none;font-weight:700">휴대폰 ${esc(m.phone)}</a> · ` : ""}<a href="mailto:${esc(m.email)}" style="color:#215a98;text-decoration:none;font-weight:700">${esc(m.email)}</a>
          ${m.phone ? `<br/><span style="font-size:12px;color:#8a93a8">급한 일은 휴대폰으로 연락해 주세요.</span>` : ""}
        </td>
      </tr>
    </table>`;
  return `<!doctype html><html><body style="margin:0;padding:0;background:#eef3ff">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#eef3ff;font-family:${FONT};color:#0a0f1c">
<tr><td align="center" style="padding:28px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;border-radius:22px;box-shadow:0 18px 40px -28px rgba(33,90,152,.45)">
  <tr><td style="${HOLO};border-radius:22px 22px 0 0;padding:0;line-height:0;font-size:0">
    <img src="${site()}/mentoring/mail/holo-${(head.word ?? "MENTORING").toLowerCase()}.gif?v=2" width="600" height="150" alt="온에어플래닛 멘토링" style="display:block;width:100%;max-width:600px;height:auto;border:0;border-radius:22px 22px 0 0" />
  </td></tr>
  <tr><td style="background:#ffffff;padding:26px 28px 28px;font-size:15px;line-height:1.7">
    ${head.title ? `<h1 style="margin:0;font-size:25px;line-height:1.3;font-weight:900;color:#0a0f1c;letter-spacing:-.01em">${esc(head.title)}</h1>` : ""}
    ${head.sub ? `<p style="margin:4px 0 0;font-size:14px;font-weight:600;color:#33405a">${esc(head.sub)}</p>` : ""}
    ${mentorCard}
    <div style="height:1px;background:#e3e9f6;margin:22px 0"></div>
    ${body}
  </td></tr>
  <tr><td style="background:#ffffff;border-top:1px solid #e3e9f6;border-radius:0 0 22px 22px;padding:22px 28px 24px">
    <a href="${site()}" style="text-decoration:none"><img src="${site()}/mentoring/mail/logo.png" width="128" height="42" alt="온에어플래닛" style="display:block;width:128px;height:42px;border:0" /></a>
    <p style="margin:8px 0 0;font-size:12px;line-height:1.5;color:#56607a">극·초기 스타트업 멘토링 · PMF · IR · 바이브 코딩</p>
    <table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:14px;font-size:12px;line-height:1.5">
      <tr>
        <td style="padding:3px 14px 3px 0;color:#8a93a8;font-weight:700;white-space:nowrap">웹사이트</td>
        <td style="padding:3px 0"><a href="${site()}" style="color:#215a98;text-decoration:none;font-weight:700">onairplanet.com</a></td>
      </tr>
      <tr>
        <td style="padding:3px 14px 3px 0;color:#8a93a8;font-weight:700;white-space:nowrap">이메일</td>
        <td style="padding:3px 0"><a href="mailto:ceo@onairplanet.com" style="color:#215a98;text-decoration:none;font-weight:700">ceo@onairplanet.com</a></td>
      </tr>
    </table>
    <p style="margin:14px 0 0;padding-top:12px;border-top:1px solid #e3e9f6;font-size:11px;line-height:1.6;color:#8a93a8">
      이 메일은 온에어플래닛 멘토링 안내를 위해 발송되었습니다. 문의는 이 메일에 회신해 주세요.<br/>
      <span style="white-space:nowrap">&copy; ${new Date().getFullYear()} 온에어플래닛</span>
    </p>
  </td></tr>
</table>
</td></tr></table></body></html>`;
};
/** 그라데이션 버튼 */
const button = (href: string, text: string) =>
  `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:22px 0 6px"><tr><td style="${GRADIENT};border-radius:14px;box-shadow:0 10px 22px -12px rgba(58,116,224,.9)">
    <a href="${esc(href)}" style="display:inline-block;padding:15px 30px;font-size:16px;font-weight:800;color:#ffffff;text-decoration:none">${esc(text)} &rarr;</a>
  </td></tr></table>`;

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
const noteBox = (s: string, label = "멘토 메모") =>
  s
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:14px;border-radius:14px;background:#f3f6ff"><tr><td style="padding:14px 16px">
        <p style="margin:0;font-size:12px;letter-spacing:.02em;font-weight:800;color:#215a98">${label}</p>
        <p style="margin:6px 0 0;white-space:pre-wrap;font-size:14px;color:#0a0f1c">${esc(s)}</p></td></tr></table>`
    : "";
const sectionLabel = (s: string) => `<p style="margin:24px 0 10px;font-size:12px;letter-spacing:.02em;font-weight:800;color:#215a98">${s}</p>`;
const chip = (text: string, tone: "ink" | "remote" | "in_person" | "soft" = "soft") => {
  const t = {
    ink: "background:#0a0f1c;color:#ffffff",
    remote: "background:#f0e8ff;color:#59368f;border:1px solid #c9b8ec",
    in_person: "background:#e5efff;color:#204b83;border:1px solid #a5c6f2",
    soft: "background:#f3f6ff;color:#0a0f1c;border:1px solid #dfe6f5",
  }[tone];
  return `<span style="display:inline-block;border-radius:999px;padding:2px 10px;font-size:12px;font-weight:800;${t}">${esc(text)}</span>`;
};

/* ---------- 문구(편집 가능) + 고정 디자인 블록 ---------- */

type Vars = Record<string, string>;
type ProjectText = { name?: string; intro?: string | null; mail?: MailTexts | null } | null | undefined;

/** 본문 문단: 빈 줄로 문단을 나누고 줄바꿈은 그대로 */
const paragraphs = (text: string) =>
  text
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => `<p style="margin:12px 0 0;white-space:pre-wrap;color:#33405a">${esc(p)}</p>`)
    .join("");

/** 편집 가능한 글(인사·본문)을 그린다. 값은 자리표시에 넣기 전에 이스케이프하지 않고, 결과 전체를 이스케이프한다 */
function composed(kind: MailKind, project: ProjectText, vars: Vars) {
  const t = mailTextFor(kind, project?.mail);
  const f = (s: string) => fillVars(s, vars).trim();
  return {
    subject: f(t.subject).replace(/\s+/g, " "),
    title: f(t.title),
    sub: f(t.sub).replace(/^·\s*|\s*·$/g, ""),
    lead: `${t.greeting ? `<p style="margin:0;font-size:17px;font-weight:800">${esc(f(t.greeting))}</p>` : ""}${paragraphs(f(t.body))}`,
  };
}

const bookingVars = (b: Booking, project: ProjectText): Vars => {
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
function bookingCard(b: Booking) {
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

/** 새 신청 → 해당 멘토에게 (멘토용 알림이라 문구는 고정) */
export function mailNewRequest(b: Booking, adminUrl: string) {
  const m = mentorOf(b);
  return send(
    m.email,
    `[멘토링 신청] ${m.name} 멘토 · ${dateLabel(b.date)} ${b.hour}시 · ${b.org} ${b.name}`,
    wrap(
      b,
      `<p style="margin:0;font-size:15px">신청자 <b>${esc(b.name)}</b> · ${esc(b.org)}<br/>${esc(b.phone)} · ${esc(b.email)}</p>
      ${bookingCard(b)}${noteBox(b.message || "(신청 내용 없음)", "신청 내용")}${button(adminUrl, "관리 화면에서 확정하기")}`,
      { title: "새 멘토링 신청", sub: `${m.name} 멘토 · ${dateLabel(b.date)}` }
    )
  );
}

/** 보냈으면 제목(메일 기록용), 못 보냈으면 false */
const sentSubject = (subject: string) => (ok: boolean) => (ok ? subject : false);

/** 신청 접수 → 멘티에게 */
export function mailReceived(b: Booking, statusUrl: string, project?: ProjectText): Promise<string | false> {
  const c = composed("received", project, bookingVars(b, project));
  return send(b.email, c.subject, wrap(b, `${c.lead}${bookingCard(b)}${button(statusUrl, "신청 상태 확인하기")}`, { title: c.title, sub: c.sub }), [], mentorOf(b).email).then(sentSubject(c.subject));
}

/** 확정·거절·취소 → 멘티에게 (updated: 확정된 예약을 멘토가 최종 확인하고 진행 정보와 함께 다시 안내) */
export function mailDecision(b: Booking, url: string, updated = false, project?: ProjectText): Promise<string | false> {
  const kind: MailKind = b.status === "confirmed" ? (updated ? "updated" : "confirmed") : b.status === "cancelled" ? "cancelled" : "declined";
  const c = composed(kind, project, bookingVars(b, project));
  const again = kind === "declined" || kind === "cancelled";
  const body = `${c.lead}${bookingCard(b)}${noteBox(b.mentor_note)}${button(url, again ? "다른 시간 고르기" : "신청 상태 확인하기")}`;
  return send(b.email, c.subject, wrap(b, body, { title: c.title, sub: c.sub }), [], mentorOf(b).email).then(sentSubject(c.subject));
}

/** 추가 안내 → 멘티에게 (멘토가 쓴 글 + 예약 일정 카드) */
export function mailExtra(b: Booking, subject: string, message: string, url: string): Promise<string | false> {
  const m = mentorOf(b);
  const body = `${paragraphs(message)}${bookingCard(b)}${button(url, "신청 상태 확인하기")}`;
  return send(b.email, subject, wrap(b, body, { title: "멘토링 추가 안내", sub: `${m.name} 멘토 · ${dateLabel(b.date)}` }), [], m.email).then(sentSubject(subject));
}

/** 보내는 날 기준으로 "오늘" · "내일" · "12월 9일 (수)" */
function dayWord(date: string) {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(new Date());
  const tomorrow = new Date(Date.parse(`${today}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
  return date === today ? "오늘" : date === tomorrow ? "내일" : dateLabel(date);
}

/** 멘토링 전날 알림 → 멘티에게 (일정 카드 + 신청 상태 링크) */
export function mailReminder(b: Booking, url: string, project?: ProjectText): Promise<string | false> {
  const m = mentorOf(b);
  const day = dayWord(b.date);
  const subject = `[온에어플래닛] ${day} ${slotLabel(b.hour)} ${project?.name || "멘토링"}${b.session_no ? ` ${b.session_no}회차` : ""} 안내`;
  const body = `<p style="margin:0;font-size:17px;font-weight:800">${esc(b.name)} 대표님, 안녕하세요.</p>
    <p style="margin:12px 0 0;color:#33405a">${esc(day)} ${esc(m.name)} 멘토와의 멘토링이 있습니다. 아래 일정과 ${b.meeting_mode === "remote" ? "접속 링크" : "장소"}를 확인해 주세요.</p>
    ${bookingCard(b)}${noteBox(b.mentor_note)}${button(url, "신청 상태 확인하기")}
    <p style="margin:6px 0 0;font-size:13px;color:#56607a">일정이 어려워졌다면 이 메일에 회신해 주세요.</p>`;
  return send(b.email, subject, wrap(b, body, { title: `${day} 멘토링이 있습니다`, sub: `${m.name} 멘토 · ${dateLabel(b.date)} ${slotLabel(b.hour)}` }), [], m.email).then(sentSubject(subject));
}

/** 그룹 멘토링 전날 알림 → 신청자에게 */
export function mailGroupReminder(args: { mentor: string; to: string; name: string; projectName: string; date: string; group: { name: string; when: string; mode?: "in_person" | "remote"; place?: string; note?: string; mentors: string[] } }): Promise<string | false> {
  const row = (k: string, v: string) =>
    `<tr><td style="padding:5px 0;width:74px;font-size:13px;color:#56607a;vertical-align:top">${k}</td><td style="padding:5px 0;font-size:14px;font-weight:700;color:#0a0f1c">${v}</td></tr>`;
  const g = args.group;
  const isLink = (s: string) => /^https?:\/\//i.test(s);
  const card = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:10px;border:1px solid #e3e9f6;border-radius:16px;background:#f8faff"><tr><td style="padding:12px 18px">
      <p style="margin:0 0 4px">${chip(g.name, "ink")}${g.mode ? ` ${chip(meetingModeLabel(g.mode), g.mode)}` : ""}</p>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
        ${g.when ? row("일정", esc(g.when)) : ""}
        ${g.place ? row(isLink(g.place) ? "접속" : "장소", isLink(g.place) ? `<a href="${esc(g.place)}" style="color:#215a98">${esc(g.place)}</a>` : esc(g.place)) : ""}
        ${g.mentors.length ? row("담당 멘토", esc(g.mentors.join(", "))) : ""}
        ${g.note ? row("안내", `<span style="white-space:pre-wrap;font-weight:600">${esc(g.note)}</span>`) : ""}
      </table></td></tr></table>`;
  const day = dayWord(args.date);
  const subject = `[온에어플래닛] ${day} ${args.projectName} ${g.name} 그룹 멘토링 안내`;
  const body = `<p style="margin:0;font-size:17px;font-weight:800">${esc(args.name)} 대표님, 안녕하세요.</p>
    <p style="margin:12px 0 0;color:#33405a">${esc(day)} ${esc(args.projectName)} 그룹 멘토링이 있습니다. 아래 일정에 맞춰 참석해 주세요.</p>
    ${sectionLabel("참석할 그룹")}${card}
    <p style="margin:18px 0 0;font-size:13px;color:#56607a">참석이 어려워졌다면 이 메일에 회신해 주세요.</p>`;
  return send(args.to, subject, wrap(args, body, { title: `${day} 그룹 멘토링이 있습니다`, sub: args.projectName }), [], mentorOf(args).email).then(sentSubject(subject));
}

/** 그룹 멘토링 신청 확정 → 멘티에게 (신청한 그룹 카드: 일정·장소·담당 멘토) */
export function mailGroupJoined(args: {
  mentor: string;
  to: string;
  name: string;
  projectName: string;
  groupMode: "session" | "team";
  groups: { name: string; when: string; mode?: "in_person" | "remote"; place?: string; note?: string; mentors: string[] }[];
}): Promise<string | false> {
  const row = (k: string, v: string) =>
    `<tr><td style="padding:5px 0;width:74px;font-size:13px;color:#56607a;vertical-align:top">${k}</td><td style="padding:5px 0;font-size:14px;font-weight:700;color:#0a0f1c">${v}</td></tr>`;
  const isLink = (s: string) => /^https?:\/\//i.test(s);
  const cards = args.groups
    .map(
      (g) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:10px;border:1px solid #e3e9f6;border-radius:16px;background:#f8faff"><tr><td style="padding:12px 18px">
        <p style="margin:0 0 4px">${chip(g.name, "ink")}${g.mode ? ` ${chip(meetingModeLabel(g.mode), g.mode)}` : ""}</p>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
          ${g.when ? row("일정", esc(g.when)) : ""}
          ${g.place ? row(isLink(g.place) ? "접속" : "장소", isLink(g.place) ? `<a href="${esc(g.place)}" style="color:#215a98">${esc(g.place)}</a>` : esc(g.place)) : ""}
          ${g.mentors.length ? row("담당 멘토", esc(g.mentors.join(", "))) : ""}
          ${g.note ? row("안내", `<span style="white-space:pre-wrap;font-weight:600">${esc(g.note)}</span>`) : ""}
        </table></td></tr></table>`
    )
    .join("");
  const subject = `[온에어플래닛] ${args.projectName} 그룹 멘토링 신청이 확정되었습니다`;
  const body = `<p style="margin:0;font-size:17px;font-weight:800">${esc(args.name)} 대표님, 안녕하세요.</p>
    <p style="margin:12px 0 0;color:#33405a">${esc(args.projectName)} 그룹 멘토링 신청이 확정되었습니다. ${args.groupMode === "team" ? "프로젝트 동안 아래 그룹으로 함께합니다." : "아래 일정에 맞춰 참석해 주세요."}</p>
    ${sectionLabel(args.groupMode === "team" ? "배정된 그룹" : "신청한 그룹")}${cards}
    <p style="margin:18px 0 0;font-size:13px;color:#56607a">일정 변경이나 취소가 필요하면 이 메일에 회신해 주세요.</p>`;
  return send(args.to, subject, wrap(args, body, { title: "그룹 멘토링 신청 확정", sub: args.projectName }), [], mentorOf(args).email).then(sentSubject(subject));
}

const optionList = (p: Proposal) =>
  `${sectionLabel("제안한 시간")}<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${p.options
    .map(
      (o, i) =>
        `<tr><td style="padding:0 0 8px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #e3e9f6;border-radius:12px;background:#f8faff"><tr><td style="padding:10px 14px;font-size:14px">${chip(`${i + 1}안`, "ink")} <b>${esc(dateLabel(o.date))}</b> ${esc(slotLabel(o.hour))}</td></tr></table></td></tr>`
    )
    .join("")}</table>`;

const proposalVars = (p: Proposal, project: ProjectText): Vars => ({
  이름: p.name,
  소속: p.org,
  멘토: mentorOf(p).name,
  프로젝트: project?.name || "멘토링",
  소개: project?.intro ?? "",
  일시: "",
  회차: "",
  방식: meetingModeLabel(p.meeting_mode),
  장소: "",
  접속링크: "",
});

/** 역제안 → 해당 멘토에게 (멘토용, 문구 고정) */
export function mailNewProposal(p: Proposal, adminUrl: string) {
  const m = mentorOf(p);
  return send(
    m.email,
    `[멘토링 역제안] ${m.name} 멘토 · ${p.org} ${p.name} · 후보 ${p.options.length}개`,
    wrap(
      p,
      `<p style="margin:0;font-size:15px">신청자 <b>${esc(p.name)}</b> · ${esc(p.org)}<br/>${esc(p.phone)} · ${esc(p.email)} · ${meetingModeLabel(p.meeting_mode)}</p>
      ${optionList(p)}${noteBox(p.message, "제안 내용")}${button(adminUrl, "관리 화면에서 시간 고르기")}`,
      { title: "멘티가 다른 시간을 제안했습니다", sub: `${m.name} 멘토` }
    )
  );
}

/** 역제안 접수 → 멘티에게 */
export function mailProposalReceived(p: Proposal, statusUrl: string, project?: ProjectText) {
  const c = composed("proposal_received", project, proposalVars(p, project));
  return send(p.email, c.subject, wrap(p, `${c.lead}${optionList(p)}${button(statusUrl, "제안 상태 확인하기")}`, { title: c.title, sub: c.sub }), [], mentorOf(p).email);
}

/** 역제안 거절 → 멘티에게 */
export function mailProposalDeclined(p: Proposal, statusUrl: string, project?: ProjectText) {
  const c = composed("proposal_declined", project, proposalVars(p, project));
  return send(p.email, c.subject, wrap(p, `${c.lead}${optionList(p)}${noteBox(p.mentor_note)}${button(statusUrl, "제안 상태 확인하기")}`, { title: c.title, sub: c.sub }), [], mentorOf(p).email);
}

export type InviteArgs = {
  mentor: string;
  to: string;
  name: string;
  org?: string;
  projectName: string;
  intro: string;
  mail?: MailTexts | null;
  sessions: { no: number; mode: "remote" | "in_person"; title: string; period: string }[];
  url: string;
  password: string;
  qr: Buffer;
  /** false면 멘토가 확인한 뒤 확정 (신청 방법 3단계 문구가 달라진다) */
  instant?: boolean;
};

/** 초대 메일 제목·본문 (보내기와 미리보기가 함께 쓴다) */
export function buildInvite(args: InviteArgs) {
  const m = mentorOf(args);
  const project = { name: args.projectName, intro: args.intro, mail: args.mail };
  const c = composed("invite", project, {
    이름: args.name,
    소속: args.org ?? "",
    멘토: m.name,
    프로젝트: args.projectName,
    소개: args.intro,
    일시: "",
    회차: `${args.sessions.length}회`,
    방식: "",
    장소: "",
    접속링크: "",
  });
  const sessionRows = args.sessions
    .map(
      (x) => `<tr><td style="padding:0 0 10px">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #e3e9f6;border-radius:14px;background:#f8faff">
        <tr><td style="padding:14px 16px">
          ${chip(`${x.no}회차`, "ink")} ${chip(x.mode === "remote" ? "비대면" : "대면", x.mode)}
          <span style="font-size:12px;font-weight:700;color:#56607a;font-family:monospace">&nbsp;${esc(x.period)}</span>
          <p style="margin:8px 0 0;font-size:15px;font-weight:800;color:#0a0f1c">${esc(x.title)}</p>
        </td></tr>
      </table></td></tr>`
    )
    .join("");
  const step = (n: string, t: string, d: string) =>
    `<td width="33%" style="padding:0 4px;vertical-align:top"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #e3e9f6;border-radius:12px"><tr><td style="padding:12px">
      <p style="margin:0;font-size:20px;font-weight:900;color:#4289d8;font-family:monospace">${n}</p>
      <p style="margin:2px 0 0;font-size:13px;font-weight:800">${t}</p><p style="margin:2px 0 0;font-size:12px;color:#56607a;line-height:1.5">${d}</p>
    </td></tr></table></td>`;
  // 신청 버튼과 비밀번호를 나란히 두 칸으로 (긴 주소 글자는 보이지 않게)
  const tile = (inner: string, style: string) =>
    `<td width="50%" style="padding:0 5px;vertical-align:top"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-radius:16px;${style}"><tr><td style="padding:16px 18px;height:72px;vertical-align:middle">${inner}</td></tr></table></td>`;
  const access = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:22px 0 4px;table-layout:fixed"><tr>
      ${tile(
        `<a href="${esc(args.url)}" style="display:block;text-decoration:none;color:#ffffff">
          <span style="display:block;font-size:12px;letter-spacing:.02em;font-weight:800;color:rgba(255,255,255,.82)">1단계 · 신청</span>
          <span style="display:block;margin-top:6px;font-size:18px;font-weight:900;color:#ffffff">신청 페이지 열기 &rarr;</span></a>`,
        `${GRADIENT};box-shadow:0 12px 24px -14px rgba(58,116,224,.95)`
      )}
      ${tile(
        `<span style="display:block;font-size:12px;letter-spacing:.02em;font-weight:800;color:#215a98">2단계 · 비밀번호</span>
         ${
           args.password
             ? `<span style="display:inline-block;margin-top:6px;font-family:Menlo,Consolas,monospace;font-size:19px;font-weight:800;letter-spacing:.08em;color:#0a0f1c">${esc(args.password)}</span>`
             : `<span style="display:block;margin-top:6px;font-size:13px;font-weight:700;color:#33405a">따로 안내드린 비밀번호를 입력해 주세요</span>`
         }`,
        "background:#f3f6ff;border:1px solid #c9d9fb"
      )}
    </tr></table>
    <p style="margin:8px 5px 0;font-size:12px;color:#8a93a8">신청 페이지를 열고 비밀번호를 입력하면 일정을 볼 수 있습니다.</p>`;
  const body = `
    ${c.lead}
    ${args.sessions.length ? `${sectionLabel("진행 회차")}<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${sessionRows}</table>` : ""}
    ${access}
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:22px;border-radius:16px;background:#f3f6ff">
      <tr>
        <td width="150" style="padding:16px;vertical-align:middle"><img src="cid:signup-qr" width="130" height="130" alt="신청 페이지 QR" style="display:block;border-radius:10px;background:#ffffff;border:1px solid #dfe6f5" /></td>
        <td style="padding:16px 16px 16px 0;vertical-align:middle">
          <p style="margin:0;font-size:12px;letter-spacing:.02em;font-weight:800;color:#215a98">휴대폰으로 바로</p>
          <p style="margin:6px 0 0;font-size:14px;font-weight:700">카메라로 QR을 찍으면 신청 페이지가 열립니다.</p>
          <p style="margin:4px 0 0;font-size:12px;color:#56607a">QR 이미지는 첨부 파일로도 함께 보내 드렸습니다.</p>
        </td>
      </tr>
    </table>
    ${sectionLabel("신청 방법")}
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
      ${step("01", "이름 체크", "명단에서 본인 이름을 고릅니다")}
      ${step("02", "시간 선택", "회차별로 원하는 시간을 고릅니다")}
      ${args.instant === false ? step("03", "신청 접수", "멘토가 확인한 뒤 확정 메일을 드립니다") : step("03", "신청 완료", "누르면 바로 확정됩니다")}
    </tr></table>`;
  return {
    subject: c.subject,
    html: wrap(args, body, { word: "INVITATION", title: c.title, sub: c.sub }),
    replyTo: m.email,
  };
}

/** 프로젝트 초대 → 참가자에게 (QR은 본문에 넣고 파일로도 첨부) */
export function mailInvite(args: InviteArgs) {
  const mail = buildInvite(args);
  return send(args.to, mail.subject, mail.html, [{ filename: "신청페이지-QR.png", content: args.qr, cid: "signup-qr" }], mail.replyTo);
}

/* ---------- 미리보기 (멘토 관리 문구 편집기) ---------- */

/** 저장 전 문구로 메일 모양을 그린다. 예시 값으로 채운다 */
export function previewMail(kind: MailKind, project: { mentor: string; name: string; intro: string; mail: MailTexts; plan: { no: number; mode: "remote" | "in_person"; title: string; period: string }[] }, sample: { name: string; org: string }, qrDataUrl: string) {
  if (kind === "invite") {
    const mail = buildInvite({
      mentor: project.mentor,
      to: "",
      name: sample.name,
      org: sample.org,
      projectName: project.name,
      intro: project.intro,
      mail: project.mail,
      sessions: project.plan,
      url: `${site()}/mentoring`,
      password: "비밀번호",
      qr: Buffer.from(""),
    });
    return { subject: mail.subject, html: mail.html.replace("cid:signup-qr", qrDataUrl) };
  }
  const first = project.plan[0];
  const b: Booking = {
    id: "preview",
    token: "preview",
    mentor: project.mentor,
    date: "2026-12-08",
    hour: 14,
    meeting_mode: first?.mode ?? "in_person",
    name: sample.name,
    org: sample.org,
    email: "",
    phone: "",
    message: "",
    status: kind === "declined" ? "declined" : "confirmed",
    mentor_note: kind === "received" || kind.startsWith("proposal") ? "" : "준비물: 노트북, IR 자료 초안",
    meeting_place: first?.mode === "remote" ? "" : "서울 관악구 ○○로 12, 3층 회의실",
    meeting_link: first?.mode === "remote" ? "https://meet.google.com/abc-defg-hij" : "",
    project: "preview",
    session_no: first ? first.no : null,
    session_done: false,
    created_at: "",
    decided_at: null,
  };
  const proj = { name: project.name, intro: project.intro, mail: project.mail };
  if (kind === "proposal_received" || kind === "proposal_declined") {
    const p: Proposal = {
      id: "preview", token: "preview", mentor: project.mentor, project: "preview",
      options: [{ date: "2026-12-09", hour: 10 }, { date: "2026-12-10", hour: 15 }],
      meeting_mode: b.meeting_mode, name: sample.name, org: sample.org, email: "", phone: "", message: "",
      status: kind === "proposal_declined" ? "declined" : "requested", mentor_note: kind === "proposal_declined" ? "이번 주는 어렵습니다. 다음 주로 다시 제안해 주세요." : "",
      booking_token: null, created_at: "", decided_at: null,
    };
    const c = composed(kind, proj, proposalVars(p, proj));
    const extra = kind === "proposal_declined" ? noteBox(p.mentor_note) : "";
    return { subject: c.subject, html: wrap(p, `${c.lead}${optionList(p)}${extra}${button("#", "제안 상태 확인하기")}`, { title: c.title, sub: c.sub }) };
  }
  if (kind === "received") b.status = "requested";
  if (kind === "cancelled") b.status = "cancelled";
  const c = composed(kind, proj, bookingVars(b, proj));
  const body = kind === "received"
    ? `${c.lead}${bookingCard(b)}${button("#", "신청 상태 확인하기")}`
    : `${c.lead}${bookingCard(b)}${noteBox(b.mentor_note)}${button("#", kind === "declined" || kind === "cancelled" ? "다른 시간 고르기" : "신청 상태 확인하기")}`;
  return { subject: c.subject, html: wrap(b, body, { title: c.title, sub: c.sub }) };
}

/* ---------- 문의함 (멘토링 요청 · 프로젝트 문의) ---------- */

type InquiryMail = {
  mentor: string;
  kind: "mentoring" | "project";
  name: string;
  organization: string;
  email: string;
  phone: string;
  message: string;
  details?: { stage?: string; topics?: string[]; link?: string } | null;
};
const inquiryLabel = (q: InquiryMail) => (q.kind === "project" ? "프로젝트 문의" : "멘토링 요청");
/** 받침에 맞춘 조사: 문의를/문의가, 요청을/요청이 */
const withObject = (q: InquiryMail) => (q.kind === "project" ? "프로젝트 문의를" : "멘토링 요청을");
const withSubject = (q: InquiryMail) => (q.kind === "project" ? "프로젝트 문의가" : "멘토링 요청이");

/** 문의 내용 카드 (멘토 알림과 접수 확인에 같이 쓴다) */
function inquiryCard(q: InquiryMail, withContact: boolean) {
  const row = (k: string, v: string) =>
    `<tr><td style="padding:6px 0;width:84px;font-size:13px;color:#56607a;vertical-align:top">${k}</td><td style="padding:6px 0;font-size:14px;font-weight:700;color:#0a0f1c">${v}</td></tr>`;
  const d = q.details ?? {};
  return `${sectionLabel(`${inquiryLabel(q)} 내용`)}
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #e3e9f6;border-radius:16px;background:#f8faff"><tr><td style="padding:10px 18px">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
        ${row("이름", esc(q.name))}
        ${q.organization ? row("소속", esc(q.organization)) : ""}
        ${withContact ? row("연락처", `${esc(q.phone)}<br/><a href="mailto:${esc(q.email)}" style="color:#215a98;text-decoration:none">${esc(q.email)}</a>`) : ""}
        ${d.stage ? row("현재 단계", esc(d.stage)) : ""}
        ${d.topics?.length ? row("관심 분야", d.topics.map((t) => chip(t)).join(" ")) : ""}
        ${d.link ? row("참고 링크", `<a href="${esc(d.link)}" style="color:#215a98;word-break:break-all">${esc(d.link)}</a>`) : ""}
      </table>
    </td></tr></table>
    ${noteBox(q.message, "문의 내용")}`;
}

/** 새 문의 → 멘토에게 */
export function mailNewInquiry(q: InquiryMail, adminUrl: string) {
  const m = mentorOf(q);
  return send(
    m.email,
    `[${inquiryLabel(q)}] ${q.organization ? `${q.organization} ` : ""}${q.name}`,
    wrap(q, `${inquiryCard(q, true)}${button(adminUrl, "문의함에서 보기")}`, { title: `새 ${inquiryLabel(q)}`, sub: `${q.organization ? `${q.organization} · ` : ""}${q.name}` }),
    [],
    q.email
  );
}

/** 문의 접수 확인 → 문의한 분에게 */
export function mailInquiryReceived(q: InquiryMail) {
  const m = mentorOf(q);
  const lead = `<p style="margin:0 0 6px">${esc(q.name)} 대표님, 안녕하세요.</p>
    <p style="margin:0 0 4px">${esc(withObject(q))} 잘 받았습니다. 내용을 확인한 뒤 남겨 주신 연락처로 안내드리겠습니다.</p>`;
  return send(
    q.email,
    `[온에어플래닛] ${withSubject(q)} 접수되었습니다`,
    wrap(q, `${lead}${inquiryCard(q, false)}`, { title: `${withSubject(q)} 접수되었습니다`, sub: `${m.name} 멘토가 확인합니다` }),
    [],
    m.email
  );
}

/* ---------- 고객 메일 (웹진 · 프로필 · 제안서 · 링크·QR) ---------- */

/** 제안서 메일에 붙는 문서 (요약 + 링크) */
export type CampaignOffer = { offer: import("./offer").Offer; url: string; profiles: { slug: string; name: string }[] };

/** 고객 메일 한 통을 만든다. 디자인(머리 띠·매칭 멘토·회사 푸터)은 다른 메일과 같다 */
export async function buildCampaign(
  input: import("./campaign").CampaignInput,
  to: { mentor: string; call: string },
  links: { unsubscribe?: string; site: string },
  qrPng?: Buffer,
  doc?: CampaignOffer
): Promise<{ subject: string; html: string; attachments: MailAttachment[] }> {
  const { CAMPAIGN_LABEL } = await import("./campaign");
  const m = mentorOf(to);
  const attachments: MailAttachment[] = [];
  const lead = `<p style="margin:0;font-size:17px;font-weight:800">${esc(to.call)}, 안녕하세요.</p>${paragraphs(input.message)}`;
  let body = "";
  let title = "";
  let sub = "";

  if (input.kind === "webzine") {
    const w = input.webzine;
    title = w.title || "온에어플래닛 웹진";
    sub = `${m.name} 멘토가 전하는 극·초기 스타트업 소식`;
    const articles = w.articles
      .filter((a) => a.title.trim() || a.body.trim())
      .map(
        (a, i) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:14px;border:1px solid #e3e9f6;border-radius:16px;background:#f8faff"><tr><td style="padding:16px 18px">
          <p style="margin:0;font-size:12px;font-weight:800;color:#215a98">${String(i + 1).padStart(2, "0")}</p>
          ${a.title ? `<p style="margin:4px 0 0;font-size:17px;font-weight:900;color:#0a0f1c">${esc(a.title)}</p>` : ""}
          ${paragraphs(a.body)}
          ${a.link ? `<p style="margin:12px 0 0"><a href="${esc(a.link)}" style="font-size:14px;font-weight:800;color:#215a98;text-decoration:none">자세히 보기 &rarr;</a></p>` : ""}
        </td></tr></table>`
      )
      .join("");
    body = `${lead}${paragraphs(w.intro)}${sectionLabel("이번 호")}${articles}`;
  } else if (input.kind === "profile") {
    const { career } = await import("@/content/mentor-profile");
    const { specialties } = await import("@/content/site");
    title = `${m.name} 멘토를 소개합니다`;
    sub = m.title;
    const spec = specialties
      .map((s) => `<tr><td style="padding:0 0 8px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #e3e9f6;border-radius:12px;background:#f8faff"><tr><td style="padding:10px 14px"><b style="color:#0a0f1c">${esc(s.title)}</b><br/><span style="font-size:13px;color:#56607a">${esc(s.outcome)}</span></td></tr></table></td></tr>`)
      .join("");
    const careerRows = career
      .slice(0, 4)
      .map((c) => `<tr><td style="padding:6px 0;width:150px;font-size:12px;color:#8a93a8;vertical-align:top">${esc(c.period)}</td><td style="padding:6px 0;font-size:14px"><b>${esc(c.org)}</b> <span style="color:#56607a">· ${esc(c.duty)} · ${esc(c.pos)}</span></td></tr>`)
      .join("");
    body = `${lead}
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:18px"><tr>
        <td width="128" style="vertical-align:top"><img src="${links.site}/mentoring/photo.jpg" width="112" height="148" alt="${esc(m.name)} 멘토" style="display:block;width:112px;height:148px;border-radius:16px;object-fit:cover;border:0" /></td>
        <td style="vertical-align:top;font-size:14px;line-height:1.7;color:#33405a"><b style="font-size:20px;color:#0a0f1c">${esc(m.name)}</b><br/>${esc(m.title)}<br/>${esc(m.summary)}</td>
      </tr></table>
      ${sectionLabel("전문 분야")}<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${spec}</table>
      ${sectionLabel("주요 경력")}<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${careerRows}</table>
      ${button(`${links.site}/mentoring/mentors/${m.slug}`, "프로필 전체 보기")}`;
  } else if (input.kind === "proposal") {
    const { dayLabel } = await import("./offer");
    const d = doc?.offer.data;
    title = d ? [d.titleLine, `${d.titleEm}${d.titleTail}`].filter((x) => x.trim()).join(" ") || doc!.offer.title : "제안서";
    sub = d?.kicker ? `${d.kicker} · ${m.name} 멘토` : `${m.name} 멘토 · 온에어플래닛`;
    const row = (k: string, v: string) => `<tr><td style="padding:6px 0;width:84px;font-size:13px;color:#56607a;vertical-align:top">${esc(k)}</td><td style="padding:6px 0;font-size:15px;font-weight:700;color:#0a0f1c">${esc(v)}</td></tr>`;
    const info = d ? d.info.filter((r) => r.label.trim() && r.value.trim()) : [];
    const plans = d ? d.plans.filter((p) => p.name.trim()) : [];
    const days = d ? d.available.map((n) => chip(dayLabel(d.year, d.month, n))).join(" ") : "";
    const tabs = ["제안 내용", ...(doc?.profiles ?? []).map((p) => `멘토 프로필 · ${p.name}`)];
    body = `${lead}${d?.lead ? paragraphs(d.lead) : ""}
      ${info.length ? `${sectionLabel("한눈에 보기")}<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #e3e9f6;border-radius:16px;background:#f8faff"><tr><td style="padding:10px 18px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0">${info.map((r) => row(r.label, r.value)).join("")}</table></td></tr></table>` : ""}
      ${plans.length ? `${sectionLabel(d!.plansTitle || "진행 방식")}${plans.map((p, i) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:8px;border:1px solid #e3e9f6;border-radius:12px;background:#ffffff"><tr><td style="padding:10px 14px;font-size:14px">${chip(`${i + 1}안`, "ink")} <b>${esc(p.name)}</b>${p.groups ? `<span style="color:#56607a"> · ${esc(p.groups)}</span>` : ""}${p.perPerson ? `<br/><span style="font-size:12px;color:#56607a">1인당 ${esc(p.perPerson)}${p.days ? ` · ${esc(p.days)}` : ""}</span>` : ""}</td></tr></table>`).join("")}` : ""}
      ${days ? `${sectionLabel(`${d!.year}년 ${d!.month}월 멘토 가능일${d!.timeLabel ? ` · ${esc(d!.timeLabel)}` : ""}`)}<p style="margin:0;line-height:2">${days}</p>` : ""}
      ${sectionLabel("문서에 담긴 내용")}<p style="margin:0;line-height:2">${tabs.map((t) => chip(t)).join(" ")}</p>
      ${doc ? button(doc.url, "제안서 전체 보기") : ""}
      <p style="margin:6px 0 0;font-size:12px;color:#8a93a8">문서 위쪽 탭으로 제안 내용과 멘토 프로필을 오가며 볼 수 있고, 'PDF로 저장'으로 내려받을 수 있습니다.</p>
      ${d?.reply ? noteBox(d.reply, "회신 요청") : ""}
      <p style="margin:14px 0 0;font-size:14px"><a href="mailto:${esc(m.email)}?subject=${encodeURIComponent(`[회신] ${doc?.offer.title ?? title}`)}" style="font-weight:800;color:#215a98;text-decoration:none">메일로 회신하기 &rarr;</a></p>`;
  } else {
    const q = input.qr;
    title = q.label || "안내 링크";
    sub = `${m.name} 멘토 · 온에어플래닛`;
    if (qrPng) attachments.push({ filename: "QR.png", content: qrPng, cid: "campaign-qr" });
    body = `${lead}
      ${button(q.url, `${q.label || "링크"} 열기`)}
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:18px;border-radius:16px;background:#f3f6ff"><tr>
        <td width="150" style="padding:16px;vertical-align:middle">${qrPng ? `<img src="cid:campaign-qr" width="130" height="130" alt="QR" style="display:block;border-radius:10px;background:#ffffff;border:1px solid #dfe6f5" />` : ""}</td>
        <td style="padding:16px 16px 16px 0;vertical-align:middle">
          <p style="margin:0;font-size:12px;font-weight:800;color:#215a98">휴대폰으로 바로</p>
          <p style="margin:6px 0 0;font-size:14px;font-weight:700">카메라로 QR을 찍으면 바로 열립니다.</p>
          <p style="margin:4px 0 0;font-size:12px;color:#56607a;word-break:break-all">${esc(q.url)}</p>
        </td>
      </tr></table>`;
  }

  if (input.promo && links.unsubscribe) {
    body += `<p style="margin:22px 0 0;padding-top:12px;border-top:1px solid #e3e9f6;font-size:11px;line-height:1.6;color:#8a93a8">이 메일은 온에어플래닛과 함께하신 분들께 보내 드리는 광고성 정보입니다. 더 이상 받지 않으시려면 <a href="${esc(links.unsubscribe)}" style="color:#56607a">수신거부</a>를 눌러 주세요.</p>`;
  }
  const subject = `${input.promo ? "(광고) " : ""}${input.subject.trim() || `[온에어플래닛] ${CAMPAIGN_LABEL[input.kind]}`}`;
  return { subject, html: wrap(to, body, { title, sub }), attachments };
}

export { send as sendMail };

/* ---------- PMF 인터뷰 네트워크 ---------- */
type PmfPerson = { name: string; company: string; title: string; kind: "mentor" | "mentee"; item: string; target: string };
const pmfWho = (p: PmfPerson) => `${p.name}${p.title ? ` ${p.title}` : ""}${p.company ? ` · ${p.company}` : ""}`;
function pmfCard(p: PmfPerson, extra = "") {
  const row = (k: string, v: string) =>
    v ? `<tr><td style="padding:4px 0;width:74px;font-size:13px;color:#56607a;vertical-align:top">${k}</td><td style="padding:4px 0;font-size:14px;font-weight:700;color:#0a0f1c">${v}</td></tr>` : "";
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:12px;border:1px solid #e3e9f6;border-radius:16px;background:#f8faff"><tr><td style="padding:12px 18px">
    <p style="margin:0 0 4px">${chip(p.kind === "mentor" ? "멘토" : "멘티", "ink")} <b style="font-size:15px">${esc(pmfWho(p))}</b></p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${row("아이템", esc(p.item))}${row("타깃 고객", esc(p.target))}${extra}</table>
  </td></tr></table>`;
}
const pmfWrap = (body: string, title: string, sub?: string) => wrap({ mentor: defaultMentor.slug }, body, { title, sub });

/** 로그인 링크 (링크가 곧 열쇠라 30일 동안만 쓴다) */
export function mailPmfLink(args: { to: string; name: string; url: string }) {
  const body = `<p style="margin:0;font-size:17px;font-weight:800">${esc(args.name || "대표")}님, 안녕하세요.</p>
    <p style="margin:12px 0 0;color:#33405a">PMF 인터뷰 네트워크에 들어가는 개인 링크입니다. 참여에 동의한 멘토·멘티의 경력과 아이템을 보고, 서로 시장성을 확인하는 인터뷰를 요청할 수 있습니다.</p>
    ${button(args.url, "PMF 네트워크 열기")}
    <p style="margin:14px 0 0;font-size:13px;color:#56607a">이 링크는 30일 동안 쓸 수 있고, 본인만 쓰도록 다른 사람에게 전달하지 말아 주세요. 링크를 요청하지 않으셨다면 이 메일을 무시하셔도 됩니다.</p>`;
  return send(args.to, "[온에어플래닛] PMF 인터뷰 네트워크 링크", pmfWrap(body, "PMF 인터뷰 네트워크"));
}

/** 받은 사람에게: 누가 왜 인터뷰를 요청했는지 */
export function mailPmfRequest(args: { to: string; toName: string; from: PmfPerson; message: string; url: string }) {
  const body = `<p style="margin:0;font-size:17px;font-weight:800">${esc(args.toName)}님, 안녕하세요.</p>
    <p style="margin:12px 0 0;color:#33405a">PMF 인터뷰 네트워크에서 <b>${esc(args.from.name)}</b>님이 시장성 확인 인터뷰를 요청했습니다.</p>
    ${pmfCard(args.from)}
    ${noteBox(args.message, "요청 메시지")}
    ${button(args.url, "경력 보고 수락·거절하기")}
    <p style="margin:14px 0 0;font-size:13px;color:#56607a">수락하면 두 분에게 서로의 이메일과 연락처를 알려 드립니다. 거절해도 상대에게는 &lsquo;이번엔 어려움&rsquo;으로만 보입니다.</p>`;
  return send(args.to, `[온에어플래닛] ${args.from.name}님이 PMF 인터뷰를 요청했습니다`, pmfWrap(body, "PMF 인터뷰 요청", "PMF 인터뷰 네트워크"));
}

/** 수락됨: 두 사람에게 각각 상대 연락처를 보낸다 */
export function mailPmfAccepted(args: { to: string; toName: string; other: PmfPerson; email: string; phone: string; requester: boolean; url: string }) {
  const contact =
    `<tr><td style="padding:4px 0;width:74px;font-size:13px;color:#56607a">이메일</td><td style="padding:4px 0;font-size:14px;font-weight:700"><a href="mailto:${esc(args.email)}" style="color:#215a98;text-decoration:none">${esc(args.email)}</a></td></tr>`
    + (args.phone ? `<tr><td style="padding:4px 0;width:74px;font-size:13px;color:#56607a">연락처</td><td style="padding:4px 0;font-size:14px;font-weight:700"><a href="tel:${esc(args.phone.replace(/[^\d+]/g, ""))}" style="color:#215a98;text-decoration:none">${esc(args.phone)}</a></td></tr>` : "");
  const lead = args.requester
    ? `<b>${esc(args.other.name)}</b>님이 PMF 인터뷰 요청을 수락했습니다. 아래 연락처로 직접 연락해 인터뷰 일정을 잡아 주세요.`
    : `<b>${esc(args.other.name)}</b>님의 PMF 인터뷰 요청을 수락하셨습니다. 상대에게도 연락처를 보냈으니 곧 연락이 올 거예요.`;
  const body = `<p style="margin:0;font-size:17px;font-weight:800">${esc(args.toName)}님, 안녕하세요.</p>
    <p style="margin:12px 0 0;color:#33405a">${lead}</p>
    ${pmfCard(args.other, contact)}
    ${button(args.url, "PMF 네트워크 열기")}`;
  return send(args.to, `[온에어플래닛] ${args.other.name}님과 PMF 인터뷰 연결`, pmfWrap(body, "PMF 인터뷰 연결", "PMF 인터뷰 네트워크"));
}

/** 거절됨: 요청한 사람에게만, 짧게 */
export function mailPmfDeclined(args: { to: string; toName: string; otherName: string; reply: string; url: string }) {
  const body = `<p style="margin:0;font-size:17px;font-weight:800">${esc(args.toName)}님, 안녕하세요.</p>
    <p style="margin:12px 0 0;color:#33405a">${esc(args.otherName)}님이 이번 PMF 인터뷰는 어렵다고 답했습니다. 네트워크의 다른 참여자에게도 요청해 보세요.</p>
    ${args.reply ? noteBox(args.reply, "남긴 말") : ""}
    ${button(args.url, "다른 참여자 보기")}`;
  return send(args.to, `[온에어플래닛] PMF 인터뷰 요청에 대한 답변`, pmfWrap(body, "PMF 인터뷰 답변", "PMF 인터뷰 네트워크"));
}
