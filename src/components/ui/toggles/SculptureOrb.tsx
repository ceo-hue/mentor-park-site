"use client";

import { useEffect, useRef } from "react";
import { BALL, REACH, sculptures, type Sculpture } from "./sculptures";
import styles from "./toggles.module.css";

const PRESS = 750;
/** 마우스가 없는 기기에서는 누른 뒤 이만큼 보여 준다 */
const LINGER = 1100;

/**
 * 토글 끝의 행성. 손이 닿으면 그 토글의 조형물이 둘레에 나타나고, 누르면 크게 한 번 움직인다.
 * 색은 art(kind)를 입힌 바깥 상자에서 내려온다. 보이지 않을 때는 아무것도 그리지 않는다.
 */
export function SculptureOrb({ kind }: { kind: Sculpture }) {
  const orb = useRef<HTMLSpanElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const host = orb.current?.closest<HTMLElement>("button,a,summary");
    const board = canvas.current;
    const c = board?.getContext("2d");
    if (!host || !board || !c) return;
    const draw = sculptures[kind];
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0, last = 0, show = 0, over = false, pressed = 0, until = 0;

    const paint = (now: number) => {
      frame = 0;
      const still = reduced.matches;
      const goal = over || now < until ? 1 : 0;
      show += (goal - show) * (still ? 1 : 1 - Math.exp(-Math.min(.05, (now - last) / 1000) * 8));
      last = now;
      let press = pressed && !still ? (now - pressed) / PRESS : 0;
      if (press >= 1) press = pressed = 0;
      const k = board.width / (REACH * 2);
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.clearRect(0, 0, board.width, board.height);
      if (show < .01 && !goal && !press) { board.hidden = true; return; }
      c.setTransform(k, 0, 0, k, board.width / 2, board.height / 2);
      draw(c, show, 1 - (1 - press) ** 2, still ? 1 : now / 1000);
      // 움직임 줄이기: 멈춘 그림 한 장만
      if (!still) frame = requestAnimationFrame(paint);
      else if (now < until && !over) window.setTimeout(start, until - now + 20);
    };
    const start = () => {
      if (frame) return;
      if (board.hidden) {
        board.hidden = false;
        const size = orb.current!.offsetWidth * REACH / BALL;
        board.style.width = board.style.height = size + "px";
        board.width = board.height = Math.round(size * Math.min(2, devicePixelRatio || 1));
      }
      last = performance.now();
      frame = requestAnimationFrame(paint);
    };
    const set = (next: boolean) => { over = next; start(); };
    const enter = (e: PointerEvent) => { if (e.pointerType === "mouse") set(true); };
    const leave = () => { if (over) set(false); };
    const focus = () => { if (host.matches(":focus-visible")) set(true); };
    const click = () => { pressed = performance.now(); until = pressed + LINGER; start(); };
    host.addEventListener("pointerenter", enter);
    host.addEventListener("pointerleave", leave);
    host.addEventListener("focus", focus);
    host.addEventListener("blur", leave);
    host.addEventListener("click", click);
    return () => {
      cancelAnimationFrame(frame);
      host.removeEventListener("pointerenter", enter);
      host.removeEventListener("pointerleave", leave);
      host.removeEventListener("focus", focus);
      host.removeEventListener("blur", leave);
      host.removeEventListener("click", click);
    };
  }, [kind]);
  return <span className={styles.orb} ref={orb} aria-hidden="true">
    <i className={styles.ball} />
    <canvas ref={canvas} hidden />
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="m6 9 6 6 6-6" /></svg>
  </span>;
}
