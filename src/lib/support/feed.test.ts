import { describe, expect, it } from "vitest";
import type { Program } from "@/app/support/catalog";
import { bizinfoItems, catalogOf, fromBizinfo, fromKstartup, kstartupItems, mergeFeed, periodOf, stageOf } from "./feed";

const raw = {
  pblancNm: "2027 예비창업패키지 참가자 모집", pblancUrl: "https://www.bizinfo.go.kr/web/lay1/bbs/S1T122C128/AS/74/view.do?pblancId=PBLN_000000000130001",
  pblancId: "PBLN_000000000130001", jrsdInsttNm: "경상남도 진주시", excInsttNm: "진주시 창업지원센터",
  bsnsSumryCn: "<p>예비창업자에게 <b>사업화 자금</b>을&nbsp;지원합니다.</p>", trgetNm: "예비창업자",
  reqstBeginEndDe: "20270105 ~ 20270130", hashTags: "2027,창업,경남,진주시", pldirSportRealmLclasCodeNm: "창업",
  refrncNm: "055-000-0000",
};
const master: Program = {
  id: 7, name: "기존 공고", region: "서울", district: "", stage: "예비", form: "사업화패키지", host: "", agency: "",
  contact: "", target: "", benefit: "", period: "", source: "",
  url: "https://www.bizinfo.go.kr/sii/siia/selectSIIA200Detail.do?pblancId=PBLN_000000000128347",
};

describe("정부지원사업 자동 갱신", () => {
  it("기업마당 공고를 지원사업 목록 형식으로 바꾼다", () => {
    const p = fromBizinfo(raw, "20261218")!;
    expect(p.id).toBe(100_130_001);
    expect(p.region).toBe("경남");
    expect(p.district).toBe("진주시");
    expect(p.stage).toBe("예비");
    expect(p.benefit).toBe("예비창업자에게 사업화 자금을 지원합니다.");
    expect([p.start, p.end, p.period]).toEqual(["202701050000", "202701302359", "2027.01.05 ~ 2027.01.30"]);
    expect(p.source).toContain("기업마당");
  });

  it("응답 모양이 달라도 목록을 꺼내고, 이름·주소 없는 항목은 버린다", () => {
    expect(bizinfoItems({ jsonArray: [raw] })).toHaveLength(1);
    expect(bizinfoItems({ jsonArray: { item: [raw, raw] } })).toHaveLength(2);
    expect(bizinfoItems({ reqErr: "인증키를 입력해주세요." })).toHaveLength(0);
    expect(fromBizinfo({ ...raw, pblancNm: "" }, "20261218")).toBeNull();
    expect(fromBizinfo({ ...raw, pblancUrl: "javascript:alert(1)", link: "" }, "20261218")).toBeNull();
  });

  it("K-Startup 공고도 바꾼다", () => {
    const items = kstartupItems({ data: [{ pbanc_sn: 180001, biz_pbanc_nm: "초기창업 지원", supt_regin: "서울",
      pbanc_rcpt_bgng_dt: "20270101", pbanc_rcpt_end_dt: "20270115", aply_trgt_ctnt: "창업 3년 이내" }] });
    const p = fromKstartup(items[0], "20261218")!;
    expect([p.id, p.region, p.stage, p.end]).toEqual([200_180_001, "서울", "초기", "202701152359"]);
    expect(p.url).toContain("pbancSn=180001");
  });

  it("단계와 기간을 문구에서 읽는다", () => {
    expect(stageOf("재창업 및 업력 7년 이내 기업")).toBe("도약 · 재도전");
    expect(stageOf("중소기업")).toBe("공통·전단계");
    expect(periodOf("예산 소진 시까지")).toEqual({ period: "예산 소진 시까지" });
  });

  it("기본 목록과 겹치는 수정 공고는 기존 번호로 갱신하고 오래된 공고는 지운다", () => {
    const fresh = fromBizinfo(raw, "20261218")!;
    const dup = fromBizinfo({ ...raw, pblancId: "PBLN_000000000128347", pblancUrl: master.url }, "20261218")!;
    const old = { ...fresh, id: 1, end: "202609302359", start: undefined };
    const gone = { ...fresh, id: 2, end: undefined, start: undefined, seen: "20261001" };
    const feed = mergeFeed([old, gone], [fresh, dup], [master], "20261218");
    expect(feed.map(p => p.id)).toEqual([fresh.id, master.id]);
    expect(catalogOf([master], feed)[0]).toMatchObject({ id: master.id, name: raw.pblancNm });
    expect(catalogOf([master], [...feed, dup]).map(p => p.id)).toEqual([7, fresh.id]);
  });
});
