import { topics, type IndexedProgram } from "./catalog";

type Vertex = { x: number; y: number; z: number; light: number };
type Position = { x: number; y: number };
type Star = Vertex & { id: number; links: number[]; tone: number };
const tau = Math.PI * 2;
const home = { yaw: -.26, pitch: -.29, dolly: 0 };
const flightDuration = 800;
const palette = ["#b099ff", "#8a9aff", "#729fff", "#78ccff", "#77fbff", "#53eacd", "#9fffee"];

function randomSource() {
  let state = 467;
  return () => {
    state = state * 16807 % 2147483647;
    return state / 2147483647;
  };
}

// A folded cortical shell, in two hemispheres. The same surface carries the
// luminous tissue, the short-range connections and the catalog's hit targets.
function cortex(side: number, u: number, v: number): Vertex {
  const a = Math.cos(u) * Math.cos(v);
  const b = Math.sin(v);
  const c = Math.sin(u) * Math.cos(v);
  const t = side * .65;
  const wave = Math.sin(7 * a + 3 * c + t) + Math.cos(6 * b - 4 * c);
  const fold = Math.sin(9 * b + 3 * a + 1.7 * wave) +
    .8 * Math.cos(10 * a + 7 * c + 2 * Math.sin(5 * b) + t);
  const valley = Math.exp(-fold * fold * 5);
  const r = 1 + .031 * wave - .07 * valley + .024 * Math.sin(9 * c - 5 * b);
  const width = (.5 + .49 * a) * (1 - .17 * b * b) * (1 - .07 * b);
  return {
    x: side * (.014 + width * r - .12 * b * b + .014 * Math.sin(b * 9 + c * 2)),
    y: b * r * .82 * (1 - .055 * a) + .022 * Math.sin(4 * c + t),
    z: c * r * .61,
    light: .2 + .8 * (1 - valley),
  };
}

function tone(x: number) {
  return Math.max(0, Math.min(palette.length - 1, Math.floor(3.4 + x * 3.1)));
}

function sprites() {
  return [...palette, "#ffffff"].map(color => {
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

export function createScene(canvas: HTMLCanvasElement, catalog: IndexedProgram[]) {
  const ctx = canvas.getContext("2d")!;
  const rand = randomSource();
  const lights = sprites();
  const stars: Star[] = [];
  const web: [number, number][][] = palette.map(() => []);
  const threads: Vertex[][] = [];
  const dust = Array.from({ length: 850 }, () => ({
    x: rand(), y: rand(), size: .25 + rand() ** 4 * 1.3, light: rand(),
  }));

  // Distribute related programs into sectors while preserving their positions
  // through searches, so the map never jumps when filters change.
  const ordered = [...catalog].sort((a, b) => (a.links[0] ?? 8) - (b.links[0] ?? 8) || a.id - b.id);
  for (const [index, entry] of ordered.entries()) {
    const side = index % 2 === 0 ? -1 : 1;
    const latitude = Math.asin(2 * ((index / ordered.length + .24 * (rand() - .5) + 1) % 1) - 1);
    const p = cortex(side, rand() * tau, latitude);
    stars.push({ ...p, tone: tone(p.x), id: entry.id, links: entry.links });
  }

  // Spatial hash keeps neighbor lookup local even in a much larger catalog.
  const cells = new Map<string, number[]>();
  const cell = .17;
  stars.forEach((p, i) => {
    const x = Math.floor(p.x / cell), y = Math.floor(p.y / cell), z = Math.floor(p.z / cell);
    const nearby: { id: number; distance: number }[] = [];
    for (let a = x - 1; a <= x + 1; a++) {
      for (let b = y - 1; b <= y + 1; b++) {
        for (let c = z - 1; c <= z + 1; c++) {
          for (const j of cells.get([a, b, c].join()) ?? []) {
            const q = stars[j];
            if (!p.links.some(link => q.links.includes(link))) continue;
            const distance = (p.x - q.x) ** 2 + (p.y - q.y) ** 2 + (p.z - q.z) ** 2;
            if (distance < cell * cell) nearby.push({ id: j, distance });
          }
        }
      }
    }
    nearby.sort((a, b) => a.distance - b.distance).slice(0, 5)
      .forEach(q => web[p.tone].push([i, q.id]));
    const key = [x, y, z].join();
    if (!cells.has(key)) cells.set(key, []);
    cells.get(key)!.push(i);
  });

  // Fine, irregular fibres follow the ridges across the surface.
  for (const side of [-1, 1]) {
    for (let i = 0; i < 170; i++) {
      const u = rand() * tau;
      const v = (rand() - .5) * 2.9;
      const phase = rand() * tau;
      const length = .12 + rand() * .82;
      for (let strand = 0; strand < 3; strand++) {
        const fibre = [];
        for (let j = 0; j <= 24; j++) {
          const s = (j / 24 - .5) * length * 1.55;
          fibre.push(cortex(side, u + s * Math.cos(phase) + .06 * Math.sin(s * 10 + phase) + strand * .011,
            v + s * Math.sin(phase) + .08 * Math.sin(s * 8 + u * 4) + strand * .009));
        }
        threads.push(fibre);
      }
    }
  }

  let width = 0, height = 0;
  let anchors: Position[] = [];
  let horizontalRails = false;
  let insetX = 0, insetY = 0;
  let visible = new Set<number>();
  let selected: number | undefined;
  let preview: number | undefined;
  let active: number[] = [];
  let destinations: number[] = [];
  let landing: number | undefined;
  let pulseStart = 0;
  const projected = stars.map(() => ({ x: 0, y: 0, z: 0 }));
  const camera = { ...home, zoom: 1 };
  const current = { ...camera };
  let flight: { from: typeof home; start: number } | undefined;
  const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let frame = 0, lastTime = 0, onScreen = true;
  let exploring = false;
  let elapsed = 0;

  // Pick a real result near the corresponding edge, preferring the front
  // surface. Keep its identity stable while the camera is in motion.
  function destination(topic: number) {
    const column = horizontalRails ? topic % 4 : topic % 2;
    const row = Math.floor(topic / (horizontalRails ? 4 : 2));
    const x = horizontalRails ? (column - 1.5) * .47 : (column - .5) * 1.56;
    const y = horizontalRails ? (row - .5) * 1.2 : (row - 1.5) * .39;
    let index = -1;
    let best = Infinity;
    stars.forEach((p, i) => {
      if (!p.links.includes(topic) || !visible.has(p.id)) return;
      const cost = (x - p.x) ** 2 + (y - p.y) ** 2 + (.42 - p.z) ** 2;
      if (cost < best) {
        index = i;
        best = cost;
      }
    });
    return index;
  }

  function mapBranches() {
    destinations = topics.map((_, i) => destination(i));
    const last = active.at(-1);
    landing = last === undefined ? undefined : destinations[last];
    // The filtered results satisfy every selected topic, so the active
    // leaders can converge on the same project when combining conditions.
    if (landing !== undefined) {
      for (const branch of active) destinations[branch] = landing;
    }
  }

  function flyTo(target?: Star) {
    flight = { from: { ...current }, start: performance.now() };
    pulseStart = flight.start;
    let yaw = home.yaw, pitch = home.pitch;
    if (target) {
      // Bring the selected point forward without placing it behind the logo.
      yaw = -Math.atan2(target.x, target.z) * .58;
      const depth = target.z * Math.cos(yaw) - target.x * Math.sin(yaw);
      pitch = Math.atan2(target.y, depth) * .55;
    }
    const turn = yaw - current.yaw;
    camera.yaw = current.yaw + Math.atan2(Math.sin(turn), Math.cos(turn));
    camera.pitch = pitch;
    camera.dolly = target ? 1 : 0;
    refresh();
  }

  function draw(time: number) {
    frame = 0;
    if (!onScreen || exploring || !width || !height) return;
    if (!motion.matches && time - lastTime < 31) {
      frame = requestAnimationFrame(draw);
      return;
    }
    const delta = Math.min(64, time - lastTime);
    lastTime = time;
    if (!motion.matches) elapsed += delta / 1000;
    const blend = motion.matches ? 1 : 1 - Math.exp(-delta / 110);
    if (flight) {
      const t = motion.matches ? 1 : Math.min(1, Math.max(0, (time - flight.start) / flightDuration));
      const ease = t * t * t * (10 + t * (6 * t - 15));
      const from = flight.from;
      current.yaw = from.yaw + (camera.yaw - from.yaw) * ease;
      current.pitch = from.pitch + (camera.pitch - from.pitch) * ease;
      current.dolly = from.dolly + (camera.dolly - from.dolly) * ease;
      if (t === 1) flight = undefined;
    } else {
      current.yaw += (camera.yaw - current.yaw) * blend;
      current.pitch += (camera.pitch - current.pitch) * blend;
      current.dolly += (camera.dolly - current.dolly) * blend;
    }
    current.zoom += (camera.zoom - current.zoom) * blend;
    ctx.clearRect(0, 0, width, height);
    ctx.globalCompositeOperation = "lighter";
    ctx.fillStyle = "#b3dfff";
    for (const p of dust) {
      ctx.globalAlpha = p.light * .55;
      ctx.fillRect(p.x * width, p.y * height, p.size, p.size);
    }
    drawBrain(ctx, width / 2, height / 2, fittedRadius(), elapsed, true);
    drawBranches(time);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
    if (!motion.matches) frame = requestAnimationFrame(draw);
  }

  function fittedRadius() {
    return Math.min((width / 2 - insetX) * .84, (height / 2 - insetY) * .96) * current.zoom;
  }

  // Both views use the same camera, neurons and selection during the pullback.
  function drawBrain(ctx: CanvasRenderingContext2D, cx: number, cy: number, radius: number, clock: number, clip = false) {
    const yaw = current.yaw + .082 * Math.sin(clock * .27);
    const pitch = current.pitch + .047 * Math.sin(clock * .34);
    const cs = Math.cos(yaw), sn = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    const distance = 3.85 - .28 * current.dolly;

    function project(p: Vertex, out: { x: number; y: number; z: number }) {
      const x = p.x * cs + p.z * sn;
      const z = p.z * cs - p.x * sn;
      out.z = p.y * sp + z * cp;
      const scale = radius * 3.85 / (distance - out.z);
      out.x = cx + x * scale;
      out.y = cy + (p.y * cp - z * sp) * scale;
    }
    // Manual zoom may go past the fitted view. Reserve the label rails even then.
    ctx.save();
    if (clip) {
      ctx.beginPath();
      ctx.rect(insetX, insetY, width - insetX * 2, height - insetY * 2);
      ctx.clip();
    }
    const temp = { x: 0, y: 0, z: 0 };
    for (let i = 0; i < threads.length; i += !clip && radius < 130 ? 2 : 1) {
      const thread = threads[i];
      ctx.beginPath();
      for (const p of thread) {
        project(p, temp);
        ctx.lineTo(temp.x, temp.y);
      }
      ctx.strokeStyle = palette[tone(thread[12].x)];
      ctx.globalAlpha = (.135 + temp.z * .095) * thread[12].light;
      ctx.lineWidth = .7;
      ctx.stroke();
    }
    stars.forEach((p, i) => project(p, projected[i]));
    const density = Math.min(1, radius / 288);
    const sparse = visible.size < 60;
    web.forEach((edges, i) => {
      ctx.strokeStyle = palette[i];
      ctx.lineWidth = .67;
      ctx.globalAlpha = (sparse ? .17 : .36) * density;
      ctx.beginPath();
      for (const [a, b] of edges) {
        ctx.moveTo(projected[a].x, projected[a].y);
        ctx.lineTo(projected[b].x, projected[b].y);
      }
      ctx.stroke();
    });
    // Arcing commissural fibres carry the eye through the space between lobes.
    for (let i = 0; i < 42; i++) {
      const p = projected[(i * 24) % projected.length];
      const q = projected[(i * 38 + 1) % projected.length];
      ctx.strokeStyle = i % 2 ? "#75eaff" : "#b5a9ff";
      ctx.globalAlpha = .115;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.bezierCurveTo(cx, p.y, cx, q.y, q.x, q.y);
      ctx.stroke();
    }
    const focus = stars.findIndex(p => p.id === selected && visible.has(p.id));
    for (let i = 0; i < stars.length; i++) {
      const star = stars[i], p = projected[i];
      if (clip && !visible.has(star.id)) {
        ctx.globalAlpha = .18;
        ctx.fillStyle = palette[star.tone];
        ctx.fillRect(p.x, p.y, 1.3, 1.3);
        continue;
      }
      const size = sparse && clip ? 36 + 6 * p.z : (10 + (i % 11 === 0 ? 14 : i % 7)) * Math.sqrt(density) * (1 + p.z * .56);
      ctx.globalAlpha = sparse && clip ? 1 : Math.min(1, (.74 + p.z * .32) * (.82 + .18 * Math.sin(i + clock * 1.6)));
      ctx.drawImage(lights[star.tone], p.x - size / 2, p.y - size / 2, size, size);
      if (sparse && clip) {
        ctx.strokeStyle = "#c7faff";
        ctx.beginPath();
        ctx.arc(p.x, p.y, 6.5, 0, tau);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
    if (focus >= 0) {
      const p = projected[focus];
      ctx.drawImage(lights[7], p.x - 30, p.y - 30, 60, 60);
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 10 + Math.sin(clock * 3), 0, tau);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawBranches(time: number) {
    const focus = stars.findIndex(p => p.id === selected && visible.has(p.id));
    anchors.forEach((anchor, topic) => {
      if (focus >= 0 && !stars[focus].links.includes(topic)) return;
      const target = projected[focus >= 0 ? focus : destinations[topic]];
      if (!target) return;
      const enabled = focus >= 0 || active.includes(topic) || preview === topic;
      const x = Math.max(insetX, Math.min(width - insetX, target.x));
      const y = Math.max(insetY, Math.min(height - insetY, target.y));
      const bend = horizontalRails
        ? { x: anchor.x, y: (anchor.y + y) / 2 }
        : { x: (anchor.x + x) / 2, y: anchor.y };
      ctx.strokeStyle = topics[topic].color;
      ctx.globalAlpha = enabled ? .95 : .48;
      ctx.lineWidth = enabled ? 1.45 : .85;
      ctx.beginPath();
      ctx.moveTo(anchor.x, anchor.y);
      ctx.lineTo(bend.x, bend.y);
      ctx.lineTo(x, y);
      ctx.stroke();
      const size = enabled ? 27 : 14;
      ctx.drawImage(lights[7], x - size / 2, y - size / 2, size, size);
      if (enabled && !motion.matches) {
        const phase = (Math.max(0, time - pulseStart) % 1580) / flightDuration;
        if (phase >= 1) return;
        const first = Math.hypot(bend.x - anchor.x, bend.y - anchor.y);
        const second = Math.hypot(x - bend.x, y - bend.y);
        const travelled = phase * (first + second);
        const [a, b] = travelled < first ? [anchor, bend] : [bend, { x, y }];
        const k = travelled < first ? travelled / first : (travelled - first) / Math.max(second, 1);
        ctx.drawImage(lights[7], a.x + (b.x - a.x) * k - 11, a.y + (b.y - a.y) * k - 11, 22, 22);
      }
    });
  }

  function refresh() {
    if (!frame && onScreen) frame = requestAnimationFrame(draw);
  }
  const observer = new IntersectionObserver(([entry]) => {
    onScreen = entry.isIntersecting;
    refresh();
  });
  observer.observe(canvas);
  motion.addEventListener("change", refresh);
  return {
    explore(active: boolean) {
      exploring = active;
      if (!active) refresh();
    },
    origin() {
      const rect = canvas.getBoundingClientRect();
      return { x: rect.left + width / 2, y: rect.top + height / 2, radius: fittedRadius() };
    },
    renderInSpace(context: CanvasRenderingContext2D, x: number, y: number, radius: number, seconds: number) {
      drawBrain(context, x, y, radius, elapsed + seconds);
    },
    orientation: () => ({ yaw: current.yaw, pitch: current.pitch }),
    turn(yaw: number, pitch: number) {
      flight = undefined;
      camera.yaw = yaw;
      camera.pitch = Math.max(-1.45, Math.min(1.45, pitch));
      refresh();
    },
    zoomTo(value: number) {
      camera.zoom = value;
      refresh();
    },
    preview(topic?: number) {
      if (topic !== undefined && preview !== topic) pulseStart = performance.now();
      preview = topic;
      refresh();
    },
    reset() {
      flyTo();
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
      horizontalRails = Math.abs(anchors[0].x - anchors[2].x) > 1;
      insetX = horizontalRails ? 6 : Math.ceil(anchors[0].x + 14);
      insetY = horizontalRails ? Math.ceil(anchors[0].y + 13) : 4;
      mapBranches();
      refresh();
    },
    filter(items: IndexedProgram[], branches: number[]) {
      visible = new Set(items.map(p => p.id));
      const changed = branches !== active;
      active = branches;
      mapBranches();
      if (changed) {
        flyTo(landing === undefined ? undefined : stars[landing]);
      }
      refresh();
    },
    highlight(id?: number) {
      selected = id;
      refresh();
    },
    hit(x: number, y: number, threshold: number) {
      if (x < insetX || x > width - insetX || y < insetY || y > height - insetY) return;
      let id: number | undefined;
      projected.forEach((p, i) => {
        if (!visible.has(stars[i].id) || p.x < insetX || p.y < insetY || p.x > width - insetX || p.y > height - insetY) return;
        const distance = Math.hypot(p.x - x, p.y - y);
        if (distance < threshold) {
          threshold = distance;
          id = stars[i].id;
        }
      });
      return id;
    },
    dispose() {
      observer.disconnect();
      motion.removeEventListener("change", refresh);
      cancelAnimationFrame(frame);
    },
  };
}
