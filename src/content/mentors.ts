/**
 * 멘토 목록. 멘토를 추가하려면 이 배열에 항목을 하나 더 넣는다.
 * - slug: 주소와 예약 데이터에 쓰이는 고유 이름 (영문 소문자·하이픈, 한 번 정하면 바꾸지 않는다)
 * - email: 새 신청 알림을 받을 멘토별 이메일 주소
 * - profile: 상세 페이지 내용 (없으면 카드 정보만 보인다)
 */
import type { MentorChannel } from "@/lib/mentoring/channel";
import { brand, person, specialties } from "./site";
import { eventMentors } from "./event-mentors";
import { career, education, eduVideos, institutionRecords, mentor as parkInfo, pools, startups, type InstitutionRecords } from "./mentor-profile";

export type Mentor = {
  slug: string;
  name: string;
  hanja?: string;
  en?: string;
  title: string;
  photo: string;
  email: string;
  /** 급할 때 연락할 휴대폰 번호 (메일 속 매칭 멘토 카드에 보인다). 채널 휴대폰은 '보이기'를 켰을 때만 여기에 온다 */
  phone?: string;
  /** 명함처럼 밖에 보이는 이메일. 없으면 email (채널 이메일을 숨기면 운영 메일이 온다) */
  publicEmail?: string;
  /** 멘토 채널 꾸미기와 개인 연락처 (관리 화면 '내 채널'에서 정한다) */
  channel?: MentorChannel;
  /** 처음부터 숨겨 둔 멘토: 사이트 관리에서 공개로 바꾸기 전까지 광장 · 행사 · 멘토 목록에 나오지 않는다 */
  hiddenByDefault?: boolean;
  summary: string;
  tags: string[];
  profile?: {
    info: { label: string; value: string }[];
    career: typeof career;
    education: typeof education;
    pools: typeof pools;
    videos: typeof eduVideos;
    specialties: boolean; // 사이트의 전문 분야 3가지를 보여 줄지
    startups?: typeof startups;
    records?: InstitutionRecords;
    research?: string;
    /** SNS 채널 주소 (프로필 연락처 아래 아이콘으로 보인다. 주소로 채널 종류를 알아낸다) */
    sns?: { url: string }[];
  };
};

export const mentors: Mentor[] = [
  {
    slug: person.slug,
    name: parkInfo.name,
    hanja: parkInfo.hanja,
    en: parkInfo.en,
    title: parkInfo.title,
    photo: parkInfo.photo,
    email: process.env.MENTOR_EMAIL || "ceo@onairplanet.com",
    phone: brand.phone.replace(/\./g, "-"),
    summary: `${person.body} 첫 고객, 첫 투자자 미팅, 첫 MVP까지 함께 준비합니다.`,
    tags: specialties.map((s) => s.title),
    profile: {
      info: parkInfo.info,
      career,
      education,
      pools,
      videos: eduVideos,
      specialties: true,
      startups,
      records: institutionRecords,
      research: person.research,
    },
  },
  // 행사(Re:Start Up 한성 등)에서 함께하는 연사·멘토
  ...eventMentors,
];

export const findMentor = (slug: string | null | undefined) => mentors.find((m) => m.slug === slug) ?? null;
export const defaultMentor = mentors[0];
export const mentorLoginOptions = mentors.map(({ slug, name }) => ({ slug, name }));
