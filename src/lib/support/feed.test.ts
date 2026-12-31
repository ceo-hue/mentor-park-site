import { describe, expect, it } from "vitest";
import type { Program } from "@/app/support/catalog";
import { bizinfoItems, catalogOf, fromBizinfo, fromKstartup, kstartupPage, mergeFeed, periodOf, stageOf } from "./feed";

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
    const { items } = kstartupPage({ matchCount: 1, data: [{ pbanc_sn: 180001, biz_pbanc_nm: "초기창업 지원", supt_regin: "서울",
      pbanc_rcpt_bgng_dt: "20270101", pbanc_rcpt_end_dt: "20270115", aply_trgt_ctnt: "창업 3년 이내" }] });
    const p = fromKstartup(items[0], "20261218")!;
    expect([p.id, p.region, p.stage, p.end]).toEqual([200_180_001, "서울", "초기", "202701152359"]);
    expect(p.url).toContain("pbancSn=180001");
  });

  it("K-Startup 새 응답의 모양, 지원내용, 창업 기간, 지역, 기관을 읽는다", () => {
    const row = { pbanc_sn: "180002", biz_pbanc_nm: "2027 도약 지원 모집공고", pbanc_rcpt_bgng_dt: "2027-01-01", pbanc_rcpt_end_dt: "2027-01-15",
      pbanc_ntrp_nm: "경남창조경제혁신센터", sprv_inst: "공공기관", biz_prch_dprt_nm: "창업지원팀", prch_cnpl_no: "0550000000", supt_regin: "경상남도",
      biz_enyy: "3년미만,5년미만,7년미만", supt_biz_clsfc: "시설ㆍ공간ㆍ보육", support_ctnt: "최대 1억 원", pbanc_ctnt: "공고 본문", aply_trgt_ctnt: "법인", aply_excl_trgt_ctnt: "체납 기업",
      detl_pg_url: "https://example.com/x" };
    const { items, total } = kstartupPage({ matchCount: 3, data: { item: [row] } });
    expect([items.length, total]).toEqual([1, 3]);
    const p = fromKstartup(items[0], "20261231")!;
    expect(p).toMatchObject({ region: "경남", stage: "초기 · 도약", form: "보육·입주공간", host: "경남창조경제혁신센터", agency: "",
      contact: "창업지원팀 055-000-0000", benefit: "최대 1억 원 / 공고 본문", target: "법인 / 제외 대상: 체납 기업", start: "202701010000" });
    expect(p.url).not.toContain("example.com");
    expect(fromKstartup({ ...row, sprv_inst: "중소벤처기업부" }, "20261231")).toMatchObject({ host: "중소벤처기업부", agency: "경남창조경제혁신센터" });
    expect(["서울특별시", "전라북도", "강원특별자치도", "서울,경기", "전국", "전남광주통합특별시"].map(supt_regin => fromKstartup({ ...row, supt_regin }, "20261231")!.region))
      .toEqual(["서울", "전북", "강원", "전국", "전국", "광주 · 전남"]);
    expect(fromKstartup({ ...row, biz_enyy: "10년미만" }, "20261231")!.stage).toBe("초기 · 도약");
  });

  it("직함은 기관 이름으로 바꾸고, 기관을 뽑는 공고와 통합공고는 넣지 않는다", () => {
    const row = { pbanc_sn: 9, biz_pbanc_nm: "입주기업 모집 공고" };
    const host = (pbanc_ntrp_nm: string) => fromKstartup({ ...row, pbanc_ntrp_nm }, "20261231")!.host;
    expect(["중소벤처기업부장", "중소벤처기업부 장관", "광진구청장", "(재)창원산업진흥원장", "한동대학교 총장", "대·중소기업·농어업협력재단 사무총장", "서울기후테크산업지원센터장", "한국벤처시장", "Minister of SMEs and Startups"].map(host))
      .toEqual(["중소벤처기업부", "중소벤처기업부", "광진구청", "(재)창원산업진흥원", "한동대학교", "대·중소기업·농어업협력재단", "서울기후테크산업지원센터", "한국벤처시장", "중소벤처기업부"]);
    const kept = (biz_pbanc_nm: string) => !!fromKstartup({ ...row, biz_pbanc_nm }, "20261231");
    expect(["2027년 제조 창업 활성화 지원사업 주관기관 모집 공고", "「모두의 창업 프로젝트」 멘토기관 모집 수정공고", "민간전문운영사(액셀러레이터) 모집공고", "협업기관(제조 전문기업) 모집 공고",
      "2027년 중앙부처 및 지방정부 창업지원사업 통합공고"].map(kept)).toEqual(Array(5).fill(false));
    expect(["부산글로벌테크비즈센터 입주기관(기업) 모집공고", "창창 창업 멘토단 운영사업 참여 창업가 모집", "2026년 팁스(TIPS) 창업기업 지원계획 수정 공고"].map(kept)).toEqual(Array(3).fill(true));
    expect(fromKstartup({ ...row, biz_pbanc_nm: "팁스(TIPS) 창업기업 지원", supt_biz_clsfc: "사업화" }, "20261231")!.form).toBe("사업화패키지");
    // 공식 분류가 이름보다 먼저다. 비어 있을 때만 이름에서 읽는다.
    const rent = { ...row, biz_pbanc_nm: "판교테크노밸리 입주기업 임대보증금 지원사업" };
    expect(fromKstartup({ ...rent, supt_biz_clsfc: "융자ㆍ보증", sprv_inst: "민간" }, "20261231")).toMatchObject({ form: "정책자금·보증", official: "융자·보증", by: "민간" });
    expect(fromKstartup(rent, "20261231")).toMatchObject({ form: "보육·입주공간" });
    const by = (pbanc_ntrp_nm: string) => fromKstartup({ ...rent, sprv_inst: "민간", pbanc_ntrp_nm }, "20261231")!.by;
    expect(["광진구청장", "과학기술정보통신부", "우송대학교", "대·중소기업·농어업협력재단", "서귀포시 스타트업베이 센터", "대구노동권익센터"].map(by)).toEqual(Array(6).fill(undefined));
    expect(["(주)스파크랩", "주식회사 다임", "(주)엠비즈플래닛 산하 인증지원센터", "앤틀러코리아 주식회사", "박준범행정사사무소", "룩픽", "(사)부산경영자총협회"].map(by)).toEqual(Array(7).fill("민간"));
    expect(fromKstartup({ ...rent, sprv_inst: "공공기관" }, "20261231")).not.toHaveProperty("by");
    expect(["사업화", "판로ㆍ해외진출", "멘토링ㆍ컨설팅ㆍ교육", "기술개발(R&D)", "인력"].map(supt_biz_clsfc => fromKstartup({ ...row, biz_pbanc_nm: "공고", supt_biz_clsfc }, "20261231")!.form))
      .toEqual(["사업화패키지", "마케팅·판로", "멘토링·교육", "R&D", "인력양성"]);
  });

  it("K-Startup 오류 응답을 빈 목록으로 넘기지 않는다", () => {
    expect(kstartupPage({ data: [], matchCount: 0 })).toEqual({ items: [], total: 0 });
    expect(() => kstartupPage({ OpenAPI_ServiceResponse: { cmmMsgHeader: { returnAuthMsg: "서비스 접근거부" } } })).toThrow("서비스 접근거부");
    expect(() => kstartupPage("<xml/>")).toThrow("응답 형식");
  });

  it("다른 곳에 올라온 같은 공고는 한 번만, 마감일이나 지역이 다르면 따로 보인다", () => {
    const mine = { ...master, name: "2027년 창업 도약 지원사업", end: "202701151800" };
    const row = { pbanc_sn: 1, biz_pbanc_nm: "[2027년] 창업도약 지원사업 모집공고", supt_regin: "서울", pbanc_rcpt_bgng_dt: "20270101", pbanc_rcpt_end_dt: "20270115" };
    const feed = [row, { ...row, pbanc_sn: 2, pbanc_rcpt_end_dt: "20270120" }, { ...row, pbanc_sn: 3, supt_regin: "부산" }].map(r => fromKstartup(r, "20261231")!);
    expect(catalogOf([mine], feed).map(p => p.id)).toEqual([7, 200_000_002, 200_000_003]);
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
