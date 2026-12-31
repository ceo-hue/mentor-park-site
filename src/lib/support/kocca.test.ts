import { afterEach, describe, expect, it, vi } from "vitest";
import { getStatus } from "@/app/support/catalog";
import { collectKocca, koccaCodes, parseKocca } from "./kocca";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ unstable_cache: (fn: unknown) => fn }));
afterEach(() => vi.unstubAllGlobals());

const code = "326D00091015";
const item = "<item><title>짧은 제목...</title><link><![CDATA[http://www.kocca.kr/cop/pims/view.do?intcNo=" + code + "&menuNo=200828]]></link></item>";
const xml = "<rss><channel>" + item + item + "</channel></rss>";
const detail = `<div class="board_title">패션코드 2027 F/W 참가브랜드 모집 공고</div>
  <div class="board_info"><ul><li><strong>분류</strong><span> 모집공고</span></li>
  <li><strong>사업번호</strong><span>3-26-D00091-015
  <li><strong>접수시작일</strong><span>26.12.28</span></li>
  <li><strong>접수마감일</strong><span>27.01.15</span></li></ul></div>
  <div class="board_cont"><h4>사업목적</h4>ㅇ 패션산업 교류 지원<h4>행사개요</h4>교육시간 10:00~13:00 ㅇ 신청기간 : 2026. 12. 28(월) ~ 2027. 01. 15(금) 17:00까지</div>`;

describe("한국콘텐츠진흥원 지원사업", () => {
  it("중복 번호를 한 번만 조회하고 원문에서 전체 제목과 접수 기간을 읽는다", async () => {
    const fetch = vi.fn(async (url: string) => new Response(url.endsWith(".xml") ? xml : detail));
    vi.stubGlobal("fetch", fetch);
    const { notices } = await collectKocca();
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(notices).toHaveLength(1);
    expect(notices[0].benefit).toBe("패션산업 교류 지원");
    expect(notices[0]).toMatchObject({ name: "패션코드 2027 F/W 참가브랜드 모집 공고",
      url: "https://www.kocca.kr/kocca/pims/view.do?intcNo=" + code + "&menuNo=204104", start: "202612280000", end: "202701151700" });
    expect(getStatus(notices[0], "202701151701")).toBe("마감");
  });

  it("교육시간과 다른 날의 접수시간을 마감시각으로 쓰지 않는다", () => {
    expect(parseKocca(code, detail.replace("15(금)", "14(목)")).kocca.time).toBe("");
    expect(parseKocca(code, detail.replace("2027. 01. 15(금)", "01.15.(금)")).kocca.time).toBe("17:00");
    expect(parseKocca(code, detail.replace("27.01.15", "27.02.31")).end).toBeUndefined();
  });

  it("형식 오류, 타 기관 링크, 다른 사업의 상세 페이지를 거부한다", () => {
    expect(() => koccaCodes("<html>오류</html>")).toThrow();
    expect(() => koccaCodes(xml.replace("www.kocca.kr", "example.org"))).toThrow();
    expect(() => parseKocca("326D00034010", detail)).toThrow();
    expect(parseKocca(code, detail.replace("참가브랜드", "수정")).id).toBe(parseKocca(code, detail).id);
  });

  it.runIf(process.env.TEST_KOCCA === "1")("진흥원 RSS와 상세 페이지 실조회", async () => {
    const { notices } = await collectKocca();
    expect(notices.length).toBeGreaterThan(0);
    for (const p of notices) {
      expect(p.kocca.number).toBeTruthy();
      expect(p.url.endsWith(p.kocca.code + "&menuNo=204104")).toBe(true);
    }
  }, 20000);
});
