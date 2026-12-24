import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { bySchedule, filterCatalog, getStatus, indexCatalog, initial, noticeMonth, type Program } from "./catalog";

const programs: Program[] = JSON.parse(readFileSync("public/support/programs.json", "utf8"));
const find = (name: string, region = "전국") => programs.find(p => p.name === name && p.region === region)!;
const today = "202612231600";

describe("2027 통합공고", () => {
  it("keeps every id once and drops nothing that was saved", () => {
    expect(new Set(programs.map(p => p.id)).size).toBe(programs.length);
    for (let id = 1; id <= 1412; id++) expect(programs[id - 1].id).toBe(id);
    expect(programs.filter(p => p.source.startsWith("2027 통합공고")).length).toBeGreaterThan(490);
  });

  it("has the core programs with the right stage", () => {
    const stages = { "모두의 창업 프로젝트": "예비", "초기창업패키지": "초기", "창업도약패키지": "도약", "프리팁스 (Pre-TIPS)": "초기",
      "재도전성공패키지": "재도전", "청년창업사관학교": "초기 · 도약", "창업중심대학": "초기 · 도약", "팁스(TIPS)": "초기 · 도약",
      "혁신 소상공인 투자연계 (LIPS Ⅱ)": "초기 · 도약" };
    for (const [name, stage] of Object.entries(stages)) expect([name, find(name)?.stage]).toEqual([name, stage]);
  });

  it("shows an announced month as 접수 예정 until it arrives", () => {
    const start = find("초기창업패키지");
    expect([noticeMonth(start), getStatus(start, today), getStatus(start, "202701020900")]).toEqual(["202701", "접수 예정", "일정 확인"]);
    expect(getStatus(find("청년전용창업자금"), today)).toBe("접수 예정");
    expect(getStatus(find("청년전용창업자금"), "202701040900")).toBe("수시 공고");
    expect(getStatus(find("청년전용창업자금"), "202801040900")).toBe("마감");
    expect(getStatus(find("신성장 분야 혁신기업 육성"), today)).toBe("접수 중");
  });

  it("closes last year's 통합공고 when the year turns", () => {
    const old = programs.find(p => p.source.startsWith("2026 통합공고") && /’26\.1월/.test(p.period))!;
    expect([getStatus(old, "202603010000"), getStatus(old, today), getStatus(old, "202701010000")]).toEqual(["마감", "마감", "마감"]);
    // 새 통합공고가 나온 뒤에도 남은 모집이 있으면 그 달까지는 열어 둔다
    const late = { ...old, period: "’26.7월, 12월" }, rolling = { ...old, period: "연중 수시" };
    expect([getStatus(late, today), getStatus(late, "202701010000")]).toEqual(["일정 확인", "마감"]);
    expect([getStatus(rolling, today), getStatus(rolling, "202701010000")]).toEqual(["수시 공고", "마감"]);
  });

  it("finds 광주·전남 programs from both regions", () => {
    const entries = bySchedule(indexCatalog(programs), today);
    const both = programs.find(p => p.region === "광주 · 전남")!;
    for (const region of ["광주", "전남"]) {
      const { results } = filterCatalog(entries, { ...initial, region, includeWider: false }, []);
      expect(results.some(p => p.id === both.id)).toBe(true);
    }
  });

  it("carries no e-mail or mobile number", () => {
    const raw = JSON.stringify(programs.filter(p => p.source.startsWith("2027") || p.id > 1412));
    expect(raw).not.toMatch(/[\w.+-]+@[\w-]+\.[\w.]+|01[016789]-\d{3,4}-\d{4}/);
  });
});
