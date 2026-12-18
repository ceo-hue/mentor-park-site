import { sceneLoop } from "../universe/sceneLoop";
import { createBrain, orderedNeurons, home, type Star } from "./brain";
import { topics, type IndexedProgram } from "./catalog";

type Position = { x: number; y: number };
const flightDuration = 800;

export function createScene(canvas: HTMLCanvasElement, catalog: IndexedProgram[]) {
  const ctx = canvas.getContext("2d")!;
  const { stars, lights, dust, projected, drawBrain } = createBrain(orderedNeurons(catalog));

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
  const camera = { ...home, zoom: 1 };
  const current = { ...camera };
  let flight: { from: typeof home; start: number } | undefined;
  const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let lastTime = 0, nextFrame = 0;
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
    if (!width || !height) return;
    if (!motion.matches && time + .5 < nextFrame) {
      refresh();
      return;
    }
    // Advance the deadline, not the previous paint time, to avoid losing
    // frames when 30 Hz is not an exact divisor of the display refresh rate.
    nextFrame = motion.matches ? 0 : (time - nextFrame > 17 ? time : nextFrame) + 1000 / 30;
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
    drawBrain(ctx, width / 2, height / 2, fittedRadius(), elapsed, current, visible, selected,
      { width, height, insetX, insetY });
    drawBranches(time);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
    if (!motion.matches) refresh();
  }

  function fittedRadius() {
    return Math.min((width / 2 - insetX) * .84, (height / 2 - insetY) * .96) * current.zoom;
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

  const loop = sceneLoop(canvas, draw);
  const refresh = loop.wake;
  motion.addEventListener("change", refresh);
  return {
    setCovered: loop.setCovered,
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
      canvas.dataset.arrivalModel="support";
      canvas.dataset.arrivalRadius=String(fittedRadius());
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
      loop.dispose();
      motion.removeEventListener("change", refresh);
    },
  };
}
