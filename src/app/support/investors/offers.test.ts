import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { Data, Extras, Firm } from "./finder";
import { contactOf, offerWeight, ownerOf, programOffers, serviceOffers, withIr } from "./offers";
import { opportunities, type Opportunity } from "./profile";

const data: Data = JSON.parse(readFileSync("public/support/investors.json", "utf8"));
const extras: Extras = JSON.parse(readFileSync("public/support/investor-extras.json", "utf8"));
const firms = withIr(data.firms, extras);
const item = (title: string, status: Opportunity["status"]): Opportunity => ({ title, status, summary: "", url: "https://example.com/" });
const firm = (id: number, name: string): Firm => ({ id, name, kinds: ["ac"] });

describe("투자사의 프로그램과 서비스", () => {
  it("국내 서비스는 모두 운영하는 투자사와 이어지고, 해외 서비스는 잇지 않는다", () => {
    const list = serviceOffers(extras.tools, firms);
    expect(list).toHaveLength(extras.tools.length);
    for (const [n, t] of extras.tools.entries()) expect(!!list[n].firm).toBe(t.group === "domestic");
    expect(ownerOf(extras.tools.find(t => t.org.startsWith("DSC"))!, firms)?.name).toBe("디에스씨인베스트먼트");
    expect(new Set(list.map(o => o.id)).size).toBe(list.length);
  });
  it("지난 공고를 빼고, 접수 중을 맨 앞에, 투자사는 번갈아 놓는다", () => {
    const list = programOffers([
      { f: firm(1, "가"), items: [item("가1", "프로그램 소개"), item("가2", "프로그램 소개"), item("가3", "마감")] },
      { f: firm(2, "나"), items: [item("나1", "일정 확인"), item("나2", "접수 중"), item("나3", "프로그램 소개")] },
    ]);
    expect(list.map(o => o.title)).toEqual(["나2", "가1", "나3", "가2", "나1"]);
  });
  it("상시 창구가 없는 투자사는 투자 문의로 안내하지 않는다", () => {
    const of = (name: string) => contactOf(firms.find(f => f.name.startsWith(name))!);
    expect(of("인포뱅크")).toBeUndefined();
    expect(of("와이앤아처")).toBeUndefined();
    expect(of("카카오벤처스")?.url).toMatch(/^https:/);
  });
  it("자체 프로그램과 서비스가 있는 투자사가 앞에 온다", () => {
    const list = serviceOffers(extras.tools, firms), blue = firms.find(f => f.name === "블루포인트파트너스")!;
    expect(offerWeight(blue, opportunities(blue, {}), list.filter(o => o.firm === blue))).toBeGreaterThan(offerWeight(firm(1, "가"), [], []));
  });
  it("안내 문장은 '~합니다'로 끝난다", () => {
    for (const text of [...extras.tools.map(t => t.desc), ...Object.values(extras.ir).map(i => i.summary)]) expect(text).not.toMatch(/(?<!니)다[.(]/);
  });
});
