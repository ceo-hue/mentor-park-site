/**
 * 멘토 목록. 멘토를 추가하려면 이 배열에 항목을 하나 더 넣는다.
 * - slug: 주소와 예약 데이터에 쓰이는 고유 이름 (영문 소문자·하이픈, 한 번 정하면 바꾸지 않는다)
 * - email: 새 신청 알림을 받을 주소
 * - profile: 상세 페이지 내용 (없으면 카드 정보만 보인다)
 */
import { person, specialties } from "./site";
import { career, education, eduVideos, mentor as parkInfo, pools } from "./mentor-profile";

export type Mentor = {
  slug: string;
  name: string;
  hanja?: string;
  en?: string;
  title: string;
  photo: string;
  email: string;
  summary: string;
  tags: string[];
  profile?: {
    info: { label: string; value: string }[];
    career: typeof career;
    education: typeof education;
    pools: typeof pools;
    videos: typeof eduVideos;
    specialties: boolean; // 사이트의 전문 분야 3가지를 보여 줄지
    startups: boolean; // 창업 이력을 보여 줄지
    records: boolean; // 기관 활동 이력 링크
  };
};

export const mentors: Mentor[] = [
  {
    slug: "park-yonggeun",
    name: parkInfo.name,
    hanja: parkInfo.hanja,
    en: parkInfo.en,
    title: parkInfo.title,
    photo: parkInfo.photo,
    email: process.env.MENTOR_EMAIL || "ceo@onairplanet.com",
    summary: `${person.body} 첫 고객, 첫 투자자 미팅, 첫 MVP까지 함께 준비합니다.`,
    tags: specialties.map((s) => s.title),
    profile: {
      info: parkInfo.info,
      career,
      education,
      pools,
      videos: eduVideos,
      specialties: true,
      startups: true,
      records: true,
    },
  },
];

export const findMentor = (slug: string | null | undefined) => mentors.find((m) => m.slug === slug) ?? null;
export const defaultMentor = mentors[0];
