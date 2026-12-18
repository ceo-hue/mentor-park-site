import { createBrain } from "./brain";
import { mapIds as ids, worlds, type World } from "./worlds";
import { lightSprite, sculptures, seeded } from "./sculptures";

const smooth = (p: number) => p * p * p * (10 + p * (6 * p - 15));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (n: number) => Math.min(1, Math.max(0, n));

export function exploreSpace(canvas: HTMLCanvasElement, links: number[][], field: HTMLElement) {
  const { drawBrain } = createBrain(links.map((links, id) => ({ id, links })));
  let recommended: World | undefined;
  const ctx = canvas.getContext("2d")!;
  const drawWorld = sculptures(ctx);
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  const rnd = seeded(1613);
  const stars = Array.from({ length: 1650 }, () => ({
    x: rnd(), y: rnd(), z: rnd(), brightness: Math.pow(rnd(), 6),
  }));
  const lights = ids.map(id => lightSprite(worlds[id].tone));
  const white = lightSprite("#9fcfff");
  const labels = ids.map(id => field.querySelector<HTMLElement>('[data-node="' + id + '"]')!);
  let width = 0, height = 0, frame = 0, last = 0, clock = 0;
  let centerX = 0, centerY = 0;
  let start = 0, reveal = 0, departure: { id: World; start: number; from: number; done: () => void } | undefined;
  let active: World | undefined;
  let paused = false;
  const mouse = { x: 0, y: 0, turn: 0, tilt: 0 };
  const view = { ...mouse };
  const nodes = ids.map((id, i) => ({ id, x: 0, y: 0, r: 0, hot: 0, label: labels[i] }));
  const root = document.documentElement;
  const fromHome = root.dataset.camera === "space";
  const origin = fromHome ? {
    x: parseFloat(root.style.getPropertyValue("--camera-x")),
    y: parseFloat(root.style.getPropertyValue("--camera-new-y")),
    radius: parseFloat(root.style.getPropertyValue("--planet-radius")),
  } : null;

  function resize() {
    const bounds = canvas.getBoundingClientRect();
    const rect = field.getBoundingClientRect();
    width = bounds.width;
    height = bounds.height;
    const dpi = Math.min(2, devicePixelRatio, 2050 / Math.max(width, height));
    if (canvas.width !== Math.round(width * dpi)) canvas.width = Math.round(width * dpi);
    if (canvas.height !== Math.round(height * dpi)) canvas.height = Math.round(height * dpi);
    ctx.setTransform(dpi, 0, 0, dpi, 0, 0);
    centerX = rect.left - bounds.left + rect.width * .5;
    centerY = rect.top - bounds.top + rect.height * .47;
    const compact = rect.width < 650 && rect.height > rect.width * .8;
    const dx = Math.min(rect.width * (compact ? .283 : .305), rect.height * .78);
    const dy = rect.height * (compact && rect.height > 410 ? .292 : .253);
    const radius = Math.min(dx * (compact ? .46 : .355), dy * .63, 160);
    nodes.forEach((node, i) => {
      node.x = centerX + (i === 0 ? 0 : i % 2 ? -dx : dx);
      node.y = centerY + (i === 0 ? 0 : i <= 2 ? -dy : dy);
      node.r = i === 0 ? Math.min(radius * 1.42, dx * .52, dy * .86) : radius;
      node.label.style.left = node.x + bounds.left - rect.left + "px";
      node.label.style.top = node.y + bounds.top - rect.top + "px";
      node.label.style.setProperty("--radius", node.r + "px");
    });
    refresh();
  }

  function paint(now: number) {
    frame = 0;
    if (!start) start = now;
    if (!reduce.matches && now - last < 24) { refresh(); return; }
    const delta = Math.max(0, Math.min(60, now - last));
    last = now;
    const blend = reduce.matches ? 1 : 1 - Math.exp(-delta / 165);
    if (!reduce.matches) clock += delta / 1000;
    const exit = !departure ? 0 : reduce.matches ? 1 : smooth(clamp((now - departure.start) / (departure.id === "support" ? 780 : 870)));
    // The page transition and the pullback share a single timeline.
    const entry = reduce.matches ? 1 : smooth(clamp((now - start) / 930));
    reveal = departure?.id === "support" ? departure.from * (1 - exit) : entry;
    const fade = smooth(clamp((reveal - .08) / .82));
    const through = departure?.id === "support" ? 0 : exit;
    const dest = nodes.find(n => n.id === departure?.id);
    const scale = 1 + through ** 3 * 11;
    const zoom = 1 + (1 - reveal) * (origin ? .82 : 1.45);
    const cx = mix(origin?.x ?? centerX, centerX, reveal);
    const cy = mix(origin?.y ?? centerY, centerY, reveal);
    const panX = dest ? (centerX - dest.x) * through : 0;
    const panY = dest ? (centerY - dest.y) * through : 0;
    view.x = mix(view.x, mouse.x, blend);
    view.y = mix(view.y, mouse.y, blend);
    view.turn = mix(view.turn, mouse.turn, blend);
    view.tilt = mix(view.tilt, mouse.tilt, blend);
    ctx.clearRect(0, 0, width, height);
    ctx.globalCompositeOperation = "lighter";
    for (const star of stars) {
      const k = 1 + (zoom - 1 + through * 2) * star.z;
      const x = width * (.5 + (star.x - .5) * k) + (view.x * 22 + panX) * star.z;
      const y = height * (.5 + (star.y - .5) * k) + (view.y * 22 + panY) * star.z;
      const size = .48 + star.brightness * 1.3;
      ctx.globalAlpha = .22 + .5 * star.brightness + .14 * Math.sin(clock + star.x * 80);
      ctx.fillStyle = "#cde4ff";
      ctx.fillRect(x, y, size, size);
      if (star.brightness > .91) ctx.drawImage(white, x - 7, y - 7, 14, 14);
    }
    ctx.save();
    ctx.translate(centerX, centerY);
    ctx.scale(scale, scale);
    ctx.translate(panX - centerX, panY - centerY);
    const selected = active ?? recommended;
    nodes.forEach((node, i) => {
      const { id, label } = node;
      node.hot = mix(node.hot, selected === id ? 1 : 0, blend);
      const px = view.x * (i === 0 ? 4 : 11), py = view.y * (i === 0 ? 4 : 11);
      const x = cx + (node.x - centerX) * zoom + px * reveal;
      const y = cy + (node.y - centerY) * zoom + py * reveal;
      const initialRadius = i === 0 ? origin?.radius ?? node.r * 1.65 : node.r * 1.35;
      const r = mix(initialRadius, node.r * (1 + .075 * node.hot), reveal);
      label.style.translate = px + "px " + py + "px";
      label.style.opacity = String(smooth(clamp((reveal - .52) / .48)) * (1 - through));
      if (i !== 0 && (!fade || through > .66 && departure?.id !== id)) return;
      const opacity = (i === 0 ? 1 : fade) * (active && active !== id ? .68 + .32 * node.hot : 1);
      if (i) {
        // Curved optical fibres carry light from the brain to each destination.
        const bx = cx + (x - cx) * .42;
        const by = cy + (y - cy) * .07;
        ctx.strokeStyle = worlds[id].tone;
        for (let j = -3; j <= 3; j++) {
          ctx.globalAlpha = opacity * (.075 + .13 * node.hot);
          ctx.lineWidth = j === 0 ? 1.1 : .55;
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          ctx.quadraticCurveTo(bx, by + j * r * .13, x, y);
          ctx.stroke();
        }
        const phase = (clock * .19 + i * .26) % 1;
        const u = 1 - phase;
        const pulse = 6 + node.hot * 12;
        ctx.globalAlpha = opacity * (.3 + .7 * node.hot);
        ctx.drawImage(lights[i], u*u*cx + 2*u*phase*bx + phase*phase*x - pulse,
          u*u*cy + 2*u*phase*by + phase*phase*y - pulse, pulse * 2, pulse * 2);
      }
      const halo = ctx.createRadialGradient(x, y, 0, x, y, r * 1.95);
      halo.addColorStop(0, worlds[id].tone + "4d");
      halo.addColorStop(.47, worlds[id].tone + "19");
      halo.addColorStop(1, worlds[id].tone + "00");
      ctx.globalAlpha = opacity * (.61 + node.hot * .39);
      ctx.fillStyle = halo;
      ctx.fillRect(x - r * 2, y - r * 2, 4 * r, 4 * r);
      if (id === "support") {
        if (through < .65) drawBrain(ctx, x, y, r, clock);
      } else {
        drawWorld(id, x, y, id === "project" ? r * .91 : r, clock, view.turn + view.x * .17, view.tilt + view.y * .18, opacity);
      }
    });
    ctx.restore();
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
    if (departure && exit === 1) {
      const done = departure.done;
      departure = undefined;
      done();
      return;
    }
    if (!reduce.matches) refresh();
  }
  function refresh() {
    if (!paused && !frame) frame = requestAnimationFrame(paint);
  }
  const observer = new ResizeObserver(resize);
  observer.observe(field);
  observer.observe(canvas);
  reduce.addEventListener("change", refresh);
  resize();
  return {
    pause(value: boolean) {
      paused = value;
      if (paused) {
        cancelAnimationFrame(frame);
        frame = 0;
      } else refresh();
    },
    recommend(id?: World) { recommended = id; refresh(); },
    highlight(id?: World) { active = id; refresh(); },
    move(x: number, y: number) {
      if (reduce.matches) return;
      mouse.x = x; mouse.y = y;
    },
    rotate(dx: number, dy: number) {
      mouse.turn += dx * .009;
      mouse.tilt = Math.max(-.75, Math.min(.75, mouse.tilt - dy * .007));
      refresh();
    },
    depart(id: World, done: () => void) {
      departure = { id, done, start: performance.now(), from: reveal };
      refresh();
    },
    dispose() {
      cancelAnimationFrame(frame);
      observer.disconnect();
      reduce.removeEventListener("change", refresh);
    },
  };
}
