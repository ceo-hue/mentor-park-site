import { sceneLoop } from "./sceneLoop";
// A small canvas-2D camera for the service worlds. Every world draws points,
// fibres and light sprites through `Frame`; the camera turns, zooms and glides
// to a focus point. HTML buttons ride on top of the points (see `place`) so
// every node stays reachable by keyboard and screen readers.

export type V3 = { x: number; y: number; z: number };
export type Projected = { x: number; y: number; depth: number; scale: number; visible: boolean };

export type Frame = {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  /** seconds since the world opened (frozen when motion is reduced) */
  t: number;
  /** seconds since the previous frame */
  dt: number;
  reduced: boolean;
  /** world-space units → CSS pixels at the focus point */
  unit: number;
  /** how much thicker dust and fibres should be drawn here: 1 on phones, up to 1.8 on large screens */
  grain: number;
  /** draw about half the grains and fibres: phones, and any device that cannot keep up */
  light: boolean;
  project(p: V3): Projected;
  /** a soft round light of `color` centred on (x, y) */
  glow(color: string, x: number, y: number, radius: number, alpha?: number): void;
  /** a cloud of `color` without a bright core, for nebulae */
  haze(color: string, x: number, y: number, radius: number, alpha: number): void;
  /** a straight or curved fibre between two projected points */
  fibre(a: Projected, b: Projected, color: string, alpha: number, width?: number, bend?: number): void;
  /** point on the same curve `fibre` draws, for pulses that travel along it */
  along(a: Projected, b: Projected, k: number, bend?: number): { x: number; y: number };
  /** move the HTML pin `[data-pin=key]` onto a projected point */
  place(key: string, p: Projected, emphasis?: number): void;
};

export type SpaceOptions = {
  draw(frame: Frame): void;
  /** Optional camera choreography, evaluated before projection. */
  pose?: (time: number, dt: number, reduced: boolean) => {yaw:number; pitch:number; zoom:number; focus:V3};
  /** world radius that should fit the shorter side of the free area */
  fit?: number;
  /** half-width of a wide world, when it is wider than `fit` (two rings side by side) */
  fitX?: number;
  /** slow turn while nobody touches the scene (radians per second) */
  spin?: number;
  pitch?: number;
  yaw?: number;
  /** background star colour */
  starTone?: string;
  /** how the visitor arrived (src/app/RouteMotion.tsx): the camera finishes that move here */
  arrive?: "down" | "up" | "side-next" | "side-back" | "view";
};

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
const DISTANCE = 3.6;

export function seeded(seed: number) {
  return () => (seed = seed * 16807 % 2147483647) / 2147483647;
}

export function sprite(color: string) {
  const image = document.createElement("canvas");
  image.width = image.height = 96;
  const ctx = image.getContext("2d")!;
  const halo = ctx.createRadialGradient(48, 48, 0, 48, 48, 48);
  halo.addColorStop(0, "#ffffff");
  halo.addColorStop(.07, color);
  halo.addColorStop(.2, color + "88");
  halo.addColorStop(.46, color + "22");
  halo.addColorStop(1, color + "00");
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, 96, 96);
  return image;
}

/** the same light without its white core */
function cloud(color: string) {
  const image = document.createElement("canvas");
  image.width = image.height = 128;
  const ctx = image.getContext("2d")!;
  const halo = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  [[0, "ff"], [.25, "b0"], [.5, "55"], [.75, "16"], [1, "00"]].forEach(([at, a]) => halo.addColorStop(at as number, color + a));
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, 128, 128);
  return image;
}

export function createSpace(canvas: HTMLCanvasElement, overlay: HTMLElement, options: SpaceOptions) {
  const ctx = canvas.getContext("2d")!;
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  const sprites = new Map<string, HTMLCanvasElement>(), clouds = new Map<string, HTMLCanvasElement>();
  const pins = new Map<string, HTMLElement>();
  const rnd = seeded(2027);
  const stars = Array.from({ length: 900 }, () => {
    const a = rnd() * Math.PI * 2, b = Math.acos(2 * rnd() - 1);
    return { x: Math.sin(b) * Math.cos(a), y: Math.cos(b), z: Math.sin(b) * Math.sin(a), light: rnd() ** 7 };
  });
  const goal = { yaw: options.yaw ?? .5, pitch: options.pitch ?? .32, zoom: 1, x: 0, y: 0, z: 0 };
  const cam = { ...goal };
  // Continue the page change inside the scene: in from further back, out from close up, or across.
  if (options.arrive && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
    const start = { down: { zoom: .62, yaw: 0 }, up: { zoom: 2.3, yaw: 0 }, "side-next": { zoom: .9, yaw: -.9 },
      "side-back": { zoom: .9, yaw: .9 }, view: { zoom: 1.18, yaw: 0 } }[options.arrive];
    cam.zoom = start.zoom;
    cam.yaw += start.yaw;
  }
  const inset = { right: 0, bottom: 0, top: 0 };
  let width = 0, height = 0, last = 0, clock = 0, idleSince = 0;
  // Devices that cannot keep up first get fewer grains, then a coarser canvas.
  let strain = 0, pace = 16;

  function look(name: string) {
    let image = sprites.get(name);
    if (!image) sprites.set(name, image = sprite(name));
    return image;
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    width = rect.width;
    height = rect.height;
    const dpi = Math.min(strain > 1 ? 1 : 2, devicePixelRatio, 2200 / Math.max(width, height, 1));
    canvas.width = Math.round(width * dpi);
    canvas.height = Math.round(height * dpi);
    ctx.setTransform(dpi, 0, 0, dpi, 0, 0);
    wake();
  }

  function rebind() {
    pins.clear();
    overlay.querySelectorAll<HTMLElement>("[data-pin]").forEach(el => pins.set(el.dataset.pin!, el));
    wake();
  }

  function paint(now: number) {
    // High-refresh phones don't need 120+ renders per second during idle spin.
    if (!reduce.matches && width < 901 && now - last < 15) {
      wake();
      return;
    }
    const reduced = reduce.matches;
    const gap = last ? now - last : 0, dt = Math.min(.06, gap / 1000);
    last = now;
    if (!reduced) clock += dt;
    // longer gaps are pauses (another tab, the results sheet), not slowness
    if (gap > 0 && gap < 250) pace += (gap - pace) * .03;
    if (pace > 25 && strain < 2 && clock > 2) {
      strain++;
      pace = 16;
      if (strain > 1) resize();
    }
    if (!idleSince) idleSince = now;
    if (!reduced && options.spin && now - idleSince > 3800) goal.yaw += options.spin * dt;
    const k = reduced ? 1 : 1 - Math.exp(-dt / .16);
    let moving = false;
    for (const key of ["yaw", "pitch", "zoom", "x", "y", "z"] as const) {
      const before = cam[key];
      cam[key] += (goal[key] - cam[key]) * k;
      if (Math.abs(cam[key] - before) > 1e-4) moving = true;
    }

    const pose=options.pose?.(clock,dt,reduced);
    const focus=pose?.focus ?? cam;
    const yaw=cam.yaw+(pose?.yaw ?? 0), pitch=cam.pitch+(pose?.pitch ?? 0);
    const freeW = width - inset.right, freeH = height - inset.bottom - inset.top;
    const cx = freeW / 2, cy = inset.top + freeH / 2;
    const fit = options.fit ?? 1;
    const unit = Math.min(freeW / Math.max(1, (options.fitX ?? fit) / fit), freeH) * .46 / fit * cam.zoom * (pose?.zoom ?? 1);
    const cyw = Math.cos(yaw), syw = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);

    function project(p: V3): Projected {
      const x = p.x - focus.x, y = p.y - focus.y, z = p.z - focus.z;
      const x1 = cyw * x + syw * z, z1 = -syw * x + cyw * z;
      const y2 = cp * y - sp * z1, z2 = sp * y + cp * z1;
      const room = DISTANCE - z2 / (options.fit ?? 1);
      const scale = room > .25 ? DISTANCE / room : 0;
      return { x: cx + x1 * unit * scale, y: cy - y2 * unit * scale, depth: z2, scale, visible: scale > 0 };
    }

    ctx.globalCompositeOperation = "source-over";
    ctx.clearRect(0, 0, width, height);
    ctx.globalCompositeOperation = "lighter";
    // Distant stars turn with the camera but never move closer.
    const far = Math.max(width, height) * .9;
    ctx.fillStyle = options.starTone ?? "#cfe3ff";
    for (const s of stars) {
      const x1 = cyw * s.x + syw * s.z, z1 = -syw * s.x + cyw * s.z;
      const y2 = cp * s.y - sp * z1, z2 = sp * s.y + cp * z1;
      if (z2 > .2) continue;
      const size = .5 + s.light * 1.6;
      ctx.globalAlpha = .18 + .55 * s.light + .1 * Math.sin(clock * .8 + s.x * 40);
      ctx.fillRect(width / 2 + x1 * far, height / 2 - y2 * far, size, size);
    }

    const api: Frame = {
      ctx, width, height, t: clock, dt, reduced, unit, grain: clamp(Math.sqrt(unit / 170), 1, 1.8), light: width < 900 || strain > 0, project,
      haze(color, x, y, radius, alpha) {
        if (radius <= 0 || alpha <= 0) return;
        let image = clouds.get(color);
        if (!image) clouds.set(color, image = cloud(color));
        ctx.globalAlpha = clamp(alpha, 0, 1);
        ctx.drawImage(image, x - radius, y - radius, radius * 2, radius * 2);
      },
      glow(color, x, y, radius, alpha = 1) {
        if (radius <= 0) return;
        ctx.globalAlpha = clamp(alpha, 0, 1);
        ctx.drawImage(look(color), x - radius, y - radius, radius * 2, radius * 2);
      },
      fibre(a, b, color, alpha, lineWidth = 1, bend = 0) {
        if (!a.visible || !b.visible || alpha <= 0) return;
        ctx.globalAlpha = clamp(alpha, 0, 1);
        ctx.strokeStyle = color;
        ctx.lineWidth = lineWidth;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        if (bend) {
          const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
          ctx.quadraticCurveTo(mx - (b.y - a.y) * bend, my + (b.x - a.x) * bend, b.x, b.y);
        } else ctx.lineTo(b.x, b.y);
        ctx.stroke();
      },
      along(a, b, k, bend = 0) {
        const mx = (a.x + b.x) / 2 - (b.y - a.y) * bend, my = (a.y + b.y) / 2 + (b.x - a.x) * bend;
        const u = 1 - k;
        return { x: u * u * a.x + 2 * u * k * mx + k * k * b.x, y: u * u * a.y + 2 * u * k * my + k * k * b.y };
      },
      place(key, p, emphasis = 0) {
        const el = pins.get(key);
        if (!el) return;
        const shown = p.visible && p.x > -40 && p.x < width + 40 && p.y > -40 && p.y < height + 40;
        el.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px) translate(-50%, -50%)`;
        el.style.opacity = shown ? String(clamp(.68 + p.depth * .3 + emphasis, .55, 1)) : "0";
        el.style.zIndex = String(Math.round(100 + p.depth * 40 + emphasis * 60));
        el.style.visibility = shown ? "visible" : "hidden";
      },
    };
    options.draw(api);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
    if (!reduced || moving) wake();
  }

  const loop = sceneLoop(canvas, paint);
  const wake = loop.wake;
  function touch() {
    idleSince = performance.now();
    wake();
  }

  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  reduce.addEventListener("change", wake);
  resize();
  rebind();

  return {
    rebind,
    wake,
    setCovered: loop.setCovered,
    rotate(dx: number, dy: number) {
      goal.yaw += dx * .0075;
      goal.pitch = clamp(goal.pitch + dy * .006, -1.2, 1.2);
      touch();
    },
    zoomBy(factor: number) {
      goal.zoom = clamp(goal.zoom * factor, .55, 3.2);
      touch();
    },
    /** glide the camera so `p` sits at the centre; null returns to the whole world */
    focus(p: V3 | null, zoom = 1.55) {
      goal.x = p?.x ?? 0; goal.y = p?.y ?? 0; goal.z = p?.z ?? 0;
      goal.zoom = p ? zoom : 1;
      touch();
    },
    reset() {
      Object.assign(goal, { yaw: options.yaw ?? .5, pitch: options.pitch ?? .32, zoom: 1, x: 0, y: 0, z: 0 });
      touch();
    },
    /** keep the scene out from under panels that cover the canvas */
    setInset(right: number, bottom: number, top: number) {
      Object.assign(inset, { right, bottom, top });
      wake();
    },
    touch,
    dispose() {
      loop.dispose();
      observer.disconnect();
      reduce.removeEventListener("change", wake);
    },
  };
}

export type Space = ReturnType<typeof createSpace>;

/** evenly spread `n` points on a sphere (golden spiral) */
export function sphere(n: number, radius = 1): V3[] {
  const golden = Math.PI * (3 - Math.sqrt(5));
  return Array.from({ length: n }, (_, i) => {
    const y = n === 1 ? 0 : 1 - (i / (n - 1)) * 2;
    const r = Math.sqrt(1 - y * y);
    const a = golden * i;
    return { x: Math.cos(a) * r * radius, y: y * radius * .78, z: Math.sin(a) * r * radius };
  });
}

/** smoothed per-key values that live outside React state (light levels, module travel) */
export function easer(initial = 0) {
  const values = new Map<string, number>();
  return {
    get: (key: string) => values.get(key) ?? initial,
    to(key: string, goal: number, k: number) {
      const v = values.get(key) ?? initial;
      const next = v + (goal - v) * k;
      values.set(key, next);
      return next;
    },
  };
}
