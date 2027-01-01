import { expect, it } from "vitest";
import { originOf } from "./origin-list";

it("출처 글에서 받아 온 기관을 읽는다", () => {
  expect(["K-Startup (자동 수집 2027-01-01)", "2027 통합공고 p.100", "중기부 공고 제2026-637호", "소상공인24 · 유관기관", "판판대로 지원사업 공고",
    "한국콘텐츠진흥원 지원사업 공고", "과학기술정보통신부 사업공고", "", "소셜벤처스퀘어 지원제도(기술보증기금)"].map(originOf))
    .toEqual(["kstartup", "mss", "mss", "sbiz24", "fanfan", "kocca", "msit", "other", "other"]);
});
