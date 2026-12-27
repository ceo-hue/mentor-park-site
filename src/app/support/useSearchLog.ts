import { useCallback, useEffect, useRef } from "react";
import { cleanWords } from "@/lib/support/searches";

/**
 * 검색창에 직접 적은 말과 결과 수만 보낸다. 적기를 멈추고 3초가 지났거나, 엔터를 눌렀거나, 결과를 열었을 때 한 번.
 * AI 추천에 적은 문장과 버튼으로 채워진 말은 보내지 않는다. 보내지 못해도 화면에는 영향이 없다.
 */
export function useSearchLog(query: string, ready: boolean, count: (query: string) => number) {
  const typed = useRef(""), sent = useRef(new Set<string>()), counting = useRef(count);
  useEffect(() => { counting.current = count; });
  const flush = useCallback(() => {
    const words = typed.current === query && ready ? cleanWords(query) : null;
    if (!words || sent.current.has(words)) return;
    sent.current.add(words);
    const body = JSON.stringify({ w: words, n: counting.current(query) });
    try { if (navigator.sendBeacon?.("/support/searches", new Blob([body], { type: "text/plain" }))) return; } catch { /* 아래 fetch로 */ }
    fetch("/support/searches", { method: "POST", body, keepalive: true, headers: { "content-type": "text/plain" } }).catch(() => {});
  }, [query, ready]);
  useEffect(() => {
    if (!query.trim() || typed.current !== query) return;
    const timer = setTimeout(flush, 3000);
    return () => clearTimeout(timer);
  }, [query, flush]);
  return { type: (text: string) => { typed.current = text; }, flush };
}
