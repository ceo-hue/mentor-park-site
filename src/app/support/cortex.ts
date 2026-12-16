// A folded cortical shell, in two hemispheres. The same surface carries the
// luminous tissue, the short-range connections and the catalog's hit targets.
export function cortex(side: number, u: number, v: number) {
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
