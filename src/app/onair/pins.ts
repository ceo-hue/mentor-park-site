import { useLayoutEffect, useMemo, useRef, useSyncExternalStore, type RefObject } from "react";

/** 핀을 꽂은 줄. 화면마다 따로 두고, 고르기와 검색은 이 줄에만 적용한다. 이 기기에만 두고 서버로 보내지 않는다 */
type Board = "support" | "investors" | "spaces";
const none: readonly string[] = [], listeners = new Set<() => void>();
const kept = new Map<Board, { raw: string | null; list: readonly string[] }>();

function keep(board: Board, raw: string | null) {
  const was = kept.get(board);
  if (was?.raw === raw) return was.list;
  let list = none;
  try {
    const value: unknown = JSON.parse(raw ?? "[]");
    if (Array.isArray(value)) list = value.filter(v => typeof v === "string");
  } catch { /* 읽을 수 없으면 비운다 */ }
  kept.set(board, { raw, list });
  return list;
}
function read(board: Board) {
  try { return keep(board, localStorage.getItem("onair-pins-" + board)); } catch { return kept.get(board)?.list ?? none; }
}
function toggle(board: Board, id: string) {
  const now = read(board), next = JSON.stringify(now.includes(id) ? now.filter(x => x !== id) : [...now, id]);
  try { localStorage.setItem("onair-pins-" + board, next); } catch { keep(board, next); }
  listeners.forEach(tell => tell());
}
const listen = (tell: () => void) => {
  listeners.add(tell); window.addEventListener("storage", tell);
  return () => { listeners.delete(tell); window.removeEventListener("storage", tell); };
};

/** 꽂은 줄(화면의 차례대로)과 꽂고 빼는 일. 줄이 위로 옮겨 가도 누른 핀은 화면의 같은 자리에 남긴다 */
export function usePins<T extends string>(board: Board, order: readonly T[], body: RefObject<HTMLElement | null>) {
  const list = useSyncExternalStore(listen, () => read(board), () => none), pins = useMemo(() => order.filter(id => list.includes(id)), [order, list]);
  const stay = useRef<{ id: string; top: number } | undefined>(undefined);
  useLayoutEffect(() => {
    const was = stay.current, el = was && body.current?.querySelector(`[data-origin="${was.id}"] [data-pin]`);
    stay.current = undefined;
    if (el) window.scrollBy({ top: el.getBoundingClientRect().top - was!.top, behavior: "instant" });
  }, [list, body]);
  return [pins, (id: T, button: HTMLElement) => { stay.current = { id, top: button.getBoundingClientRect().top }; toggle(board, id); }] as const;
}
