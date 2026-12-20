import type { Firm } from "./finder";

type Stage = { label: string; source: string; url?: string };
export type Opportunity = {
  title: string;
  summary: string;
  url: string;
  status: "프로그램 소개" | "운영 사례" | "접수 중" | "접수 예정" | "일정 확인" | "마감" | "수시 공고";
  period?: string;
  target?: string;
};
export type ProgramIndex = Record<string, Opportunity[]>;

// 공공 자료를 다시 생성하면 숫자 ID가 바뀔 수 있어, 별도 확인한 정보는 기관명에 연결한다.
const stages: Record<string, Stage> = {
  "블루포인트파트너스": {label:"시드 · 프리 A · 시리즈 A", source:"투자 FAQ", url:"https://bluepoint.ac/contact/faq"},
  "디지털헬스케어파트너스": {label:"시드 ~ 시리즈 A", source:"펀드 안내", url:"https://dhpartners.io/blog/news-new-fund.html"},
  "500글로벌매니지먼트코리아": {label:"시드", source:"시드 프로그램", url:"https://korea.500.co/korea-accelerators-seed-program-kr"},
  "프라이머": {label:"시드", source:"투자사 소개", url:"https://apply.primer.kr/main"},
  "매쉬업벤처스": {label:"창업 초기", source:"투자 검토 안내", url:"https://apply.mashupventures.co/"},
  "국민대학교기술지주": {label:"창업 초기", source:"투자사 소개", url:"https://kmuholdings.com/business/investexit"},
  "더인벤션랩": {label:"초기 · 후속 투자", source:"투자사 소개", url:"https://theilab.kr/"},
};

export function stageOf(f: Firm): Stage {
  if (stages[f.name]) return stages[f.name];
  if (f.vc?.early) return { label:"창업 초기", source:"운용 펀드 기준" };
  if (f.vc?.recent.some(fund=>/스케일업|scale[ -]?up/i.test(fund.name))) return { label:"스케일업", source:"최근 펀드명 기준" };
  // AC·TIPS 등록만으로 개별 회사의 투자 라운드를 단정하지 않는다.
  return { label:"단계 미확인", source:"" };
}

export function sectorsOf(f: Firm) {
  const sectors = f.fields?.filter(v=>v!=="전분야") ?? [];
  if (sectors.length) return sectors;
  if (f.fields?.includes("전분야")) return ["전 분야"];
  return f.focus?.split(/[,，]| \/ /).map(v=>v.trim()).filter(Boolean) ?? [];
}

const intro = (title: string, summary: string, url: string, status: Opportunity["status"]="프로그램 소개"): Opportunity =>
  ({ title, summary, url, status });
const sopoong = "https://sopoong.net/program/?lang=ko-KR";

// 모집 여부와 무관한 공식 소개 및 운영 사례. 접수 기간은 공고 데이터에서만 표시한다.
export const featured: ProgramIndex = {
  "블루포인트파트너스": [
    intro("동창", "초기 창업팀이 함께 제품을 검증하고, 동료 창업가와 사업의 진행 상황을 나누는 배치 프로그램입니다.", "https://bluepoint.ac/program/alumni"),
    intro("오픈이노베이션 프로그램", "산업 현장의 전문가와 함께 협업 기회를 찾습니다.", "https://bluepoint.ac/contact/faq"),
    intro("청년창업사관학교", "블루포인트가 공동 운영하는 청년 창업가 육성 프로그램입니다.", "https://bluepoint.ac/contact/faq"),
  ],
  "소풍벤처스": [
    intro("임팩트클라이밋 액셀러레이팅", "온실가스 감축이나 기후변화 적응에 기여하는 기술을 가진 팀의 사업화를 돕습니다.", sopoong),
    intro("임팩트 클라이밋 네트워크", "기후 기술 분야 창업가와 전문가가 만나 기술과 시장에 대한 경험을 나눕니다.", sopoong),
    intro("임팩트 어스", "농식품 스타트업이 분야별 전문가의 도움을 받아 기술을 사업에 적용하도록 지원합니다.", sopoong),
    intro("타이푼", "창업 초기 팀을 선발해 사업을 구체화하고 성장할 수 있도록 돕습니다.", sopoong),
  ],
  "프라이머": [
    intro("프라이머 배치", "선배 창업가의 멘토링과 경영 교육을 받은 뒤 데모데이에서 사업을 소개합니다.", "https://primer.kr/about"),
  ],
  "스파크랩": [
    intro("스파크랩 배치", "전담 멘토와 성장 과제를 해결하고, 투자자에게 성과를 설명할 발표를 준비합니다.", "https://sparklabs.co.kr/kr/content/program"),
  ],
  "은행권청년창업재단": [
    intro("디캠프 배치", "기업의 성장 단계와 산업에 맞춰 전담 멘토와 함께 실행 계획을 세우고 점검합니다.", "https://dcamp.kr/program/batch"),
  ],
  "500글로벌매니지먼트코리아": [
    intro("500 Korea 시드 프로그램", "해외 시장 진출을 준비하는 초기 팀이 부트캠프에서 성장 전략을 실험합니다.", "https://korea.500.co/korea-accelerators-seed-program-kr"),
  ],
  "더인벤션랩": [
    intro("오픈이노베이션", "대기업·중견기업과 협업할 스타트업을 발굴하고 현장에서 기술의 적용 가능성을 검증합니다.", "https://theilab.kr/"),
  ],
  "디지털헬스케어파트너스": [
    intro("실리콘밸리 부트캠프 2026", "디지털 헬스케어 기업의 미국 시장 진출을 위해 실리콘밸리에서 2주간 집중 교육을 진행한 사례입니다.", "https://dhpartners.io/blog/news-bootcamp-2026-recruit.html", "운영 사례"),
  ],
  "마크앤컴퍼니": [
    intro("삼성웰스토리 W.I.T 7기", "스타트업과 삼성웰스토리가 함께 기술을 현장에 적용해 사업화 가능성을 검증한 프로그램입니다.", "https://markncompany.co.kr/news/?bmode=view&idx=171532700", "운영 사례"),
  ],
  "벤처스퀘어": [
    intro("스타트업 액셀러레이팅", "사업화에 필요한 공간과 멘토링을 제공하고 투자 발표 준비를 돕습니다.", "https://www.venturesquare.net/aboutus/"),
  ],
};

export function opportunities(f: Firm, index: ProgramIndex) {
  const notices = index[f.name] ?? [];
  const active = (p: Opportunity)=>p.status==="접수 중" || p.status==="접수 예정";
  return [...notices.filter(active), ...(featured[f.name]??[]), ...notices.filter(p=>!active(p))];
}
