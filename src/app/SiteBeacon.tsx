"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";

/**
 * 페이지를 열 때마다 방문 기록을 한 줄 보낸다 (사이트 관리 > 트래픽).
 * 주소와 처음 들어온 곳(다른 사이트)만 보낸다. 보내지 못해도 화면에는 아무 영향이 없다.
 */
export function SiteBeacon() {
  const path = usePathname();
  const last = useRef<string | null>(null);
  useEffect(() => {
    if (!path || last.current === path) return;
    // 처음 연 화면만 유입(referrer)을 함께 보낸다. 사이트 안에서 옮겨 다닐 때는 빈칸
    const referrer = last.current === null ? document.referrer : "";
    last.current = path;
    // 광장은 첫 주소로 옮긴 뒤에도 같은 이름으로 세어, 옮기기 전 기록과 이어지게 한다
    const body = JSON.stringify({ p: path === "/" ? "/onair" : path, r: referrer });
    try {
      if (navigator.sendBeacon?.("/mentoring/visit", new Blob([body], { type: "text/plain" }))) return;
    } catch {
      // 아래 fetch로
    }
    fetch("/mentoring/visit", { method: "POST", body, keepalive: true, headers: { "content-type": "text/plain" } }).catch(() => {});
  }, [path]);
  return null;
}
