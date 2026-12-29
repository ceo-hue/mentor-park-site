import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { Plaza as Data } from "@/lib/site/onair";
import Plaza from "./Plaza";

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => "/",
  useRouter: () => ({}),
}));

const data: Data = {
  minute: "202612170900", events: [], programs: [], ideas: [],
  mentors: Array.from({length:17}, (_,i) => ({
    slug: "mentor-"+i, name: "멘토 "+i, title: "창업 멘토", summary: "창업", tags: ["IR"], photo: "/mentor.jpg",
  })),
};
function home(ideas: Data["ideas"]) {
  return renderToStaticMarkup(createElement(Plaza, {data: {...data,ideas}, investorCount: 0}));
}

describe("광장 첫 화면", () => {
  it("메뉴와 홈은 지원사업, 프로그램, 커뮤니티, 멘토 순서이고 PMF 참여는 없다", () => {
    const html=home([]);
    const menu=[...html.matchAll(/data-tab="(\w+)"/g)].map(m=>m[1]);
    expect([...new Set(menu)]).toEqual(["support","event","talk","mentor"]);
    const at=["grants","live","talk"].map(id=>html.indexOf('id="'+id+'"'));
    expect(at.every((n,i)=>n>0&&(i===0||n>at[i-1]))).toBe(true);
    expect(html).not.toContain("PMF 참여");
  });
  it("광장에서 모든 공개 멘토의 프로필과 상담 신청을 제공한다", () => {
    const html=home([]);
    for(const {slug} of data.mentors) {
      expect(html).toContain('href="/mentoring/mentors/'+slug+'"');
      expect(html).toContain('href="/mentoring/mentors/'+slug+'/inquiry"');
    }
    expect(html).toContain('href="/?tab=mentor"');
  });
});
