import { RING } from "@/components/ui/toggles/effects";

/** 광장으로 가는 버튼: 마우스를 올리거나 손이 닿으면 광장을 미리 받아 둔다 (next.config 의 dynamicOnHover) */
export const hoverPrefetch = { unstable_dynamicOnHover: true } as object;

/** 블랙홀이 다 열렸을 때의 반지름 (px). globals.css 의 hole-open 도 이 크기에서 시작한다 */
const R = 40;
/** 화면이 다 빨려 든 뒤 고리가 열리기 시작하는 때와, 광장이 다 열리기까지 (ms). globals.css 의 hole 과 같은 값 */
const PULL = 320, OPEN = 460;
const EASE = "cubic-bezier(.6,0,.25,1)";

let hole: { root: HTMLElement; ring: HTMLElement; core: HTMLElement; dust: HTMLElement; x: number; y: number; lost: number } | undefined;

function close() {
  if (!hole) return;
  clearTimeout(hole.lost);
  hole.root.remove();
  hole = undefined;
  // 어두운 바탕과 전환 규칙을 거둔다 (globals.css hole)
  if (document.documentElement.dataset.camera === "hole") delete document.documentElement.dataset.camera;
}

/** 이 브라우저와 설정에서 블랙홀을 지나갈 수 있는가. 아니면 평소의 화면 전환을 쓴다 */
export const canPass = () => "startViewTransition" in document && !matchMedia("(prefers-reduced-motion: reduce)").matches;

/** 누른 자리에 블랙홀을 연다. 다음 화면이 준비될 때까지 별을 빨아들이며 돈다 */
export function openHole(x: number, y: number) {
  close();
  const root = document.createElement("div");
  root.setAttribute("aria-hidden", "true");
  // 화면 전환 동안에도 살아 움직이도록 따로 이름을 준다 (globals.css passage)
  root.style.cssText = "position:fixed;inset:0;overflow:hidden;z-index:2147483000;pointer-events:none;view-transition-name:passage";
  const at = (size: number, look: string) => {
    const el = document.createElement("i");
    el.style.cssText = `position:absolute;left:${x - size / 2}px;top:${y - size / 2}px;width:${size}px;height:${size}px;border-radius:50%;${look}`;
    return el;
  };
  const dust = document.createElement("div");
  const far = Math.min(innerWidth, 900) * .5;
  for (let i = 0; i < 34; i++) {
    const a = Math.random() * Math.PI * 2, d = far * (.35 + Math.random() * .65), size = 2 + Math.random() * 3;
    const go = (k: number, turn: number, s: number) => `translate(${Math.cos(a + turn) * d * k}px,${Math.sin(a + turn) * d * k}px) scale(${s})`;
    const star = at(size, `background:${["#ffd28a", "#ff9a5a", "#8fb4ff", "#fff"][i % 4]};box-shadow:0 0 7px #ffb35c`);
    star.animate([
      { transform: go(1, 0, .3), opacity: 0 },
      { transform: go(.62, .5, 1), opacity: 1, offset: .5 },
      { transform: go(.04, 2.2, .3), opacity: .7 },
    ], { duration: 420 + Math.random() * 320, delay: Math.random() * 380, easing: "ease-in", iterations: Infinity, fill: "backwards" });
    dust.append(star);
  }
  const core = at(R * 2, "background:#03050f");
  // 가운데가 뚫린 빛의 고리: 열릴 때 그 안으로 광장이 보인다
  const ring = at(R * 2.36, "");
  const light = document.createElement("i");
  light.style.cssText = `position:absolute;inset:0;border-radius:50%;background:${RING};mask:radial-gradient(circle closest-side,#0000 83%,#000 85.5%,#000 96%,#0000)`;
  light.animate([{ rotate: "0deg" }, { rotate: "-360deg" }], { duration: 1100, iterations: Infinity });
  const glow = document.createElement("i");
  glow.style.cssText = "position:absolute;inset:-60%;border-radius:50%;background:radial-gradient(circle closest-side,#0000 38%,#ff9a4a80 40%,#ff7a3c26 62%,#0000)";
  ring.append(glow, light);
  root.append(dust, ring, core);
  const grow = [{ transform: "scale(0)" }, { transform: "scale(1)" }], slow = { duration: 300, easing: "cubic-bezier(.2,.9,.3,1.15)" };
  core.animate(grow, slow);
  ring.animate(grow, slow);
  document.body.append(root);
  document.documentElement.dataset.camera = "hole";
  // 이동이 취소되거나 너무 오래 걸리면 조용히 닫는다
  hole = { root, ring, core, dust, x, y, lost: window.setTimeout(close, 6000) };
}

/** 새 화면을 처음 그리느라 멈칫하는 동안 장면이 지나가 버리지 않게, 0.1초 동안 고르게 그려질 때까지 기다린다 (길어도 1.4초) */
function steady(then: () => void) {
  const from = performance.now();
  let last = from, since = from;
  const look = (now: number) => {
    if (now - last > 34) since = now;
    last = now;
    if (now - since > 100 || now - from > 1400) then(); else requestAnimationFrame(look);
  };
  requestAnimationFrame(look);
}

/** 다음 화면이 준비된 순간: 앞 화면이 다 빨려 들면 고리가 활짝 열리고 그 안에서 광장이 나타난다 */
export function passHole() {
  if (!hole) return;
  const { ring, core, dust, x, y } = hole;
  const reach = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  const page = document.documentElement.style;
  page.setProperty("--hole-reach", reach + "px");
  // 도착한 화면이 아래로 내려가 있으면 그만큼 옮겨, 열리는 자리와 고리가 겹치게 한다
  page.setProperty("--camera-new-y", y + scrollY + "px");
  const timing: KeyframeAnimationOptions = { duration: OPEN, delay: PULL, fill: "forwards" };
  // globals.css 가 두 화면에 건 움직임 (hole-pull, hole-open)
  const pages = document.getAnimations().filter(a => a instanceof CSSAnimation && a.animationName.startsWith("hole-"));
  const scene = [
    ring.animate([{ transform: "scale(1)", easing: EASE }, { transform: `scale(${reach / R})` }], timing),
    ring.animate([{ opacity: 1 }, { opacity: 1, offset: .45 }, { opacity: 0 }], timing),
    core.animate([{ opacity: 1 }, { opacity: 0, offset: .1 }, { opacity: 0 }], timing),
    dust.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 200, delay: PULL - 120, fill: "forwards" }),
    ...pages,
  ];
  const now = hole;
  clearTimeout(now.lost);
  const play = () => {
    scene.forEach(a => a.play());
    now.lost = window.setTimeout(() => { if (hole === now) close(); }, PULL + OPEN + 40);
  };
  // 두 화면을 멈춰 세울 수 없는 브라우저에서는 고리도 바로 함께 움직인다
  if (!pages.length) { play(); return; }
  scene.forEach(a => a.pause());
  steady(play);
}
