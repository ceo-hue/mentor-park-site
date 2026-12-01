import { dateLabel, meetingModeLabel, slotLabel, type Booking, type Proposal } from "./config";
import { defaultMentor, findMentor } from "@/content/mentors";

/**
 * 이메일 알림 (Resend). RESEND_API_KEY와 MAIL_FROM이 없으면 보내지 않고 서버 로그만 남긴다.
 * MAIL_FROM 예: "온에어플래닛 멘토링 <mentoring@onairplanet.com>" (Resend에서 도메인 인증 필요)
 */
async function send(to: string, subject: string, html: string) {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.MAIL_FROM;
  if (!key || !from) {
    console.info(`[mentoring mail skipped] to=${to} subject=${subject}`);
    return;
  }
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from, to, subject, html }),
    });
    if (!res.ok) console.error(`[mentoring mail failed] ${res.status}`);
  } catch (e) {
    console.error("[mentoring mail error]", e);
  }
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const when = (b: Booking) => `${dateLabel(b.date)} ${slotLabel(b.hour)} · ${meetingModeLabel(b.meeting_mode)}${b.session_no ? ` · ${b.session_no}회차` : ""}`;
const mentorOf = (b: { mentor: string }) => findMentor(b.mentor) ?? defaultMentor;
const wrap = (b: { mentor: string }, body: string) => {
  const m = mentorOf(b);
  return `<div style="font-family:Pretendard,Apple SD Gothic Neo,Malgun Gothic,sans-serif;color:#0a0f1c;line-height:1.6;max-width:560px">
    <p style="font-size:12px;letter-spacing:.18em;color:#215a98;margin:0 0 8px">ONAIR PLANET · 멘토링</p>${body}
    <p style="font-size:12px;color:#56607a;margin-top:24px">온에어플래닛 · ${esc(m.name)} 멘토 · ${esc(m.email)}</p></div>`;
};
const noteBox = (s: string) =>
  s ? `<p style="white-space:pre-wrap;background:#f6f8ff;border-radius:10px;padding:12px">${esc(s)}</p>` : "";
const link = (href: string, text: string) => `<p><a href="${esc(href)}" style="color:#215a98;font-weight:700">${text} →</a></p>`;

/** 새 신청 → 해당 멘토에게 */
export function mailNewRequest(b: Booking, adminUrl: string) {
  const m = mentorOf(b);
  return send(
    m.email,
    `[멘토링 신청] ${m.name} 멘토 · ${dateLabel(b.date)} ${b.hour}시 · ${b.org} ${b.name}`,
    wrap(
      b,
      `<h2 style="margin:0 0 12px">새 멘토링 신청이 들어왔습니다</h2>
      <p><b>멘토</b> ${esc(m.name)}<br/><b>일정</b> ${when(b)}<br/><b>신청자</b> ${esc(b.name)} · ${esc(b.org)}<br/><b>연락처</b> ${esc(b.phone)} · ${esc(b.email)}</p>
      ${noteBox(b.message || "(신청 내용 없음)")}${link(adminUrl, "관리 화면에서 확정하기")}`
    )
  );
}

/** 신청 접수 → 멘티에게 */
export function mailReceived(b: Booking, statusUrl: string) {
  const m = mentorOf(b);
  return send(
    b.email,
    `[온에어플래닛] ${m.name} 멘토 멘토링 신청이 접수되었습니다 · ${dateLabel(b.date)}`,
    wrap(
      b,
      `<h2 style="margin:0 0 12px">${esc(b.name)}님, 신청이 접수되었습니다</h2>
      <p><b>멘토</b> ${esc(m.name)}<br/><b>신청 일정</b> ${when(b)}</p>
      <p>멘토가 확인한 뒤 확정되면 메일로 알려 드립니다. 진행 상태는 아래 링크에서도 확인할 수 있습니다.</p>
      ${link(statusUrl, "신청 상태 확인하기")}`
    )
  );
}

/** 대면 장소 · 비대면 접속 링크 안내 */
const detailsBox = (b: Booking) => {
  const rows = [
    b.meeting_place && `<b>장소</b> ${esc(b.meeting_place)}`,
    b.meeting_link && `<b>접속 링크</b> <a href="${esc(b.meeting_link)}" style="color:#215a98;font-weight:700">${esc(b.meeting_link)}</a>`,
  ].filter(Boolean);
  return rows.length ? `<p style="border:1px solid #c9d9fb;border-radius:10px;padding:12px">${rows.join("<br/>")}</p>` : "";
};

/** 확정 또는 거절 → 멘티에게 (updated: 확정 뒤 장소·링크가 바뀐 경우) */
export function mailDecision(b: Booking, statusUrl: string, updated = false) {
  const m = mentorOf(b);
  const ok = b.status === "confirmed";
  const head = ok
    ? `<h2 style="margin:0 0 12px">${updated ? "멘토링 진행 정보가 바뀌었습니다" : "예약이 확정되었습니다"}</h2><p><b>멘토</b> ${esc(m.name)}<br/><b>일정</b> ${when(b)}</p>${detailsBox(b)}`
    : `<h2 style="margin:0 0 12px">신청하신 시간에는 진행이 어렵습니다</h2><p>신청 일정: ${when(b)}<br/>다른 가능한 시간으로 다시 신청해 주세요.</p>`;
  return send(
    b.email,
    ok
      ? `[온에어플래닛] ${m.name} 멘토 멘토링 ${updated ? "진행 정보 변경" : "예약이 확정되었습니다"} · ${dateLabel(b.date)}` : `[온에어플래닛] 멘토링 일정 조정이 필요합니다`,
    wrap(b, `${head}${noteBox(b.mentor_note)}${link(statusUrl, "신청 상태 확인하기")}`)
  );
}

const optionList = (p: Proposal) =>
  `<ol style="margin:8px 0;padding-left:20px">${p.options.map((o) => `<li>${dateLabel(o.date)} ${slotLabel(o.hour)}</li>`).join("")}</ol>`;

/** 역제안 → 해당 멘토에게 */
export function mailNewProposal(p: Proposal, adminUrl: string) {
  const m = mentorOf(p);
  return send(
    m.email,
    `[멘토링 역제안] ${m.name} 멘토 · ${p.org} ${p.name} · 후보 ${p.options.length}개`,
    wrap(
      p,
      `<h2 style="margin:0 0 12px">멘티가 다른 시간을 제안했습니다</h2>
      <p><b>신청자</b> ${esc(p.name)} · ${esc(p.org)}<br/><b>연락처</b> ${esc(p.phone)} · ${esc(p.email)}<br/><b>방식</b> ${meetingModeLabel(p.meeting_mode)}</p>
      ${optionList(p)}${noteBox(p.message)}${link(adminUrl, "관리 화면에서 시간 고르기")}`
    )
  );
}

/** 역제안 접수 → 멘티에게 */
export function mailProposalReceived(p: Proposal, statusUrl: string) {
  const m = mentorOf(p);
  return send(
    p.email,
    `[온에어플래닛] ${m.name} 멘토에게 시간 제안이 전달되었습니다`,
    wrap(
      p,
      `<h2 style="margin:0 0 12px">${esc(p.name)}님, 제안하신 시간이 전달되었습니다</h2>
      ${optionList(p)}<p>멘토가 이 중 한 시간을 고르면 예약이 확정되고 메일로 알려 드립니다.</p>${link(statusUrl, "제안 상태 확인하기")}`
    )
  );
}

/** 역제안 거절 → 멘티에게 */
export function mailProposalDeclined(p: Proposal, statusUrl: string) {
  const m = mentorOf(p);
  return send(
    p.email,
    `[온에어플래닛] ${m.name} 멘토 일정 조정이 필요합니다`,
    wrap(
      p,
      `<h2 style="margin:0 0 12px">제안하신 시간에는 진행이 어렵습니다</h2>${optionList(p)}${noteBox(p.mentor_note)}
      <p>멘토링 일정에서 열린 시간을 고르거나 다른 시간을 다시 제안해 주세요.</p>${link(statusUrl, "제안 상태 확인하기")}`
    )
  );
}
