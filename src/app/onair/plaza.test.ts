import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { Plaza as Data } from "@/lib/site/onair";
import Plaza from "./Plaza";

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => "/onair",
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
  it("공개 아이디어가 없으면 쇼룸을 숨기고 PMF 참여 메뉴는 유지한다", () => {
    const html=home([]);
    expect(html).not.toContain('id="showroom"');
    expect(html).toContain('href="/onair?tab=pmf"');
  });
  it("공개 아이디어가 한 건이라도 있으면 쇼룸에서 해당 아이디어로 이동할 수 있다", () => {
    const html=home([{id:"idea1",title:"예약 비서",tagline:"예약 관리",stage:"idea",region:"",
      resonance:63,responses:4,buy:2,created_at:"2026-12-18"}]);
    expect(html).toContain('id="showroom"');
    expect(html).toContain('href="/pmf/idea1"');
  });
  it("광장에서 모든 공개 멘토의 프로필과 상담 신청을 제공한다", () => {
    const html=home([]);
    for(const {slug} of data.mentors) {
      expect(html).toContain('href="/mentoring/mentors/'+slug+'"');
      expect(html).toContain('href="/mentoring/mentors/'+slug+'/inquiry"');
    }
    expect(html).toContain('href="/onair?tab=mentor"');
  });
});
