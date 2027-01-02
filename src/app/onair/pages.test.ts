import { describe, expect, it } from "vitest";
import type { Plaza } from "@/lib/site/onair";
import type { Firm } from "../support/investors/finder";
import { firmRows } from "./firm-rows";
import { noticeWords, plazaPage, type Query } from "./pages";

const notice = { id: 17, name: "시제품 제작 지원", region: "대구", district: "북구", stage: "초기", form: "사업화", host: "중기부", agency: "-", contact: "053-000-0000", target: "예비창업자",
  benefit: "최대 5천만원 | 개요: 긴 설명", period: "2026.12.1 ~ 2027.1.6", url: "https://example.kr/a</script>", source: "", start: "202612010000", end: "202701061700" };
const data = { minute: "202612301200", programs: [notice], mentors: [{ slug: "a", name: "가", title: "", photo: "", summary: "", tags: [] }], events: [
  { key: "fair", name: "창업 행사", line: "", when: "", date: "2026-12-09", state: "past", ended: true, featured: false, href: "/events/fair", external: false, poster: "", place: "", tickets: null, mentors: [] },
  { key: "record-0", name: "지난 강의", line: "", when: "", date: "2023", state: "past", ended: true, featured: false, href: "https://example.kr", external: true, poster: "", place: "", tickets: null, mentors: [] },
] } as unknown as Plaza;
const post = { id: "abcdefgh1", title: "첫 고객 만나기", body: "글의 내용", by: "", at: Date.UTC(2026, 11, 30), same: 2, count: 1 };
const of = (query: Query, found: typeof post | null = null) => plazaPage(query, { data, investorCount: 970, post: found });
const canonical = (query: Query, found?: typeof post) => of(query, found).metadata.alternates?.canonical;

describe("광장의 검색 정보", () => {
  it("메뉴, 공고, 프로그램, 글마다 대표 주소가 다르고 이름도 겹치지 않는다", () => {
    const queries: Query[] = [{}, { tab: "support" }, { tab: "support", group: "investors" }, { tab: "support", notice: "17" }, { tab: "event" }, { tab: "talk" }, { tab: "mentor" }];
    expect(queries.map(q => canonical(q))).toEqual(["/", "/?tab=support", "/?tab=support&group=investors", "/?tab=support&notice=17", "/?tab=event", "/?tab=talk", "/?tab=mentor"]);
    expect(new Set(queries.map(q => of(q).metadata.title)).size).toBe(queries.length);
    expect(new Set(queries.map(q => of(q).metadata.description)).size).toBe(queries.length);
    expect(canonical({ tab: "event", program: "fair" })).toBe("/events/fair");
    expect(canonical({ tab: "event", program: "record-0" })).toBe("/?tab=event&program=record-0");
    expect(canonical({ tab: "talk", post: post.id }, post)).toBe("/?tab=talk&post=" + post.id);
  });
  it("접수가 끝났거나 없는 공고, 모르는 메뉴는 그 목록의 주소로 모은다", () => {
    expect(canonical({ tab: "support", notice: "999" })).toBe("/?tab=support");
    expect(canonical({ tab: "toString" })).toBe("/");
    expect(canonical({ tab: "search", q: "창업" })).toBe("/");
  });
  it("MY, 숨기거나 지운 글은 검색에 싣지 않는다", () => {
    for (const q of [{ tab: "saved" }, { tab: "info" }, { tab: "talk", post: "gone12345" }]) expect(of(q).metadata.robots).toMatchObject({ index: false });
  });
  it("공고의 요약은 자료에 있는 것만 담고 연락처는 넣지 않는다", () => {
    const { metadata, ld } = of({ tab: "support", notice: "17" });
    expect(metadata.title).toBe("시제품 제작 지원 · 대구 북구 | 온에어플래닛");
    expect(metadata.description).toBe("지원 내용: 최대 5천만원. 대상: 예비창업자. 접수: 2026.12.1 ~ 2027.1.6. 기관: 중기부. 온에어플래닛 정리");
    expect(ld[0]).toMatchObject({ "@type": "GovernmentService", offers: { availabilityStarts: "2026-12-01T00:00:00+09:00", availabilityEnds: "2027-01-06T17:00:00+09:00" }, provider: { name: "중기부" } });
    expect(JSON.stringify(ld)).not.toContain("053-");
  });
  it("어느 화면이든 온에어플래닛이 누구인지와 그 화면을 펴낸 곳을 함께 전한다", () => {
    for (const q of [{}, { tab: "support" }, { tab: "support", group: "investors" }, { tab: "support", group: "spaces" }, { tab: "support", notice: "17" }, { tab: "event" }, { tab: "talk" }, { tab: "mentor" }] as Query[]) {
      const { ld, metadata } = of(q);
      expect(ld).toContainEqual(expect.objectContaining({ "@type": "Organization", name: "온에어플래닛", slogan: "창업자의 아이디어가 ON AIR 할 때까지" }));
      expect(metadata.description).toContain("온에어플래닛");
    }
  });
  it("투자사 한 곳도 광장의 주소를 갖고, 운영하는 것과 정리한 곳을 함께 전한다", () => {
    const f: Firm = { id: 7, name: "가나벤처스", kinds: ["ac"], region: "서울", home: "https://example.kr/", fields: ["바이오·헬스"] };
    const [firm] = firmRows([f], { "가나벤처스": [{ title: "가나 배치", summary: "초기 팀을 돕습니다.", url: "/?tab=support&notice=17", status: "접수 중" }, { title: "지난 배치", summary: "", url: "https://example.kr/old", status: "마감" }] }, [], "2026-12-15");
    const { metadata, ld } = plazaPage({ tab: "support", group: "investors", firm: "7" }, { data, investorCount: 1, firm });
    expect(metadata.alternates?.canonical).toBe("/?tab=support&group=investors&firm=7");
    expect(metadata.description).toBe("가나벤처스. 서울 액셀러레이터. 투자 분야: 바이오·헬스. 운영: 가나 배치. 온에어플래닛 정리");
    const list = ld.find(x => (x as { "@type": string })["@type"] === "ItemList");
    expect(JSON.stringify(list)).toContain("/?tab=support&notice=17");
    expect(JSON.stringify(list)).not.toContain("지난 배치");
  });
  it("공고는 원문, 받아 온 곳과 날짜를 적고, 날짜가 자료에 없으면 적지 않는다", () => {
    const from = (source: string) => plazaPage({ tab: "support", notice: "17" }, { data: { ...data, programs: [{ ...data.programs[0], source }] }, investorCount: 1 });
    const known = from("K-Startup (자동 수집 2027-01-02)");
    expect(known.metadata.description).toMatch(/온에어플래닛 정리 \(K-스타트업, 2027\.1\.2 확인\)$/);
    expect(known.ld).toContainEqual(expect.objectContaining({ "@type": "WebPage", dateModified: "2027-01-02", isBasedOn: "https://example.kr/a</script>" }));
    expect(JSON.stringify(from("판판대로 지원사업 안내 (2026. 8. 24. 기준)").ld)).not.toContain("dateModified");
  });
  it("지금 목록에 없는 공고도 상태를 먼저 말하며 열고, 마감된 것은 검색에 싣지 않는다", () => {
    const shown = (change: object) => plazaPage({ tab: "support", notice: "99" }, { data, investorCount: 1, other: { ...data.programs[0], id: 99, ...change } }).metadata;
    const closed = shown({ end: "202001010000" }), soon = shown({ start: "209901010000", end: "209902010000" });
    expect(closed.description).toMatch(/^마감\. /);
    expect(closed.robots).toEqual({ index: false, follow: true });
    expect(soon.description).toMatch(/^접수 예정\. /);
    expect(soon.robots).toBeUndefined();
    expect(soon.alternates?.canonical).toBe("/?tab=support&notice=99");
  });
  it("받는 것과 접수 기간이 자료에 없는 공고는 이름과 올린 날로 구분한다", () => {
    const bare = { ...data.programs[0], name: "AI바우처 공급기업 모집 공고", benefit: "2026-12-30 게시 · 인공지능데이터진흥과. 지원 대상과 접수 기간은 공고문을 확인해 주세요.", target: "공고문 확인", period: "원문에서 확인",
      host: "과학기술정보통신부", agency: "", msit: { number: 1, posted: "2026-12-30", department: "인공지능데이터진흥과" } };
    expect(noticeWords(bare)).toBe("AI바우처 공급기업 모집 공고. 게시: 2026.12.30. 기관: 과학기술정보통신부 인공지능데이터진흥과");
  });
});
