const COUNT = 16;
/** 우주 화면과 밝은 화면 어디에서나 보이는 별빛 */
const COLORS = ["#6f9dff", "#2ecbe4", "#ffbb3d", "#b57bff"];
/** 네 갈래로 반짝이는 별 */
const STAR = "polygon(50% 0,60% 40%,100% 50%,60% 60%,50% 100%,40% 60%,0 50%,40% 40%)";

/** 열린 창(dialog)은 맨 위층이라 그 안에 그려야 가려지지 않는다 */
const layer = (at: Element) => at.closest("dialog[open]") ?? document.body;

/** 버튼을 누른 자리에서 튀는 별 */
export function burst(at: Element) {
  const box = at.getBoundingClientRect();
  const x = box.left + box.width / 2, y = box.top + box.height / 2;
  const reach = Math.min(box.width, box.height) / 2;
  const sky = document.createElement("div");
  sky.setAttribute("aria-hidden", "true");
  sky.style.cssText = `position:fixed;left:${x}px;top:${y}px;width:0;height:0;z-index:2147483000;pointer-events:none`;
  for (let i = 0; i < COUNT; i++) {
    const angle = (i + Math.random() * .7) / COUNT * Math.PI * 2;
    const far = reach + 14 + Math.random() * 40;
    const size = i % 4 ? 3 + Math.random() * 3 : 13 + Math.random() * 6;
    const color = COLORS[(i + (i >> 2)) % COLORS.length];
    const star = document.createElement("i");
    star.style.cssText = `position:absolute;left:${-size / 2}px;top:${-size / 2}px;width:${size}px;height:${size}px;background:${color};`
      + (i % 4 ? `border-radius:50%;box-shadow:0 0 7px ${color}` : `clip-path:${STAR}`);
    const go = (d: number, scale: number) => `translate(${Math.cos(angle) * d}px,${Math.sin(angle) * d}px) scale(${scale}) rotate(${d * 2}deg)`;
    star.animate([
      { transform: go(reach * .7, .3), opacity: 0, easing: "cubic-bezier(.1,.7,.4,1)" },
      { transform: go(reach + (far - reach) * .8, 1), opacity: 1, offset: .4 },
      { transform: go(far, 0), opacity: 0 },
    ], { duration: 560 + Math.random() * 340, fill: "both" });
    sky.append(star);
  }
  layer(at).append(sky);
  window.setTimeout(() => sky.remove(), 920);
}

/** 새 별의 탄생: 관심 하트를 담는 순간 하트가 부풀고 빛의 고리와 별이 퍼진다. */
export function starBirth(at: HTMLElement) {
  const box = at.getBoundingClientRect();
  at.querySelector("svg")?.animate([{ transform: "scale(.4)" }, { transform: "scale(1.35)", offset: .5 }, { transform: "none" }], 460);
  const sky = document.createElement("div");
  sky.setAttribute("aria-hidden", "true");
  sky.style.cssText = `position:fixed;left:${box.left + box.width / 2}px;top:${box.top + box.height / 2}px;width:0;height:0;z-index:2147483000;pointer-events:none`;
  const add = (size: number, look: string, frames: Keyframe[], duration: number) => {
    const el = document.createElement("i");
    el.style.cssText = `position:absolute;box-sizing:border-box;left:${-size / 2}px;top:${-size / 2}px;width:${size}px;height:${size}px;border-radius:50%;${look}`;
    el.animate(frames, { duration, easing: "cubic-bezier(.2,.6,.5,1)", fill: "both" });
    sky.append(el);
  };
  const reach = Math.max(box.width, 26);
  add(reach, "border:2.5px solid #ff7da0", [{ transform: "scale(.4)", opacity: 1 }, { transform: "scale(1.35)", opacity: .9, offset: .6 }, { transform: "scale(1.7)", opacity: 0 }], 680);
  for (let i = 0; i < 12; i++) {
    const a = i / 12 * Math.PI * 2, far = reach / 2 + (i % 2 ? 15 : 7);
    const go = (k: number, scale: number) => `translate(${Math.cos(a) * far * k}px,${Math.sin(a) * far * k}px) scale(${scale})`;
    add(i % 2 ? 7 : 5, `background:${["#eb3361", "#ffb53d", "#a96bff"][i % 3]}`,
      [{ transform: go(.2, 1), opacity: 1 }, { transform: go(1, 1), opacity: 1, offset: .5 }, { transform: go(1.12, 0), opacity: 0 }], 760);
  }
  layer(at).append(sky);
  window.setTimeout(() => sky.remove(), 800);
}

/** 고른 것의 둘레로 번지는 공명 두 겹 (관리 화면은 calm: 짧고 옅은 한 겹). 색은 그 화면의 --tone */
export function ripple(at: Element, calm = false) {
  const box = at.getBoundingClientRect(), look = getComputedStyle(at);
  const color = look.getPropertyValue("--tone").trim() || "#6f9dff";
  const sky = document.createElement("div");
  sky.setAttribute("aria-hidden", "true");
  sky.style.cssText = `position:fixed;left:${box.left}px;top:${box.top}px;width:${box.width}px;height:${box.height}px;z-index:2147483000;pointer-events:none`;
  const round = parseFloat(look.borderTopLeftRadius) || 10;
  const reach = calm ? 6 : 13;
  for (const delay of calm ? [0] : [0, 130]) {
    const ring = document.createElement("i");
    ring.style.cssText = `position:absolute;box-sizing:border-box;border:2px solid ${color}`;
    ring.animate([
      { inset: "0px", borderRadius: `${round}px`, opacity: calm ? .6 : .9 },
      { inset: `-${reach}px`, borderRadius: `${round + reach}px`, opacity: 0 },
    ], { duration: calm ? 340 : 560, delay, easing: "ease-out", fill: "both" });
    sky.append(ring);
  }
  layer(at).append(sky);
  window.setTimeout(() => sky.remove(), 720);
}

/** 날짜와 시간을 고르면 그 모서리에 초승달이 떠서 보름달로 찬다 */
export function moonrise(at: Element, calm = false) {
  const box = at.getBoundingClientRect(), size = calm ? 14 : 18;
  const moon = document.createElement("i");
  moon.setAttribute("aria-hidden", "true");
  moon.style.cssText = `position:fixed;left:${box.right - size * .8}px;top:${box.top - size * .4}px;width:${size}px;height:${size}px;border-radius:50%;z-index:2147483000;pointer-events:none;background:#ffd778`;
  moon.animate([
    { transform: "translateY(9px)", opacity: 0, boxShadow: "inset -11px 2px 0 #26346b, 0 0 0 #ffd77800" },
    { transform: "none", opacity: 1, boxShadow: "inset -11px 2px 0 #26346b, 0 0 0 #ffd77800", offset: .25 },
    { transform: "none", opacity: 1, boxShadow: "inset 0 0 0 #26346b, 0 0 12px 3px #ffd778b0", offset: .7 },
    { transform: "none", opacity: 0, boxShadow: "inset 0 0 0 #26346b, 0 0 16px 5px #ffd77800" },
  ], { duration: calm ? 650 : 1100, easing: "ease-out", fill: "both" });
  layer(at).append(moon);
  window.setTimeout(() => moon.remove(), 1120);
}

/** 블랙홀을 두른 빛의 고리 */
export const RING = "conic-gradient(from 210deg,#fff3d2,#ffb347 18%,#ff7a3c 40%,#c94fb0 62%,#ff9a4a 82%,#fff3d2)";

/** 빠져나가는 데 걸리는 시간 (ms) */
const FALL = 820;

/** 블랙홀로 휘어 들어가는 조각 하나. 가까운 것부터 빨려 든다 */
function fall(piece: Element, x: number, y: number, reach: number) {
  const box = piece.getBoundingClientRect();
  const dx = x - box.left - box.width / 2, dy = y - box.top - box.height / 2;
  const late = Math.min(1, Math.hypot(dx, dy) / reach) * FALL * .3;
  const small = Math.min(.62, 84 / box.width); // 넓은 버튼은 막대처럼 돌지 않게 더 작게
  piece.animate([
    { transform: "none", opacity: 1, easing: "cubic-bezier(.5,0,.9,.5)" },
    { transform: `translate(${dx * .45 - dy * .16}px,${dy * .45 + dx * .16}px) rotate(-26deg) scale(${small})`, opacity: 1, offset: .6, easing: "ease-in" },
    { transform: `translate(${dx}px,${dy}px) rotate(-150deg) scale(.02)`, opacity: .4 },
  ], { duration: FALL * .56, delay: late, fill: "both" });
}

/**
 * 로그아웃: 열려 있던 창이 블랙홀로 빨려 들어간다.
 * 창을 똑같이 베껴 그 사본만 움직이므로, 진짜 창은 바로 닫히고 로그아웃과 화면 이동을 기다리게 하지 않는다.
 * 창 밖의 버튼에서는 둘레의 별빛만 빨려 든다.
 */
export function engulf(button: HTMLElement) {
  const real = button.closest<HTMLDialogElement>("dialog[open]");
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) { real?.close(); return; }
  const core = (button.querySelector("[data-hole]") ?? button).getBoundingClientRect();
  const x = core.left + core.width / 2, y = core.top + core.height / 2;
  const hole = document.createElement("div");
  hole.setAttribute("aria-hidden", "true");
  hole.style.cssText = `position:fixed;left:${x}px;top:${y}px;width:0;height:0;z-index:2147483000;pointer-events:none`;
  const add = (size: number, look: string, frames: Keyframe[], timing: KeyframeAnimationOptions) => {
    const el = document.createElement("i");
    el.style.cssText = `position:absolute;left:${-size / 2}px;top:${-size / 2}px;width:${size}px;height:${size}px;border-radius:50%;${look}`;
    el.animate(frames, { fill: "both", ...timing });
    hole.append(el);
  };
  const wide = real ? 74 : 40, life = real ? FALL : FALL * .75;
  const swell = (turn: number): Keyframe[] => [
    { transform: `scale(${core.width / wide})`, easing: "cubic-bezier(.2,.8,.3,1)" },
    { transform: `rotate(${turn * .55}deg) scale(1)`, offset: .45 },
    { transform: `rotate(${turn * .85}deg) scale(.94)`, offset: .82, easing: "cubic-bezier(.6,0,.9,.4)" },
    { transform: `rotate(${turn}deg) scale(0)` },
  ];
  // 별빛: 소용돌이치며 안으로
  for (let i = 0; i < (real ? 26 : 14); i++) {
    const a = i / (real ? 26 : 14) * Math.PI * 2, far = wide * (.9 + Math.random() * (real ? 1.5 : .8));
    const at = (k: number, t: number, s: number) => `translate(${Math.cos(a + t) * far * k}px,${Math.sin(a + t) * far * k}px) scale(${s})`;
    add(3 + Math.random() * 3, `background:${["#ffd28a", "#ff9a5a", "#8fb4ff", "#fff"][i % 4]};box-shadow:0 0 6px #ffb35c`, [
      { transform: at(1, 0, .2), opacity: 0 },
      { transform: at(.7, .8, 1), opacity: 1, offset: .4 },
      { transform: at(.1, 2.6, .2), opacity: .6 },
    ], { duration: life * .5, delay: Math.random() * life * .4, easing: "ease-in" });
  }
  add(wide, `background:${RING};box-shadow:0 0 30px 4px #ff9a4a80`, swell(-300), { duration: life });
  add(wide * .84, "background:radial-gradient(circle,#03050f 64%,#131a3c)", swell(0), { duration: life });
  // 앞을 가로지르는 원반
  const disc = document.createElement("i");
  disc.style.cssText = `position:absolute;left:${-wide * .88}px;top:${-wide * .05}px;width:${wide * 1.76}px;height:${wide * .1}px;border-radius:50%;background:linear-gradient(90deg,transparent,#ff9a4a 18%,#fff6dd 50%,#ff9a4a 82%,transparent)`;
  disc.animate(swell(0).map(k => ({ ...k, transform: `rotate(-14deg) ${k.transform}` })), { duration: life, fill: "both" });
  hole.append(disc);

  if (!real) {
    document.body.append(hole);
    window.setTimeout(() => hole.remove(), life + 40);
    return;
  }
  const box = real.getBoundingClientRect(), reach = Math.hypot(Math.max(x - box.left, box.right - x), Math.max(y - box.top, box.bottom - y));
  const ghost = real.cloneNode(true) as HTMLDialogElement;
  ghost.removeAttribute("open");
  ghost.inert = true;
  ghost.setAttribute("aria-hidden", "true");
  const top = real.scrollTop;
  real.close();
  document.body.append(ghost);
  ghost.showModal();
  ghost.scrollTop = top;
  const panel = ghost.firstElementChild as HTMLElement;
  if (panel.scrollHeight <= ghost.clientHeight) ghost.style.overflow = "visible";
  Object.assign(ghost.style, { background: "none", boxShadow: "none" });
  Object.assign(panel.style, { background: "white", borderRadius: getComputedStyle(real).borderRadius, overflow: "hidden" });
  const inside = panel.getBoundingClientRect();
  panel.style.transformOrigin = `${x - inside.left}px ${y - inside.top}px`;
  for (const piece of panel.querySelectorAll("header > *, form span, :is(a, button)")) {
    if (!piece.querySelector("[data-hole]")) fall(piece, x, y, reach);
  }
  panel.animate([
    { transform: "none", easing: "ease-in" },
    { transform: "rotate(-3deg) scale(.94,.9)", offset: .28, easing: "cubic-bezier(.5,0,.8,.5)" },
    { transform: "rotate(-34deg) scale(.42,.5)", borderRadius: "45%", offset: .62, easing: "linear" },
    { transform: "rotate(-150deg) scale(0)", borderRadius: "50%", offset: .86 },
    { transform: "rotate(-150deg) scale(0)", borderRadius: "50%" },
  ], { duration: FALL, fill: "both" });
  ghost.animate([{ opacity: 1 }, { opacity: 1, offset: .55 }, { opacity: 0 }], { duration: FALL, fill: "both", pseudoElement: "::backdrop" });
  ghost.append(hole);
  window.setTimeout(() => { ghost.close(); ghost.remove(); }, FALL + 20);
}
