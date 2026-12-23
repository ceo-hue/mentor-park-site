"""광장 카드 머리에 쓰는 하늘 그림을 만든다. 다시 돌려도 같은 그림이 나온다.

  python -I scripts/make-card-skies.py

- card-way.webp   지원사업 카드: 홈의 은하수(milkyway.webp)를 눕혀, 반 바퀴 돌린 것과 번갈아 겹쳐 이은 띠. 끝과 처음이 이어져 끊기지 않고 흐른다.
- card-star-*.webp 멘토 카드: 사진 뒤에서 빛나는 별 하나.
- card-nebula-*.webp 투자사 카드: 별이 태어나는 보랏빛 성운. 가운데(가로 73%)에서 별이 켜진다.
"""
from pathlib import Path

import numpy as np
from PIL import Image

ORBIT = Path(__file__).resolve().parent.parent / "public" / "orbit"


def way():
    sky = Image.open(ORBIT / "milkyway.webp").convert("RGB")
    cx, cy = 1200, 730
    sky = sky.rotate(-22, Image.BICUBIC, center=(cx, cy))
    cy += 62
    half = sky.crop((cx - 1000, cy - 284, cx + 1000, cy + 284)).resize((1100, 312), Image.LANCZOS)
    parts = [np.asarray(p, float) for p in (half, half.transpose(Image.ROTATE_180))]
    lap, step = 260, 840
    fade = np.ones(1100)
    fade[:lap] = np.linspace(0, 1, lap)
    fade[-lap:] = np.linspace(1, 0, lap)
    out = np.zeros((312, step * 2, 3))
    for i, part in enumerate(parts):
        out[:, (np.arange(1100) + i * step) % (step * 2)] += part * fade[None, :, None]
    band = Image.fromarray(out.clip(0, 255).astype("uint8"))
    band.save(ORBIT / "card-way.webp", quality=70, method=6)


def rgb(code):
    return np.array([int(code[i:i + 2], 16) / 255 for i in (1, 3, 5)])


def star(name, tone, seed, width=1800, height=300):
    g = np.random.default_rng(seed)
    yy, xx = np.mgrid[0:height, 0:width].astype(float)
    # 멘토 사진의 가운데보다 조금 오른쪽: 별빛이 사진 뒤에서 새어 나온다
    cx, cy = 172, 150
    r = np.hypot(xx - cx, yy - cy)
    light = rgb(tone)
    side = np.clip(xx / 1200, 0, 1)[..., None]
    sky = rgb("#0a1238") * (1 - side) + rgb("#131b4c") * side
    glow = np.exp(-r / 62) * .95 + np.exp(-r / 210) * .1
    flare = np.exp(-np.abs(yy - cy) / 2.2) * np.exp(-np.abs(xx - cx) / 170) * .4
    flare += np.exp(-np.abs(xx - cx) / 2.2) * np.exp(-np.abs(yy - cy) / 110) * .6
    far = np.zeros((height, width))
    for x, y, w in zip(g.uniform(0, width, 620), g.uniform(0, height, 620), g.random(620) ** 7):
        x0, y0 = int(x), int(y)
        box = np.s_[max(0, y0 - 5):y0 + 6, max(0, x0 - 5):x0 + 6]
        far[box] += np.exp(-((xx[box] - x) ** 2 + (yy[box] - y) ** 2) / (1.1 + 1.6 * w)) * (.12 + .95 * w)
    out = sky + glow[..., None] * light * .85 + flare[..., None] * (light * .4 + .6) * .8 + far[..., None]
    out = (1 - np.exp(-1.3 * out)) / (1 - np.exp(-1.3))
    Image.fromarray((np.clip(out, 0, 1) * 255).astype("uint8")).save(ORBIT / f"card-star-{name}.webp", quality=82, method=6)


def noise(g, slope, width=1200, height=300):
    """구름처럼 이어지는 무늬. 원하는 크기의 두 배로 만들어 흔들어 뽑을 여유를 둔다."""
    fy = np.fft.fftfreq(height * 2)[:, None] * 1000
    fx = np.fft.rfftfreq(width * 2)[None] * 1000
    k = np.hypot(fy, fx)
    k[0, 0] = 1
    power = k ** (-slope / 2) * (k > 1.2)
    a = np.fft.irfft2(power * np.exp(2j * np.pi * g.random(power.shape)), s=(height * 2, width * 2))
    return (a - a.mean()) / a.std()


def pick(a, y, x):
    y, x = np.clip(y, 0, a.shape[0] - 2), np.clip(x, 0, a.shape[1] - 2)
    i, j = y.astype(int), x.astype(int)
    u, v = y - i, x - j
    return a[i, j] * (1 - u) * (1 - v) + a[i + 1, j] * u * (1 - v) + a[i, j + 1] * (1 - u) * v + a[i + 1, j + 1] * u * v


def smooth(x, a, b):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def nebula(name, seed, core, rim, edge, width=1200, height=300):
    g = np.random.default_rng(seed)
    yy, xx = np.mgrid[0:height, 0:width].astype(float)
    cx, cy = 880, 150
    wx, wy = noise(g, 3.6)[:height, :width], noise(g, 3.6)[:height, :width]
    gas, dust = noise(g, 3), noise(g, 2.9)
    # 무늬의 자리를 흔들어 가스가 소용돌이친 것처럼 만든다
    y, x = yy + height * .4 + wy * 26, xx + width * .4 + wx * 26
    gas, dust = pick(gas, y, x), pick(dust, y, x)
    r = np.hypot((xx - cx) / 330, (yy - cy) / 150) + .132 * wx
    body = np.exp(-1.1 * r ** 2)
    light = body * (.32 + .5 * smooth(gas, -1.2, 1.6) + .5 * (1 - np.abs(np.tanh(gas * .9))) ** 3)
    dark = smooth(dust, .35, 1.5) * np.exp(-(r / 1.3) ** 2)
    light *= 1 - .82 * dark
    edge_light = np.clip(dark * (1 - dark) * 4, 0, 1) * body
    core, rim, edge = rgb(core), rgb(rim), rgb(edge)
    t = np.clip(r / 1.25, 0, 1)[..., None]
    m = smooth(gas, -.6, .9)[..., None]
    tone = (core * (1 - t) + rim * t) * m + (rim * (1 - t) + edge * t) * (1 - m)
    side = np.clip(xx / 900, 0, 1)[..., None]
    out = rgb("#0a1238") * (1 - side) + rgb("#141a4a") * side
    out = out + tone * (light * .92)[..., None] + core * (edge_light * .16 + np.exp(-4 * r ** 2) * .13)[..., None]
    stars = np.zeros((height, width))
    sx, sy = g.uniform(0, width, 520), g.uniform(0, height, 520)
    sx, sy = np.r_[sx, g.normal(cx, 95, 46)], np.r_[sy, g.normal(cy, 46, 46)]
    for px, py, w in zip(sx, sy, np.r_[g.random(520) ** 7, g.random(46) ** 2.2]):
        i, j = int(py), int(px)
        if 6 <= i < height - 7 and 6 <= j < width - 7:
            box = np.s_[i - 6:i + 7, j - 6:j + 7]
            stars[box] += np.exp(-((xx[box] - px) ** 2 + (yy[box] - py) ** 2) / (1 + 2.2 * w)) * (.14 + w)
    out = (1 - np.exp(-1.35 * (out + stars[..., None]))) / (1 - np.exp(-1.35))
    Image.fromarray((out.clip(0, 1) * 255).astype("uint8")).save(ORBIT / f"card-nebula-{name}.webp", quality=82, method=6)


way()
for name, tone, seed in (("blue", "#8fb4ff", 11), ("white", "#c9d8ff", 12), ("gold", "#ffd9a0", 13)):
    star(name, tone, seed)
nebula("rose", 3, "#ff9ad5", "#9a4dff", "#3a49d8")
nebula("dawn", 8, "#ffb0c8", "#a050f0", "#2f57d6")
nebula("violet", 21, "#e8a0ff", "#7a55ff", "#2a6fe0")
