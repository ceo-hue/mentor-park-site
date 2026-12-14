/**
 * 고객에게 보내는 메일 (웹진·프로필·제안서·링크·QR·서류·자료 요청).
 * 화면(고객 탭)과 서버(발송)가 같이 쓰는 입력 모양과 기본값. 디자인은 mail.ts의 메일 틀을 그대로 쓴다.
 */
export type CampaignKind = "webzine" | "profile" | "proposal" | "qr" | "docs" | "request";

export type WebzineArticle = { title: string; body: string; link: string };
export type CampaignInput = {
  kind: CampaignKind;
  subject: string;
  /** 인사 다음 첫 문단 (선택) */
  message: string;
  /** 광고성(새 프로그램 홍보 등)이면 제목에 (광고)와 수신거부 안내를 붙인다 */
  promo: boolean;
  webzine: { title: string; intro: string; articles: WebzineArticle[] };
  /** 제안서: 고객 탭에서 만든 제안서(일정 제안 + 멘토 프로필 탭) 하나를 골라 링크로 보낸다 */
  proposal: { offerId: string };
  qr: { url: string; label: string };
  /** 서류: 설정 탭에 올려 둔 서류 중 첨부할 것 (고른 순서대로) */
  docs: { ids: string[] };
  /** 자료 요청: 받을 자료 목록과 회신 기한 (YYYY-MM-DD, 비우면 '준비되는 대로') */
  request: { items: string[]; due: string };
  /** 프로필: 소개할 멘토 (보내는 멘토 자신 또는 추천할 다른 멘토, 고른 순서대로). 비우면 보내는 멘토 */
  profile?: { mentors: string[] };
};

/** 프로필 메일 한 통에 소개할 수 있는 멘토 수 (멘토마다 프로필 PDF가 붙는다) */
export const MAX_PROFILE_MENTORS = 3;
/** 프로필 메일의 기본 제목: 소개하는 멘토 이름으로 */
export const profileSubject = (names: string[]) => `[온에어플래닛] ${names.length ? names.join(" · ") : "멘토"} 멘토를 소개합니다`;

export const CAMPAIGN_KINDS: { kind: CampaignKind; label: string; icon: string; hint: string }[] = [
  { kind: "webzine", label: "웹진", icon: "📰", hint: "소식·인사이트를 기사 형식으로 묶어 보냅니다." },
  { kind: "profile", label: "프로필", icon: "👤", hint: "멘토 소개(사진·전문분야·경력)와 프로필 링크를 보냅니다." },
  { kind: "proposal", label: "제안서", icon: "📄", hint: "제안 내용과 멘토 프로필을 탭으로 묶은 문서를 만들고, 요약과 문서 링크를 보냅니다." },
  { kind: "qr", label: "링크·QR", icon: "▦", hint: "고른 링크를 버튼과 QR 이미지로 보냅니다." },
  { kind: "docs", label: "서류", icon: "📎", hint: "자료 요청에 답하는 메일입니다. 설정 탭에 올려 둔 서류를 첨부하고, 멘토 프로필 링크를 함께 붙입니다." },
  { kind: "request", label: "자료 요청", icon: "📥", hint: "받을 자료 목록과 회신 기한을 정리해 요청합니다. 받는 분은 이 메일에 회신하며 파일을 첨부하면 되고, 기한일이 고객의 다음 연락일로 잡힙니다." },
];

export const CAMPAIGN_LABEL: Record<CampaignKind, string> = { webzine: "웹진", profile: "프로필", proposal: "제안서", qr: "링크·QR", docs: "서류", request: "자료 요청" };

export const MAX_CAMPAIGN_RECIPIENTS = 50;
export const MAX_ARTICLES = 6;
export const MAX_REQUEST_ITEMS = 10;
/** 자료 요청에서 자주 받는 자료 (눌러서 목록에 더한다) */
export const REQUEST_PRESETS = ["사업계획서", "IR 자료(피치덱)", "회사 소개서", "사업자등록증", "제품·서비스 소개 자료", "재무제표", "대표자 이력서", "참가 신청서"];

export const emptyCampaign = (kind: CampaignKind, mentor?: { slug: string; name: string }): CampaignInput => ({
  kind,
  subject:
    kind === "webzine" ? "[온에어플래닛] 웹진 · 극·초기 스타트업 소식"
    : kind === "profile" ? profileSubject([mentor?.name ?? "박용근"])
    : kind === "proposal" ? "[온에어플래닛] 멘토링 진행 방식과 일정을 제안드립니다"
    : kind === "docs" ? "[온에어플래닛] 요청하신 자료를 보내 드립니다"
    : kind === "request" ? "[온에어플래닛] 멘토링 준비를 위해 자료를 요청드립니다"
    : "[온에어플래닛] 안내 링크를 보내 드립니다",
  message:
    kind === "docs" ? "요청하신 자료를 첨부해 보내 드립니다. 검토하시다가 궁금한 점이 있으시면 편하게 회신 주세요."
    : kind === "request" ? "멘토링을 알차게 준비하기 위해 아래 자료를 요청드립니다. 준비되는 대로 이 메일에 회신하며 파일을 첨부해 주세요."
    : "",
  promo: kind === "webzine",
  webzine: { title: "", intro: "", articles: [{ title: "", body: "", link: "" }] },
  proposal: { offerId: "" },
  qr: { url: "https://onairplanet.com", label: "온에어플래닛 홈페이지" },
  docs: { ids: [] },
  request: { items: kind === "request" ? ["사업계획서", "IR 자료(피치덱)"] : [], due: "" },
  profile: { mentors: mentor ? [mentor.slug] : [] },
});

/** 자주 쓰는 링크 (링크·QR) */
export const QUICK_LINKS = [
  { label: "온에어플래닛 홈페이지", path: "/" },
  { label: "멘토 프로필", path: "/mentoring/mentors/park-yonggeun" },
  { label: "프로젝트 문의", path: "/mentoring/inquiry" },
  { label: "멘토링 요청", path: "/mentoring/mentors/park-yonggeun/inquiry" },
];
