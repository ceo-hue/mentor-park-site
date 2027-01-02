import { defaultMentor, findMentor } from "@/content/mentors";

/**
 * 메일 디자인 시스템 (v1)
 * - 값은 모두 아래 토큰에서만 가져온다. 메일 파일에 색·크기를 직접 쓰지 않는다.
 * - 글자 크기는 다섯 단계뿐: 제목 24 · 소제목 17 · 본문 15 · 보조 13 · 캡션 12
 * - 틀: 그라데이션 머리 띠(영문 단어) + 흰 본문 + 같은 그라데이션 꼬리 띠
 * - 메일 종류: 안내형(멘토 카드 있음) · 소식형 · 네트워크형 · 내부 알림형(작은 머리)
 */

export const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
export const mentorOf = (b: { mentor: string }) => findMentor(b.mentor) ?? defaultMentor;
/** 사이트 주소 (메일 속 이미지·링크용) */
export const site = () => (process.env.SITE_URL || "https://onairplanet.com").replace(/\/$/, "");

/* ───────── 토큰 ───────── */

export const C = {
  ink: "#0a0f1c", // 제목·값
  text: "#33405a", // 본문
  muted: "#56607a", // 라벨·보조
  faint: "#8a93a8", // 캡션·안내
  brand: "#215a98", // 링크·섹션 라벨
  line: "#e3e9f6", // 구분선·카드 테두리
  surface: "#f8faff", // 정보 카드
  tint: "#f3f6ff", // 메모·강조 상자
  tintLine: "#dfe6f5",
  page: "#eef3ff", // 메일 바깥 배경
  white: "#ffffff",
} as const;

const FONT = "'Pretendard Variable',Pretendard,'Apple SD Gothic Neo','Malgun Gothic','맑은 고딕',sans-serif";
/**
 * 머리 띠 영문 단어: 사이트와 같은 Anton(좁고 굵은 글꼴).
 * 애플 메일·iOS는 Anton을 불러오고, 지메일처럼 웹 글꼴을 막는 앱은 Impact(윈도·맥) → 안드로이드 좁은 글꼴로 대신 그린다.
 */
export const DISPLAY = "Anton,Impact,Haettenschweiler,'Arial Narrow Bold','sans-serif-condensed',sans-serif";
/** 흰 글자에 파인 듯한 명암: 아래로 옅은 남색 그림자, 둘레에 흰 번짐 */
const ENGRAVE = "text-shadow:0 1px 0 rgba(33,60,120,.10),0 3px 8px rgba(33,60,120,.22),0 0 22px rgba(255,255,255,.6)";
const MONO = "Menlo,Consolas,'Courier New',monospace";

/**
 * 글자 단계 (한글 글꼴은 굵기 두 가지: 400 보통 · 700 굵게). 이 밖의 크기·굵기는 쓰지 않는다.
 * 강조는 굵기·색을 더하지 않고 알약(chip)으로 한다. 영문 글꼴(DISPLAY)은 68 머리 띠 · 22 섹션 제목 · 28 큰 숫자 · 13 꼬리표 네 가지.
 */
export const TYPE = {
  title: "font-size:24px;line-height:1.35;font-weight:700;letter-spacing:-.02em", // 메일 제목
  heading: "font-size:17px;line-height:1.45;font-weight:700", // 인사말 · 카드 제목 · 항목 제목
  strong: "font-size:15px;line-height:1.5;font-weight:700", // 버튼 · 목록 항목 이름
  body: "font-size:15px;line-height:1.7;font-weight:400", // 본문 · 카드 값 · 메모
  small: "font-size:13px;line-height:1.6;font-weight:400", // 설명 · 안내 · 보조 글
  caption: "font-size:12px;line-height:1.5;font-weight:400", // 날짜 · 법적 안내 같은 작은 글
} as const;
/** 영문 글꼴 크기 */
export const DSIZE = { word: 68, section: 22, number: 28, tag: 13 } as const;

/** 간격: 4의 배수만 */
export const SPACE = { xs: 4, s: 8, m: 12, l: 16, xl: 24, xxl: 32 } as const;
const PAD = 28; // 머리·본문·꼬리 좌우 여백 (세 칸이 같은 선에 맞는다)
const RADIUS = 12; // 카드·버튼
/** 상자 안쪽 좌우 여백: 모든 상자는 테두리 1px + 이 여백이라 글 시작선이 같다 */
const BOX = 20;
/** 표 한 줄 높이: 라벨(13px)과 값(15px)이 같은 줄 높이를 써야 기준선이 맞는다 */
const ROW_LINE = "line-height:25px";
const FRAME_RADIUS = 20; // 메일 틀

/** 대표 그라데이션: 사이트 홀로 띠와 같은 파스텔 4색. 지원하지 않는 메일 앱은 연한 단색 */
const HOLO = "background-color:#e3e6ff;background-image:radial-gradient(circle,rgba(33,90,152,.13) 1px,transparent 1.5px),linear-gradient(115deg,#c6d6ff 0%,#f3d3ff 34%,#d2fff1 67%,#fff3c4 100%);background-size:14px 14px,auto";
/** 버튼: 예약 달력의 '신청 가능' 칸과 같은 파랑 그라데이션 */
export const GRADIENT = "background-color:#3a74e0;background-image:linear-gradient(135deg,#3a74e0 0%,#5a63e6 100%)";

/* ───────── 메일 종류 ───────── */

export type MailType = "guide" | "news" | "network" | "internal" | "account";
/** 머리 띠 위 작은 줄: ONAIR PLANET · 분류 */
const TYPE_LABEL: Record<MailType, string> = { guide: "MENTORING", news: "NEWSLETTER", network: "PMF NETWORK", internal: "FOR MENTORS", account: "MY MENTORING" };
const REASON: Record<MailType, string> = {
  guide: "온에어플래닛 멘토링 신청·진행 안내를 위해 보내 드리는 메일입니다.",
  news: "온에어플래닛과 함께하신 분들께 보내 드리는 소식입니다.",
  network: "PMF 인터뷰 네트워크에 참여하신 분께 보내 드리는 메일입니다.",
  internal: "온에어플래닛 멘토 관리 화면에서 보내는 알림입니다.",
  account: "온에어플래닛 기업 화면에 들어가는 링크를 요청하셔서 보내 드리는 메일입니다.",
};

/** 제목 머리말을 [온에어플래닛] 으로 맞춘다 (광고는 맨 앞에 (광고)) */
export function brandSubject(subject: string, promo = false) {
  const s = subject.trim().replace(/\s+/g, " ").replace(/^\(광고\)\s*/, "");
  const branded = /^\[온에어플래닛[\]\s·]/.test(s) ? s : `[온에어플래닛] ${s}`;
  return `${promo ? "(광고) " : ""}${branded}`;
}

export type Head = {
  /** 메일 종류 (기본: 안내형) */
  type?: MailType;
  /** 머리 띠 영문 단어 (기본: MENTORING) */
  word?: string;
  title?: string;
  sub?: string;
  /** 받은편지함 목록에 제목 옆으로 보이는 한 줄. 없으면 부제목·제목 */
  preheader?: string;
  /** 광고성 메일의 수신거부 주소 (있으면 꼬리에 넣는다) */
  unsubscribe?: string;
};

/* ───────── 틀 ───────── */

const mentorCard = (b: { mentor: string }) => {
  const m = mentorOf(b);
  const phone = m.phone ? `<a href="tel:${esc(m.phone.replace(/[^\d+]/g, ""))}" style="color:${C.brand};text-decoration:none">${esc(m.phone)}</a> · ` : "";
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:${SPACE.l}px;border-radius:${RADIUS}px;background:${C.tint};border:1px solid ${C.tintLine}">
      <tr>
        <td width="72" style="padding:${SPACE.l}px 0 ${SPACE.l}px ${BOX}px;vertical-align:middle"><img src="${site()}${m.photo}" width="52" height="68" alt="${esc(m.name)} 멘토" style="display:block;width:52px;height:68px;border-radius:8px;object-fit:cover;border:0" /></td>
        <td style="padding:${SPACE.l}px ${BOX}px ${SPACE.l}px ${SPACE.l}px;vertical-align:middle;${TYPE.small};color:${C.muted}">
          ${tag("MENTOR", 18)}<br/>
          <span style="${TYPE.heading};color:${C.ink}">${esc(m.name)} 멘토</span> <span style="color:${C.text}">· ${esc(m.title)}</span><br/>
          ${phone}<a href="mailto:${esc(m.email)}" style="color:${C.brand};text-decoration:none">${esc(m.email)}</a>
        </td>
      </tr>
    </table>`;
};

const headBand = (type: MailType, word: string) => `<tr><td style="${HOLO};border-radius:${FRAME_RADIUS}px ${FRAME_RADIUS}px 0 0;padding:${SPACE.xxl}px ${PAD}px ${SPACE.xl - 4}px">
    <div style="font-family:${DISPLAY};font-size:${DSIZE.tag}px;line-height:1.2;letter-spacing:.06em;color:${C.brand}">ONAIR PLANET &middot; ${esc(TYPE_LABEL[type])}</div>
    <div class="hw" style="margin-top:2px;font-family:${DISPLAY};font-size:${DSIZE.word}px;line-height:1;font-weight:400;letter-spacing:.01em;color:${C.white};${ENGRAVE}">${esc(word)}</div>
  </td></tr>`;

/** 꼬리 띠 연락처: 약자(H·E) + 주소. 위 소개 줄과 같은 글꼴·크기. 나란히 두고, 폭이 좁으면 둘째 것이 다음 줄로 */
/** 꼬리 띠 소개 둘째·셋째 줄의 같은 줄 높이 (제목 아래 두 줄이 같은 간격으로 붙는다) */
const FOOT_LINE = 20;
const contact = (abbr: string, href: string, text: string) =>
  `<span style="display:inline-block;white-space:nowrap;margin-right:${SPACE.l}px;${TYPE.small};line-height:${FOOT_LINE}px">${tag(abbr, FOOT_LINE)}&nbsp; <a href="${href}" style="color:${C.text};text-decoration:none">${text}</a></span>`;

const footBand = (type: MailType, unsubscribe?: string) => `<tr><td style="${HOLO};border-radius:0 0 ${FRAME_RADIUS}px ${FRAME_RADIUS}px;padding:${SPACE.xl}px ${PAD}px">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
      <td class="ft-col" width="148" style="vertical-align:middle;padding-right:${SPACE.xl}px">
        <a href="${site()}" style="text-decoration:none"><img src="${site()}/mentoring/mail/logo.png" width="148" height="48" alt="온에어플래닛" style="display:block;width:148px;height:48px;border:0" /></a>
      </td>
      <td class="ft-col ft-text" style="vertical-align:middle;word-break:keep-all">
        <p style="margin:0;${TYPE.strong};color:${C.brand}">극·초기 스타트업의 첫단추</p>
        <p style="margin:${SPACE.xs}px 0 0;${TYPE.small};line-height:${FOOT_LINE}px;color:${C.text}">PMF · IR · 바이브 코딩 분야 멘토링 · 프로그램 전문기업</p>
        <p style="margin:0;font-size:0;line-height:0">${contact("H", site(), "onairplanet.com")}${contact("E", "mailto:ceo@onairplanet.com", "ceo@onairplanet.com")}</p>
      </td>
    </tr></table>
    <p style="margin:${SPACE.l}px 0 0;padding-top:${SPACE.m}px;border-top:1px solid rgba(10,15,28,.12);${TYPE.caption};color:${C.muted}">
      ${esc(REASON[type])}${unsubscribe ? ` 더 이상 받지 않으시려면 <a href="${esc(unsubscribe)}" style="color:${C.ink}">수신거부</a>를 눌러 주세요.` : ""}<br/>
      <span style="white-space:nowrap">&copy; ${new Date().getFullYear()} 온에어플래닛</span>
    </p>
  </td></tr>`;

/** 받은편지함 미리보기 한 줄 (본문에는 보이지 않는다) */
const preheaderBlock = (s: string) =>
  s ? `<div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;font-size:1px;line-height:1px;color:${C.page}">${esc(s)}${"&#8199;&#847;".repeat(40)}</div>` : "";

/** 본문 제목: 위에 파란 작은 줄(멘토링·맥락), 큰 제목, 짧은 그라데이션 막대 */
const titleBlock = (title?: string, sub?: string) =>
  title
    ? `${sub ? `<p style="margin:0 0 ${SPACE.s}px">${chip(sub)}</p>` : ""}
    <h1 style="margin:0;${TYPE.title};color:${C.ink}">${esc(title)}</h1>
    <div style="width:36px;height:4px;margin-top:${SPACE.m}px;border-radius:2px;${GRADIENT};font-size:0;line-height:0">&nbsp;</div>`
    : "";

/** 모든 메일의 틀: 그라데이션 머리 띠 + 흰 본문 + 그라데이션 꼬리 띠 */
export const wrap = (b: { mentor: string }, body: string, head: Head = {}) => {
  const type = head.type ?? "guide";
  // 안내형은 바로 아래 멘토 카드가 멘토를 보여 주므로, 제목 위 줄에서 'OOO 멘토' 조각은 뺀다
  const mentorBit = `${mentorOf(b).name} 멘토`;
  const sub = (head.sub ?? "")
    .split(/\s+·\s+/)
    .filter((x) => x && !(type === "guide" && x === mentorBit))
    .join(" · ");
  const word = head.word ?? { guide: "MENTORING", news: "NEWS", network: "PMF", internal: "NOTICE", account: "LOGIN" }[type];
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/>
<meta name="color-scheme" content="light only"/><meta name="supported-color-schemes" content="light"/>
<link href="https://fonts.googleapis.com/css2?family=Anton&amp;display=swap" rel="stylesheet"/>
<link href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css" rel="stylesheet"/>
<style>:root{color-scheme:light only;supported-color-schemes:light}@media (max-width:480px){.hw{font-size:46px!important}.stack{display:block!important;width:100%!important;padding:0 0 12px!important}.qr-img{display:block!important;width:auto!important;padding:20px 20px 0!important}.qr-text{display:block!important;width:auto!important}.ft-col{display:block!important;width:auto!important;padding-right:0!important}.ft-text{padding-top:12px!important}}</style></head>
<body style="margin:0;padding:0;background:${C.page}">
${preheaderBlock(head.preheader ?? (sub || head.title) ?? "")}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.page};font-family:${FONT};color:${C.ink}">
<tr><td align="center" style="padding:${SPACE.xl}px ${SPACE.m}px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;border-radius:${FRAME_RADIUS}px;box-shadow:0 18px 40px -28px rgba(33,90,152,.45)">
  ${headBand(type, word)}
  <tr><td style="background:${C.white};padding:${PAD}px;${TYPE.body};color:${C.text};word-break:keep-all">
    ${titleBlock(head.title, sub)}
    ${type === "guide" ? mentorCard(b) : ""}
    ${head.title || type === "guide" ? `<div style="height:1px;background:${C.line};margin:${SPACE.xl}px 0;font-size:0;line-height:0">&nbsp;</div>` : ""}
    ${body}
  </td></tr>
  ${footBand(type, head.unsubscribe)}
</table>
</td></tr></table></body></html>`;
};

/* ───────── 부품 ───────── */

/** 인사말 (본문 첫 줄) */
export const greeting = (s: string) => `<p style="margin:0;${TYPE.heading};color:${C.ink}">${esc(s)}</p>`;
/** 본문 문단 한 개. html 은 이미 이스케이프된 것 */
export const para = (html: string, first = false) => `<p style="margin:${first ? 0 : SPACE.m}px 0 0;${TYPE.body};color:${C.text}">${html}</p>`;
/** 안내 상자 (버튼 밑 참고 사항 등): 옅은 바탕 + 영문 NOTE */
/** 왼쪽 영문 꼬리표(머리 띠 글꼴, 파랑) + 오른쪽 글. 안내(NOTE)와 메모·메시지 상자가 함께 쓴다 */
const labelBox = (label: string, html: string, o: { margin: number; bg: string; border: string; text: string; lh: number }) =>
  `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:${o.margin}px;border-radius:${RADIUS}px;background:${o.bg};border:1px solid ${o.border}"><tr>
    <td width="64" style="width:64px;padding:${SPACE.m}px ${SPACE.m}px ${SPACE.m}px ${BOX}px;vertical-align:top;white-space:nowrap;font-family:${DISPLAY};font-size:${DSIZE.tag}px;line-height:${o.lh}px;letter-spacing:.06em;color:${C.brand}">${esc(label)}</td>
    <td style="padding:${SPACE.m}px ${BOX}px ${SPACE.m}px 0;vertical-align:top;${o.text}">${html}</td>
  </tr></table>`;
/** 짧은 안내 상자 */
export const hint = (html: string) =>
  labelBox("NOTE", html, { margin: SPACE.l, bg: C.surface, border: C.line, text: `${TYPE.small};line-height:21px;color:${C.text}`, lh: 21 });
/** 글 속 링크 */
export const link = (href: string, text: string) => `<a href="${esc(href)}" style="color:${C.brand};text-decoration:none;word-break:break-all">${esc(text)}</a>`;

/** 그라데이션 버튼 */
export const button = (href: string, text: string) =>
  `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:${SPACE.xl}px 0 ${SPACE.xs}px"><tr><td style="${GRADIENT};border-radius:${RADIUS}px;box-shadow:0 10px 22px -12px rgba(58,116,224,.9)">
    <a href="${esc(href)}" style="display:inline-block;padding:14px 28px;${TYPE.strong};color:${C.white};text-decoration:none">${esc(text)} &rarr;</a>
  </td></tr></table>`;
/** 보조 버튼: 흰 바탕 + 옅은 테두리 + 파랑 글자 (회신하기 등). 테두리 1px만큼 여백을 줄여 그라데이션 버튼과 높이가 같다 */
const GHOST = `display:inline-block;padding:13px 27px;background:${C.white};border:1px solid ${C.tintLine};border-radius:${RADIUS}px;${TYPE.strong};color:${C.brand};text-decoration:none`;
export const ghostButton = (href: string, text: string) =>
  `<p style="margin:${SPACE.l}px 0 0"><a href="${esc(href)}" style="${GHOST}">${esc(text)} &rarr;</a></p>`;
/** 주 버튼 + 보조 버튼을 한 줄에 (좁은 화면에서는 아래로 내려간다) */
export const buttonPair = (main: [href: string, text: string], sub: [href: string, text: string]) =>
  `<div style="margin:${SPACE.xl}px 0 ${SPACE.xs}px;font-size:0;line-height:0">
    <a href="${esc(main[0])}" style="display:inline-block;margin:0 ${SPACE.s}px ${SPACE.s}px 0;padding:14px 28px;${GRADIENT};border-radius:${RADIUS}px;box-shadow:0 10px 22px -12px rgba(58,116,224,.9);${TYPE.strong};color:${C.white};text-decoration:none">${esc(main[1])} &rarr;</a><a href="${esc(sub[0])}" style="${GHOST};margin:0 0 ${SPACE.s}px">${esc(sub[1])} &rarr;</a>
  </div>`;
/** 참가자가 로그인하면 MY의 내 멘토링(회차별 일정과 멘토링 일지)으로 간다. url은 같은 메일의 다른 단추 주소, 미리보기면 "#" */
export const myMentoringUrl = (url: string) => URL.canParse(url) ? `${new URL(url).origin}/mentoring/login?next=${encodeURIComponent("/?tab=mentoring")}` : "#";
/** 예약 메일의 단추: 신청 상태 + 내 멘토링 */
export const statusButtons = (url: string) => buttonPair([url, "신청 상태 확인하기"], [myMentoringUrl(url), "내 멘토링 보기"]);
/** 카드 안에 들어가는 작은 버튼 */
export const smallButton = (href: string, text: string) =>
  `<a href="${esc(href)}" style="display:inline-block;${GRADIENT};color:${C.white};text-decoration:none;border-radius:${RADIUS}px;padding:8px 16px;${TYPE.strong}">${esc(text)} &rarr;</a>`;

/** 영문 작은 줄 (머리 띠와 같은 글꼴): 섹션·QR·단계 표시 */
export const kicker = (s: string, color: string = C.brand) =>
  `<div style="font-family:${DISPLAY};font-size:${DSIZE.tag}px;line-height:1.2;letter-spacing:.06em;color:${color}">${esc(s)}</div>`;

/** 섹션 제목 위 영문 작은 줄 (머리 띠와 같은 글꼴). 없는 제목은 한글만 */
const SECTION_EN: Record<string, string> = {
  일정: "SCHEDULE", 신청자: "APPLICANT", "진행 회차": "SESSIONS", 신청하기: "APPLY", "신청 방법": "HOW IT WORKS",
  "제안한 시간": "PROPOSED TIMES", "참석할 그룹": "YOUR GROUP", "신청한 그룹": "YOUR GROUP", "배정된 그룹": "YOUR GROUP",
  "이번 호": "THIS ISSUE", "전문 분야": "EXPERTISE", "주요 경력": "CAREER", "한눈에 보기": "OVERVIEW", "진행 방식": "PLANS",
  "문서에 담긴 내용": "INSIDE", "참가자별 현황": "TEAMS", "멘토링 요청 내용": "INQUIRY", "프로젝트 문의 내용": "INQUIRY",
  "취소된 요청": "CANCELLED", "멘토 가능일": "AVAILABLE DAYS", "요청 자료": "CHECKLIST", "보내는 방법": "HOW TO SEND", "보내는 서류": "DOWNLOAD", "멘토 프로필": "PROFILE", "가입 신청": "SIGN UP",
};
/** 섹션 제목 한 줄: 영문(머리 띠 글꼴, 파랑)이 제목, 옆의 한글은 작은 안내 글. 두 글은 같은 기준선에 선다 */
/**
 * 섹션 제목: 영문만 (한글 설명은 아래 카드가 대신한다). 글 시작선을 아래 카드 안 글자와 맞춘다 (테두리 1px + 상자 여백).
 * 영문이 없는 제목(직접 적은 제목 등)은 한글로 같은 자리에 둔다.
 */
export const sectionLabel = (s: string, en: string | undefined = SECTION_EN[s]) =>
  `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:${SPACE.xxl}px 0 ${SPACE.m}px"><tr><td style="padding:0 0 0 ${BOX + 1}px;line-height:1.2">
    ${
      en
        ? `<span style="font-family:${DISPLAY};font-size:${DSIZE.section}px;line-height:1.2;letter-spacing:.02em;color:${C.brand}">${esc(en)}</span>`
        : `<span style="${TYPE.heading};color:${C.ink}">${esc(s)}</span>`
    }
  </td></tr></table>`;

/** 안내 상자 (멘토가 보내는 안내, 신청 내용 등 사람이 쓴 글). 멘토만 보는 멘토 메모는 메일에 싣지 않는다 */
/** 꼬리표 영문: 메모·메시지 상자 */
const NOTE_EN: Record<string, string> = {
  "멘토 안내": "GUIDE", "신청 내용": "MESSAGE", "제안 내용": "MESSAGE", "문의 내용": "MESSAGE", "요청 메시지": "MESSAGE",
  "회신 요청": "REPLY", "남긴 말": "REPLY", "취소 사유": "REASON", "변경 사유": "REASON",
};
/** 멘토 안내·신청 내용 같은 사람이 쓴 글: NOTE 상자와 같은 모양, 글은 본문 크기 */
export const noteBox = (s: string, label = "멘토 안내") =>
  s
    ? labelBox(NOTE_EN[label] ?? "MEMO", `<span style="white-space:pre-wrap">${esc(s)}</span>`, {
        margin: SPACE.m, bg: C.tint, border: C.tintLine, text: `${TYPE.body};line-height:24px;color:${C.ink}`, lh: 24,
      })
    : "";

/** 테두리 있는 정보 카드. top 이 있으면 표 위에 한 줄 (칩·이름 등) */
export const card = (inner: string, opts: { top?: string; topTag?: string; gap?: number; tone?: "surface" | "white" | "tint" } = {}) => {
  const bg = { surface: C.surface, white: C.white, tint: C.tint }[opts.tone ?? "surface"];
  // 카드 머리: 영문 꼬리표가 있으면 아래 줄들과 같은 칸에 맞춘다 (꼬리표 칸 | 이름)
  const top = opts.top
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 ${SPACE.s}px;border-bottom:1px solid ${C.line}"><tr>${
        opts.topTag ? `<td style="width:${TAG_W}px;padding:2px ${SPACE.m}px ${SPACE.m}px 0;white-space:nowrap;vertical-align:top">${tag(opts.topTag)}</td>` : ""
      }<td style="padding:2px 0 ${SPACE.m}px;${TYPE.heading};line-height:25px;color:${C.ink};vertical-align:top">${opts.top}</td></tr></table>`
    : "";
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:${opts.gap ?? 0}px;border:1px solid ${C.line};border-radius:${RADIUS}px;background:${bg}"><tr><td style="padding:${SPACE.m}px ${BOX}px">
    ${top}${inner}
  </td></tr></table>`;
};

/** 영문 꼬리표 (머리 띠 글꼴, 파랑). NOTE 상자·카드 줄 이름·카드 머리에 같이 쓴다 */
export const tag = (s: string, lh = 25) =>
  `<span style="font-family:${DISPLAY};font-size:${DSIZE.tag}px;line-height:${lh}px;font-weight:400;letter-spacing:.06em;color:${C.brand}">${esc(s)}</span>`;

/** 카드 줄 이름 → 영문 꼬리표. 없는 이름(직접 쓴 항목·기간)은 한글 그대로 */
const ROW_EN: Record<string, string> = {
  일시: "DATE", 일정: "DATE", 회차: "SESSION", 방식: "FORMAT", 장소: "PLACE", 접속: "LINK",
  이름: "NAME", 소속: "COMPANY", 휴대폰: "PHONE", 이메일: "EMAIL",
  아이템: "ITEM", "타깃 고객": "TARGET", "담당 멘토": "MENTOR", 안내: "INFO",
  "현재 단계": "STAGE", "관심 분야": "TOPICS", "참고 링크": "LINK",
};
/** NOTE 상자 글이 시작하는 자리와 같게: 테두리 1 + 안쪽 20 + 꼬리표 64 + 간격 12 */
const TAG_W = 64;

/** 라벨·값 줄들. 값은 이미 이스케이프된 html. 빈 값은 건너뛴다. 이름이 모두 영문 꼬리표가 있으면 꼬리표로 그린다 */
export const rows = (items: [string, string][], labelWidth = 84) => {
  const shown = items.filter(([, v]) => v);
  const en = shown.every(([k]) => ROW_EN[k]);
  const w = en ? TAG_W : labelWidth;
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${shown
    .map(
      ([k, v]) =>
        `<tr><td style="padding:6px ${SPACE.m}px 6px 0;width:${w}px;white-space:nowrap;${en ? "" : `${TYPE.small};${ROW_LINE};color:${C.muted};`}vertical-align:top">${en ? tag(ROW_EN[k]) : esc(k)}</td><td style="padding:6px 0;${TYPE.body};${ROW_LINE};color:${C.ink};vertical-align:top">${v}</td></tr>`
    )
    .join("")}</table>`;
};

/** 라벨·값 카드 */
export const infoCard = (items: [string, string][], opts: { top?: string; topTag?: string; gap?: number } = {}) => card(rows(items), opts);

/** 한 줄짜리 목록 카드들 (1안·2안, 전문 분야 등) */
export const listCards = (items: string[]) =>
  `<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${items
    .map((html) => `<tr><td style="padding:0 0 ${SPACE.s}px">${card(`<p style="margin:0;${TYPE.body};color:${C.ink}">${html}</p>`)}</td></tr>`)
    .join("")}</table>`;

export const chip = (text: string, tone: "ink" | "remote" | "in_person" | "soft" | "done" | "wait" | "none" = "soft") => {
  const t = {
    done: "background:#e3f5ea;color:#1d6a45;border:1px solid #a9dcbc",
    wait: "background:#fff4dc;color:#865510;border:1px solid #f0d39a",
    none: `background:${C.white};color:${C.faint};border:1px dashed ${C.line}`,
    ink: `background:${C.ink};color:${C.white}`,
    remote: "background:#f0e8ff;color:#59368f;border:1px solid #c9b8ec",
    in_person: "background:#e5efff;color:#204b83;border:1px solid #a5c6f2",
    soft: `background:${C.tint};color:${C.ink};border:1px solid ${C.tintLine}`,
  }[tone];
  return `<span style="display:inline-block;border-radius:999px;padding:2px 10px;${TYPE.caption};font-weight:700;${t}">${esc(text)}</span>`;
};
/** 칩 여러 개를 줄바꿈되게 늘어놓는다 */
export const chips = (html: string[]) => `<p style="margin:0;font-size:15px;line-height:27px">${html.join(" ")}</p>`;

/** 진행 막대 (0~100). 바탕 옅은 선 + 파랑 그라데이션 */
export const bar = (pct: number) => {
  const p = Math.max(0, Math.min(100, Math.round(pct)));
  const fill = p ? `<td width="${p}%" style="height:6px;${GRADIENT};font-size:0;line-height:0">&nbsp;</td>` : "";
  const rest = p < 100 ? `<td style="height:6px;background:${C.line};font-size:0;line-height:0">&nbsp;</td>` : "";
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:${SPACE.s}px;border-radius:3px;overflow:hidden"><tr>${fill}${rest}</tr></table>`;
};

/** 수치 타일 한 줄 (진행 현황 등): 영문 꼬리표 · 큰 숫자(머리 띠 글꼴) · 진행 막대 · 한글 설명 */
export const stats = (items: { tag: string; label: string; value: string; unit?: string; sub: string; pct?: number }[]) =>
  `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="table-layout:fixed"><tr>${items
    .map(
      (s, i) => `<td style="padding:0 ${i === items.length - 1 ? 0 : SPACE.s}px 0 0;vertical-align:top"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-radius:${RADIUS}px;background:${C.tint};border:1px solid ${C.tintLine}"><tr><td style="padding:${SPACE.l}px ${BOX}px ${SPACE.m}px">
        ${tag(s.tag, 18)}
        <p style="margin:${SPACE.xs}px 0 0;white-space:nowrap"><span style="font-family:${DISPLAY};font-size:${DSIZE.number}px;line-height:1;color:${C.ink}">${esc(s.value)}</span>${s.unit ? `<span style="${TYPE.small};color:${C.muted}">&nbsp;${esc(s.unit)}</span>` : ""}</p>
        ${s.pct === undefined ? `<div style="height:6px;margin-top:${SPACE.s}px;font-size:0;line-height:0">&nbsp;</div>` : bar(s.pct)}
        <p style="margin:${SPACE.s}px 0 0;${TYPE.small};color:${C.text}">${esc(s.label)}</p>
        <p style="margin:0;${TYPE.caption};color:${C.muted}">${esc(s.sub)}</p>
      </td></tr></table></td>`
    )
    .join("")}</tr></table>`;

export const qrBlock = (src: string, t: { title: string; href?: string; desc?: string; note?: string }) =>
  `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:${SPACE.l}px;border-radius:${RADIUS}px;background:${C.tint};border:1px solid ${C.tintLine}"><tr>
    <td class="qr-img" width="132" style="padding:${BOX}px 0 ${BOX}px ${BOX}px;vertical-align:middle">${src ? `<img src="${src}" width="112" height="112" alt="QR" style="display:block;width:112px;height:112px;border-radius:8px;background:${C.white};border:6px solid ${C.white}" />` : ""}</td>
    <td class="qr-text" style="padding:${BOX}px;vertical-align:middle">
      ${kicker("SCAN QR")}
      <p style="margin:2px 0 0;${TYPE.heading};color:${C.ink}">${t.href ? `<a href="${esc(t.href)}" style="color:${C.ink};text-decoration:none">${esc(t.title)} &rarr;</a>` : esc(t.title)}</p>
      ${t.desc ? `<p style="margin:${SPACE.xs}px 0 0;${TYPE.small};color:${C.text}">${esc(t.desc)}</p>` : ""}
      ${t.note ? `<p style="margin:${SPACE.s}px 0 0;${TYPE.caption};color:${C.muted};word-break:break-all">${t.note}</p>` : ""}
    </td>
  </tr></table>`;

/** 순서 안내: 번호(머리 띠 글꼴) + 제목 + 설명을 한 줄씩 */
export const steps = (items: { title: string; desc: string }[]) =>
  card(
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${items
      .map(
        (it, i) => `<tr>
        <td width="52" style="padding:${SPACE.m}px 0;vertical-align:top;${i ? `border-top:1px solid ${C.line};` : ""}"><div style="font-family:${DISPLAY};font-size:${DSIZE.number}px;line-height:25px;color:${C.brand}">${String(i + 1).padStart(2, "0")}</div></td>
        <td style="padding:${SPACE.m}px 0;vertical-align:top;${i ? `border-top:1px solid ${C.line};` : ""}">
          <p style="margin:0;${TYPE.strong};line-height:25px;color:${C.ink}">${esc(it.title)}</p>
          <p style="margin:2px 0 0;${TYPE.small};color:${C.muted}">${esc(it.desc)}</p>
        </td></tr>`
      )
      .join("")}</table>`,
    { tone: "white" }
  );

/** 머리 띠 글꼴로 쓴 큰 숫자·영문 (회차 번호 등) */
export const display = (text: string, size: number, color: string = C.brand) =>
  `<div style="font-family:${DISPLAY};font-size:${size}px;line-height:1;color:${color}">${esc(text)}</div>`;

export const mono = (s: string) => `<span style="font-family:${MONO}">${s}</span>`;
