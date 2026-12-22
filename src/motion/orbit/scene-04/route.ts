import { worlds, type Service } from "@/app/support/worlds";

const publicServices: Record<Service,string> = {
  support: "/onair?tab=support",
  mentor: "/onair?tab=mentor",
  event: "/onair?tab=event",
  pmf: "/universe/pmf",
};

type Stop = { id: string; world: Service; label: string; short: string; name: string; lines: readonly string[]; action: string };

/** the home journey: one planet for each of the four services, in menu order */
export const destinations: readonly (Stop & { title: string; href: string })[] = ([
  {
    id: "m-support", world: "support", label: "지원사업", short: "지원사업", name: "정부지원사업 · 투자자",
    lines: ["우리 팀이 받을 수 있는", "지원사업과 투자는", "어디에 있을까요?"], action: "지원사업 찾기",
  },
  {
    id: "m-mentor", world: "mentor", label: "멘토링", short: "멘토링", name: "멘토단",
    lines: ["지금 막힌 고민을", "함께 풀어 줄 멘토는", "누구일까요?"], action: "멘토단 만나기",
  },
  {
    id: "m-event", world: "event", label: "프로그램", short: "프로그램", name: "프로그램 · 행사 · 교육 · 멘토링",
    lines: ["사업계획서와 피칭을", "현장과 강의에서", "직접 배워 보세요."], action: "프로그램 보기",
  },
  {
    id: "m-pmf", world: "pmf", label: "PMF 참여", short: "PMF", name: "자가 진단 · 매거진",
    lines: ["고객은 왜", "우리 제품을", "선택할까요?"], action: "PMF 진단하기",
  },
] as const satisfies readonly Stop[]).map(stop => ({ ...stop, title: worlds[stop.world].name, href: publicServices[stop.world] }));

export const finish = "m-contact";
export const route = ["m-fields", ...destinations.map(d=>d.id), finish];
export const legs = route.length-1;
/** the planet the camera lands on before the closing city */
export const landing = destinations.length-1;
