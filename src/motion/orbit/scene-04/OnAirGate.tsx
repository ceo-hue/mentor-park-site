"use client";

import { Orb } from "@/components/ui/Orb";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type MouseEvent } from "react";
import s from "./voyage.module.css";

/** 햇빛이 화면을 채우고 광장으로 넘어가기까지 (ms) */
const WARP_MS = 640;

/**
 * 홈 마지막 장면의 입장 버튼: 작은 ON AIR 불빛과 갈 곳을 함께 적는다.
 * 누르면 지평선의 햇빛이 화면을 채우며 밝은 광장으로 넘어간다.
 * 움직임 줄이기에서는 바로 넘어간다.
 */
export function OnAirGate() {
  const router = useRouter();
  const [warp, setWarp] = useState(false);

  function go(e: MouseEvent<HTMLAnchorElement>) {
    if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    if (warp) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) { router.push("/onair"); return; }
    setWarp(true);
    // 장면 전체가 광장의 밝은 바탕으로 차오른다 (voyage.module.css .landing[data-warp]).
    e.currentTarget.closest<HTMLElement>("[data-landing]")?.setAttribute("data-warp", "");
    // 페이지 전환은 연출이 화면을 밝게 덮은 뒤: 새 광장은 살짝 떠오르기만 한다 (globals.css "warp").
    window.setTimeout(() => {
      document.documentElement.dataset.camera = "warp";
      router.push("/onair");
    }, WARP_MS);
  }

  return <Link href="/onair" prefetch data-exit="sunrise" className={s.gate} onClick={go}>
    <b><i aria-hidden="true"/>ON AIR</b>
    <span>광장 입장하기</span><Orb />
  </Link>;
}
