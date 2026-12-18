import { cortex } from "./cortex";

type Vertex = { x: number; y: number; z: number; light: number };
export type Star = Vertex & { id: number; links: number[]; tone: number };
const tau = Math.PI * 2;
export const home = { yaw: -.26, pitch: -.29, dolly: 0 };
const palette = ["#b099ff", "#8a9aff", "#729fff", "#78ccff", "#77fbff", "#53eacd", "#9fffee"];

function randomSource() {
  let state = 467;
  return () => {
    state = state * 16807 % 2147483647;
    return state / 2147483647;
  };
}

function tone(x: number) {
  return Math.max(0, Math.min(palette.length - 1, Math.floor(3.4 + x * 3.1)));
}

// Simplify once in model space. Retain every fibre and both endpoints, including
// sharp folds. A .0015 deviation is about a quarter CSS pixel at phone scale.
function compactFibre(points: Vertex[]) {
  const result = [points[0]];
  function segment(start: number, end: number) {
    const a = points[start], b = points[end];
    let worst = .0015 ** 2, split = -1;
    for (let i = start + 1; i < end; i++) {
      const p = points[i], t = (i - start) / (end - start);
      const error = (p.x - a.x - t * (b.x - a.x)) ** 2 +
        (p.y - a.y - t * (b.y - a.y)) ** 2 + (p.z - a.z - t * (b.z - a.z)) ** 2;
      if (error > worst) { worst = error; split = i; }
    }
    if (split < 0) result.push(b);
    else { segment(start, split); segment(split, end); }
  }
  segment(0, points.length - 1);
  return result;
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

type Neuron = { id: number; links: number[] };
type Camera = typeof home;
type Clip = { insetX: number; insetY: number; width: number; height: number };

// The same mesh is used by the interactive finder and the standalone space.
// Only the finder needs program IDs, filters and a clipping rectangle.
export function orderedNeurons(catalog: Neuron[]) {
  return [...catalog].sort((a, b) => (a.links[0] ?? 8) - (b.links[0] ?? 8) || a.id - b.id);
}

export function createBrain(ordered: Neuron[]) {
  const rand = randomSource();
  const lights = sprites();
  const stars: Star[] = [];
  const web: [number, number][][] = palette.map(() => []);
  const threads: { full: Vertex[]; small: Vertex[]; color: number; light: number }[] = [];
  // Approximate opacity to the nearest 1/255 at small scale and draw similar
  // lines together. Buckets reuse storage and preserve the original depth cue.
  const levels = 64;
  const batches: Vertex[][][] = Array.from({ length: palette.length * levels }, () => []);
  const dust = Array.from({ length: 850 }, () => ({
    x: rand(), y: rand(), size: .25 + rand() ** 4 * 1.3, light: rand(),
  }));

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
        threads.push({ full: fibre, small: compactFibre(fibre), color: tone(fibre[12].x), light: fibre[12].light });
      }
    }
  }

  const projected = stars.map(() => ({ x: 0, y: 0, z: 0 }));
  function drawBrain(ctx: CanvasRenderingContext2D, cx: number, cy: number, radius: number, clock: number,
    current: Camera = home, visible?: Set<number>, selected?: number, clip?: Clip) {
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
      const { insetX, insetY, width, height } = clip;
      ctx.beginPath();
      ctx.rect(insetX, insetY, width - insetX * 2, height - insetY * 2);
      ctx.clip();
    }
    const temp = { x: 0, y: 0, z: 0 };
    // A one-device-pixel stroke takes the fast hairline path on high-DPI
    // canvases. Compensate its light output under additive blending.
    const hairline = radius <= 215 && ctx.getTransform().a >= 1.9;
    ctx.lineWidth = hairline ? .5 : .7;
    if (radius <= 215) {
      for (let i = 0; i < threads.length; i += !clip && radius < 130 ? 2 : 1) {
        const { small, color, light } = threads[i];
        const last = small[small.length - 1];
        const z = last.y * sp + (last.z * cs - last.x * sn) * cp;
        const level = Math.min(levels - 1, Math.max(0, Math.round((.135 + z * .095) * light * 255)));
        batches[color * levels + level].push(small);
      }
      for (let i = 0; i < batches.length; i++) {
        const group = batches[i];
        if (!group.length) continue;
        ctx.beginPath();
        for (const line of group) {
          project(line[0], temp);
          ctx.moveTo(temp.x, temp.y);
          for (let j = 1; j < line.length; j++) {
            project(line[j], temp);
            ctx.lineTo(temp.x, temp.y);
          }
        }
        ctx.strokeStyle = palette[Math.floor(i / levels)];
        ctx.globalAlpha = (i % levels) / 255 * (hairline ? 1.4 : 1);
        ctx.stroke();
        group.length = 0;
      }
    } else {
      for (const { full, color, light } of threads) {
        ctx.beginPath();
        for (const p of full) {
          project(p, temp);
          ctx.lineTo(temp.x, temp.y);
        }
        ctx.strokeStyle = palette[color];
        ctx.globalAlpha = (.135 + temp.z * .095) * light;
        ctx.stroke();
      }
    }
    stars.forEach((p, i) => project(p, projected[i]));
    const density = Math.min(1, radius / 288);
    const sparse = !!visible && visible.size < 60;
    web.forEach((edges, i) => {
      ctx.strokeStyle = palette[i];
      ctx.lineWidth = hairline ? .5 : .67;
      ctx.globalAlpha = (sparse ? .17 : .36) * density * (hairline ? 1.34 : 1);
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
    const focus = selected === undefined ? -1 : stars.findIndex(p => p.id === selected && visible?.has(p.id));
    for (let i = 0; i < stars.length; i++) {
      const star = stars[i], p = projected[i];
      if (clip && visible && !visible.has(star.id)) {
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

  return { stars, projected, lights, dust, drawBrain };
}
