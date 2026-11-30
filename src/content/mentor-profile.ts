/**
 * 멘토링 페이지(/mentoring)에 보이는 박용근 멘토 프로필.
 * 제출용 프로필과 같은 내용이다(주소·생년월일·전화 포함, 공개 페이지에 노출된다).
 * 평가위원·심의위원 활동은 넣지 않는다.
 */
import { brand } from "./site";

export const mentor = {
  name: "박용근",
  hanja: "朴龍根",
  en: "Yong Geun Park",
  title: "온에어플래닛 대표 · IR 피칭 전문 멘토",
  photo: "/mentoring/photo.jpg",
  info: [
    { label: "회사·직책", value: "온에어플래닛 · 대표" },
    { label: "생년월일", value: "1979. 04. 28" },
    { label: "전화", value: "010-2078-2285" },
    { label: "이메일", value: brand.email },
    { label: "웹사이트", value: brand.url },
    { label: "주소", value: "경기도 광주시 고산별빛1로 11, 오포자이디오브 303동 1004호" },
  ],
};

export const education = [
  { period: "1998.03 ~ 2004.02", name: "여주대학교 건축과", note: "졸업" },
  { period: "2025.11.07", name: "문화창업플래너 · 경기콘텐츠진흥원", note: "제CSP202510100036호" },
];

export const pools = [
  { period: "2019 ~ 2023", org: "창업진흥원", role: "예비창업패키지 전담멘토 풀 등록" },
  { period: "2019 ~ 현재", org: "경기콘텐츠진흥원", role: "문화창업플래너 풀 등록" },
  { period: "2023 ~ 현재", org: "성남산업진흥원", role: "창업전문위원 풀 등록" },
  { period: "2023 ~ 2025", org: "동국대학교", role: "창업전문기업 풀 등록" },
];

export const career = [
  { period: "2022.05 ~ 현재", org: "온에어플래닛", duty: "경영컨설팅", pos: "대표" },
  { period: "2018.11 ~ 2022.03 · 2016.05 ~ 2017.12", org: "와이스트", duty: "경영컨설팅", pos: "대표" },
  { period: "2016.05 ~ 2016.11", org: "솜 쇼호스트 아카데미", duty: "총괄운영", pos: "부원장" },
  { period: "2016.04 ~ 2019.12", org: "사회복무연수센터", duty: "소양교육 ‘자기변화를 위한 리더십’", pos: "소양교육 강사" },
  { period: "2011.08 ~ 2012.06", org: "K엔터테인먼트", duty: "사업운영", pos: "대표" },
  { period: "2010.11 ~ 2011.07", org: "더 소리 보이스 트레이닝센터", duty: "총괄운영", pos: "실장" },
  { period: "~ 2010.10", org: "김효석 쇼호스트 아카데미", duty: "총괄운영", pos: "실장" },
  { period: "2006.07 ~ 2009.02", org: "BM 미디어아카데미", duty: "총괄운영(아나운서·쇼호스트·성우·뮤지컬)", pos: "실장" },
];

export const eduVideos = [
  {
    channel: "K-스타트업 창업에듀",
    topic: "예시로 알아보는 사업계획서",
    note: "2021년 · 14차시",
    url: "https://www.youtube.com/watch?v=dEIglevKkdA&t=1151s",
    image: "/mentoring/video1.jpg",
  },
  {
    channel: "서울시 자영업지원센터",
    topic: "항목별 키포인트로 술술쓰는 사업계획서",
    note: "2023년",
    url: "https://edu.seoulsbdc.or.kr/course/course_view.jsp?id=49967&cid=11475&lnb=6159&ch=course1#cview3",
    image: "/mentoring/video2.jpg",
  },
  {
    channel: "경기도 자영업 아카데미",
    topic: "창업자를 위한 사업계획서 핵심 가이드",
    note: "온라인 강의",
    url: "https://edu.gmr.or.kr/onlineCos/contentsPreview/1823",
    image: "/mentoring/video3.jpg",
  },
];
