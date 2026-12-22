import { useEffect, useRef } from "react";

/** 키보드로 볼 만한 최소 높이. 주소창이 접히고 펴지는 정도(약 60~80px)는 키보드로 보지 않는다. */
const KEYBOARD = 120;
const GAP = 8;

type Screen = { height: number; offsetTop: number; scale: number };

/**
 * 화면 아래 고정된 검색창을 몇 px 올려야 키보드 바로 위에 놓이는지.
 * 키보드가 없으면 undefined.
 * bottom: 올리기 전 검색창 아래 끝 · full: 키보드가 없을 때의 화면 높이 · screen: 키보드를 뺀, 지금 실제로 보이는 영역
 */
export function keyboardLift(bottom: number, full: number, screen: Screen) {
  // 두 손가락으로 확대한 화면도 보이는 영역이 줄어든다. 키보드가 아니므로 건드리지 않는다.
  if (screen.scale > 1.05 || full - screen.height < KEYBOARD) return undefined;
  return Math.max(0, Math.round(bottom - (screen.offsetTop + screen.height - GAP)));
}

/**
 * 휴대폰 키보드는 페이지 크기를 바꾸지 않고 그 위를 덮는다. 그래서 `bottom` 으로 고정한 검색창은 키보드 뒤에 숨는다.
 * 실제로 보이는 영역(visualViewport)을 따라가며 --lift(올릴 높이), --view(보이는 높이), --top(보이는 영역의 위 끝)을 검색창에 적어 둔다.
 */
export function useAboveKeyboard() {
  const bar = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const node = bar.current, screen = window.visualViewport;
    if (!node || !screen) return;
    const phone = matchMedia("(max-width: 900px)");
    let frame = 0, lift = 0, seen = "";
    const measure = () => {
      frame = 0;
      const typing = phone.matches && node.contains(document.activeElement);
      const next = typing
        ? keyboardLift(node.getBoundingClientRect().bottom + lift, document.documentElement.clientHeight, screen) : undefined;
      const now = next !== undefined ? `${next} ${Math.round(screen.height)} ${Math.round(screen.offsetTop)}` : "";
      if (now === seen) return;
      seen = now;
      lift = next ?? 0;
      const [up, view, top] = now.split(" ");
      for (const [name, value] of [["--lift", up], ["--view", view], ["--top", top]]) {
        if (value) node.style.setProperty(name, value + "px");
        else node.style.removeProperty(name);
      }
    };
    const soon = () => { if (!frame) frame = requestAnimationFrame(measure); };
    // 휴대폰 키보드의 '검색'을 누르면 키보드를 내려 결과를 보여 준다 (한글 조합 중에는 제외)
    const enter = (e: KeyboardEvent) => {
      if (e.key === "Enter" && !e.isComposing && seen && e.target instanceof HTMLInputElement) e.target.blur();
    };
    screen.addEventListener("resize", soon);
    screen.addEventListener("scroll", soon);
    node.addEventListener("focusin", soon);
    node.addEventListener("focusout", soon);
    node.addEventListener("keydown", enter);
    return () => {
      screen.removeEventListener("resize", soon);
      screen.removeEventListener("scroll", soon);
      node.removeEventListener("focusin", soon);
      node.removeEventListener("focusout", soon);
      node.removeEventListener("keydown", enter);
      cancelAnimationFrame(frame);
    };
  }, []);

  return bar;
}
