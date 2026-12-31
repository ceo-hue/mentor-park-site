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

/** 자료에 아직 예전 주소로 남아 있는 센터 */
const movedHome: [RegExp, string][] = [[/^https?:\/\/(www\.)?sssc\.co\.kr/i, "https://sssc.kr/"]];

function homepage(value: unknown) {
  const given = text(value), raw = movedHome.find(([old]) => old.test(given))?.[1] ?? given;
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

type Method = "getCenterList" | "getCenterSpaceList";
// 짧은 사이에 몰아서 물으면 1분쯤 거절된다(429). 거절되면 쉬었다가, 받은 쪽은 두고 이어서 받는다
const resting = { all: 0, one: 0 };
let asked = 0;

async function ask(method: Method, page: number, size: number, center?: string) {
  const which = center ? "one" : "all";
  if (Date.now() < resting[which]) throw Error("Space API resting");
  try {
    const key = process.env.KSTARTUP_API_KEY?.trim();
    if (!key) throw Error("Missing data portal key");
    const wait = asked + 300 - Date.now();
    asked = Math.max(Date.now(), asked + 300);
    if (wait > 0) await new Promise(done => setTimeout(done, wait));
    const params = new URLSearchParams({
      serviceKey: decodeURIComponent(key), returnType: "json", page: String(page), perPage: String(size),
    });
    if (center) params.set("cond[cntr_nm::LIKE]", center);
    const response = await fetch("https://apis.data.go.kr/B552735/kisedSlpService/" + method + "?" + params,
      { cache: "no-store", signal: AbortSignal.timeout(20000) });
    if (!response.ok) throw Error("Space API HTTP " + response.status);
    const { data, matchCount } = await response.json();
    if (!Array.isArray(data) || !Number.isInteger(matchCount)) throw Error("Invalid space response");
    return { data: data as Row[], total: matchCount as number };
  } catch (error) {
    resting[which] = Date.now() + 60_000;
    console.warn("[spaces]", method, which, page, error instanceof Error ? error.message : "failed");
    throw error;
  }
}

/** 몇 쪽 안 되는 것을 끝까지 */
async function collect(method: Method, center?: string) {
  const rows: Row[] = [];
  for (let page = 1; page <= 10; page++) {
    const { data, total } = await ask(method, page, 500, center);
    rows.push(...data);
    if (rows.length >= total) return rows;
    if (!data.length) break;
  }
  throw Error("Incomplete space response");
}

/** 같은 센터가 같은 주소로 두 번 올라 있으면 공간이 없는 줄은 뺀다. 같은 주소의 다른 건물은 그대로 둔다 */
function withoutEmptyTwins(list: Building[]) {
  const plain = (s: string) => s.replace(/\s/g, ""), place = (b: Building) => plain(b.name + "|" + b.address);
  const filled = list.filter(b => b.count);
  /** 건물 이름 자리에 센터 이름을 적은 줄은 어느 건물인지 적지 않은 것과 같다 */
  const unnamed = (b: Building) => !b.building || plain(b.building) === plain(b.name);
  return list.filter(b => b.count || !b.address || !filled.some(f => place(f) === place(b) && (unnamed(b) || plain(f.building) === plain(b.building))));
}

export const buildings = unstable_cache(async () => {
  const rows = await collect("getCenterList");
  const result = new Map<number, Building>();
  for (const row of rows) {
    const item = building(row);
    if (item.name && item.id > 0 && item.centerId > 0) result.set(item.id, item);
  }
  if (!result.size) throw Error("No centers");
  return withoutEmptyTwins(Array.from(result.values())).sort((a, b) => a.name.localeCompare(b.name, "ko"));
}, ["startup-buildings-v5"], { revalidate: 86400 });

type Kept = [building: number, id: number, name: string, type: string, area: number | null, deposit: number | null, rent: number | null, status: string];
const roomOf = ([buildingId, id, name, type, area, deposit, rent, status]: Kept): Room => ({ id, buildingId, name, type, area, deposit, rent, status });

/** 전국 호실의 한 쪽. 쪽마다 하루 동안 두어, 중간에 거절되어도 다음에는 남은 쪽만 묻는다 */
const roomPage = unstable_cache(async (page: number) => {
  const { data, total } = await ask("getCenterSpaceList", page, 2000);
  if (!data.length) throw Error("Empty space page");
  const rooms = data.map((row): Kept => { const r = room(row); return [r.buildingId, r.id, r.name, r.type, r.area, r.deposit, r.rent, r.status]; });
  return { rooms, total };
}, ["startup-room-page-v1"], { revalidate: 86400 });

/** 전국의 호실. 아직 다 받지 못했으면 null */
async function everyRoom(): Promise<Kept[] | null> {
  // 여러 건물이 있는 센터는 같은 호실이 건물 수만큼 응답에 반복된다.
  const result = new Map<string, Kept>(), until = Date.now() + 35_000;
  try {
    const first = await roomPage(1), last = Math.ceil(first.total / first.rooms.length);
    for (let page = 1; page <= last; page++) {
      if (Date.now() > until) return null;
      for (const r of (page === 1 ? first : await roomPage(page)).rooms) if (r[1] > 0) result.set(r[0] + "/" + r[1], r);
    }
  } catch { return null; }
  return result.size ? [...result.values()] : null;
}

/** 전체를 아직 받지 못했을 때는 그 센터만 묻는다 */
const centerRooms = unstable_cache(async (centerId: number, name: string) => {
  const result = new Map<string, Room>();
  for (const row of await collect("getCenterSpaceList", name)) {
    if (Number(row.cntr_id) !== centerId) continue;
    const item = room(row);
    if (item.id > 0) result.set(item.buildingId + "/" + item.id, item);
  }
  return Array.from(result.values());
}, ["startup-rooms-v1"], { revalidate: 86400 });

/** ready: 목록에 면적이나 임대료가 이미 보이는 곳. 전체를 받아 둔 것에서 찾는다 */
export async function roomsOf(building: Building, ready = false) {
  const every = ready ? await everyRoom() : null;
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
  return items.map(b => ({ ...b, ...rangeOf(by.get(b.id) ?? [], b.category) }));
}
export type Space = Awaited<ReturnType<typeof spaceList>>[number];
