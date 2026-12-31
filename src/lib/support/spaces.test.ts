import { afterEach, expect, it, vi } from "vitest";
import { GET } from "@/app/support/spaces/rooms/route";
import { buildings } from "./spaces";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ unstable_cache: (fn: unknown) => fn }));
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

it("센터와 건물 번호를 대조해 중복 호실을 한 번씩만 보여 준다", async () => {
  vi.stubEnv("KSTARTUP_API_KEY", "test-key");
  const center = { cntr_id: 1, cntr_nm: "A & B 센터", regin_clss: "전남광주통합특별시", buld_id: 4,
    addr: "전남광주통합특별시 광산구 산단로", hmpg: "javascript:alert(1)" };
  const room = { ...center, spce_id: 42, rent: 0, guam: null, spce_nm: "회의실" };
  vi.stubGlobal("fetch", vi.fn(async (path: string) => {
    const url = new URL(path);
    if (url.pathname.endsWith("/getCenterList")) return Response.json({ matchCount: 1, data: [center] });
    expect(url.searchParams.get("cond[cntr_nm::LIKE]")).toBe(center.cntr_nm);
    const data = url.searchParams.get("page") === "1" ? [room, room] :
      [{ ...room, cntr_id: 2, spce_id: 43 }, { ...room, buld_id: 5, spce_id: 44 }];
    return Response.json({ matchCount: 4, data });
  }));
  expect(await buildings()).toMatchObject([{ region: "광주", home: "" }]);
  const response = await GET(new Request("https://onairplanet.com/support/spaces/rooms?building=4"));
  expect(await response.json()).toMatchObject([{ name: "회의실", rent: 0, deposit: null }]);
});

it("등록되지 않은 입력으로 공공 API를 호출하지 않는다", async () => {
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  const response = await GET(new Request("https://onairplanet.com/support/spaces/rooms?building=abc"));
  expect(response.status).toBe(400);
  expect(fetch).not.toHaveBeenCalled();
});
