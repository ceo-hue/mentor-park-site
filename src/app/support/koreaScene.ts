import { sceneLoop } from "../universe/sceneLoop";
import { createKorea, home, lift, nationwide, orbit, districtBounds, regionBounds, type Dot, type Site, type View } from "./korea";
import { topics } from "./catalog";

export type Tag = { el: HTMLElement; x: number; y: number; region: string; district: string; count: number };
type Spot = { region: string; district: string };
const flightDuration = 900, arrivalDuration = 1500;

/** 지원사업 지도의 무대. 브레인의 scene.ts 와 같은 일을 하고, 카메라가 지역으로 다가간다 */
export function createKoreaScene(canvas: HTMLCanvasElement, sites: Site[]) {
  const ctx = canvas.getContext("2d")!;
  const { stars, crowding, projected, lights, dust, lens, drawKorea, areaAt, white } = createKorea(sites);
  const motion = window.matchMedia("(prefers-reduced-motion: reduce)");

  let width = 0, height = 0, insetX = 0, insetY = 0, rails = false;
  let anchors: { x: number; y: number }[] = [];
  let visible = new Set<number>();
  const glow = new Float32Array(stars.length), calm = new Float32Array(stars.length).fill(1);
  let calmTo = new Float32Array(stars.length).fill(1);
  let active: number[] = [];
  let selected: number | undefined, preview: number | undefined, hover: Spot | undefined;
  let where: Spot = { region: "", district: "" };
  let destinations: number[] = [];
  let tags: Tag[] = [];
  let userZoom = 1, pulseStart = 0;
  const camera: View = { ...home }, current: View = { ...home };
  let flight: { from: View; start: number } | undefined;
  let lastTime = 0, nextFrame = 0, elapsed = 0, arrival = 0;
  const temp: Dot = { x: 0, y: 0, z: 0 };

  const middle = () => ({ x: width / 2, y: height / 2 });
  const radius = () => Math.max(40, Math.min((width / 2 - insetX) / 1.14, (height / 2 - insetY - 3) / (orbit.y * 1.02 * Math.cos(home.pitch))));
  const lensOf = (view: View) => lens(middle().x, middle().y, radius(), view);

  function aim() {
    const { region, district } = where;
    let next = { ...home, zoom: userZoom };
    if (region && region !== nationwide) {
      const box = regionBounds(region), r = radius();
      const wide = (width / 2 - insetX - (rails ? 14 : 40)) / r, tall = (height / 2 - insetY - (rails ? 26 : 60)) / r;
      const zoom = Math.min(24, wide / ((box.right - box.left) / 2), tall / ((box.bottom - box.top) / 2 * Math.cos(home.pitch)));
      next = { ...home, x: (box.left + box.right) / 2, y: (box.top + box.bottom) / 2 - .015, zoom: Math.max(1.2, zoom) * userZoom };
      // 시·군·구는 이웃이 함께 보일 만큼만 더 다가간다
      const near = district ? districtBounds(region, district) : undefined;
      if (near) {
        const fit = Math.min(wide / (near.right - near.left), tall / (near.bottom - near.top));
        next.x = (near.left + near.right) / 2;
        next.y = (near.top + near.bottom) / 2;
        next.zoom *= Math.max(1, Math.min(2.6, fit / next.zoom * userZoom));
      }
    }
    return next;
  }

  function fly() {
    flight = { from: { ...current }, start: performance.now() };
    Object.assign(camera, aim());
    pulseStart = flight.start;
    settle();
    refresh();
  }

  /** 카메라가 닿을 자리에서 이름표가 겹치지 않게 고르고, 분야 선이 닿을 별을 정한다 */
  function settle() {
    const to = lensOf(camera);
    const kept: { l: number; r: number; t: number; b: number }[] = [];
    for (const tag of [...tags].sort((a, b) => Number(b.district === where.district) - Number(a.district === where.district) || b.count - a.count)) {
      to(tag.x, tag.y, 0, temp);
      const w = tag.el.offsetWidth / 2 + 2, h = tag.el.offsetHeight / 2 + 1;
      const box = { l: temp.x - w, r: temp.x + w, t: temp.y - h, b: temp.y + h };
      const out = temp.x < insetX || temp.x > width - insetX || temp.y < insetY || temp.y > height - insetY + 12;
      const hidden = !!tag.district && (out || kept.some(k => box.l < k.r && box.r > k.l && box.t < k.b && box.b > k.t));
      tag.el.toggleAttribute("data-off", hidden);
      if (!hidden) kept.push(box);
    }
    calmTo = crowding(to, visible, radius(), camera.zoom);
    destinations = topics.map((_, topic) => {
      const anchor = anchors[topic];
      if (!anchor) return -1;
      const aimX = anchor.x + (width / 2 - anchor.x) * .62, aimY = anchor.y + (height / 2 - anchor.y) * .3;
      let best = Infinity, index = -1;
      stars.forEach((s, i) => {
        if (s.angle >= 0 || !s.links.includes(topic) || !visible.has(s.id)) return;
        to(s.x, s.y, s.z * lift(camera.zoom), temp);
        const cost = Math.hypot(temp.x - aimX, temp.y - aimY);
        if (cost < best) { best = cost; index = i; }
      });
      return index;
    });
    const last = active.at(-1);
    if (last !== undefined) for (const branch of active) destinations[branch] = destinations[last];
  }

  function draw(time: number) {
    if (!width || !height) return;
    if (!motion.matches && time + .5 < nextFrame) { refresh(); return; }
    nextFrame = motion.matches ? 0 : (time - nextFrame > 17 ? time : nextFrame) + 1000 / 30;
    const delta = Math.min(64, time - lastTime);
    lastTime = time;
    if (!motion.matches) elapsed += delta / 1000;
    arrival = motion.matches ? 1 : Math.min(1, arrival + delta / arrivalDuration);
    if (flight) {
      const t = motion.matches ? 1 : Math.min(1, Math.max(0, (time - flight.start) / flightDuration));
      const ease = t * t * t * (10 + t * (6 * t - 15)), { from } = flight;
      for (const key of ["yaw", "pitch", "x", "y"] as const) current[key] = from[key] + (camera[key] - from[key]) * ease;
      current.zoom = from.zoom * (camera.zoom / from.zoom) ** ease;
      if (t === 1) flight = undefined;
    } else {
      const blend = motion.matches ? 1 : 1 - Math.exp(-delta / 110);
      for (const key of ["yaw", "pitch", "x", "y", "zoom"] as const) current[key] += (camera[key] - current[key]) * blend;
    }
    const to = lensOf({ ...current, yaw: current.yaw + .05 * Math.sin(elapsed * .27), pitch: current.pitch + .025 * Math.sin(elapsed * .34) });
    // 조건에 맞지 않는 별은 조금씩 다른 때에 꺼지고, 맞는 별은 다시 켜진다
    stars.forEach((s, i) => {
      const to = Number(visible.has(s.id)), step = delta / (260 + i % 9 * 70);
      glow[i] = motion.matches || arrival < 1 ? to : to > glow[i] ? Math.min(1, glow[i] + step) : Math.max(0, glow[i] - step);
    });
    const settleRate = motion.matches || arrival < 1 ? 1 : 1 - Math.exp(-delta / 160);
    calm.forEach((c, i) => { calm[i] = c + (calmTo[i] - c) * settleRate; });
    ctx.clearRect(0, 0, width, height);
    ctx.globalCompositeOperation = "lighter";
    ctx.fillStyle = "#b3dfff";
    for (const p of dust) {
      ctx.globalAlpha = p.light * .5;
      ctx.fillRect(p.x * width, p.y * height, p.size, p.size);
    }
    ctx.save();
    ctx.beginPath();
    // 고리는 분야 이름 사이로 지나가고, 다가간 지도는 그 안쪽에만
    const side = rails || current.zoom <= 1.15 ? 0 : insetX;
    ctx.rect(side, insetY, width - side * 2, height - insetY * 2);
    ctx.clip();
    drawKorea(ctx, to, { clock: elapsed, arrive: arrival, radius: radius(), zoom: current.zoom, visible, glow, calm, selected, hover, ...where });
    if (current.zoom > 1.15) fade(Math.min(1, (current.zoom - 1.15) * 2));
    ctx.restore();
    if (arrival === 1) branches(time);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
    const near = arrival < .8 ? 0 : (arrival - .8) / .2;
    for (const { el, x, y } of tags) {
      to(x, y, 0, temp);
      el.style.transform = `translate(${temp.x.toFixed(1)}px, ${temp.y.toFixed(1)}px) translate(-50%, -50%)`;
      el.style.opacity = near < 1 ? String(near) : "";
    }
    if (!motion.matches) refresh();
  }

  /** 다가갔을 때 이웃 지역이 창틀에서 뚝 끊기지 않게 가장자리를 어둠에 녹인다 */
  function fade(strength: number) {
    const left = rails ? 0 : insetX, soft = rails ? 34 : 90;
    ctx.globalCompositeOperation = "destination-out";
    ctx.globalAlpha = strength;
    for (const [x0, y0, x1, y1] of [[left, 0, left + soft, 0], [width - left, 0, width - left - soft, 0],
      [0, insetY, 0, insetY + soft], [0, height - insetY, 0, height - insetY - soft]]) {
      const edge = ctx.createLinearGradient(x0, y0, x1, y1);
      edge.addColorStop(0, "#000");
      edge.addColorStop(1, "#0000");
      ctx.fillStyle = edge;
      ctx.fillRect(0, 0, width, height);
    }
    ctx.globalCompositeOperation = "lighter";
  }

  function branches(time: number) {
    const focus = stars.findIndex(s => s.id === selected && visible.has(s.id));
    anchors.forEach((anchor, topic) => {
      if (focus >= 0 && !stars[focus].links.includes(topic)) return;
      const target = projected[focus >= 0 ? focus : destinations[topic]];
      if (!target) return;
      const on = focus >= 0 || active.includes(topic) || preview === topic;
      const x = Math.max(insetX, Math.min(width - insetX, target.x)), y = Math.max(insetY, Math.min(height - insetY, target.y));
      const bend = rails ? { x: anchor.x, y: (anchor.y + y) / 2 } : { x: (anchor.x + x) / 2, y: anchor.y };
      ctx.strokeStyle = topics[topic].color;
      ctx.globalAlpha = on ? .95 : .3;
      ctx.lineWidth = on ? 1.45 : .8;
      ctx.beginPath();
      ctx.moveTo(anchor.x, anchor.y);
      ctx.lineTo(bend.x, bend.y);
      ctx.lineTo(x, y);
      ctx.stroke();
      const size = on ? 27 : 13;
      ctx.drawImage(lights[white], x - size / 2, y - size / 2, size, size);
      if (!on || motion.matches) return;
      const phase = (Math.max(0, time - pulseStart) % 1580) / 800;
      if (phase >= 1) return;
      const first = Math.hypot(bend.x - anchor.x, bend.y - anchor.y), second = Math.hypot(x - bend.x, y - bend.y);
      const gone = phase * (first + second), [a, b] = gone < first ? [anchor, bend] : [bend, { x, y }];
      const k = gone < first ? gone / first : (gone - first) / Math.max(second, 1);
      ctx.drawImage(lights[white], a.x + (b.x - a.x) * k - 11, a.y + (b.y - a.y) * k - 11, 22, 22);
    });
  }

  const loop = sceneLoop(canvas, draw);
  const refresh = loop.wake;
  motion.addEventListener("change", refresh);

  return {
    setCovered: loop.setCovered,
    orientation: () => ({ yaw: current.yaw, pitch: current.pitch }),
    /** 지도라 뒤집히지 않을 만큼만 기울어진다 */
    turn(yaw: number, pitch: number) {
      flight = undefined;
      camera.yaw = Math.max(-.7, Math.min(.7, yaw));
      camera.pitch = Math.max(0, Math.min(1, pitch));
      refresh();
    },
    zoomTo(value: number) {
      if (value === userZoom) return;
      userZoom = value;
      camera.zoom = aim().zoom;
      settle();
      refresh();
    },
    reset() { userZoom = 1; fly(); },
    preview(topic?: number) {
      if (topic !== undefined && preview !== topic) pulseStart = performance.now();
      preview = topic;
      refresh();
    },
    resize(labels: HTMLElement[]) {
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      const dpi = Math.min(devicePixelRatio, 2);
      canvas.width = Math.round(width * dpi);
      canvas.height = Math.round(height * dpi);
      ctx.setTransform(dpi, 0, 0, dpi, 0, 0);
      const rect = canvas.getBoundingClientRect();
      anchors = labels.map(label => {
        const box = label.getBoundingClientRect();
        return { x: box.left - rect.left + box.width / 2, y: box.top - rect.top + box.height / 2 };
      });
      rails = Math.abs(anchors[0].x - anchors[2].x) > 1;
      insetX = rails ? 6 : Math.ceil(anchors[0].x + 14);
      insetY = rails ? Math.ceil(anchors[0].y + 13) : 4;
      // 홈에서 날아온 브레인이 이 크기로 겹친 뒤, 별들이 지도로 흩어진다
      canvas.dataset.arrivalModel = "support";
      canvas.dataset.arrivalRadius = String(Math.min((width / 2 - insetX) * .84, (height / 2 - insetY) * .96));
      Object.assign(camera, aim());
      if (!flight) Object.assign(current, camera);
      settle();
      refresh();
    },
    label(next: Tag[]) { tags = next; settle(); refresh(); },
    filter(ids: number[], branch: number[], region: string, district: string) {
      const moved = region !== where.region || district !== where.district;
      visible = new Set(ids);
      active = branch;
      where = { region, district };
      hover = undefined;
      if (moved) { userZoom = 1; fly(); }
      else settle();
      refresh();
    },
    highlight(id?: number) { selected = id; refresh(); },
    point(spot?: Spot) {
      if (hover?.region === spot?.region && hover?.district === spot?.district) return;
      hover = spot;
      refresh();
    },
    /** 누른 자리: 이름표 → (다가갔을 때) 별 → 땅 */
    hit(x: number, y: number, reach: number): { star?: number; spot?: Spot } {
      const to = lensOf(current);
      let best = Infinity, tag: Tag | undefined;
      for (const t of tags) {
        if (t.el.hasAttribute("data-off")) continue;
        to(t.x, t.y, 0, temp);
        const dx = Math.max(0, Math.abs(x - temp.x) - t.el.offsetWidth / 2), dy = Math.max(0, Math.abs(y - temp.y) - t.el.offsetHeight / 2);
        const far = Math.hypot(dx, dy);
        if (far <= reach * .6 && far + Math.hypot(x - temp.x, y - temp.y) * .01 < best) { best = far; tag = t; }
      }
      if (tag) return { spot: { region: tag.region, district: tag.district } };
      if (x < insetX || x > width - insetX || y < insetY || y > height - insetY) return {};
      const near = where.region && where.region !== nationwide;
      let star: number | undefined, limit = reach;
      projected.forEach((p, i) => {
        // 멀리서 볼 때는 땅을 고르기 쉽게, 고리의 별만 바로 열린다 (전국 사업만 볼 때는 땅의 별도)
        if (!visible.has(stars[i].id) || (!where.region && stars[i].angle < 0)) return;
        const far = Math.hypot(p.x - x, p.y - y);
        if (far < limit) { limit = far; star = stars[i].id; }
      });
      if (star !== undefined) return { star };
      const spot = areaAt(middle().x, middle().y, radius(), current, x, y);
      if (!spot) return {};
      return { spot: near && spot.region === where.region ? spot : { region: spot.region, district: "" } };
    },
    dispose() {
      loop.dispose();
      motion.removeEventListener("change", refresh);
    },
  };
}
