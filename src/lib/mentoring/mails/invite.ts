import { dateLabel, sessionModes } from "../config";
import { fileSize } from "../documents";
import type { Booking, Proposal } from "../config";
import type { MailKind, MailTexts } from "../mailText";
import { send } from "./send";
import { roundNotice, type RoundText } from "../roundNotice";
import { C, DSIZE, GRADIENT, SPACE, TYPE, button, card, chip, display, esc, hint, kicker, mentorOf, mono, noteBox, qrBlock, sectionLabel, site, smallButton, steps, wrap } from "./layout";
import { bookingCard, bookingVars, composed, lead } from "./compose";
import { optionList, proposalVars } from "./booking";

/** 명단 참가자 신청 안내 메일과 문구 편집기 미리보기 */

export type InviteArgs = {
  mentor: string;
  to: string;
  name: string;
  org?: string;
  projectName: string;
  intro: string;
  mail?: MailTexts | null;
  sessions: { no: number; mode: "remote" | "in_person"; modes?: ("remote" | "in_person")[] | null; title: string; period: string; place?: string | null; note?: string | null; /** 그룹 회차 안내 (예: "신청 화면에서 팀을 고릅니다") */ group?: string | null }[];
  url: string;
  password: string;
  qr: Buffer;
  /** false면 멘토가 확인한 뒤 확정 (신청 방법 3단계 문구가 달라진다) */
  instant?: boolean;
  /** 2회차 이상이면 그 회차만 새로 시작한다는 안내 (이전 회차는 끝남). 없으면 처음 보내는 전체 회차 안내 */
  round?: number;
  /** 회차 시작 안내에서 멘토가 고친 제목·본문 (비우면 기본 문구) */
  roundText?: RoundText | null;
  /** 자료함에서 고른 자료: 다운로드 버튼 (첨부하지 않는다). filesUntil은 링크 기한 */
  files?: { name: string; size: number; url: string }[];
  filesUntil?: string;
};

export { roundNotice } from "../roundNotice";

/** 초대 메일 제목·본문 (보내기와 미리보기가 함께 쓴다) */
export function buildInvite(args: InviteArgs) {
  const m = mentorOf(args);
  const project = { name: args.projectName, intro: args.intro, mail: args.mail };
  const round = args.round && args.round > 1 ? args.round : null;
  const base = composed("invite", project, {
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
  // 회차 시작 안내: 인사말은 프로젝트 문구 그대로, 제목·부제·본문은 회차 안내로
  const base0 = round ? roundNotice(args.projectName, round) : null;
  const notice = base0 ? { ...base0, subject: args.roundText?.subject?.trim() || base0.subject, body: args.roundText?.body?.trim() || base0.body } : null;
  const c = notice ? { ...base, subject: notice.subject, sub: notice.sub, lead: lead(`${args.name} 대표님, 안녕하세요.`, notice.body) } : base;
  const shown = round ? args.sessions.filter((x) => x.no === round) : args.sessions;
  // 회차 카드: 왼쪽 큰 회차 번호, 오른쪽 제목과 방식·기간
  const sessionRows = shown
    .map((x, i) =>
      card(
        `<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
          <td width="60" style="vertical-align:middle;padding:${SPACE.xs}px 0">${display(String(x.no).padStart(2, "0"), DSIZE.number)}<div style="margin-top:2px;${TYPE.caption};color:${C.muted}">회차</div></td>
          <td style="vertical-align:middle;padding:${SPACE.xs}px 0">
            <p style="margin:0;${TYPE.heading};color:${C.ink}">${esc(x.title)}</p>
            <p style="margin:${SPACE.s}px 0 0;line-height:1.8">${x.group ? chip("그룹", "remote") : sessionModes(x).map((m) => chip(m === "remote" ? "비대면" : "대면", m)).join(" ")}${x.period ? ` <span style="${TYPE.small};color:${C.text}">&nbsp;${esc(x.period)}</span>` : ""}</p>${x.group ? `<p style="margin:${SPACE.xs}px 0 0;${TYPE.small};color:${C.text}">${esc(x.group)}</p>` : ""}${x.place && !x.group && sessionModes(x).includes("in_person") ? `<p style="margin:${SPACE.xs}px 0 0;${TYPE.small};color:${C.text}">대면 장소: ${esc(x.place)}</p>` : ""}${x.note ? `<p style="margin:${SPACE.s}px 0 0;padding:${SPACE.s}px ${SPACE.m}px;border-radius:10px;background:#fff6df;${TYPE.small};color:#6b4a0c;white-space:pre-line">📌 ${esc(x.note)}</p>` : ""}
          </td>
        </tr></table>`,
        { gap: i ? SPACE.s : 0, tone: "white" }
      )
    )
    .join("");
  // 신청 버튼과 비밀번호를 나란히 두 칸으로 (긴 주소 글자는 보이지 않게). 두 칸 모두 영문 단계 · 큰 글자 · 설명 세 줄
  const tile = (inner: string, style: string, side: "left" | "right") =>
    `<td class="stack" width="50%" style="padding:${side === "left" ? `0 ${SPACE.s / 2 + 2}px 0 0` : `0 0 0 ${SPACE.s / 2 + 2}px`};vertical-align:top"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-radius:${12}px;${style}"><tr><td style="padding:${SPACE.l + 2}px 20px;height:88px;vertical-align:top">${inner}</td></tr></table></td>`;
  const access = `${sectionLabel("신청하기")}<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="table-layout:fixed"><tr>
      ${tile(
        `<a href="${esc(args.url)}" style="display:block;text-decoration:none;color:${C.white}">
          ${kicker("STEP 1", "rgba(255,255,255,.85)")}
          <span style="display:block;margin-top:${SPACE.xs}px;${TYPE.heading};color:${C.white}">신청 페이지 열기 &rarr;</span>
          <span style="display:block;margin-top:${SPACE.xs}px;${TYPE.small};color:rgba(255,255,255,.85)">눌러서 신청 페이지로 이동합니다</span></a>`,
        `${GRADIENT};border:1px solid #3a74e0;box-shadow:0 12px 24px -14px rgba(58,116,224,.95)`,
        "left"
      )}
      ${tile(
        `${kicker("STEP 2", C.brand)}
         ${
           args.password
             ? `<span style="display:block;margin-top:${SPACE.xs}px;font-size:22px;line-height:1.1;font-weight:700;letter-spacing:.18em;color:${C.ink}">${mono(esc(args.password))}</span>`
             : `<span style="display:block;margin-top:${SPACE.xs}px;${TYPE.heading};color:${C.ink}">비밀번호 입력</span>`
         }
         <span style="display:block;margin-top:${SPACE.xs}px;${TYPE.small};color:${C.muted}">${args.password ? "신청 페이지에서 입력하세요" : "따로 안내드린 비밀번호를 입력하세요"}</span>`,
        `background:${C.tint};border:1px solid #c9d9fb`,
        "right"
      )}
    </tr></table>
    ${qrBlock("cid:signup-qr", { title: "신청 페이지 바로가기", href: args.url })}`;
  const body = `
    ${c.lead}
    ${shown.length ? `${sectionLabel(round ? `${round}회차 일정` : "진행 회차")}${sessionRows}` : ""}
    ${access}
    ${sectionLabel("신청 방법")}
    ${steps([
      { title: "이름 체크", desc: "명단에서 본인 이름을 고릅니다." },
      { title: "시간 선택", desc: round ? `${round}회차에서 원하는 시간을 고릅니다.` : "회차별로 원하는 시간을 고릅니다." },
      args.instant === false ? { title: "신청 접수", desc: "멘토가 확인한 뒤 확정 메일을 드립니다." } : { title: "신청 완료", desc: "신청하면 바로 확정됩니다." },
    ])}
    ${filesBlock(args.files, args.filesUntil)}`;
  return {
    subject: c.subject,
    html: wrap(args, body, { word: "INVITATION", title: c.title, sub: c.sub }),
    replyTo: m.email,
  };
}

/** 함께 보내는 자료: 이름·크기와 다운로드 버튼 */
function filesBlock(files: InviteArgs["files"], until?: string) {
  if (!files?.length) return "";
  const rows = files
    .map((f, i) =>
      `<div style="margin-top:${i ? SPACE.s : 0}px">${card(
        `<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
          <td style="vertical-align:middle;${TYPE.body};color:${C.ink};word-break:break-all"><b>${esc(f.name)}</b><br/><span style="${TYPE.small};color:${C.muted}">${fileSize(f.size)}</span></td>
          <td width="1" style="vertical-align:middle;padding-left:${SPACE.m}px;white-space:nowrap">${smallButton(f.url, "다운로드")}</td>
        </tr></table>`,
        { gap: 0, tone: "white" }
      )}</div>`
    )
    .join("");
  return `${sectionLabel("함께 보내는 자료")}${rows}${hint(`다운로드 버튼을 누르면 바로 내려받습니다${until ? ` (${esc(dateLabel(until))}까지)` : ""}.`)}`;
}

/** 일반 안내 메일: 멘토가 쓴 문구 + 자료함 자료(다운로드 버튼) + 일정 페이지 · 그 사람에게 공유된 자료 화면 버튼 */
export type FilesMailArgs = {
  mentor: string;
  name: string;
  projectName: string;
  /** 비우면 기본 제목·본문 */
  subject?: string;
  message?: string;
  files: { name: string; size: number; url: string }[];
  filesUntil?: string;
  /** 신청·일정 페이지 */
  scheduleUrl?: string;
  /** 이 참가자에게 공유된 자료 화면 */
  materialsUrl?: string;
};

export const filesMailDefaults = (projectName: string, withFiles = true) =>
  withFiles
    ? { subject: `[온에어플래닛 멘토링] ${projectName} 자료 안내`, message: `${projectName} 진행에 참고하실 자료를 보내 드립니다.\n아래 다운로드 버튼을 눌러 받아 주세요.` }
    : { subject: `[온에어플래닛 멘토링] ${projectName} 안내`, message: `${projectName} 멘토링 안내드립니다.` };

export function buildFilesMail(args: FilesMailArgs) {
  const m = mentorOf(args);
  const base = filesMailDefaults(args.projectName, args.files.length > 0);
  const links = (args.scheduleUrl ? button(args.scheduleUrl, "멘토링 일정 보기") : "") + (args.materialsUrl ? button(args.materialsUrl, "나에게 공유된 자료 보기") : "");
  const body = `
    ${lead(`${args.name} 대표님, 안녕하세요.`, args.message?.trim() || base.message)}
    ${filesBlock(args.files, args.filesUntil)}
    ${links}`;
  return {
    subject: args.subject?.trim() || base.subject,
    html: wrap(args, body, args.files.length ? { word: "MATERIALS", title: "자료를 보내 드립니다", sub: `${args.projectName} · ${m.name} 멘토` } : { word: "NOTICE", title: "안내드립니다", sub: `${args.projectName} · ${m.name} 멘토` }),
    replyTo: m.email,
  };
}

export function mailFiles(args: FilesMailArgs & { to: string }) {
  const mail = buildFilesMail(args);
  return send(args.to, mail.subject, mail.html, [], mail.replyTo);
}

/** 프로젝트 초대 → 참가자에게 (QR은 본문에 넣고 파일로도 첨부) */
export function mailInvite(args: InviteArgs) {
  const mail = buildInvite(args);
  return send(args.to, mail.subject, mail.html, [{ filename: "신청페이지-QR.png", content: args.qr, cid: "signup-qr" }], mail.replyTo);
}


/** 저장 전 문구로 메일 모양을 그린다. 예시 값으로 채운다 */
export function previewMail(kind: MailKind, project: { mentor: string; name: string; intro: string; mail: MailTexts; plan: { no: number; mode: "remote" | "in_person"; modes?: ("remote" | "in_person")[] | null; title: string; period: string; note?: string | null }[] }, sample: { name: string; org: string }, qrDataUrl: string) {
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
