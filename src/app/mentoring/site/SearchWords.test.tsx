import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { SearchWordsView } from "./SearchWords";

it("못 찾은 말과 많이 찾은 말을 나눠 보여 준다", () => {
  const html = renderToStaticMarkup(<SearchWordsView rows={[{ day: "2026-12-26", words: "캠퍼스타운", found: 0, times: 4 }, { day: "2026-12-26", words: "한양대", found: 5, times: 2 }]} />);
  expect(html).toMatch(/못 찾은 말.*캠퍼스타운.*4번.*많이 찾은 말.*한양대.*2번 · 결과 5건/);
});
it("표를 만들기 전에는 할 일을 알려 준다", () => {
  expect(renderToStaticMarkup(<SearchWordsView rows={null} />)).toContain("support_searches.sql");
});
