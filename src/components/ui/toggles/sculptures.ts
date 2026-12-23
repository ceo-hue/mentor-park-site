/** 토글이 품은 조형물. 워크스페이스의 3D 조형물과 짝이다. */
export type Sculpture = "galaxy" | "synapse" | "brainLeft" | "brainRight" | "dna" | "resonance";

/** 행성 반지름. 그림은 이 크기를 기준으로 그리고 화면에서는 토글 크기에 맞춰 줄인다. */
export const BALL = 17;
/** 가운데에서 그림 끝까지 */
export const REACH = 46;

/**
 * show: 나타난 정도 0~1, press: 누른 뒤 지나간 정도 0~1 (안 눌렀으면 0), time: 초
 */
type Draw = (c: CanvasRenderingContext2D, show: number, press: number, time: number) => void;

const TURN = Math.PI * 2;

function dot(c: CanvasRenderingContext2D, x: number, y: number, r: number, alpha: number, color: string) {
  if (r <= 0 || alpha <= 0) return;
  c.globalAlpha = Math.min(1, alpha);
  c.fillStyle = color;
  c.beginPath();
  c.arc(x, y, r, 0, TURN);
  c.fill();
}

function wave(c: CanvasRenderingContext2D, press: number, color: string, width: number, alpha: number) {
  if (press <= 0 || press >= 1) return;
  c.globalAlpha = (1 - press) * alpha;
  c.strokeStyle = color;
  c.lineWidth = width;
  c.beginPath();
  c.arc(0, 0, BALL + press * 27, 0, TURN);
  c.stroke();
}

/** 프로그램: 두 팔을 휘감은 은하. 누르면 활짝 퍼진다. */
const galaxy: Draw = (c, show, press, time) => {
  const colors = ["#ff8a2b", "#e0489b", "#7a45d6", "#ff9f3e"];
  c.rotate(-.35);
  for (let arm = 0; arm < 2; arm++) for (let k = 0; k < 30; k++) {
    const far = k / 29;
    const r = (BALL + 2 + far ** 1.15 * 22) * (1 + press * .2) + Math.sin(k * 7.3 + arm) * 1.6 * far;
    const a = arm * Math.PI + far * 2.5 - time * 1.1 - press * 2;
    dot(c, Math.cos(a) * r, Math.sin(a) * r * .8, 2.5 - far * 1.4, show * (1.15 - far * .7) * (1 - press * .4), colors[k % 4]);
  }
};

/** 멘토단: 하나씩 이어지는 연결망. 선을 따라 신호가 오간다. */
const synapse: Draw = (c, show, press, time) => {
  const places = [[-.5, 31], [.35, 27], [1.25, 31], [2.3, 28], [3.2, 33], [4.2, 28]];
  const nodes = places.map(([a, r]) => [Math.cos(a + Math.sin(time * .7) * .06) * r, Math.sin(a) * r]);
  nodes.forEach(([x, y], i) => {
    const grown = Math.max(0, Math.min(1, show * 7 - i));
    const length = Math.hypot(x, y);
    const sx = x / length * BALL, sy = y / length * BALL;
    const [nx, ny] = nodes[(i + 1) % nodes.length];
    c.strokeStyle = "#0aa58c";
    c.lineWidth = 1.4;
    c.globalAlpha = grown * .75;
    c.beginPath(); c.moveTo(sx, sy); c.lineTo(sx + (x - sx) * grown, sy + (y - sy) * grown); c.stroke();
    c.globalAlpha = grown * .4;
    c.beginPath(); c.moveTo(x, y); c.lineTo(x + (nx - x) * grown, y + (ny - y) * grown); c.stroke();
    dot(c, x, y, 2.7 * grown + (press && (1 - press) * 3), grown, "#0cbf9f");
    const signal = (time * .9 + i * .31) % 1;
    dot(c, sx + (x - sx) * signal, sy + (y - sy) * signal, 1.8, grown * (1 - signal * .4), "#2f7cff");
  });
  wave(c, press, "#0cbf9f", 1.4, .7);
};

/** 지원혜택은 왼쪽 뇌, 지원대상은 오른쪽 뇌: 짝꿍 토글이라 한쪽씩 켜지며 번뜩인다. */
const brain = (side: -1 | 1): Draw => (c, show, press, time) => {
  c.lineCap = c.lineJoin = "round";
  for (const half of [-1, 1]) {
    const lit = half === side;
    c.save();
    c.scale(half * (1 + press * .1), 1 + press * .1);
    c.globalAlpha = show * (lit ? 1 : .28);
    c.strokeStyle = "#1b72e8";
    c.lineWidth = 2;
    c.beginPath();
    for (let k = 0; k <= 80 * show; k++) {
      const u = k / 80, a = -Math.PI / 2 + .1 + (Math.PI - .2) * u;
      const r = 24 + 6.5 * Math.abs(Math.sin(u * 5 * Math.PI)) ** .6;
      c.lineTo(Math.cos(a) * r * 1.08, Math.sin(a) * r * .94);
    }
    c.stroke();
    if (lit) { c.globalAlpha = show * .13; c.fillStyle = "#37a0ff"; c.lineTo(0, 0); c.fill(); }
    c.globalAlpha = show * (lit ? .8 : .2);
    c.strokeStyle = "#5aa8ff";
    c.lineWidth = 1.6;
    for (const [from, length] of [[-.95, .42], [-.2, .5], [.6, .42]]) {
      c.beginPath(); c.arc(0, 0, 22.5, from, from + length * show); c.stroke();
    }
    if (lit) for (let i = 0; i < 4; i++) {
      const step = time * 1.3 + i * .29, age = step % 1;
      const a = -1.25 + (i * 1.9 + Math.floor(step) * 1.27) % 2.5;
      dot(c, Math.cos(a) * 26, Math.sin(a) * 25, (1 - age) * 3.4, show * (1 - age), "#ffb321");
    }
    if (lit && press) for (let i = -2; i <= 2; i++) {
      c.globalAlpha = 1 - press;
      c.strokeStyle = "#ffb321";
      c.lineWidth = 2;
      c.beginPath();
      for (let k = 0; k < 4; k++) {
        const a = i * .55 + (k % 2 ? .08 : -.08), r = 31 + press * 4 + k * 3;
        c.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      c.stroke();
    }
    c.restore();
  }
};

/** 투자사: 행성을 감으며 비틀리는 이중나선 */
const dna: Draw = (c, show, press, time) => {
  const reach = 42 * show, height = 12 + press * 4;
  c.rotate(-.75);
  for (let x = -41; x <= 41; x += 5.1) {
    if (Math.abs(x) > reach) continue;
    const a = x * .115 + time * 2.6 + press * 5;
    const y = Math.sin(a) * height, near = Math.cos(a);
    const alpha = show * (1.15 - Math.abs(x) / 60);
    // 뒤로 돌아간 구슬은 행성에 가려진다
    const hidden = (v: number, depth: number) => depth < 0 && Math.hypot(x, v) < BALL + 1;
    if (Math.abs(x) > BALL) {
      c.globalAlpha = alpha * .35;
      c.strokeStyle = "#8a78e8";
      c.lineWidth = 1.2;
      c.beginPath(); c.moveTo(x, y); c.lineTo(x, -y); c.stroke();
    }
    if (!hidden(y, near)) dot(c, x, y, 2.4 + near * .7, alpha, "#6a4bea");
    if (!hidden(-y, -near)) dot(c, x, -y, 2.4 - near * .7, alpha, "#e05fc8");
  }
};

/** PMF: 번져 가는 공명. 누르면 크게 한 번 울린다. */
const resonance: Draw = (c, show, press, time) => {
  const colors = ["#a531ea", "#d75ff0", "#5e6bff"];
  for (let i = 0; i < 3; i++) {
    const far = (time * .55 + i / 3) % 1;
    c.globalAlpha = show * (1 - far) * .95;
    c.strokeStyle = colors[i];
    c.lineWidth = 2.1 - far;
    c.beginPath();
    for (let k = 0; k <= 72; k++) {
      const a = k / 72 * TURN;
      const r = BALL + 2 + far * 23 + Math.sin(a * 7 + time * 4 + i) * (1.2 + far * 1.8);
      c.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    c.stroke();
  }
  wave(c, press, "#a531ea", 3, 1);
  wave(c, press * 1.4 - .3, "#d75ff0", 2, .9);
};

export const sculptures: Record<Sculpture, Draw> = {
  galaxy, synapse, brainLeft: brain(-1), brainRight: brain(1), dna, resonance,
};
