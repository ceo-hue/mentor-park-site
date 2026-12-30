import { glyphs, groupOf, hues } from "../support/institutions/mark";

/** 기관의 종류 그림. 지도의 핀과 같은 색 */
export function OrgMark({ cat, size = 34 }: { cat?: string; size?: number }) {
  const group = groupOf(cat), [light, deep] = hues[group];
  return <span aria-hidden="true" style={{ flex: "none", width: size, height: size, display: "grid", placeItems: "center", borderRadius: "50%", color: "#fff", background: `linear-gradient(140deg, ${light}, ${deep})` }}>
    <svg width={size * .58} height={size * .58} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={glyphs[group]}/></svg>
  </span>;
}
