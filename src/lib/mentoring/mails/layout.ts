import { defaultMentor, findMentor } from "@/content/mentors";

/** 메일 공통 디자인: 머리 띠·본문 틀·버튼·메모 상자·칩 */

export const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
export const mentorOf = (b: { mentor: string }) => findMentor(b.mentor) ?? defaultMentor;
/** 사이트 주소 (메일 속 이미지·링크용) */
export const site = () => (process.env.SITE_URL || "https://onairplanet.com").replace(/\/$/, "");
const FONT = "Pretendard,'Apple SD Gothic Neo','Malgun Gothic','맑은 고딕',sans-serif";
/** 대표 그라데이션: 사이트의 홀로 띠(PROFILE·SCHEDULE·MENTOR)와 같은 파스텔 4색. 지원하지 않는 메일 앱은 연한 단색 */
const HOLO = "background-color:#e3e6ff;background-image:linear-gradient(115deg,#c6d6ff 0%,#f3d3ff 34%,#d2fff1 67%,#fff3c4 100%)";
/** 버튼: 예약 달력의 '신청 가능' 칸과 같은 파랑 그라데이션 */
export const GRADIENT = "background-color:#3a74e0;background-image:linear-gradient(135deg,#3a74e0 0%,#5a63e6 100%)";

/** 모든 메일의 틀: 그라데이션 머리 + 흰 카드 + 멘토 서명 */
export const wrap = (b: { mentor: string }, body: string, head: { word?: string; title?: string; sub?: string } = {}) => {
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
export const button = (href: string, text: string) =>
  `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:22px 0 6px"><tr><td style="${GRADIENT};border-radius:14px;box-shadow:0 10px 22px -12px rgba(58,116,224,.9)">
    <a href="${esc(href)}" style="display:inline-block;padding:15px 30px;font-size:16px;font-weight:800;color:#ffffff;text-decoration:none">${esc(text)} &rarr;</a>
  </td></tr></table>`;

export const noteBox = (s: string, label = "멘토 메모") =>
  s
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:14px;border-radius:14px;background:#f3f6ff"><tr><td style="padding:14px 16px">
        <p style="margin:0;font-size:12px;letter-spacing:.02em;font-weight:800;color:#215a98">${label}</p>
        <p style="margin:6px 0 0;white-space:pre-wrap;font-size:14px;color:#0a0f1c">${esc(s)}</p></td></tr></table>`
    : "";
export const sectionLabel = (s: string) => `<p style="margin:24px 0 10px;font-size:12px;letter-spacing:.02em;font-weight:800;color:#215a98">${s}</p>`;
export const chip = (text: string, tone: "ink" | "remote" | "in_person" | "soft" = "soft") => {
  const t = {
    ink: "background:#0a0f1c;color:#ffffff",
    remote: "background:#f0e8ff;color:#59368f;border:1px solid #c9b8ec",
    in_person: "background:#e5efff;color:#204b83;border:1px solid #a5c6f2",
    soft: "background:#f3f6ff;color:#0a0f1c;border:1px solid #dfe6f5",
  }[tone];
  return `<span style="display:inline-block;border-radius:999px;padding:2px 10px;font-size:12px;font-weight:800;${t}">${esc(text)}</span>`;
};
