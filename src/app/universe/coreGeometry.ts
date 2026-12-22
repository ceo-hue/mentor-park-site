import type { V3 } from "./space";

export function lattice(): V3[] {
  // the outer shell of a 4×4×4 grid, as unit offsets in -1..1
  const dots: V3[] = [];
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) for (let l = 0; l < 4; l++) {
    if (![i, j, l].some(n => n === 0 || n === 3)) continue;
    dots.push({ x: i / 1.5 - 1, y: j / 1.5 - 1, z: l / 1.5 - 1 });
  }
  return dots;
}

export function dock(out: V3, slot: V3, progress: number, lift=0): V3 {
  return {
    x: out.x + (slot.x - out.x) * progress,
    y: out.y + (slot.y - out.y) * progress + lift,
    z: out.z + (slot.z - out.z) * progress,
  };
}

export const corners = [-1,1].flatMap(x => [-1,1].flatMap(y => [-1,1].map(z => ({x,y,z}))));
export const edges = corners.flatMap((a,i) => corners.flatMap((b,j) =>
  i < j && Number(a.x!==b.x)+Number(a.y!==b.y)+Number(a.z!==b.z)===1 ? [[i,j] as const] : []
));
