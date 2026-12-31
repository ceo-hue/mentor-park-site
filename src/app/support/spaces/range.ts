import type { Room } from "@/lib/support/spaces";

/** 자리 하나를 빌리는 곳은 방 전체의 면적이 적혀 있다 */
export const isSeat = (r: Pick<Room, "type">) => r.type.includes("좌석");
/** 예약불가와 빈칸이 대부분이다. 된다고 적힌 것만 알린다 */
export const isOpen = (r: Pick<Room, "status">) => r.status.includes("가능") && !r.status.includes("불가");
const least = (list: number[]) => list.length ? Math.min(...list) : undefined;

/**
 * 중장년 기술창업센터의 좌석은 무료다. 자료에는 임대료가 0이거나 비어 있다.
 * 좌석이 있는 센터의 따로 적힌 호실(회의실 등)은 알 수 없어 넣지 않는다. 센터 전체를 호실로 올린 곳은 좌석과 같게 본다
 */
function freeIn(rooms: Room[], category: string) {
  const senior = category === "중장년기술창업센터", seats = rooms.some(isSeat);
  return (r: Room) => senior && !r.rent && (isSeat(r) || !seats);
}

export function rangeOf(rooms: Room[], category = "") {
  const free = rooms.filter(freeIn(rooms, category)).length;
  const areas = rooms.filter(r => !isSeat(r)).flatMap(r => r.area ? [r.area] : []);
  return {
    size: areas.length ? [Math.min(...areas), Math.max(...areas)] as [number, number] : undefined,
    rent: least(rooms.flatMap(r => r.rent ? [r.rent] : [])),
    open: rooms.filter(isOpen).length || undefined,
    seats: rooms.length > 0 && rooms.every(isSeat) || undefined,
    free: !free ? undefined : free === rooms.length ? "무료" : "좌석 무료",
  };
}

/** 면적과 비용이 같은 호실은 한 줄로 묶는다. 작은 곳부터, 예약되는 곳은 맨 앞 */
export function groupRooms(rooms: Room[], category = "") {
  const freeOf = freeIn(rooms, category);
  const groups = new Map<string, { key: string; seat: boolean; open: boolean; free: boolean; area?: number; rent?: number; deposit?: number; names: string[] }>();
  for (const r of rooms) {
    const seat = isSeat(r), open = isOpen(r), free = freeOf(r), area = seat ? undefined : r.area || undefined, rent = r.rent || undefined, deposit = r.deposit || undefined;
    const key = [seat, open, free, area, rent, deposit].join("|"), had = groups.get(key), name = r.name || "이름 미등록";
    if (had) had.names.push(name); else groups.set(key, { key, seat, open, free, area, rent, deposit, names: [name] });
  }
  return [...groups.values()].sort((a, b) => Number(b.open) - Number(a.open) || Number(a.seat) - Number(b.seat) || (a.area ?? 1e9) - (b.area ?? 1e9) || (a.rent ?? 1e12) - (b.rent ?? 1e12));
}

/** 35460 → 3만 5,460원 */
export function wonText(n: number) {
  const man = Math.floor(n / 10000), rest = Math.round(n % 10000);
  return (man ? man.toLocaleString("ko-KR") + "만" + (rest ? " " : "") : "") + (rest || !man ? rest.toLocaleString("ko-KR") : "") + "원";
}
export const pyeong = (area: number) => Math.max(1, Math.round(area / 3.3058)) + "평";
const whole = (n: number) => Math.round(n).toLocaleString("ko-KR");
export const sizeText = ([from, to]: [number, number]) => whole(from) === whole(to) ? whole(from) + "㎡" : `${whole(from)}~${whole(to)}㎡`;

/** 센터 유형. 자료에 몇 곳뿐인 것은 기타로 모은다 */
export const spaceKinds = ["창업보육센터", "1인창조기업지원센터", "창조경제혁신센터", "중장년기술창업센터", "여성기업종합지원센터", "기타"] as const;
export type SpaceKind = (typeof spaceKinds)[number];
export const kindOf = (category: string): SpaceKind => spaceKinds.find(k => k === category) ?? "기타";
export const kindName: Record<SpaceKind, string> = {
  창업보육센터: "창업보육센터", "1인창조기업지원센터": "1인 창조기업", 창조경제혁신센터: "창조경제혁신센터",
  중장년기술창업센터: "중장년 창업", 여성기업종합지원센터: "여성기업", 기타: "기타",
};

/** 센터 이름 뒤에 건물을 덧붙인다. 센터 이름을 되풀이할 뿐인 건물 이름은 뺀다 */
export function spaceName({ name, building }: { name: string; building: string }) {
  let rest = building;
  for (const word of name.split(/\s+/)) if (word.length > 1) rest = rest.replace(word, "");
  rest = rest.replace(/^[\s·,-]+|[\s·,-]+$/g, "");
  // "강남대 창업보육건물"처럼 줄여 쓴 것도 같은 이름으로 본다
  let at = 0;
  const left = [...rest.replace(/창업|보육|지원|센터|건물|전체|[()㈜\s]/g, "")];
  if (left.every(c => (at = name.indexOf(c, at) + 1))) return name;
  return name + " · " + rest;
}
