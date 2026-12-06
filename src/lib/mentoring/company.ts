/**
 * 기업 화면(/mentoring/company): 멘토링에 참여한 기업이 직접 적는 기업 정보.
 * 이메일 하나가 기업 하나다 (예약·명단과 같은 기준, teamKey).
 * 이 파일은 화면에서도 쓰므로 서버 전용 모듈을 불러오지 않는다.
 */

export type CompanyProfile = {
  email: string;
  /** 회사 이름 (예비창업이면 비워도 된다) */
  company: string;
  /** 담당자(대표) 이름 */
  person: string;
  title: string;
  phone: string;
  /** 아이템·사업 한 줄 */
  item: string;
  /** 타깃 고객 */
  target: string;
  website: string;
  /** 회사 소개 몇 줄 */
  intro: string;
  updated_at: string;
};

export const COMPANY_LIMITS = { company: 80, person: 40, title: 40, phone: 30, item: 200, target: 200, website: 200, intro: 1000 } as const;

export type CompanyFields = Omit<CompanyProfile, "email" | "updated_at">;

export const emptyCompany = (email: string): CompanyProfile => ({ email, company: "", person: "", title: "", phone: "", item: "", target: "", website: "", intro: "", updated_at: "" });
