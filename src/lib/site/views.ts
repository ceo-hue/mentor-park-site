/** 콘텐츠 조회수. 번호는 광장의 관심 번호와 같은 모양이다 (support:12, investor:3, event:slug, mentor:slug, talk:id) */
export const VIEW_KINDS = ["support", "investor", "event", "mentor", "talk"] as const;
export type ViewKind = (typeof VIEW_KINDS)[number];
export type ViewCounts = Record<string, number>;

/** 받은 번호를 종류와 이름으로 나눈다. 모양이 다르면 null */
export function viewItem(raw: unknown): { kind: ViewKind; id: string } | null {
  if (typeof raw !== "string" || raw.length > 80) return null;
  const at = raw.indexOf(":"), kind = VIEW_KINDS.find(k => k === raw.slice(0, at)), id = raw.slice(at + 1);
  if (!kind) return null;
  const shape = kind === "support" || kind === "investor" ? /^\d{1,9}$/ : /^[\p{L}\p{N}_-]{1,60}$/u;
  return shape.test(id) ? { kind, id } : null;
}

/** 만 단위부터는 1.2만처럼 줄인다 */
export const viewWords = (n: number) => n < 10_000 ? n.toLocaleString("ko-KR") : (Math.floor(n / 1000) / 10).toLocaleString("ko-KR") + "만";
