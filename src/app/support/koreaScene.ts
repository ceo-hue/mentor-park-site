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
  let reach: { x: number; y: number; share: number }[][] = [];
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

  /** 카메라가 닿을 자리에서 이름표가 겹치지 않게 고르고, 분야 선이 닿을 지역을 정한다 */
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
    // 분야마다 신청할 수 있는 곳: 이름표가 보이는 지역과 그곳의 건수
    reach = topics.map((_, topic) => {
      const found = tags.flatMap(tag => {
        if (tag.el.hasAttribute("data-off")) return [];
        let n = 0;
        for (const s of stars) if (!s.school && s.region === tag.region && (!tag.district || s.district === tag.district) && s.links.includes(topic) && visible.has(s.id)) n++;
        return n ? [{ x: tag.x, y: tag.y, n }] : [];
      });
      const most = Math.max(1, ...found.map(f => f.n));
      return found.map(({ x, y, n }) => ({ x, y, share: Math.sqrt(n / most) }));
    });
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
    // 분야를 가리키는 동안에는 그 분야의 별만 남는다
    const shown = active.length ? undefined : preview;
    stars.forEach((s, i) => {
      const to = Number(visible.has(s.id) && (shown === undefined || s.links.includes(shown))), step = delta / (260 + i % 9 * 70);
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
    if (arrival === 1) branches(time, to);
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

  /**
   * 분야 선. 분야 하나는 한 곳이 아니라 여러 지역에 흩어져 있으므로, 고르거나 가리키면 그 분야가 있는 모든 지역으로 갈라진다 (많은 곳일수록 굵게).
   * 평소에는 지도 쪽으로 스러지는 짧은 선만 둔다. 사업 하나를 볼 때만 그 별 하나로 이어진다.
   */
  function branches(time: number, to: ReturnType<typeof lensOf>) {
    const focus = stars.findIndex(s => s.id === selected && visible.has(s.id));
    const since = motion.matches ? Infinity : Math.max(0, time - pulseStart);
    anchors.forEach((anchor, topic) => {
      const color = topics[topic].color;
      ctx.strokeStyle = color;
      if (focus >= 0) {
        if (!stars[focus].links.includes(topic)) return;
        const target = projected[focus];
        const x = Math.max(insetX, Math.min(width - insetX, target.x)), y = Math.max(insetY, Math.min(height - insetY, target.y));
        const bend = rails ? { x: anchor.x, y: (anchor.y + y) / 2 } : { x: (anchor.x + x) / 2, y: anchor.y };
        ctx.globalAlpha = .95;
        ctx.lineWidth = 1.45;
        ctx.beginPath();
        ctx.moveTo(anchor.x, anchor.y);
        ctx.lineTo(bend.x, bend.y);
        ctx.lineTo(x, y);
        ctx.stroke();
        ctx.drawImage(lights[white], x - 13.5, y - 13.5, 27, 27);
        return;
      }
      if (active.includes(topic) || preview === topic && !active.length) {
        const t = Math.min(1, since / 700), grown = 1 - (1 - t) ** 3;
        for (const { x: px, y: py, share } of reach[topic] ?? []) {
          to(px, py, 0, temp);
          const { x, y } = temp, mid = rails ? { x: anchor.x, y: (anchor.y + y) / 2 } : { x: (anchor.x + x) / 2, y: anchor.y };
          // 앞에서부터 자란 만큼만: 곡선을 grown 에서 자른다
          const cut = { x: anchor.x + (mid.x - anchor.x) * grown, y: anchor.y + (mid.y - anchor.y) * grown };
          const far = { x: mid.x + (x - mid.x) * grown, y: mid.y + (y - mid.y) * grown };
          const end = { x: cut.x + (far.x - cut.x) * grown, y: cut.y + (far.y - cut.y) * grown };
          ctx.globalAlpha = .2 + .6 * share;
          ctx.lineWidth = .7 + 1.1 * share;
          ctx.beginPath();
          ctx.moveTo(anchor.x, anchor.y);
          ctx.quadraticCurveTo(cut.x, cut.y, end.x, end.y);
          ctx.stroke();
          if (t < 1) ctx.drawImage(lights[white], end.x - 9, end.y - 9, 18, 18);
        }
        return;
      }
      const long = rails ? Math.min(46, height * .08) : Math.min(120, width * .1);
      const end = rails ? { x: anchor.x, y: anchor.y + (anchor.y < height / 2 ? long : -long) } : { x: anchor.x + (anchor.x < width / 2 ? long : -long), y: anchor.y };
      const fading = ctx.createLinearGradient(anchor.x, anchor.y, end.x, end.y);
      fading.addColorStop(0, color);
      fading.addColorStop(1, color + "00");
      ctx.strokeStyle = fading;
      ctx.globalAlpha = .55;
      ctx.lineWidth = .9;
      ctx.beginPath();
      ctx.moveTo(anchor.x, anchor.y);
      ctx.lineTo(end.x, end.y);
      ctx.stroke();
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
      if (branch.join() !== active.join() && preview === undefined) pulseStart = performance.now();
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
