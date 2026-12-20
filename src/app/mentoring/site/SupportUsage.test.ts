import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { it, expect } from "vitest";
import { UsageView } from "./SupportUsage";

it("관리자 화면에 선택한 월의 실사용 토큰과 예약액을 구분한다", () => {
  const feed = { items:[], report:{}, updated_at:"2026-12-19T12:00:00Z", usage:{
    20261219:{ input:15258, output:2972, held:0, requests:2, scans:0 },
    20270101:{ input:99000, output:1000, held:16800000, requests:2, scans:1 },
  }};
  const view = (month:string) => renderToStaticMarkup(createElement(UsageView,{current:"202701",month,feed}));
  const previous = view("202612");
  for (const part of ["15,258","2,972","4.52원","30,000원","29,995.48원"]) expect(previous).toContain(part);
  expect(previous).not.toContain("99,000");
  expect(view("202701")).toContain("16.8원");
});
