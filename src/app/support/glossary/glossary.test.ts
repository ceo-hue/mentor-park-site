import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { askedTerm, matcher, namesOf, pieces, type Glossary } from "./glossary";

const glossary = JSON.parse(readFileSync("public/support/glossary.json", "utf8")) as Glossary;
const m = matcher(glossary.terms);
const marked = (text: string) => pieces(text, m).filter(p => typeof p !== "string").map(p => (p as { text: string }).text);

describe("glossary", () => {
  it("has the 113 terms in four categories", () => {
    expect(glossary.terms).toHaveLength(113);
    expect(new Set(glossary.terms.map(t => t.cat))).toEqual(new Set(["invest", "growth", "gov", "legal"]));
  });

  it("splits names written with brackets or dots", () => {
    const tips = glossary.terms.find(t => t.term === "팁스(TIPS)")!;
    expect(namesOf(tips)).toEqual(["팁스", "TIPS"]);
    const market = glossary.terms.find(t => t.term.startsWith("TAM"))!;
    expect(namesOf(market)).toEqual(["TAM", "SAM", "SOM"]);
  });

  it("prefers the longer name and keeps abbreviations to whole words", () => {
    expect(marked("팁스 운영사로 선정된 곳")).toEqual(["팁스 운영사"]);
    expect(marked("IPO 준비")).toEqual(["IPO"]);
    expect(marked("LIPS 추천")).toEqual(["LIPS"]);
    expect(marked("SAFE와 safe")).toEqual(["SAFE"]);
    expect(marked("초기 투자부담 완화")).toEqual([]);
    expect(marked("실사용자 확대, 실사를 받는다")).toEqual(["실사"]);
    expect(marked("2026년예비창업패키지")).toEqual(["예비창업패키지"]);
  });

  it("marks each term once and keeps the text whole", () => {
    const text = "자부담 10%, 자부담은 현금으로. 협약 후 중간점검";
    const parts = pieces(text, m);
    expect(parts.map(p => typeof p === "string" ? p : p.text).join("")).toBe(text);
    expect(marked(text)).toEqual(["자부담", "협약", "중간점검"]);
  });

  it("answers a search that asks what a term means", () => {
    expect(askedTerm("SAFE가 뭐야", m)?.term).toBe("SAFE");
    expect(askedTerm("자부담 뜻", m)?.term).toBe("자부담");
    expect(askedTerm("런웨이란?", m)?.term).toBe("런웨이(Runway)");
    expect(askedTerm("tips", m)?.term).toBe("팁스(TIPS)");
    expect(askedTerm("서울 창업 지원", m)).toBeUndefined();
  });

  it("carries no phone numbers or e-mail addresses in the investor extras", () => {
    const extras = readFileSync("public/support/investor-extras.json", "utf8");
    expect(extras).not.toMatch(/[\w.+-]+@[\w-]+\.[\w.]+/);
    expect(extras).not.toMatch(/0\d{1,2}-\d{3,4}-\d{4}/);
  });
});
