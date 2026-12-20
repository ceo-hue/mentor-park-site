"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type MouseEvent } from "react";
import { BrandLogo } from "@/components/ui/LogoMark";
import s from "./voyage.module.css";

/** 빨려 들어가는 연출이 끝나고 광장으로 넘어가기까지 (ms) */
const WARP_MS = 640;
/** 휴대폰: 로고와 ON AIR 사인을 번갈아 보여 주는 간격 (ms) */
const SWAP_MS = 2600;

/**
 * 홈 마지막 장면의 주인공: 가운데 로고가 방송국 'ON AIR' 사인으로 뒤집힌다.
 * - 마우스: 올리면 뒤집히고, 벗어나면 로고로 돌아온다.
 * - 휴대폰(마우스 없음): 장면에 도착하면 잠시 뒤 저절로 켜지고, 로고와 번갈아 보인다.
 * - 누르면 사인이 화면 쪽으로 커지며 빨려 들어가고, 밝은 광장으로 넘어간다.
 * - 움직임 줄이기: 처음부터 ON AIR 사인만 보이고, 누르면 바로 넘어간다.
 */
export function OnAirMark() {
  const router = useRouter();
  const link = useRef<HTMLAnchorElement>(null);
  const [lit, setLit] = useState(false);
  const [warp, setWarp] = useState(false);

  useEffect(() => {
    const el = link.current;
    const scene = el?.closest<HTMLElement>("[data-landing]");
    if (!el || !scene) return;
    // 움직임 줄이기는 CSS가 처음부터 사인 면을 보여 준다.
    if (matchMedia("(prefers-reduced-motion: reduce), (hover: hover) and (pointer: fine)").matches) return;
    let start = 0, swap = 0;
    // 장면은 스크롤 카메라가 도착했을 때 inert가 풀린다: 그때부터 번갈아 켠다.
    const sync = () => {
      clearTimeout(start); clearInterval(swap);
      if (scene.inert) { setLit(false); return; }
      start = window.setTimeout(() => {
        setLit(true);
        swap = window.setInterval(() => setLit(on => !on), SWAP_MS);
      }, 1200);
    };
    const watch = new MutationObserver(sync);
    watch.observe(scene, { attributes: true, attributeFilter: ["inert"] });
    sync();
    return () => { watch.disconnect(); clearTimeout(start); clearInterval(swap); };
  }, []);

  function go(e: MouseEvent<HTMLAnchorElement>) {
    if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    if (warp) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) { router.push("/onair"); return; }
    setLit(true);
    setWarp(true);
    // 장면 전체가 광장의 밝은 바탕으로 차오른다 (voyage.module.css .landing[data-warp]).
    e.currentTarget.closest<HTMLElement>("[data-landing]")?.setAttribute("data-warp", "");
    // 페이지 전환은 연출이 화면을 밝게 덮은 뒤: 새 광장은 살짝 떠오르기만 한다 (globals.css "warp").
    window.setTimeout(() => {
      document.documentElement.dataset.camera = "warp";
      router.push("/onair");
    }, WARP_MS);
  }

  return <Link ref={link} href="/onair" prefetch className={s.mark} data-lit={lit || undefined} data-warp={warp || undefined}
      aria-label="ON AIR 광장으로 가기" onClick={go}
      onMouseEnter={() => setLit(true)} onMouseLeave={() => { if (!warp) setLit(false); }}
      onFocus={() => setLit(true)} onBlur={() => { if (!warp) setLit(false); }}>
      <span className={s.faces} aria-hidden="true">
        <span className={s.face}><BrandLogo className={s.markLogo}/></span>
        <span className={s.face + " " + s.sign}><i/>ON AIR</span>
      </span>
    </Link>;
}
