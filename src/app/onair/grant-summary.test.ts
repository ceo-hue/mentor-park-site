import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { fromBizinfo } from "@/lib/support/feed";
import { GrantSummary } from "./PlazaSections";

it("지원 한도와 자부담, 신청 자격을 따로 표시하고 미확인 자부담을 추정하지 않는다", () => {
  const notice = fromBizinfo({
    pblancNm: "창업 지원", pblancId: "PBLN_0000123", pblancUrl: "https://www.bizinfo.go.kr/",
    bsnsSumryCn: "시제품 제작 지원 / 기업당 최대 500만 원 지원 / 자부담 20%",
    trgetNm: "서울 소재 창업 3년 이내 중소기업",
  }, "20270101")!;
  const summary = {
    items: ["시제품 제작"], terms: ["기업당 최대 500만 원 지원"], contribution: ["자부담 20%"],
    eligibility: ["서울 소재 창업 3년 이내 중소기업"], ai: true,
  };
  const render = (highlights: typeof summary) =>
    renderToStaticMarkup(createElement(GrantSummary, { notice: { ...notice, highlights } }));
  const card = render(summary);
  for (const word of ["시제품 제작", "기업당 최대 500만", "자부담", "20%", "신청 자격", "서울 소재 창업 3년 이내 중소기업", "AI 요약"]) {
    expect(card).toContain(word);
  }
  expect(render({ ...summary, contribution: [] })).not.toContain("자부담");
});
