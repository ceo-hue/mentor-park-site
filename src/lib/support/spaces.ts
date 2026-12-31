import "server-only";
import { unstable_cache } from "next/cache";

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

function building(row: Row) {
  const address = text(row.addr).replace(/\s+/g, " ");
  const province = text(row.regin_clss) || address.split(" ")[0];
  // 창업공간플랫폼은 광주와 전남에 같은 지역 코드를 쓴다.
  const region = province.startsWith("전남광주")
    ? (/^(광주|전남광주통합특별시\s+(동구|서구|남구|북구|광산구)(?:\s|$))/.test(address) ? "광주" : "전남")
    : shortNames[province] ?? province.slice(0, 2);
  return {
    id: Number(row.buld_id), centerId: Number(row.cntr_id), name: text(row.cntr_nm),
    building: text(row.buld_nm), category: text(row.cntr_type_nm), address, region,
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

async function collect(method: "getCenterList" | "getCenterSpaceList", center?: string) {
  const key = process.env.KSTARTUP_API_KEY?.trim();
  if (!key) throw Error("Missing data portal key");
  const rows: Row[] = [];
  const signal = AbortSignal.timeout(20000);
  for (let page = 1; page <= 30; page++) {
    const params = new URLSearchParams({
      serviceKey: decodeURIComponent(key), returnType: "json", page: String(page), perPage: "500",
    });
    if (center) params.set("cond[cntr_nm::LIKE]", center);
    const response = await fetch("https://apis.data.go.kr/B552735/kisedSlpService/" + method + "?" + params,
      { cache: "no-store", signal });
    if (!response.ok) throw Error("Space API HTTP " + response.status);
    const { data, matchCount } = await response.json();
    if (!Array.isArray(data) || !Number.isInteger(matchCount)) throw Error("Invalid space response");
    rows.push(...data);
    if (rows.length >= matchCount) return rows;
    if (!data.length) break;
  }
  throw Error("Incomplete space response");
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
}, ["startup-buildings-v1"], { revalidate: 86400 });

export const centerRooms = unstable_cache(async (centerId: number, name: string) => {
  const rows = await collect("getCenterSpaceList", name);
  // 여러 건물이 있는 센터는 같은 호실이 건물 수만큼 응답에 반복된다.
  const result = new Map<string, Room>();
  for (const row of rows) {
    if (Number(row.cntr_id) !== centerId) continue;
    const item = room(row);
    if (item.id > 0) result.set(item.buildingId + "/" + item.id, item);
  }
  return Array.from(result.values()).sort((a, b) => a.name.localeCompare(b.name, "ko", { numeric: true }));
}, ["startup-rooms-v1"], { revalidate: 3600 });
