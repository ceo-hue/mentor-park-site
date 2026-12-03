/**
 * 고객에게 보내는 메일 (웹진·프로필·제안서·링크·QR).
 * 화면(고객 탭)과 서버(발송)가 같이 쓰는 입력 모양과 기본값. 디자인은 mail.ts의 메일 틀을 그대로 쓴다.
 */
export type CampaignKind = "webzine" | "profile" | "proposal" | "qr";

export type WebzineArticle = { title: string; body: string; link: string };
export type CampaignInput = {
  kind: CampaignKind;
  subject: string;
  /** 인사 다음 첫 문단 (선택) */
  message: string;
  /** 광고성(새 프로그램 홍보 등)이면 제목에 (광고)와 수신거부 안내를 붙인다 */
  promo: boolean;
  webzine: { title: string; intro: string; articles: WebzineArticle[] };
  proposal: { title: string; target: string; background: string; program: string; schedule: string; outcome: string; cost: string };
  qr: { url: string; label: string };
};

export const CAMPAIGN_KINDS: { kind: CampaignKind; label: string; icon: string; hint: string }[] = [
  { kind: "webzine", label: "웹진", icon: "📰", hint: "소식·인사이트를 기사 형식으로 묶어 보냅니다." },
  { kind: "profile", label: "프로필", icon: "👤", hint: "멘토 소개(사진·전문분야·경력)와 프로필 링크를 보냅니다." },
  { kind: "proposal", label: "제안서", icon: "📄", hint: "기관·기업에 프로그램 제안을 정리해 보냅니다." },
  { kind: "qr", label: "링크·QR", icon: "▦", hint: "고른 링크를 버튼과 QR 이미지로 보냅니다." },
];

export const CAMPAIGN_LABEL: Record<CampaignKind, string> = { webzine: "웹진", profile: "프로필", proposal: "제안서", qr: "링크·QR" };

export const MAX_CAMPAIGN_RECIPIENTS = 50;
export const MAX_ARTICLES = 6;

export const emptyCampaign = (kind: CampaignKind): CampaignInput => ({
  kind,
  subject:
    kind === "webzine" ? "[온에어플래닛 웹진] 극·초기 스타트업 소식"
    : kind === "profile" ? "[온에어플래닛] 박용근 멘토를 소개합니다"
    : kind === "proposal" ? "[온에어플래닛] 프로그램 제안드립니다"
    : "[온에어플래닛] 안내 링크를 보내 드립니다",
  message: "",
  promo: kind === "webzine",
  webzine: { title: "", intro: "", articles: [{ title: "", body: "", link: "" }] },
  proposal: { title: "", target: "", background: "", program: "", schedule: "", outcome: "", cost: "" },
  qr: { url: "https://onairplanet.com", label: "온에어플래닛 홈페이지" },
});

/** 자주 쓰는 링크 (링크·QR) */
export const QUICK_LINKS = [
  { label: "온에어플래닛 홈페이지", path: "/" },
  { label: "멘토 프로필", path: "/mentoring/mentors/park-yonggeun" },
  { label: "프로젝트 문의", path: "/mentoring/inquiry" },
  { label: "멘토링 요청", path: "/mentoring/mentors/park-yonggeun/inquiry" },
];
