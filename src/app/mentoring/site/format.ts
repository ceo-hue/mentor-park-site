/**
 * 사이트 관리 화면에서 함께 쓰는 표시 도우미 (화면·서버 어디서나 쓸 수 있다).
 */
import { events, eventName } from "@/content/events";
import { mentors } from "@/content/mentors";
import type { UserKind } from "@/lib/site/traffic";

const KST = 9 * 60 * 60 * 1000;
export const kst = (iso: string) => new Date(new Date(iso).getTime() + KST).toISOString();

/** "12.12 14:05" (한국 시간) */
export function shortTime(iso: string | null | undefined) {
  if (!iso) return "—";
  const t = kst(iso);
  return `${Number(t.slice(5, 7))}.${Number(t.slice(8, 10))} ${t.slice(11, 16)}`;
}

/** 저장 시각(UTC) → 한국 날짜 "2026.12.12" */
export function kstDot(iso: string | null | undefined) {
  if (!iso) return "—";
  const t = Date.parse(iso);
  return Number.isNaN(t) ? dotDate(iso) : kst(iso).slice(0, 10).replace(/-/g, ".");
}

/** "2026.12.12" */
export function dotDate(date: string | null | undefined) {
  if (!date) return "—";
  return date.slice(0, 10).replace(/-/g, ".");
}

/** "12.12" (YYYY-MM-DD → 월.일) */
export function monthDay(date: string) {
  return `${Number(date.slice(5, 7))}.${Number(date.slice(8, 10))}`;
}

/** 지금부터 얼마 전: "방금" · "5분 전" · "3시간 전" · "2일 전" · 그보다 오래면 날짜 */
export function ago(iso: string | null | undefined, now = Date.now()) {
  if (!iso) return "—";
  const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  if (s < 60) return "방금";
  if (s < 3600) return `${Math.floor(s / 60)}분 전`;
  if (s < 86400) return `${Math.floor(s / 3600)}시간 전`;
  if (s < 86400 * 7) return `${Math.floor(s / 86400)}일 전`;
  return shortTime(iso).split(" ")[0];
}

/** 숫자에 쉼표 */
export const num = (n: number) => n.toLocaleString("ko-KR");

/** 사용자 구분 이름과 색 */
export const KIND_LABEL: Record<UserKind, string> = { mentor: "멘토", company: "기업", admin: "관리자", visitor: "방문자" };
export const KIND_TONE: Record<UserKind, string> = {
  mentor: "bg-planet-ink text-white",
  company: "bg-[#e6f6ee] text-[#1d6b45]",
  admin: "bg-[#fff1dc] text-[#865510]",
  visitor: "bg-sky-1 text-mute",
};

/** 주소 → 사람이 읽는 페이지 이름 */
export function pageLabel(path: string): string {
  if (path === "/") return "온에어 광장";
  if (path === "/about") return "기존 홈";
  if (path === "/classic") return "예전 개인 사이트";
  if (path === "/support") return "예전 지원사업 찾기";
  if (path === "/universe/project") return "예전 3D 프로젝트 설계";
  const ev = path.match(/^\/events\/([^/]+)/);
  if (ev) {
    const e = events.find((x) => x.slug === ev[1]);
    return `행사 · ${e ? eventName(e) : ev[1]}`;
  }
  const m = path.match(/^\/mentoring\/mentors\/([^/]+)/);
  if (m) {
    const x = mentors.find((y) => y.slug === m[1]);
    return `멘토 · ${x?.name ?? m[1]}`;
  }
  const fixed: [string, string][] = [
    ["/onair", "ON AIR 광장"],
    ["/mentoring/admin", "멘토 관리페이지"],
    ["/mentoring/site", "사이트 관리"],
    ["/mentoring/company", "기업 화면 (내 멘토링)"],
    ["/mentoring/inquiry", "프로젝트 문의"],
    ["/mentoring/schedule", "멘토링 일정"],
    ["/mentoring/request", "신청 상태"],
    ["/mentoring/offer", "제안서"],
    ["/mentoring/pmf", "PMF 네트워크"],
    ["/mentoring/card", "명함"],
    ["/mentoring/materials", "참가자 자료"],
    ["/mentoring/report", "진행 현황 보고"],
    ["/mentoring/login", "멘토 로그인"],
    ["/mentoring", "멘토링"],
  ];
  const hit = fixed.find(([p]) => path === p || path.startsWith(`${p}/`));
  return hit ? hit[1] : path;
}

/** 유입 호스트 → 사람이 읽는 이름 (모르는 곳은 주소 그대로) */
const REF_SITES: [RegExp, string][] = [
  [/(^|\.)naver\.com$/, "네이버"],
  [/(^|\.)google\.[a-z.]+$/, "구글"],
  [/(^|\.)daum\.net$/, "다음"],
  [/(^|\.)(kakao\.com|kakaocdn\.net)$/, "카카오"],
  [/(^|\.)instagram\.com$/, "인스타그램"],
  [/(^|\.)(facebook\.com|fb\.com)$/, "페이스북"],
  [/(^|\.)(youtube\.com|youtu\.be)$/, "유튜브"],
  [/(^|\.)(linkedin\.com|lnkd\.in)$/, "링크드인"],
  [/(^|\.)(t\.co|x\.com|twitter\.com)$/, "X(트위터)"],
  [/(^|\.)threads\.(net|com)$/, "스레드"],
  [/(^|\.)band\.us$/, "밴드"],
  [/(^|\.)bing\.com$/, "빙"],
];
export function refName(host: string) {
  const site = REF_SITES.find(([re]) => re.test(host))?.[1];
  if (!site) return host;
  const part = /(^|\.)search\./.test(host) ? " 검색" : /(^|\.)blog\./.test(host) ? " 블로그" : /(^|\.)cafe\./.test(host) ? " 카페" : "";
  return site + part;
}
