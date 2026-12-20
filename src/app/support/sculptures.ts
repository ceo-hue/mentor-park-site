// Parametric geometry in local 3D coordinates. Keep all samples and light
// textures outside the animation loop, including the two neuron arborizations.
type Point = { x: number; y: number; z: number; size: number; color: number };
export type Shape = { dust: Point[]; strands: Point[][]; colors: string[] };
type ObjectId = "mentor" | "pmf" | "event" | "project" | "investor";
const tau = 2 * Math.PI;
const { sin, cos } = Math;

export function seeded(seed: number) {
  return () => (seed = seed * 16807 % 2147483647) / 2147483647;
}

export function lightSprite(color: string) {
  const image = typeof document === "undefined" ? new OffscreenCanvas(96, 96) : document.createElement("canvas");
  image.width = image.height = 96;
  const ctx = image.getContext("2d") as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
  const halo = ctx.createRadialGradient(48, 48, 0, 48, 48, 48);
  halo.addColorStop(0, "#ffffff");
  halo.addColorStop(.06, color);
  halo.addColorStop(.17, color + "80");
  halo.addColorStop(.44, color + "22");
  halo.addColorStop(1, color + "00");
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, 96, 96);
  return image;
}

// Two families of rippling latitude lines share an axis. As their phases
// converge the two envelopes read as a single oscillating shell.
function resonance(): Shape {
  const wave:Shape={strands:[],dust:[],colors:["#b691ff","#ffa3f6"]};
  for(let i=0;i<=44;i++) {
    const h=(i/44-.5)*1.63;
    const radius=.96*Math.sqrt(1-h*h/.73);
    const color=i%2, side=color===0?1:-1;
    const line:Point[]=[];
    for(let j=0;j<=88;j++){
      const a=tau*j/88;
      const r=radius*(1+.085*sin(4*a+6*h*side)+.055*cos(7*a+8*h));
      const p={x:r*cos(a),y:h+.077*sin(a*3+h*5*side),z:r*sin(a),color,size:.85};
      line.push(p);
      if((i*13+j)%17===0)wave.dust.push(p);
    }
    wave.strands.push(line);
  }
  return wave;
}

export function buildSculptures(): Record<ObjectId, Shape> {
  const rnd = seeded(4815);
  const jitter = () => rnd() + rnd() + rnd() - 1.5;
  const neuron: Shape = { dust: [], strands: [], colors: ["#55e1d0", "#75caff", "#aaffea"] };
  const spiral: Shape = { dust: [], strands: [], colors: ["#eda16c", "#ffce87", "#ffe7db", "#cd8cff"] };
  const cube: Shape = { dust: [], strands: [], colors: ["#6da4ff", "#76d9ff", "#b7aaff"] };

  for (const side of [-1, 1]) {
    const center = side * .46;
    const color = side < 0 ? 0 : 1;
    // The dendrites taper and branch away from each nucleus.
    for (let i = 0; i < 24; i++) {
      const angle = tau * (i + rnd()) / 24;
      const dx = side * (.27 + .44 * cos(angle)), dy = .61 * sin(angle), dz = .56 * jitter();
      const length = .59 + rnd() * .57;
      const strand = [];
      for (let j = 0; j <= 35; j++) {
        const k = j / 35 * length;
        const x = center + k * dx + .033 * sin(k * 13 + i);
        const y = k * dy + .05 * sin(8 * k + i) + jitter() * .013;
        const z = k * dz + .048 * sin(15 * k);
        strand.push({ x, y, z, color, size: 1 });
        if (j % 2 === 0) neuron.dust.push({ x, y, z, size: 1 + rnd() ** 4 * 2, color });
        if (j === 17 || j === 27) {
          const fork = Array.from({ length: 10 }, (_, a) => ({
            x: x + a * .035 * (dx + .6 * dy), y: y + a * .04 * (dy - .7 * dx) + jitter() * .02,
            z: z + a * .018, size: 1, color,
          }));
          neuron.strands.push(fork);
        }
      }
      neuron.strands.push(strand);
    }
    neuron.dust.push({ x: center, y: 0, z: .04, size: 12, color: 2 });
    for (let j = 0; j < 760; j++) {
      const a = rnd() * tau, b = Math.acos(2 * rnd() - 1);
      const r = (.16 + .043 * sin(a * 5 + b * 3)) * (.72 + .4 * rnd());
      neuron.dust.push({ x: center + r * cos(a) * sin(b), y: r * sin(a) * sin(b), z: r * cos(b), color, size: rnd() * 1.6 });
    }
    for (let j = 0; j < 18; j++) {
      neuron.strands.push(Array.from({ length: 32 }, (_, n) => {
        const t = n / 31;
        return { x: center * (1 - t), y: .08 * sin(j + t * 7) * (1 - .85 * t),
          z: .09 * cos(j + t * 7), color, size: 1 };
      }));
    }
  }

  for (let i = 0; i < 5300; i++) {
    const r = rnd() ** 1.15;
    const angle = (i % 3) * tau / 3 + 4.1 * Math.log(1 + r * 2.1) + jitter() * (i % 5 ? .32 : 1.8);
    const radius = r + jitter() * .052;
    spiral.dust.push({ x: radius * cos(angle), y: radius * sin(angle), z: jitter() * (.05 + .19 * (1 - r) ** 6),
      color: r < .18 ? 2 : rnd() < r * .48 ? 3 : i % 2, size: .54 + rnd() ** 9 * 2.38 });
  }
  spiral.dust.push({ x: 0, y: 0, z: 0, size: 16, color: 1 });

  // Eight independent lattices around a luminous core.
  for (let octant = 0; octant < 8; octant++) {
    const signs = [1, 2, 4].map(bit => octant & bit ? 1 : -1);
    for (let axis = 0; axis < 3; axis++) {
      for (let row = 0; row <= 9; row++) {
        const strand = [];
        for (let col = 0; col <= 9; col++) {
          const coords = [.54, .085 + row * .05, .085 + col * .05];
          const [x, y, z] = signs.map((s, k) => s * coords[(axis + k) % 3]);
          const edge = (row === 0 || row === 9) && (col === 0 || col === 9);
          const point = { x, y, z, color: axis, size: edge ? 3.9 : 1.1 };
          cube.dust.push(point);
          strand.push(point);
        }
        if (row % 3 === 0) cube.strands.push(strand);
      }
    }
  }
  cube.dust.push({ x: 0, y: 0, z: 0, color: 1, size: 16 });

  // A double helix laid along x: seed, early and growth bands, as on the investor page.
  const helix: Shape = { dust: [], strands: [], colors: ["#78eee0", "#ffd479", "#b8a8ff"] };
  const band = (x: number) => (x < -.3 ? 0 : x < .3 ? 1 : 2);
  for (const phase of [0, Math.PI]) {
    const strand: Point[] = [];
    for (let j = 0; j <= 140; j++) {
      const x = -.95 + 1.9 * j / 140, a = x * 9.4 + phase;
      const point = { x, y: .3 * cos(a), z: .3 * sin(a), color: band(x), size: 1 };
      strand.push(point);
      helix.dust.push({ ...point, size: .6 + rnd() ** 6 * 2.4 });
    }
    helix.strands.push(strand);
  }
  for (let k = 0; k < 34; k++) {
    const x = -.92 + 1.84 * k / 33, a = x * 9.4;
    const color = band(x);
    helix.strands.push(Array.from({ length: 9 }, (_, n) => {
      const f = n / 8 * 2 - 1;
      return { x, y: .3 * cos(a) * f, z: .3 * sin(a) * f, color, size: 1 };
    }));
    helix.dust.push({ x, y: .3 * cos(a), z: .3 * sin(a), color, size: 2.6 }, { x, y: -.3 * cos(a), z: -.3 * sin(a), color, size: 2.6 });
  }
  return { mentor: neuron, pmf: resonance(), event: spiral, project: cube, investor: helix };
}

export function sculptures(ctx: CanvasRenderingContext2D) {
  const models = buildSculptures();
  const lights = new Map<string, CanvasImageSource>();
  for (const model of Object.values(models)) for (const color of model.colors) lights.set(color, lightSprite(color));
  return (id: ObjectId, x: number, y: number, radius: number, t: number, turn: number, tilt: number, opacity: number) => {
    const shape = models[id];
    const pitch = (id === "event" ? 1.04 : id === "project" ? -.54 : .22) + tilt;
    const yaw = id === "project" ? .72 + .19 * t + turn : .22 * sin(.6 * t) + turn;
    const roll = id === "pmf" ? -.16 : id === "project" ? -.08 : -.39;
    const cp = cos(pitch), sp = sin(pitch), cy = cos(yaw), sy = sin(yaw), cr = cos(roll), sr = sin(roll);
    const spin = id === "event" ? -t * .075 : 0; // trailing arms: turn against the winding
    const ct = cos(spin), st = sin(spin);
    const twist = id === "investor" ? t * .5 : 0; // the helix turns about its own axis
    const cw = cos(twist), sw = sin(twist);
    let sx = 0, syScreen = 0, depth = 0;
    const gap = id === "project" ? .032 * (1 + sin(t * .9)) : 0;
    function project(q: Point) {
      const p = twist ? { ...q, y: cw * q.y - sw * q.z, z: sw * q.y + cw * q.z } : q;
      const side = p.color === 0 ? 1 : -1;
      const a = id === "pmf" ? p.x + side * (.052 + .043 * sin(t * 1.8)) : ct * p.x - st * p.y + Math.sign(p.x) * gap;
      const b = id === "pmf" ? p.y + .079 * sin(p.z * 5 + a * 4 + t * 1.8 + side * 1.2) : st * p.x + ct * p.y + Math.sign(p.y) * gap;
      const c = p.z + Math.sign(p.z) * gap;
      const u = cy * a + sy * c, z = cy * c - sy * a;
      const v = cp * b - sp * z;
      depth = sp * b + cp * z;
      const scale = radius / (1 - depth * .19);
      sx = x + (cr * u - sr * v) * scale;
      syScreen = y + (sr * u + cr * v) * scale;
    }
    ctx.lineWidth = Math.min(1.4, Math.max(.54, radius / 108));
    for (const line of shape.strands) {
      ctx.beginPath();
      for (const p of line) { project(p); ctx.lineTo(sx, syScreen); }
      ctx.globalAlpha = opacity * (id === "pmf" ? .41 : .37) * (1 + depth * .48);
      ctx.strokeStyle = shape.colors[line[0].color];
      ctx.stroke();
    }
    const unit = Math.max(.65, Math.min(2.5, radius / 96));
    for (const p of shape.dust) {
      project(p);
      const color = shape.colors[p.color];
      const size = p.size * (id === "event" ? Math.sqrt(unit) : unit);
      ctx.globalAlpha = Math.min(1, (.66 + depth * .45) * opacity);
      if (p.size > 2.5) {
        const r = size * 2.8;
        ctx.drawImage(lights.get(color)!, sx - r, syScreen - r, 2 * r, 2 * r);
      } else {
        ctx.fillStyle = color;
        ctx.fillRect(sx, syScreen, size, size);
      }
    }
    if (id === "pmf") {
      const r = radius * .82;
      ctx.globalAlpha = opacity * (.75 + .14 * sin(t * 2));
      ctx.drawImage(lights.get(shape.colors[1])!, x - r, y - r, r * 2, r * 2);
    }
    if (id === "mentor") {
      for (let i = 0; i < 3; i++) {
        const phase = (t * .75 + i / 3) % 1;
        project({ x: .92 * (phase - .5), y: .028 * sin(phase * tau), z: .11, size: 1, color: 0 });
        ctx.globalAlpha = opacity;
        const r = 15 * unit;
        ctx.drawImage(lights.get(shape.colors[2])!, sx - r, syScreen - r, 2 * r, 2 * r);
      }
    }
  };
}
