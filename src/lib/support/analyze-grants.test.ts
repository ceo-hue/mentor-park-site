import { expect, it, vi } from "vitest";
import { verifiedSummary } from "./analyze-grants";
import { fromKstartup, mergeFeed } from "./feed";

vi.mock("server-only", () => ({}));
const p = fromKstartup({
  pbanc_sn: 333, biz_pbanc_nm: "사업화 지원", aply_trgt_ctnt: "서울 소재 창업 3년 이내 기업",
  pbanc_ctnt: "시제품 제작 지원 / 기업당 최대 500만 원 지원 / 자부담 20% / 매출 3억 원 이하 / 홍보물 제작 지원 제외",
}, "20270101")!;
const row = { id: p.id, items: ["시제품 제작"], amounts: ["기업당 최대 500만 원 지원"],
  contribution: ["자부담 20%"], eligibility: ["서울 소재 창업 3년 이내 기업"] };

it("자격·자부담·지원금은 해당 공고에 근거가 있는 값만 남긴다", () => {
  expect(verifiedSummary(p, row)).toMatchObject({ items: row.items, terms: row.amounts, contribution: row.contribution, eligibility: row.eligibility });
  expect(verifiedSummary(p, { ...row, id: 9 })).toBeUndefined();
  expect(verifiedSummary(p, { ...row, items: [...row.items, "홍보물 제작"], amounts: ["매출 3억 원 이하", "기업당 최대 900만 원 지원"],
    contribution: ["자부담 30%"], eligibility: ["창업 3년"] })).toEqual({
    items: row.items, terms: [], contribution: [], eligibility: [], ai: true,
  });
  expect(verifiedSummary(p, { ...row, amounts: ["500만 원 지원", "자부담 20%"] })?.terms).toEqual([]);
});

it("공고가 바뀌면 이전 분석을 바로 무효화하고, 단순 재수집은 대기열에 추가하지 않는다", () => {
  const old = { ...p, highlights: verifiedSummary(p, row) };
  const [same] = mergeFeed([old], [{ ...p, seen: "20270102" }], [], "20270102");
  expect(same.highlights).toEqual(old.highlights);
  expect(same.pendingSince).toBeUndefined();
  const [changed] = mergeFeed([old], [{ ...p, period: "2027년 3월" }], [], "20270102");
  expect(changed.highlights).toBeUndefined();
  expect(changed.pendingSince).toBe("20270102");
});
