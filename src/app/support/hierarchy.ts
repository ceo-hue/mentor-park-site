import { services, type Service } from "./worlds";

/** level-2 pages of each service, as the menus list them */
export const pages: Record<Service, { label: string; href: string }[]> = {
  support: [{ label: "정부지원사업", href: "/support" }, { label: "투자자 찾기", href: "/support/investors" }],
  mentor: [{ label: "멘토단", href: "/#crew" }, { label: "내 멘토링", href: "/mentoring/company" }],
  event: [{ label: "행사 은하", href: "/universe/event" }],
  pmf: [{ label: "아이디어 올리기", href: "/pmf/new" }, { label: "자가 진단", href: "/universe/pmf" }],
};

/** the one action of the site header: a consultation with the mentors */
export const consult = { label: "상담 신청", href: "/#crew" };

export type Place = { service: Service | "home" | "onair"; level: number; space: boolean };

/**
 * Where a path sits in the hierarchy. Level 0 is the plaza (home), the introduction and the universe map,
 * 1 a service, 2 a page inside it, 3 an action (a request form).
 * Paths outside the public hierarchy (admin, sign-in) return undefined.
 */
export function placeOf(path: string): Place | undefined {
  const p = path.replace(/[?#].*$/, "").replace(/\/$/, "") || "/";
  if (p === "/preview/project/journey") return { service: "home", level: 0, space: false };
  if (p === "/preview/project") return { service: "mentor", level: 3, space: true };
  if (p === "/about") return { service: "home", level: 0, space: false };
  if (p === "/universe") return { service: "home", level: 0, space: true };
  // 첫 주소는 ON AIR 광장 (여기서 서비스로 내려간다)
  if (p === "/") return { service: "onair", level: 0, space: false };
  const space = p.startsWith("/universe/");
  const rules: [RegExp, Service, number][] = [
    [/^\/support$/, "support", 1],
    [/^\/support\/investors$/, "support", 2],
    [/^\/universe\/mentor$|^\/mentoring\/mentors$/, "mentor", 1],
    [/^\/mentoring\/mentors\/[^/]+\/inquiry$|^\/mentoring\/inquiry$|^\/universe\/project$/, "mentor", 3],
    [/^\/mentoring\/mentors\/[^/]+$|^\/mentoring\/company(\/.*)?$/, "mentor", 2],
    [/^\/universe\/event$|^\/events$/, "event", 1],
    [/^\/events\/.+$|^\/mentoring\/events\/.+$/, "event", 2],
    [/^\/universe\/pmf$|^\/pmf$/, "pmf", 1],
    [/^\/pmf\/.+$|^\/mentoring\/pmf(\/.*)?$/, "pmf", 2],
  ];
  for (const [rule, service, level] of rules) if (rule.test(p)) return { service, level, space };
}

/**
 * 어두운 우주 화면에서 밝은 ON AIR 광장으로 나가는 이동인가. 이때만 블랙홀을 지난다 (app/passage.ts).
 * 밝은 화면끼리, 우주 안에서, 광장에서 우주로 들어갈 때는 평소의 카메라 이동을 쓴다.
 */
export const leavesSpace = (from: string, to: string) =>
  to === "/" && /^\/(about\/?$|universe(\/|$)|support(\/investors)?\/?$|mentoring\/inquiry\/?$)/.test(from);

export type Move = "down" | "up" | "side-next" | "side-back" | "view";

/** the camera move from one place to another: deeper zooms in, back up zooms out */
export function moveBetween(from: string, to: string): Move | undefined {
  const a = placeOf(from), b = placeOf(to);
  if (!a || !b) return;
  if (b.level > a.level) return "down";
  if (b.level < a.level) return "up";
  if (a.service === b.service) return a.space !== b.space ? "view" : "side-next";
  const order = ["home", "onair", ...services];
  return order.indexOf(b.service) >= order.indexOf(a.service) ? "side-next" : "side-back";
}
