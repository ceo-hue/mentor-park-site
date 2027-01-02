import { brand } from "@/content/site";
import type { Tab } from "./directory";

/** 메뉴마다 브라우저 탭과 검색 결과에 보이는 이름 */
const menus: Partial<Record<Tab, string>> = {
  support: "정부지원사업 공고", event: "창업 프로그램과 행사", talk: "창업자 커뮤니티", mentor: "분야별 창업 멘토",
};
export const investorsName = "투자사 · 액셀러레이터와 벤처캐피탈";
export const spacesName = "창업 공간 · 창업보육센터와 입주 공간";
export const menuName = (tab: Tab, group?: string) => tab !== "support" ? menus[tab] : group === "investors" ? investorsName : group === "spaces" ? spacesName : menus[tab];
export const titled = (name?: string) => name ? `${name} | ${brand.nameKo}` : `${brand.nameKo} | ${brand.creed}`;

/** 화면마다 하나씩 정해 둔 주소. 검색에는 이 주소로 실린다 */
export const noticePath = (id: number | string) => "/?tab=support&notice=" + id;
export const programPath = (e: { key: string; external: boolean; href: string }) => e.external ? "/?tab=event&program=" + encodeURIComponent(e.key) : e.href;
export const firmPath = (id: number | string) => "/?tab=support&group=investors&firm=" + id;
export const firmTitle = (name: string) => name + " 투자 분야와 프로그램";
export const postPath = (id: string) => "/?tab=talk&post=" + id;
