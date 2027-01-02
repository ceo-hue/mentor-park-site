import { SITE_TABS } from "@/app/mentoring/site/types";
import type { Tab } from "./directory";

/** MY의 코너. 왼쪽에서 고르면 오른쪽에서 바로 본다 */
export const corners = [
  { id: "mentoring", label: "내 멘토링", icon: "crew" },
  { id: "calendar", label: "내 일정", icon: "calendar" },
  { id: "saved", label: "관심", icon: "heart" },
  { id: "posts", label: "내 글", icon: "mentor" },
  { id: "history", label: "내 활동", icon: "check" },
  { id: "projects", label: "내 의뢰", icon: "cube" },
  { id: "info", label: "내 정보", icon: "user" },
] as const;
export type Corner = (typeof corners)[number]["id"];
export const isCorner = (tab: Tab): tab is Corner => corners.some(c => c.id === tab);

/** 멘토링 관리의 메뉴. 첫 메뉴가 처음 화면이다 */
export const mentorMenus = [
  { id: "schedule", label: "일정", icon: "calendar" },
  { id: "projects", label: "멘토링", icon: "crew" },
  { id: "contacts", label: "고객관리", icon: "card" },
  { id: "mail", label: "예약메일", icon: "mail" },
  { id: "inquiries", label: "문의", icon: "mentor" },
  { id: "settings", label: "설정", icon: "settings" },
] as const;
export type MentorMenu = (typeof mentorMenus)[number]["id"];

/** 사이트 관리의 메뉴 이름과 순서는 types.ts의 SITE_TABS를 따른다 */
const siteIcons = {
  events: "calendar", talk: "mentor", projects: "cube", mentors: "crew", orgs: "building", companies: "brief",
  network: "network", "support-ai": "spark", overview: "board", traffic: "chart", old: "code",
} as const satisfies Record<(typeof SITE_TABS)[number][0], string>;
export const siteMenus = SITE_TABS.map(([id, label]) => ({ id, label, icon: siteIcons[id] }));
