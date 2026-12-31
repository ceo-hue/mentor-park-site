import { afterEach, expect, it, vi } from "vitest";
import { GET } from "@/app/support/spaces/rooms/route";
import { groupRooms, kindOf, rangeOf, sizeText, spaceName, wonText } from "@/app/support/spaces/range";
import { buildings, spaceList, type Room } from "./spaces";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ unstable_cache: (fn: unknown) => fn }));
afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

it("센터와 건물 번호를 대조해 중복 호실을 한 번씩만 보여 준다", async () => {
  vi.stubEnv("KSTARTUP_API_KEY", "test-key");
  const center = { cntr_id: 1, cntr_nm: "A & B 센터", regin_clss: "전남광주통합특별시", buld_id: 4,
    addr: "전남광주통합특별시 광산구 산단로", hmpg: "javascript:alert(1)" };
  const room = { ...center, spce_id: 42, rent: 0, guam: null, spce_nm: "회의실" };
  vi.stubGlobal("fetch", vi.fn(async (path: string) => {
    const url = new URL(path);
    if (url.pathname.endsWith("/getCenterList")) return Response.json({ matchCount: 1, data: [center] });
    // 센터를 열 때마다 묻지 않고 전국의 호실을 한꺼번에 받는다
    expect(url.searchParams.get("cond[cntr_nm::LIKE]")).toBeNull();
    const data = url.searchParams.get("page") === "1" ? [room, room] :
      [{ ...room, buld_id: 6, cntr_id: 2, spce_id: 43 }, { ...room, buld_id: 5, spce_id: 44 }];
    return Response.json({ matchCount: 4, data });
  }));
  expect(await buildings()).toMatchObject([{ region: "광주", home: "" }]);
  const response = await GET(new Request("https://onairplanet.com/support/spaces/rooms?building=4&ready"));
  expect(await response.json()).toMatchObject([{ name: "회의실", rent: 0, deposit: null }]);
});

it("등록되지 않은 입력으로 공공 API를 호출하지 않는다", async () => {
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  const response = await GET(new Request("https://onairplanet.com/support/spaces/rooms?building=abc"));
  expect(response.status).toBe(400);
  expect(fetch).not.toHaveBeenCalled();
});

const centre = (over: object) => ({ cntr_id: 1, cntr_nm: "센터", regin_clss: "서울특별시", buld_id: 1, addr: "", ...over });
it("본부가 서울이어도 주소가 있는 지역에 놓는다", async () => {
  vi.stubEnv("KSTARTUP_API_KEY", "test-key");
  const data = ["대구 달서구 달서대로 559", "경남 마산시 중앙동2가", "세종특별자치시 장군면 대학길 300", "전라북도 전주시 완산구 홍산로 249", ""].map((addr, i) => centre({ buld_id: i + 1, addr }));
  vi.stubGlobal("fetch", vi.fn(async () => Response.json({ matchCount: data.length, data })));
  const placed = (await buildings()).sort((a, b) => a.id - b.id).map(b => [b.region, b.district]);
  expect(placed).toEqual([["대구", "달서구"], ["경남", "창원시"], ["세종", ""], ["전북", "전주시"], ["서울", ""]]);
});

it("홈페이지를 옮긴 센터는 새 주소로 잇는다", async () => {
  vi.stubEnv("KSTARTUP_API_KEY", "test-key");
  const data = [centre({ hmpg: "http://sssc.co.kr/sssc/" }), centre({ buld_id: 2, hmpg: "http://gibf.or.kr/" })];
  vi.stubGlobal("fetch", vi.fn(async () => Response.json({ matchCount: 2, data })));
  expect((await buildings()).sort((a, b) => a.id - b.id).map(b => b.home)).toEqual(["https://sssc.kr/", "http://gibf.or.kr/"]);
});

it("같은 센터가 같은 주소로 두 번 올라 있으면 빈 줄만 뺀다", async () => {
  vi.stubEnv("KSTARTUP_API_KEY", "test-key");
  const hall = "경남 김해시 주촌면 골든루트로 80-16", data = [
    centre({ buld_id: 1, addr: hall, buld_nm: "본관", spce_cnt: 22 }), centre({ buld_id: 2, addr: hall + " ", buld_nm: "본 관", spce_cnt: 0 }),
    centre({ buld_id: 7, addr: hall, buld_nm: "센터", spce_cnt: 0 }), centre({ buld_id: 8, addr: hall, buld_nm: "별관", spce_cnt: 0 }),
    centre({ buld_id: 3, addr: "경남 김해시 다른길 1", spce_cnt: 0 }), centre({ buld_id: 4, addr: hall, cntr_nm: "다른 센터", spce_cnt: 0 }),
    centre({ buld_id: 5, spce_cnt: 3 }), centre({ buld_id: 6, spce_cnt: 0 })];
  vi.stubGlobal("fetch", vi.fn(async () => Response.json({ matchCount: data.length, data })));
  expect((await buildings()).map(b => b.id).sort()).toEqual([1, 3, 4, 5, 6, 8]);
});

it("호실을 받지 못해도 센터 목록은 보이고, 거절된 뒤에는 바로 다시 묻지 않는다", async () => {
  vi.stubEnv("KSTARTUP_API_KEY", "test-key");
  const fetch = vi.fn(async (path: string) => path.includes("getCenterList")
    ? Response.json({ matchCount: 1, data: [centre({ addr: "서울 강남구 역삼로 165" })] }) : new Response(null, { status: 429 }));
  vi.stubGlobal("fetch", fetch);
  expect(await spaceList()).toMatchObject([{ district: "강남구", rent: undefined }]);
  const asked = fetch.mock.calls.length;
  expect((await GET(new Request("https://onairplanet.com/support/spaces/rooms?building=1"))).status).toBe(503);
  expect(fetch.mock.calls.length).toBeLessThanOrEqual(asked + 1);
});

const r = (over: Partial<Room>): Room => ({ id: 1, buildingId: 1, name: "101", type: "호실형", area: 33, deposit: 0, rent: 57000, status: "", ...over });
it("면적과 비용이 같은 호실을 묶고, 0으로 비워 둔 칸은 값으로 쓰지 않는다", () => {
  const rooms = [r({}), r({ id: 2, name: "102" }), r({ id: 3, name: "201", area: 0, rent: 0 }), r({ id: 4, name: "좌석 1", type: "좌석형", area: 629, rent: null }), r({ id: 5, name: "301", area: 66, status: "내부예약가능" }), r({ id: 6, status: "예약불가", name: "103" })];
  expect(groupRooms(rooms).map(g => [g.names.length, g.area, g.rent, g.seat, g.open])).toEqual([
    [1, 66, 57000, false, true], [3, 33, 57000, false, false], [1, undefined, undefined, false, false], [1, undefined, undefined, true, false]]);
  expect(rangeOf(rooms)).toEqual({ size: [33, 66], rent: 57000, open: 1 });
  expect(rangeOf([])).toEqual({ size: undefined, rent: undefined, open: undefined });
});

it("금액과 면적을 읽기 쉽게 적는다", () => {
  expect([9167, 57000, 100000, 1234567].map(wonText)).toEqual(["9,167원", "5만 7,000원", "10만원", "123만 4,567원"]);
  expect([sizeText([33.2, 33.4]), sizeText([7, 40])]).toEqual(["33㎡", "7~40㎡"]);
  expect([kindOf("창업보육센터"), kindOf("국가철도공단")]).toEqual(["창업보육센터", "기타"]);
});

it("센터 이름을 되풀이하는 건물 이름은 빼고, 다른 건물만 덧붙인다", () => {
  const to = (name: string, building: string) => spaceName({ name, building });
  expect(to("충북대학교 창업보육센터", "충북대학교 창업보육건물")).toBe("충북대학교 창업보육센터");
  expect(to("강남대학교 창업보육센터", "강남대 창업보육건물")).toBe("강남대학교 창업보육센터");
  expect(to("대전창조경제혁신센터", "대전스타트업파크(전체)")).toBe("대전창조경제혁신센터 · 대전스타트업파크(전체)");
  expect(to("배재대학교 창업보육센터", "배재대학교 대덕산학협력관")).toBe("배재대학교 창업보육센터 · 대덕산학협력관");
  expect(to("센터", "")).toBe("센터");
});

it("중간에 거절되면 받은 데까지 두고, 쉬었다가 다시 받아 채운다", async () => {
  // 앞의 시험에서 거절된 뒤의 쉬는 시간이 지난 때
  vi.useFakeTimers({ now: Date.now() + 3_600_000, shouldAdvanceTime: true, advanceTimeDelta: 200 });
  vi.stubEnv("KSTARTUP_API_KEY", "test-key");
  const rows = Array.from({ length: 5 }, (_, i) => ({ spce_id: i + 1, buld_id: 1, cntr_id: 1, spce_nm: String(i), spce_type_nm: "호실형", excuse_ar: 10 + i, rent: 1000 }));
  const asked: number[] = [];
  let stop = 3;
  vi.stubGlobal("fetch", vi.fn(async (path: string) => {
    if (path.includes("getCenterList")) return Response.json({ matchCount: 1, data: [centre({ addr: "서울 강남구 역삼로 165" })] });
    // 2000줄을 청해도 한 번에 2줄만 주는 경우
    const page = Number(new URL(path).searchParams.get("page")); asked.push(page);
    return page === stop ? new Response(null, { status: 429 }) : Response.json({ matchCount: rows.length, data: rows.slice(page * 2 - 2, page * 2) });
  }));
  expect(await spaceList()).toMatchObject([{ size: undefined }]);
  stop = 0; vi.setSystemTime(Date.now() + 61_000);
  expect(await spaceList()).toMatchObject([{ size: [10, 14], rent: 1000 }]);
  expect(asked).toEqual([1, 2, 3, 1, 2, 3]);
});

it("중장년 기술창업센터의 좌석은 무료로, 알 수 없는 호실과 다른 유형은 그대로 둔다", () => {
  const senior = "중장년기술창업센터", seat = r({ type: "좌석형", rent: 0 }), hall = r({ id: 2, name: "회의실", area: 200, rent: null });
  expect(rangeOf([seat], senior)).toMatchObject({ seats: true, free: "무료" });
  expect(rangeOf([seat, hall], senior)).toMatchObject({ seats: undefined, free: "좌석 무료", size: [200, 200] });
  expect(rangeOf([hall], senior).free).toBe("무료");
  expect(rangeOf([seat], "1인창조기업지원센터").free).toBeUndefined();
  expect(rangeOf([], senior).free).toBeUndefined();
  expect(groupRooms([seat, hall], senior).map(g => [g.seat, g.free])).toEqual([[false, false], [true, true]]);
  expect(groupRooms([{ ...seat, deposit: 200000 }], senior)[0]).toMatchObject({ free: true, deposit: 200000 });
});
