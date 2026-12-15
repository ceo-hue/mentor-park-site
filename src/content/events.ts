import type { FormQuestion } from "@/lib/site/survey-form";
/**
 * 행사 페이지(/events/[slug], 온에어플래닛 머리글 없이 포스터 디자인으로 보인다) 내용.
 * 연사·멘토는 멘토 목록(src/content/mentors.ts)의 slug로 불러와 멘토 카드를 그대로 보여 준다.
 * 행사를 추가하려면 이 배열에 항목을 하나 더 넣는다.
 */

export type EventSession = {
  start: string;
  end: string;
  title: string;
  detail?: string;
  /** 포스터의 단계 표시 (RE · START · UP 등) */
  stage?: string;
  /** 연사 멘토 slug (카드로 이어진다) */
  speaker?: string;
  /** 멘토단 전체가 함께하는 순서 */
  crew?: boolean;
  /** 사업계획서 제출 · 설문 안내로 이어지는 순서 */
  wrap?: boolean;
  /** 사업계획서 양식 받기 버튼을 다는 순서 */
  form?: boolean;
  /** 이 순서에서 여는 화면 (예: 시상 화면) */
  link?: { href: string; label: string };
  place?: { name: string; kind?: string; address?: string; directions?: string; tel?: string; map?: string };
};

/** 행사 페이지 배경. 없으면 우주 (온에어플래닛 기본) */
export type EventBackdrop = "space" | "dawn" | "navy";
export const EVENT_BACKDROPS: { id: EventBackdrop; label: string; hint: string; thumb: string }[] = [
  { id: "space", label: "우주 (기본)", hint: "은하수와 거대한 행성이 떠 있는 온에어플래닛 우주", thumb: "/orbit/sky-mobile.webp" },
  { id: "dawn", label: "새벽 도시", hint: "해가 떠오르는 서울 한강 위 새벽 하늘", thumb: "/orbit/dawn.webp" },
  { id: "navy", label: "남색 포스터", hint: "점 무늬가 있는 차분한 남색 (이전 배경)", thumb: "" },
];
export const backdropOf = (e: Pick<MentorEvent, "backdrop">): EventBackdrop => e.backdrop ?? "space";

export type MentorEvent = {
  slug: string;
  /** 제목 앞에 작게 붙는 말 (예: 입주·졸업기업) */
  titleLead?: string;
  title: string;
  subtitle: string;
  /** 한 줄 소개 */
  tagline: string;
  date: string; // YYYY-MM-DD
  start: string;
  end: string;
  poster: string;
  /** 가로 포스터 (첫 화면과 시간표 사이 띠) */
  wide?: string;
  timetable?: string;
  /** 여러 날에 걸친 행사의 마지막 날 (YYYY-MM-DD). 있으면 일시를 '첫날 – 마지막 날'로 보이고 시간은 감춘다 */
  until?: string;
  /** 비대면(온라인) 행사: 장소 칸에 '비대면 온라인'으로 보인다 */
  online?: boolean;
  /** 행사 페이지 배경 (없으면 우주) */
  backdrop?: EventBackdrop;
  /** 첫 화면에 크게 강조하는 안내 (주관 · 운영 등) */
  highlight?: string;
  /** 멘토 고르기 · 요청 티켓: 모두 total장, until(그날 끝)까지 받는다. 요청하는 순간 한 장씩 줄어든다 */
  tickets?: { total: number; until: string };
  /** 멘토 목록 맨 위에 행사 안내를 띄우는 마지막 날 (YYYY-MM-DD) */
  featuredUntil: string;
  hosts: string[];
  program: { icon: string; label: string }[];
  speakers: string[];
  mentors: string[];
  sessions: EventSession[];
  /** 장소 (정해지기 전에는 비워 두면 장소 칸 · 오시는 길이 숨는다) */
  venue?: { name: string; room?: string; address: string; transit: string; checkin: string; parking?: string; parkingLink?: { href: string; label: string }; map?: string; mapLabel?: string; badge?: string };
  /** 멘토단 제목 옆 한 줄 */
  mentorsNote?: string;
  /** 사이트 설문에 기본 질문 말고 더 물을 것 (사이트 관리 → 행사에서 '사이트 설문'을 고르면 쓰인다) */
  surveyQuestions?: FormQuestion[];
  /** 마무리: 사업계획서 제출 메일 · 만족도 조사 */
  wrapUp?: {
    /** 사업계획서 제출 메일 (없으면 설문만 보인다) */
    email?: string;
    /** 구글 · 네이버 폼 같은 바깥 설문 주소와 그 QR (없으면 사이트 설문만 쓴다) */
    survey?: string;
    surveyQr?: string;
    minutes?: number;
    /** 내려받는 사업계획서 양식 (원본 공고 링크와 함께) */
    form?: { href: string; name: string; meta: string; note: string; source: string; sourceLabel: string };
  };
};

export const events: MentorEvent[] = [
  {
    slug: "restartup-hansung",
    title: "Re:Start Up 한성",
    subtitle: "2027 넥스트라운드",
    tagline: "한성대학교가 여러분의 다음 도전을 응원합니다.",
    date: "2026-12-09",
    start: "10:00",
    end: "17:30",
    poster: "/events/restartup-hansung/poster.jpg",
    wide: "/events/restartup-hansung/wide.jpg",
    timetable: "/events/restartup-hansung/timetable.jpg",
    featuredUntil: "2026-12-16",
    hosts: ["모두의 창업", "한성대학교"],
    program: [
      { icon: "🎓", label: "연사 특강" },
      { icon: "📝", label: "사업계획서 특강" },
      { icon: "💡", label: "멘토링" },
    ],
    speakers: ["jin-seonhee", "oh-hyunju"],
    mentors: ["oh-hyunju", "kim-sunok", "kim-minhun", "kim-inbae", "kim-jeongdae", "kim-hyunhoe", "park-gitaek", "choi-bora", "lee-mijung"],
    sessions: [
      { start: "09:30", end: "10:00", title: "현장 등록", detail: "명찰과 웰컴푸드" },
      { start: "10:00", end: "10:15", title: "오프닝", detail: "행사 소개, 아이스브레이킹, 럭키드로우", stage: "RE" },
      { start: "10:15", end: "11:15", title: "재도전 연사 특강", detail: "재도전에서 선정까지", stage: "RE", speaker: "jin-seonhee" },
      {
        start: "11:15",
        end: "12:40",
        title: "점심·네트워킹",
        detail: "분야별 테이블 운영",
        place: {
          name: "거궁 창동점",
          kind: "한정식",
          address: "서울 도봉구 마들로13길 61, 씨드큐브 창동 B동 3층",
          directions: "창동역 1번 출구 앞",
          tel: "02-6077-8989",
          map: "https://map.naver.com/p/entry/place/1107969106",
        },
      },
      { start: "12:40", end: "13:40", title: "사업계획서 특강", detail: "사업계획서 작성법", stage: "START", speaker: "oh-hyunju", form: true },
      { start: "13:40", end: "17:00", title: "소그룹 멘토링 1·2·3", detail: "멘토 소개, 소그룹 멘토링, 사업계획서 보완", stage: "UP", crew: true },
      { start: "17:00", end: "17:10", title: "제출·설문", detail: "사업계획서 제출, 현장 QR 설문조사", stage: "마무리", wrap: true },
      { start: "17:10", end: "17:30", title: "럭키드로우·폐회", detail: "럭키드로우, 기념품 전달, 단체 사진", stage: "마무리" },
    ],
    wrapUp: {
      email: "senior@hansung.ac.kr",
      survey: "https://forms.gle/xQHP8QfvyDmj8svR6",
      surveyQr: "/events/restartup-hansung/survey-qr.png",
      minutes: 3,
      form: {
        href: "/events/restartup-hansung/yechang-2026-bizplan-form.hwp",
        name: "2026년 예비창업패키지 사업계획서 양식.hwp",
        meta: "한글(HWP) · 66KB",
        note: "2026년 공고 양식입니다. 실제 신청은 2027년 공고에 올라오는 새 양식으로 확인하세요.",
        source: "https://www.bizinfo.go.kr/sii/siia/selectSIIA200Detail.do?pblancId=PBLN_000000000119859",
        sourceLabel: "기업마당 원본 공고",
      },
    },
    venue: {
      name: "서울시50플러스 북부캠퍼스 (창동 아우르네)",
      room: "지하 1층 모두의 강당",
      address: "서울특별시 도봉구 마들로13길 84",
      transit: "지하철 1·4호선 창동역 1번 출구에서 걸어서 약 5분",
      checkin: "09:30 – 10:00",
      map: "https://www.50plus.or.kr/jpp/location_inform_north.do",
      mapLabel: "캠퍼스 약도 보기",
      badge: "B1",
    },
    mentorsNote: "오후 소그룹 멘토링을 함께합니다",
  },
  {
    slug: "members-day-2026",
    titleLead: "입주·졸업기업",
    title: "회원 만남의 날",
    subtitle: "2027 트렌드와 창업상권",
    tagline: "한 해를 함께한 회원들이 모여 다음 해를 준비합니다.",
    date: "2026-12-10",
    start: "09:30",
    end: "13:30",
    poster: "/events/members-day-2026/poster.jpg",
    wide: "/events/members-day-2026/wide.jpg",
    featuredUntil: "2026-12-17",
    hosts: [],
    program: [
      { icon: "🎤", label: "트렌드 특강" },
      { icon: "🏆", label: "창업유공자 시상" },
      { icon: "🍱", label: "점심·네트워킹" },
    ],
    speakers: ["park-gitaek"],
    mentors: [],
    sessions: [
      { start: "09:30", end: "10:00", title: "참석자 등록", detail: "매니저 안내", stage: "등록" },
      { start: "10:00", end: "10:10", title: "인사말 · 주의사항 전달", stage: "오프닝" },
      { start: "10:10", end: "11:30", title: "2027년 트렌드와 창업상권", stage: "특강", speaker: "park-gitaek" },
      {
        start: "11:30",
        end: "12:00",
        title: "창업유공자 시상",
        detail: "전영상 센터장 시상",
        stage: "시상",
        link: { href: "/events/members-day-2026/award.html", label: "🏆 시상 화면 열기" },
      },
      {
        start: "12:00",
        end: "13:00",
        title: "점심 · 네트워킹",
        detail: "다 같이",
        stage: "네트워킹",
        place: { name: "라스텔라", kind: "아일랜드캐슬 2F", directions: "루비B에서 이동" },
      },
      { start: "13:00", end: "13:30", title: "이동 · 해산", detail: "개별 이동", stage: "마무리", wrap: true },
    ],
    wrapUp: {
      survey: "https://m.site.naver.com/2lG8x",
      surveyQr: "/events/members-day-2026/survey-qr.png",
    },
    venue: {
      name: "아일랜드캐슬",
      room: "루비B",
      address: "경기도 의정부시 장곡로 22, 아일랜드캐슬 루비B",
      transit: "7호선 장암역에서 차로 약 4분 · 1호선 망월사역",
      checkin: "09:30 – 10:00",
      parking: "건물 주차장 이용 · 아래 버튼에서 차량번호를 등록하면 주차 할인",
      parkingLink: { href: "https://a21818.pweb.kr/discount/byUser/eJJV41wxFGGM*jTF41LaPw==", label: "주차 할인 등록" },
      map: "https://map.naver.com/p/search/%EC%9D%98%EC%A0%95%EB%B6%80%20%EC%95%84%EC%9D%BC%EB%9E%9C%EB%93%9C%EC%BA%90%EC%8A%AC",
    },
  },
];

/** 앞말까지 붙인 행사 이름 */
export const eventName = (e: Pick<MentorEvent, "titleLead" | "title">) => [e.titleLead, e.title].filter(Boolean).join(" ");

export const findEvent = (slug: string | null | undefined) => events.find((e) => e.slug === slug) ?? null;
export const eventPath = (slug: string) => `/events/${slug}`;

/** 오늘(한국 시간) YYYY-MM-DD */
export const todayKST = () => new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10);
/** 지금(한국 시간) HH:MM */
export const nowKST = () => new Date(Date.now() + 9 * 3600_000).toISOString().slice(11, 16);

/** 멘토 목록 위에 띄울 행사 (안내 기간 안, 날짜 가까운 순) */
export const featuredEvents = (today = todayKST()) =>
  events.filter((e) => today <= e.featuredUntil).sort((a, b) => a.date.localeCompare(b.date));

/** 이 멘토가 함께하는 행사 */
export const eventsOf = (mentor: string) => events.filter((e) => e.speakers.includes(mentor) || e.mentors.includes(mentor));
