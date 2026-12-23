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
