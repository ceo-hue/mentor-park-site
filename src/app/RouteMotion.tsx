"use client";

import { ViewTransition, useEffect } from "react";
import { usePathname } from "next/navigation";
import { leavesSpace, moveBetween, type Move } from "@/app/support/hierarchy";
import { canPass, openHole, passHole } from "./passage";

const key = "onairplanet.camera";
export type Arrival = { move: Move; from: string; to: string; at: number };

/**
 * Point the camera before a page change: where the move starts on screen and
 * which way it goes. Links call this on their own (see RouteMotion); code that
 * navigates with router.push calls it first.
 */
export function aim(move: Move | undefined, x = innerWidth / 2, y = innerHeight / 2, to = "") {
  const root = document.documentElement;
  if (!move) { delete root.dataset.camera; return; }
  root.dataset.camera = move;
  // The leaving page is captured as scrolled; the arriving one starts at the top.
  root.style.setProperty("--camera-x", x + "px");
  root.style.setProperty("--camera-old-y", y + scrollY + "px");
  root.style.setProperty("--camera-new-y", y + "px");
  try {
    sessionStorage.setItem(key, JSON.stringify({ move, from: location.pathname, to, at: Date.now() } satisfies Arrival));
  } catch { /* Storage is optional. */ }
}

/** How the visitor arrived here, for 3D spaces that continue the move in their own camera. */
export function arrival(path: string): Arrival | undefined {
  try {
    const value = JSON.parse(sessionStorage.getItem(key) || "null") as Arrival | null;
    if (value && value.to === path && Date.now() - value.at < 4000) return value;
  } catch { /* Storage is optional. */ }
}

/**
 * The camera grammar of the site. Going one level deeper dollies in toward the
 * link, going back up dollies out, a sibling service pans across, and switching
 * between a 3D space and its flat page cross-dissolves. Leaving space for the
 * bright plaza passes through a black hole (passage.ts). The browser's back and
 * forward buttons skip view transitions, so the arriving page fades in instead.
 */
export default function RouteMotion({ children }: { children: React.ReactNode }) {
  const path = usePathname();

  useEffect(() => {
    function click(e: MouseEvent) {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const link = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!link || (link.target && link.target !== "_self") || link.hasAttribute("download")) return;
      const url = new URL(link.href, location.href);
      if (url.origin !== location.origin || url.pathname === location.pathname) return;
      if (location.pathname === "/about" && url.pathname === "/universe") {
        // Continue from the planet itself, not the top-right account button.
        const box = document.querySelector("[data-home-planet]")?.getBoundingClientRect();
        if (box && box.width && box.height && scrollY < innerHeight * .1) {
          aim("view", box.left + box.width * .5, box.top + box.height * .494, url.pathname);
          const root = document.documentElement;
          root.dataset.camera = "space";
          root.style.setProperty("--planet-radius", Math.min(box.width * (box.width < 450 ? .204 : .221), box.height * .286) + "px");
          return;
        }
      }
      const x = e.clientX || innerWidth / 2, y = e.clientY || innerHeight / 2;
      aim(moveBetween(location.pathname, url.pathname), x, y, url.pathname);
      // 홈 마지막 장면의 입장 버튼은 일출로 넘어간다 (data-exit)
      if (!link.dataset.exit && leavesSpace(location.pathname, url.pathname) && canPass()) openHole(x, y);
    }
    function history() {
      // Back and forward: no view transition, so fade the arriving page and continue the move in 3D.
      const to = location.pathname;
      const from = sessionStorage.getItem("onairplanet.path") ?? "";
      const move = moveBetween(from, to);
      document.documentElement.dataset.arrive = "";
      try {
        if (move) sessionStorage.setItem(key, JSON.stringify({ move, from, to, at: Date.now() } satisfies Arrival));
      } catch { /* Storage is optional. */ }
      setTimeout(() => { delete document.documentElement.dataset.arrive; }, 700);
    }
    addEventListener("click", click, true);
    addEventListener("popstate", history);
    return () => {
      removeEventListener("click", click, true);
      removeEventListener("popstate", history);
    };
  }, []);

  useEffect(() => {
    try { sessionStorage.setItem("onairplanet.path", path); } catch { /* Storage is optional. */ }
    // The move belongs to one page change only.
    // The black hole tidies up after itself (passage.ts).
    const done = setTimeout(() => {
      if (document.documentElement.dataset.camera !== "hole") delete document.documentElement.dataset.camera;
    }, 900);
    return () => clearTimeout(done);
  }, [path]);

  return <ViewTransition key={path} enter="camera" exit="camera" default="none"
    onEnter={() => { if (document.documentElement.dataset.camera === "hole") passHole(); }}>{children}</ViewTransition>;
}
