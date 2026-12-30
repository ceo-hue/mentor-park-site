import data from "./korea.json";
import { cortex } from "./cortex";

/**
 * 별로 그린 대한민국. 브레인(brain.ts)과 같은 방식으로 공고 하나가 별 하나이고,
 * 별은 그 공고의 시·군·구 안에, 전국 · 시·도 공고는 운영기관이 있는 자리에 모여 뜬다 (전국은 금빛).
 * 여러 곳이 나눠 맡는 전국 공고는 지도를 도는 고리의 별이 된다.
 * 좌표는 가운데가 0, 남북 끝이 ±1 (x 동쪽, y 남쪽, z 위). 경계는 scripts/build-korea-map.py 가 만든다.
 */
export type Site = { id: number; links: number[]; region: string; district: string; /** 운영기관의 자리 [시·도, 시·군·구, 기관] */ seat?: string[]; /** 대학: 고리를 두른 별 */ school?: boolean };
export type View = { yaw: number; pitch: number; x: number; y: number; zoom: number };
export type Dot = { x: number; y: number; z: number };
type Star = Dot & { id: number; links: number[]; tone: number; region: string; district: string; ground: number; angle: number; from: Dot; delay: number; /** 한 기관의 몇 번째 별인지: 다가가면 이 방향으로 서로 떨어진다 */ apart?: { x: number; y: number; home: Home }; school?: boolean };
/** 기관의 자리: 별의 수와, 제 시·군·구 안에서 퍼질 수 있는 넓이 */
type Home = { x: number; y: number; n: number; room: number };
type Area = { r: string; d: string; x: number; y: number; rings: number[][] };

export const home: View = { yaw: 0, pitch: .34, x: 0, y: .02, zoom: 1 };
export const nationwide = "전국";
/** 고리의 반지름: 독도와 백령도까지 안에 든다 */
export const orbit = { x: 1.3, y: 1.1 };

const tau = Math.PI * 2;
const unit = 10000;
/** 눈에서 지도까지의 거리: 가까울수록 원근이 세다 */
const depth = 4.4;
const palette = ["#b099ff", "#8a9aff", "#729fff", "#78ccff", "#77fbff", "#53eacd", "#9fffee"];
const gold = palette.length, white = gold + 1;

const lonLat = (lon: number, lat: number) => ({ x: (lon - 127.8) * .81 / 2.75, y: (35.86 - lat) / 2.75 });
/** 이름표 자리: 작은 광역시와 둘러싼 도가 겹치지 않게 정해 둔다 */
const labelAt: Record<string, { x: number; y: number }> = {
  서울: lonLat(127, 37.72), 인천: lonLat(126.18, 37.42), 경기: lonLat(127.36, 37.2), 강원: lonLat(128.3, 37.8),
  세종: lonLat(127.12, 36.72), 대전: lonLat(127.5, 36.27), 충남: lonLat(126.5, 36.4), 충북: lonLat(127.95, 36.86),
  광주: lonLat(126.75, 35.22), 전남: lonLat(126.95, 34.77), 전북: lonLat(127.1, 35.74), 대구: lonLat(128.45, 35.9),
  경북: lonLat(128.75, 36.45), 부산: lonLat(129.25, 35.08), 울산: lonLat(129.48, 35.56), 경남: lonLat(128.12, 35.32),
  제주: lonLat(126.55, 33.38),
};
export const regionNames = Object.keys(labelAt);

/** 자료(2018) 뒤에 이름이 바뀌거나 나뉜 구: [경계를 빌릴 구, 이름표 자리] */
const renamed: Record<string, [string, { x: number; y: number }]> = {
  "인천 제물포구": ["동구", lonLat(126.64, 37.475)], "인천 영종구": ["중구", lonLat(126.5, 37.49)],
  "인천 서해구": ["서구", lonLat(126.67, 37.52)], "인천 검단구": ["서구", lonLat(126.67, 37.6)],
  "인천 미추홀구": ["남구", lonLat(126.66, 37.45)], "부산 진구": ["부산진구", lonLat(129.05, 35.163)],
};

function randomSource() {
  let state = 467;
  return () => {
    state = state * 16807 % 2147483647;
    return state / 2147483647;
  };
}

const lines = data.arcs.map(arc => {
  const out = new Array<number>(arc.length);
  let x = 0, y = 0;
  for (let i = 0; i < arc.length; i += 2) {
    out[i] = (x += arc[i]) / unit;
    out[i + 1] = (y += arc[i + 1]) / unit;
  }
  return out;
});
/** 전국을 한눈에 볼 때 쓰는 가벼운 선: 양 끝을 남기고 촘촘한 점을 던다 */
const coarse = lines.map(line => {
  const out = [line[0], line[1]];
  for (let i = 2; i < line.length - 2; i += 2) {
    if (Math.hypot(line[i] - out[out.length - 2], line[i + 1] - out[out.length - 1]) > .009) out.push(line[i], line[i + 1]);
  }
  out.push(line[line.length - 2], line[line.length - 1]);
  return out;
});
const areas: Area[] = data.areas.map(a => ({ r: a.r, d: a.d, x: a.c[0] / unit, y: a.c[1] / unit, rings: a.rings }));

function inside(area: Area, x: number, y: number) {
  let odd = false;
  for (const ring of area.rings) for (const id of ring) {
    const line = lines[id < 0 ? ~id : id];
    for (let i = 2; i < line.length; i += 2) {
      const ay = line[i - 1], by = line[i + 1];
      if (ay > y !== by > y && x < line[i - 2] + (y - ay) * (line[i] - line[i - 2]) / (by - ay)) odd = !odd;
    }
  }
  return odd;
}

function bounds(list: Area[], main = false) {
  const box = { left: 9, right: -9, top: 9, bottom: -9 };
  for (const area of list) for (const ring of main ? area.rings.slice(0, 1) : area.rings) for (const id of ring) {
    const line = coarse[id < 0 ? ~id : id];
    for (let i = 0; i < line.length; i += 2) {
      box.left = Math.min(box.left, line[i]); box.right = Math.max(box.right, line[i]);
      box.top = Math.min(box.top, line[i + 1]); box.bottom = Math.max(box.bottom, line[i + 1]);
    }
  }
  return box;
}

const areaOf = (region: string, district: string) => {
  const name = renamed[`${region} ${district}`]?.[0] ?? district;
  return areas.find(a => a.r === region && a.d === name);
};
/** 시·군·구 이름표 자리. 지도에 없는 이름이면 undefined */
export function districtAt(region: string, district: string) {
  // 섬까지 합친 가운데가 바다 건너 화성 땅에 놓인다
  if (region === "경기" && district === "안산시") return heartOf(region, district);
  const area = areaOf(region, district);
  return renamed[`${region} ${district}`]?.[1] ?? (area && { x: area.x, y: area.y });
}
export const regionAt = (region: string) => labelAt[region];
/** 한 시·도의 모든 시·군·구 (나뉜 구는 새 이름으로) */
export function districtsIn(region: string) {
  const now = Object.keys(renamed).filter(k => k.startsWith("인천 ") && region === "인천"), old = new Set(now.map(k => renamed[k][0]));
  return [...areas.filter(a => a.r === region && a.d && !old.has(a.d)).map(a => a.d), ...now.map(k => k.split(" ")[1])];
}
/** 지역 하나를 화면에 채울 때의 범위. 먼바다의 섬은 빼고 잡는다 */
export function regionBounds(region: string) {
  return bounds(areas.filter(a => a.r === region && a.d !== "옹진군" && a.d !== "울릉군"), true);
}
/** 시·군·구 하나의 범위 */
export function districtBounds(region: string, district: string) {
  const area = areaOf(region, district);
  return area && bounds([area], true);
}

/** 가까운 지도의 땅: 시·군·구마다 경계선 하나. 좌표는 1만 배의 정수 */
export const outlineUnit = unit;
const trace = (ring: number[]) => ring.flatMap((id, i) => {
  const line = lines[id < 0 ? ~id : id], points: [number, number][] = [];
  for (let k = 0; k < line.length; k += 2) points.push([line[k], line[k + 1]]);
  if (id < 0) points.reverse();
  return i ? points.slice(1) : points;
});
export function outlines() {
  return areas.map(({ r, d, x, y, rings }) => ({
    region: r, district: d, x, y,
    path: rings.map(ring => "M" + trace(ring).map(([a, b]) => Math.round(a * unit) + " " + Math.round(b * unit)).join("L") + "Z").join(""),
  }));
}
/** 한 시·군·구의 경계선들 */
export const ringsOf = (region: string, district: string) => areas.find(a => a.r === region && a.d === outlineOf(region, district))?.rings.map(trace) ?? [];
const hearts = new Map<string, { x: number; y: number }>();
/** 땅 안쪽의 한가운데: 가장 큰 땅에서 경계와 가장 먼 점. 섬이나 바다를 낀 곳도 제 땅 위에 선다 */
export function heartOf(region: string, district: string) {
  const key = region + "|" + district, kept = hearts.get(key);
  if (kept) return kept;
  const size = (ring: [number, number][]) => Math.abs(ring.reduce((n, [x, y], i) => { const [a, b] = ring[(i + 1) % ring.length]; return n + x * b - a * y; }, 0));
  const ring = ringsOf(region, district).sort((a, b) => size(b) - size(a))[0];
  if (!ring) return undefined;
  const gap = (x: number, y: number) => {
    let within = false, near = Infinity;
    ring.forEach(([ax, ay], i) => {
      const [bx, by] = ring[(i + 1) % ring.length], dx = bx - ax, dy = by - ay;
      if (ay > y !== by > y && x < dx * (y - ay) / dy + ax) within = !within;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
      near = Math.min(near, Math.hypot(ax + t * dx - x, ay + t * dy - y));
    });
    return within ? near : -near;
  };
  const xs = ring.map(p => p[0]), ys = ring.map(p => p[1]);
  let left = Math.min(...xs), top = Math.min(...ys), wide = Math.max(...xs) - left, tall = Math.max(...ys) - top;
  let best = { x: left, y: top, far: -Infinity };
  // 성긴 눈금으로 찾고 그 둘레를 다시 촘촘히 찾는다
  for (let round = 0; round < 4; round++) {
    for (let i = 0; i <= 16; i++) for (let j = 0; j <= 16; j++) {
      const x = left + wide * i / 16, y = top + tall * j / 16, far = gap(x, y);
      if (far > best.far) best = { x, y, far };
    }
    wide /= 5; tall /= 5; left = best.x - wide / 2; top = best.y - tall / 2;
  }
  hearts.set(key, best);
  return best;
}
/** 한 시·도의 모든 경계선 */
export const ringsIn = (region: string) => areas.filter(a => a.r === region).flatMap(a => a.rings.map(trace));
/** 자료 뒤에 바뀐 구의 지금 이름. 그대로면 받은 이름, 둘로 나뉘었으면 빈칸 */
export function nowName(region: string, district: string) {
  const now = Object.keys(renamed).filter(k => k.startsWith(region + " ") && renamed[k][0] === district);
  return now.length ? now.length > 1 ? "" : now[0].split(" ")[1] : district;
}
/** 한 점이 놓인 시·군·구 */
export function areaAt(x: number, y: number) {
  const area = areas.find(a => inside(a, x, y));
  return area && { region: area.r, district: nowName(area.r, area.d) };
}
/** 고른 구의 경계를 가진 이름 (자료 뒤에 나뉜 구는 옛 이름) */
export const outlineOf = (region: string, district: string) => renamed[`${region} ${district}`]?.[0] ?? district;

/** 백두대간: 동쪽이 높고 남서쪽으로 휘어 내려간다. 땅의 결이 이 높이를 따른다 */
function ground(x: number, y: number) {
  const ridge = .34 - .42 * Math.max(0, y + .15) - .1 * Math.sin(y * 3);
  return .075 * Math.exp(-(((x - ridge) / .16) ** 2)) * Math.max(0, 1 - Math.max(0, y - .3) * 2.4)
    + .012 * (1 + Math.sin(x * 17 + 2 * Math.sin(y * 9)) * Math.cos(y * 15 - x * 5));
}

/** 다가갈수록 별과 산이 낮아진다: 가까이서는 별이 제 시·군 위에 보여야 한다 */
export const lift = (zoom: number) => 1 / Math.max(1, zoom) ** 1.05;

/** 한 기관의 별 사이 간격(px): 전국에서는 한 점처럼, 다가가면 하나씩 */
const spacing = (radius: number, zoom: number) => Math.min(10, (radius / 300) * zoom ** 1.25);

const apart = ({ apart: a }: Star, step: number) => a ? Math.min(step, a.home.room / Math.sqrt(a.home.n)) : 0;

function sprites() {
  return [...palette, "#ffdf9e", "#ffffff"].map(color => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 64;
    const ctx = canvas.getContext("2d")!;
    const gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    gradient.addColorStop(0, "#ffffff");
    gradient.addColorStop(.07, color);
    gradient.addColorStop(.16, color + "b5");
    gradient.addColorStop(.38, color + "38");
    gradient.addColorStop(1, color + "00");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 64, 64);
    return canvas;
  });
}

/** 별의 몸: 또렷한 점. 가까이서는 겹쳐도 갈라져 보이게 어두운 테를 두른다 */
function bodies(rim: boolean) {
  return [...palette, "#ffdf9e", "#ffffff"].map(color => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 32;
    const ctx = canvas.getContext("2d")!;
    const dot = (style: string, r: number) => { ctx.fillStyle = style; ctx.beginPath(); ctx.arc(16, 16, r, 0, tau); ctx.fill(); };
    if (rim) dot("#070d268c", 15.5);
    dot(color, 10);
    dot("#ffffff8c", 10);
    return canvas;
  });
}

const toneAt = (x: number) => Math.max(0, Math.min(palette.length - 1, Math.floor(3.3 + x * 5)));

export function createKorea(sites: Site[]) {
  const rand = randomSource();
  const lights = sprites();
  const cores = bodies(false), rimmed = bodies(true);
  const dust = Array.from({ length: 700 }, () => ({ x: rand(), y: rand(), size: .25 + rand() ** 4 * 1.3, light: rand() }));

  const crowd = new Map<string, number>();
  const placeOf = (s: Site) => s.seat?.join(" ") ?? s.region + s.district;
  for (const s of sites) crowd.set(placeOf(s), (crowd.get(placeOf(s)) ?? 0) + 1);
  const byRegion = new Map(regionNames.map(r => [r, areas.filter(a => a.r === r)]));
  const regionBox = new Map([...byRegion].map(([r, list]) => [r, bounds(list, true)]));
  const boxes = new Map(areas.map(a => [a, bounds([a])]));
  const within = (a: Area, x: number, y: number) => {
    const b = boxes.get(a)!;
    return x > b.left && x < b.right && y > b.top && y < b.bottom && inside(a, x, y);
  };

  /** 구역 안의 아무 자리. 시·도 전체 공고는 넓은 시·군에 더 많이 뜬다 */
  function spot(region: string, district: string) {
    const all = byRegion.get(region) ?? areas;
    const only = areaOf(region, district);
    const whole = regionBox.get(region)!;
    for (let i = 0; i < 160; i++) {
      const box = only ? boxes.get(only)! : whole;
      const x = box.left + rand() * (box.right - box.left), y = box.top + rand() * (box.bottom - box.top);
      if (only ? within(only, x, y) : all.some(a => within(a, x, y))) return { x, y };
    }
    return only ? { x: only.x, y: only.y } : { ...regionAt(region) };
  }

  /** 몇 자리를 견주어 이미 있는 별에서 가장 먼 곳에 띄운다 */
  const taken: { x: number; y: number }[] = [];
  function free(region: string, district: string) {
    let best = spot(region, district), room = -1;
    for (let i = 0; i < 5; i++) {
      const at = i ? spot(region, district) : best;
      let near = Infinity;
      for (const t of taken) near = Math.min(near, (t.x - at.x) ** 2 + (t.y - at.y) ** 2);
      if (near > room) { room = near; best = at; }
    }
    taken.push(best);
    return best;
  }

  // 한 기관의 사업은 한자리에 모인다
  const houses = new Map<string, Home>();
  function house([region, district, name]: string[]) {
    const id = `${region} ${name}`;
    let home = houses.get(id);
    if (!home) {
      const area = areaOf(region, district), box = area && boxes.get(area)!;
      home = { ...free(region, district), n: 0, room: box ? Math.min(box.right - box.left, box.bottom - box.top) * .4 : .02 };
      houses.set(id, home);
    }
    const k = home.n++, turn = k * 2.39996;
    return { x: home.x, y: home.y, apart: { x: Math.cos(turn) * Math.sqrt(k), y: Math.sin(turn) * Math.sqrt(k), home } };
  }

  const onRing = (s: Site) => !s.seat && (s.region === nationwide || !byRegion.has(s.region));
  const national = sites.filter(onRing).length;
  let turn = 0;
  const stars: Star[] = sites.map((site, i) => {
    const latitude = Math.asin(2 * ((i / sites.length + .24 * (rand() - .5) + 1) % 1) - 1);
    const from = cortex(i % 2 ? 1 : -1, rand() * tau, latitude);
    const common = { id: site.id, links: site.links, region: site.region, district: site.district, from, delay: rand() };
    if (onRing(site)) {
      const angle = (turn++ + rand() * .7) / Math.max(1, national) * tau;
      return { ...common, x: 0, y: 1 + (rand() - .5) * .075, z: (rand() - .5) * .04, ground: 0, angle, tone: i % 3 ? gold : 3 };
    }
    const p = site.seat ? house(site.seat) : free(site.region, site.district);
    const base = ground(p.x, p.y);
    // 공고가 몰린 곳은 불빛이 위로 솟는다
    const tall = .035 + .19 * Math.min(1, (crowd.get(placeOf(site)) ?? 0) / 24);
    return { ...common, ...p, ground: base, z: base + .012 + rand() ** 1.9 * tall, angle: -1, school: site.school, tone: site.region === nationwide ? gold : toneAt(p.x) };
  });

  // 같은 분야의 가까운 별끼리 잇는다
  const web: [number, number][][] = [...palette, "#ffdf9e"].map(() => []);
  const cells = new Map<string, number[]>(), cell = .085;
  stars.forEach((p, i) => {
    if (p.angle >= 0) return;
    const cx = Math.floor(p.x / cell), cy = Math.floor(p.y / cell);
    const near: { id: number; far: number }[] = [];
    for (let a = cx - 1; a <= cx + 1; a++) for (let b = cy - 1; b <= cy + 1; b++) {
      for (const j of cells.get(a + "," + b) ?? []) {
        const q = stars[j];
        if (!p.links.some(link => q.links.includes(link))) continue;
        const far = (p.x - q.x) ** 2 + (p.y - q.y) ** 2 + (p.z - q.z) ** 2;
        if (far < cell * cell) near.push({ id: j, far });
      }
    }
    near.sort((a, b) => a.far - b.far).slice(0, 3).forEach(q => web[p.tone].push([i, q.id]));
    const key = cx + "," + cy;
    if (!cells.has(key)) cells.set(key, []);
    cells.get(key)!.push(i);
  });

  // 땅의 결: 산줄기를 따라 흐르는 가는 섬유. 브레인의 주름과 같은 역할이다
  const fibres: { points: Dot[]; tone: number; light: number }[] = [];
  const land = bounds(areas);
  for (let tries = 0; tries < 5200 && fibres.length < 620; tries++) {
    let x = land.left + rand() * (land.right - land.left), y = land.top + rand() * (land.bottom - land.top);
    const area = areas.find(a => within(a, x, y));
    if (!area) continue;
    const around = byRegion.get(area.r)!;
    const points: Dot[] = [], steps = 6 + Math.floor(rand() * 11);
    for (let s = 0; s < steps; s++) {
      points.push({ x, y, z: ground(x, y) });
      const way = 1.15 + .9 * Math.sin(y * 3.1 + x * 1.7) + .5 * Math.sin(x * 11 - y * 7);
      x += Math.cos(way) * .011;
      y += Math.sin(way) * .011;
      if (s % 2 && !around.some(a => within(a, x, y))) break;
    }
    if (points.length > 3) fibres.push({ points, tone: toneAt(points[0].x), light: .45 + rand() * .55 });
  }

  const projected = stars.map(() => ({ x: 0, y: 0, z: 0 }));
  const temp = { x: 0, y: 0, z: 0 };

  /** 화면 자리로. 라벨과 누른 곳 찾기도 같은 식을 쓴다 */
  function lens(cx: number, cy: number, radius: number, view: View) {
    const cs = Math.cos(view.yaw), sn = Math.sin(view.yaw), cp = Math.cos(view.pitch), sp = Math.sin(view.pitch);
    const size = radius * view.zoom;
    return (px: number, py: number, pz: number, out: Dot) => {
      const dx = px - view.x, dy = py - view.y;
      const x = dx * cs + pz * sn, z = pz * cs - dx * sn;
      out.z = dy * sp + z * cp;
      const scale = size * depth / Math.max(.6, depth - out.z);
      out.x = cx + x * scale;
      out.y = cy + (dy * cp - z * sp) * scale;
      return out;
    };
  }
  type Lens = ReturnType<typeof lens>;

  function trace(ctx: CanvasRenderingContext2D, to: Lens, line: number[], z: number) {
    to(line[0], line[1], z, temp);
    ctx.moveTo(temp.x, temp.y);
    for (let i = 2; i < line.length; i += 2) {
      to(line[i], line[i + 1], z, temp);
      ctx.lineTo(temp.x, temp.y);
    }
  }

  function outline(ctx: CanvasRenderingContext2D | Path2D, to: Lens, list: Area[], set: number[][]) {
    for (const area of list) for (const ring of area.rings) {
      let first = true;
      for (const id of ring) {
        const back = id < 0, line = set[back ? ~id : id];
        for (let i = 0; i < line.length; i += 2) {
          const k = back ? line.length - 2 - i : i;
          to(line[k], line[k + 1], 0, temp);
          if (first) ctx.moveTo(temp.x, temp.y);
          else ctx.lineTo(temp.x, temp.y);
          first = false;
        }
      }
      ctx.closePath();
    }
  }

  function drawKorea(ctx: CanvasRenderingContext2D, to: Lens, options: {
    clock: number; arrive: number; radius: number; zoom: number; visible: Set<number>; /** 별마다 남은 빛 (꺼지는 중) */ glow: Float32Array; /** 둘레에 별이 몰린 만큼 줄인 빛무리 (1 = 혼자) */ calm: Float32Array; selected?: number;
    region: string; district: string; hover?: { region: string; district: string };
  }) {
    const { clock, arrive, zoom, visible, glow, calm, selected, region, district, hover } = options;
    const low = lift(zoom), close = zoom > 1.6, set = close ? lines : coarse;
    const shown = Math.min(1, Math.max(0, (arrive - .35) / .65));
    const one = region && region !== nationwide ? region : "";
    const quiet = region === nationwide ? .45 : 1;

    // 전국 공고의 고리
    ctx.lineWidth = .7;
    for (let k = -2; k <= 2; k++) {
      ctx.beginPath();
      for (let i = 0; i <= 120; i++) {
        const a = i / 120 * tau, r = 1 + k * .017;
        to(Math.cos(a) * orbit.x * r, Math.sin(a) * orbit.y * r, 0, temp);
        ctx.lineTo(temp.x, temp.y);
      }
      ctx.strokeStyle = k % 2 ? "#ffe3b0" : "#9fc4ff";
      ctx.globalAlpha = (region === nationwide ? .42 : .2) * shown;
      ctx.stroke();
    }

    // 땅: 떠 있는 판의 옆면 → 면 → 경계
    for (let layer = 4; layer >= 1; layer--) {
      ctx.beginPath();
      data.kinds.forEach((kind, i) => { if (!kind) trace(ctx, to, coarse[i], -layer * .017 / Math.max(1, zoom * .5)); });
      ctx.strokeStyle = "#5b7cff";
      ctx.globalAlpha = (.3 - layer * .05) * shown * quiet;
      ctx.stroke();
    }
    for (const [name, list] of byRegion) {
      const hot = hover?.region === name && !hover.district;
      const x = regionAt(name).x;
      ctx.beginPath();
      outline(ctx, to, list, set);
      ctx.fillStyle = palette[toneAt(x)];
      ctx.globalAlpha = (one === name ? .15 : hot ? .27 : one ? .02 : .085) * shown * quiet;
      ctx.fill();
    }
    const part = one && (hover?.district || district);
    if (part) {
      const picked = areaOf(one, part);
      if (picked) {
        ctx.beginPath();
        outline(ctx, to, [picked], set);
        ctx.fillStyle = "#8fe9ff";
        ctx.globalAlpha = .2;
        ctx.fill();
      }
    }
    ctx.lineWidth = .65;
    for (const { points, tone, light } of fibres) {
      ctx.beginPath();
      for (const p of points) {
        to(p.x, p.y, p.z * low, temp);
        ctx.lineTo(temp.x, temp.y);
      }
      ctx.strokeStyle = palette[tone];
      ctx.globalAlpha = (one ? .11 : .24) * light * shown * quiet;
      ctx.stroke();
    }
    for (const kind of close ? [2, 1, 0] : [1, 0]) {
      ctx.beginPath();
      data.kinds.forEach((k, i) => { if (k === kind) trace(ctx, to, set[i], 0); });
      ctx.strokeStyle = kind ? "#a9bcff" : "#8fdcff";
      ctx.lineWidth = kind ? .7 : 1.1;
      ctx.globalAlpha = [.8, .5, .22][kind] * shown * quiet;
      ctx.stroke();
    }

    const spin = clock * .012;
    const sizeOf = Math.min(1.5, Math.sqrt(options.radius / 300)) * Math.min(1.75, Math.sqrt(zoom));
    // 다가가면 한 기관의 별들이 손톱만큼씩 떨어지고, 솟아 있던 별은 제자리로 내려앉는다
    const scale = options.radius * zoom, step = spacing(options.radius, zoom) / scale, rise = Math.max(0, Math.min(1, (2.4 - zoom) / 1.2));
    stars.forEach((s, i) => {
      const out = projected[i];
      const flat = s.angle >= 0;
      const a = s.angle + spin;
      const off = apart(s, step);
      const x = flat ? Math.cos(a) * orbit.x * s.y : s.x + (s.apart?.x ?? 0) * off, y = flat ? Math.sin(a) * orbit.y * s.y : s.y + (s.apart?.y ?? 0) * off;
      const z = flat ? s.z * low : (s.ground + (s.z - s.ground) * rise) * low;
      if (arrive >= 1) { to(x, y, z, out); return; }
      // 브레인의 표면에서 제 고장으로 날아온다
      const t = Math.min(1, Math.max(0, arrive * 1.55 - s.delay * .55)), e = t * t * (3 - 2 * t);
      const f = s.from, arc = Math.sin(e * Math.PI) * .22;
      to(f.x * .93 + (x - f.x * .93) * e, f.y * .93 + (y - f.y * .93) * e, f.z + (z - f.z) * e + arc, out);
    });

    web.forEach((edges, tone) => {
      ctx.beginPath();
      for (const [a, b] of edges) {
        if (!visible.has(stars[a].id) || !visible.has(stars[b].id)) continue;
        ctx.moveTo(projected[a].x, projected[a].y);
        ctx.lineTo(projected[b].x, projected[b].y);
      }
      ctx.strokeStyle = palette[tone] ?? "#ffdf9e";
      ctx.lineWidth = .6;
      ctx.globalAlpha = (close ? .1 : .16) * shown;
      ctx.stroke();
    });
    // 땅에서 별까지의 빛줄기
    ctx.beginPath();
    if (rise) stars.forEach((s, i) => {
      if (s.angle >= 0 || s.z - s.ground < .03 || !visible.has(s.id)) return;
      to(s.x, s.y, s.ground * low, temp);
      ctx.moveTo(temp.x, temp.y);
      ctx.lineTo(projected[i].x, projected[i].y);
    });
    ctx.strokeStyle = "#8fd8ff";
    ctx.globalAlpha = .13 * shown * rise;
    ctx.stroke();

    const sparse = visible.size < 60;
    let focus = -1;
    stars.forEach((s, i) => {
      const p = projected[i];
      const light = glow[i];
      if (light < .03) {
        ctx.globalAlpha = .2;
        ctx.fillStyle = "#8fa9e8";
        ctx.fillRect(p.x, p.y, 1.2, 1.2);
        return;
      }
      if (s.id === selected) focus = i;
      // 빛무리는 별이 몰릴수록 옅고 작게: 여럿이 겹쳐도 별 하나만큼만 밝다
      const size = (sparse ? 24 : (10 + i % 5) * (close ? 1.4 : 1)) * (s.school ? .7 : 1) * sizeOf * (.5 + .5 * Math.sqrt(calm[i]));
      ctx.globalAlpha = light * calm[i] * (sparse || close ? .8 : .62 + .2 * Math.sin(i + clock * 1.6));
      ctx.drawImage(lights[s.school ? white : s.tone], p.x - size / 2, p.y - size / 2, size, size);
    });
    // 별의 몸은 빛과 섞이지 않는 작은 점이라 어느 별도 다른 별빛에 묻히지 않는다
    ctx.globalCompositeOperation = "source-over";
    stars.forEach((s, i) => {
      if (glow[i] < .03) return;
      // 그림 32칸 가운데 점의 반지름이 10칸
      const { x, y } = projected[i], r = (close ? 2.1 : 1.05 + .35 * calm[i]) * (s.school ? .9 : 1) * 1.6;
      ctx.globalAlpha = glow[i] * shown;
      ctx.drawImage((close ? rimmed : cores)[s.school ? white : s.tone], x - r, y - r, r * 2, r * 2);
    });
    ctx.globalCompositeOperation = "lighter";
    // 대학의 고리
    ctx.beginPath();
    stars.forEach((s, i) => {
      if (!s.school || glow[i] < .5) return;
      const { x, y } = projected[i], r = close ? 7 : 3, turn = -.42;
      ctx.moveTo(x + r * Math.cos(turn), y + r * Math.sin(turn));
      ctx.ellipse(x, y, r, r * .3, turn, 0, tau);
    });
    ctx.strokeStyle = "#a9d2ff";
    ctx.lineWidth = close ? 1.1 : .7;
    ctx.globalAlpha = (close ? .95 : .7) * shown;
    ctx.stroke();
    if (focus >= 0) {
      const p = projected[focus];
      ctx.globalAlpha = 1;
      ctx.drawImage(lights[white], p.x - 30, p.y - 30, 60, 60);
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 10 + Math.sin(clock * 3), 0, tau);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  /** 화면의 한 점 아래에 있는 시·도와 시·군·구 (투영을 거꾸로 푼다) */
  function areaAt(cx: number, cy: number, radius: number, view: View, px: number, py: number) {
    const cs = Math.cos(view.yaw), sn = Math.sin(view.yaw), cp = Math.cos(view.pitch), sp = Math.sin(view.pitch);
    const size = radius * view.zoom * depth, u = (px - cx) / size, v = (py - cy) / size;
    const a = cs - u * sn * cp, b = u * sp, c = sn * sp - v * sn * cp, d = cp + v * sp, det = a * d - b * c;
    const x = view.x + depth * (u * d - b * v) / det, y = view.y + depth * (a * v - c * u) / det;
    const area = areas.find(a => within(a, x, y));
    return area && { region: area.r, district: area.d };
  }

  /** 카메라가 닿을 자리에서 별마다 둘레가 얼마나 붐비는지. 혼자면 1, 몰릴수록 작다 */
  function crowding(to: Lens, visible: Set<number>, radius: number, zoom: number) {
    const reach = 11, step = spacing(radius, zoom) / (radius * zoom), low = lift(zoom), at: { i: number; x: number; y: number }[] = [];
    stars.forEach((s, i) => {
      if (s.angle >= 0 || !visible.has(s.id)) return;
      const off = apart(s, step);
      to(s.x + (s.apart?.x ?? 0) * off, s.y + (s.apart?.y ?? 0) * off, s.ground * low, temp);
      at.push({ i, x: temp.x, y: temp.y });
    });
    at.sort((a, b) => a.x - b.x);
    const sum = new Float32Array(stars.length).fill(1);
    at.forEach((a, k) => {
      for (let j = k + 1; j < at.length && at[j].x - a.x < reach; j++) {
        const far = Math.hypot(at[j].x - a.x, at[j].y - a.y);
        if (far < reach) { sum[a.i] += 1 - far / reach; sum[at[j].i] += 1 - far / reach; }
      }
    });
    return sum.map(n => 1 / n);
  }

  return { stars, crowding, projected, lights, dust, lens, drawKorea, areaAt, white };
}
