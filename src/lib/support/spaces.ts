import "server-only";
import { unstable_cache } from "next/cache";
import { rangeOf } from "@/app/support/spaces/range";

type Row = Record<string, unknown>;
const text = (value: unknown) => typeof value === "string" ? value.trim().replaceAll("&amp;", "&") : "";
function amount(value: unknown) {
  if (value == null || String(value).trim() === "") return null;
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

function homepage(value: unknown) {
  const raw = text(value);
  if (!raw) return "";
  try {
    const url = new URL(/^www\./i.test(raw) ? "https://" + raw : raw);
    if (["http:", "https:"].includes(url.protocol) && !url.username && !url.password) return url.href;
  } catch { /* 주소 형식이 잘못된 센터는 지도만 표시한다. */ }
  return "";
}

const shortNames: Record<string, string> = {
  충청북도: "충북", 충청남도: "충남", 경상북도: "경북", 경상남도: "경남",
  전라북도: "전북", 전북특별자치도: "전북", 전라남도: "전남",
};

const provinces = /^(서울|부산|대구|인천|광주|대전|울산|세종|경기|강원|충북|충남|전북|전남|경북|경남|제주|충청[남북]도|전라[남북]도|경상[남북]도)/;
/** 이름이 바뀐 시·군·구 */
const moved: Record<string, string> = { 마산시: "창원시", 진해시: "창원시" };

function building(row: Row) {
  const address = text(row.addr).replace(/\s+/g, " ");
  const [first = "", second = ""] = address.split(" ");
  // 본부의 지역이 적힌 지방 센터가 있어 주소를 먼저 믿는다
  const province = provinces.test(address) || first.startsWith("전남광주") ? first : text(row.regin_clss) || first;
  // 창업공간플랫폼은 광주와 전남에 같은 지역 코드를 쓴다.
  const region = province.startsWith("전남광주")
    ? (/^(광주|전남광주통합특별시\s+(동구|서구|남구|북구|광산구)(?:\s|$))/.test(address) ? "광주" : "전남")
    : shortNames[province] ?? province.slice(0, 2);
  return {
    id: Number(row.buld_id), centerId: Number(row.cntr_id), name: text(row.cntr_nm),
    building: text(row.buld_nm), category: text(row.cntr_type_nm), address, region,
    district: region !== "세종" && /[시군구]$/.test(second) ? moved[second] ?? second : "",
    count: amount(row.spce_cnt), home: homepage(row.hmpg),
  };
}
export type Building = ReturnType<typeof building>;

function room(row: Row) {
  return {
    id: Number(row.spce_id), buildingId: Number(row.buld_id), name: text(row.spce_nm),
    type: text(row.spce_type_nm), area: amount(row.excuse_ar), deposit: amount(row.guam),
    rent: amount(row.rent), status: text(row.rsvt_psbl_clss),
  };
}
export type Room = ReturnType<typeof room>;

// 하루에 부를 수 있는 횟수가 정해져 있다. 거절되면 잠시 쉰다
const refused = { all: 0, one: 0 };

async function collect(method: "getCenterList" | "getCenterSpaceList", center?: string) {
  const which = center ? "one" : "all";
  if (Date.now() - refused[which] < (center ? 60_000 : 600_000)) throw Error("Space API resting");
  try { return await read(method, center); } catch (error) {
    refused[which] = Date.now();
    console.warn("[spaces]", method, which, error instanceof Error ? error.message : "failed");
    throw error;
  }
}

async function read(method: "getCenterList" | "getCenterSpaceList", center?: string) {
  const key = process.env.KSTARTUP_API_KEY?.trim();
  if (!key) throw Error("Missing data portal key");
  const rows: Row[] = [];
  const signal = AbortSignal.timeout(center ? 20000 : 45000);
  const ask = async (page: number) => {
    const params = new URLSearchParams({
      serviceKey: decodeURIComponent(key), returnType: "json", page: String(page), perPage: "500",
    });
    if (center) params.set("cond[cntr_nm::LIKE]", center);
    const response = await fetch("https://apis.data.go.kr/B552735/kisedSlpService/" + method + "?" + params,
      { cache: "no-store", signal });
    if (!response.ok) throw Error("Space API HTTP " + response.status);
    const { data, matchCount } = await response.json();
    if (!Array.isArray(data) || !Number.isInteger(matchCount)) throw Error("Invalid space response");
    return { data: data as Row[], total: matchCount as number };
  };
  const first = await ask(1), { total } = first;
  rows.push(...first.data);
  // 한 번에 주는 줄 수는 저쪽이 줄일 수 있어 첫 응답으로 센다. 같은 호실이 건물 수만큼 되풀이되어 전국은 1만 줄이 넘는다
  const last = rows.length ? Math.ceil(total / rows.length) : 1;
  if (last > 100) throw Error(`Too many space pages: ${total} rows`);
  for (let page = 2; page <= last; page += 4) {
    const some = await Promise.all(Array.from({ length: Math.min(4, last - page + 1) }, (_, i) => ask(page + i)));
    for (const { data } of some) rows.push(...data);
  }
  if (rows.length < total) throw Error(`Incomplete space response: ${rows.length}/${total}`);
  return rows;
}

export const buildings = unstable_cache(async () => {
  const rows = await collect("getCenterList");
  const result = new Map<number, Building>();
  for (const row of rows) {
    const item = building(row);
    if (item.name && item.id > 0 && item.centerId > 0) result.set(item.id, item);
  }
  if (!result.size) throw Error("No centers");
  return Array.from(result.values()).sort((a, b) => a.name.localeCompare(b.name, "ko"));
}, ["startup-buildings-v2"], { revalidate: 86400 });

type Kept = [building: number, id: number, name: string, type: string, area: number | null, deposit: number | null, rent: number | null, status: string];
const roomOf = ([buildingId, id, name, type, area, deposit, rent, status]: Kept): Room => ({ id, buildingId, name, type, area, deposit, rent, status });

/** 전국의 호실을 하루에 한 번 한꺼번에 받는다. 센터를 열 때마다 물으면 금세 하루 횟수를 다 쓴다 */
const allRooms = unstable_cache(async (): Promise<Kept[]> => {
  const result = new Map<string, Kept>();
  // 여러 건물이 있는 센터는 같은 호실이 건물 수만큼 응답에 반복된다.
  for (const row of await collect("getCenterSpaceList")) {
    const r = room(row);
    if (r.id > 0) result.set(r.buildingId + "/" + r.id, [r.buildingId, r.id, r.name, r.type, r.area, r.deposit, r.rent, r.status]);
  }
  if (!result.size) throw Error("No rooms");
  return [...result.values()];
}, ["startup-every-room-v1"], { revalidate: 86400 });

/** 받지 못했으면 한 시간 동안은 어느 서버도 다시 묻지 않는다 */
const everyRoom = unstable_cache(() => allRooms().catch(() => null), ["startup-every-room-hour-v1"], { revalidate: 3600 });

/** 전체를 받지 못한 날에는 그 센터만 묻는다 */
const centerRooms = unstable_cache(async (centerId: number, name: string) => {
  const result = new Map<string, Room>();
  for (const row of await collect("getCenterSpaceList", name)) {
    if (Number(row.cntr_id) !== centerId) continue;
    const item = room(row);
    if (item.id > 0) result.set(item.buildingId + "/" + item.id, item);
  }
  return Array.from(result.values());
}, ["startup-rooms-v1"], { revalidate: 86400 });

export async function roomsOf(building: Building) {
  const every = await everyRoom();
  const rooms = every ? every.filter(r => r[0] === building.id).map(roomOf)
    : (await centerRooms(building.centerId, building.name)).filter(r => r.buildingId === building.id);
  return rooms.sort((a, b) => a.name.localeCompare(b.name, "ko", { numeric: true }));
}

/** 목록에 보이는 창업 공간. 호실을 받은 날에는 면적과 임대료의 범위를 함께 */
export async function spaceList() {
  const items = await buildings();
  const by = new Map<number, Room[]>();
  for (const kept of await everyRoom() ?? []) {
    const r = roomOf(kept), had = by.get(r.buildingId);
    if (had) had.push(r); else by.set(r.buildingId, [r]);
  }
  return items.map(b => ({ ...b, ...rangeOf(by.get(b.id) ?? []) }));
}
export type Space = Awaited<ReturnType<typeof spaceList>>[number];
