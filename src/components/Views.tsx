"use client";

import { useEffect, useSyncExternalStore } from "react";
import { viewWords, type ViewCounts } from "@/lib/site/views";

/** 조회수. 화면에 하나라도 보이면 한 번 읽고, 열 때마다 서버가 알려 준 수로 바꾼다 */
const endpoint = "/onair/views";
let counts: ViewCounts | null = null, asked = false;
const heard = new Set<() => void>();
const say = () => heard.forEach(f => f());

function ask() {
  if (asked) return;
  asked = true;
  fetch(endpoint).then(r => r.ok ? r.json() : Promise.reject()).then((all: ViewCounts) => {
    // 읽는 사이에 연 것의 새 수를 옛 수로 덮지 않는다
    const next = { ...all };
    for (const [k, n] of Object.entries(counts ?? {})) next[k] = Math.max(n, next[k] ?? 0);
    counts = next; say();
  }).catch(() => { asked = false; });
}
const listen = (f: () => void) => { heard.add(f); ask(); return () => { heard.delete(f); }; };
const none = () => null;

/** 내용을 1초 넘게 열어 두면 조회 한 번. 번호를 비우면 세지 않는다 */
export function useViewed(item?: string) {
  useEffect(() => {
    if (!item) return;
    const timer = setTimeout(() => {
      fetch(endpoint, { method: "POST", body: JSON.stringify({ i: item }), keepalive: true, headers: { "content-type": "text/plain" } })
        .then(r => r.json()).then(r => { if (typeof r.views === "number") { counts = { ...counts, [item]: r.views }; say(); } }).catch(() => {});
    }, 1000);
    return () => clearTimeout(timer);
  }, [item]);
}
/** 서버가 그리는 상세 화면에 두는 표시 */
export function Viewed({ item }: { item: string }) { useViewed(item); return null; }

/** "조회 12". 읽는 동안은 자리만 잡고 보이지 않는다 */
export function Views({ item, className, before }: { item: string; className?: string; /** 목록의 줄: 앞에 붙일 말. 0이면 통째로 비운다 */ before?: string }) {
  const all = useSyncExternalStore(listen, () => counts, none);
  if (before !== undefined && !all?.[item]) return null;
  return <span className={className} data-views={item} style={{ whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums", visibility: all ? undefined : "hidden" }}>{before}조회 {viewWords(all?.[item] ?? 0)}</span>;
}
