"""광장 카드 머리에 쓰는 하늘 그림을 만든다. 다시 돌려도 같은 그림이 나온다.

  python -I scripts/make-card-skies.py

- card-way.webp   지원사업 카드: 홈의 은하수(milkyway.webp)를 눕혀, 반 바퀴 돌린 것과 번갈아 겹쳐 이은 띠. 끝과 처음이 이어져 끊기지 않고 흐른다.
- card-stars.webp, card-corona-*.webp 멘토 카드: 잔별 하늘과, 사진 테두리에서 새어 나오는 빛.
- card-nebula-*.webp 투자사 카드: 별이 태어나는 보랏빛 성운. 가운데(가로 73%)에서 별이 켜진다.
- banner-way.webp, banner-nebula.webp 지원사업·투자사 배너와 제목 줄: 푸른 은하수 띠(끝과 처음이 이어진다)와 넓은 성운.
- banner-brain.webp, banner-dna.webp 배너 조형물: 별만으로 그린 뇌와 DNA. 바탕은 투명하다.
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


def stars(width=1800, height=300, seed=11):
    """멘토 카드의 밤하늘: 잔별만 있는 빈 하늘. 빛은 사진 테두리가 낸다."""
    g = np.random.default_rng(seed)
    yy, xx = np.mgrid[0:height, 0:width].astype(float)
    side = np.clip(xx / 1200, 0, 1)[..., None]
    out = rgb("#0a1238") * (1 - side) + rgb("#131b4c") * side
    far = np.zeros((height, width))
    for x, y, w in zip(g.uniform(0, width, 620), g.uniform(0, height, 620), g.random(620) ** 7):
        x0, y0 = int(x), int(y)
        box = np.s_[max(0, y0 - 5):y0 + 6, max(0, x0 - 5):x0 + 6]
        far[box] += np.exp(-((xx[box] - x) ** 2 + (yy[box] - y) ** 2) / (1.1 + 1.6 * w)) * (.12 + .95 * w)
    out = (1 - np.exp(-1.3 * (out + far[..., None]))) / (1 - np.exp(-1.3))
    Image.fromarray((out.clip(0, 1) * 255).astype("uint8")).save(ORBIT / "card-stars.webp", quality=82, method=6)


def corona(name, near, mid, far, seed=5):
    """멘토 사진(72x96, 모서리 12) 테두리에서 새어 나오는 빛. 홈 마지막 장면의 지평선처럼
    얇은 흰 선이 가장자리를 따라가고, 해가 숨은 오른쪽 위에서 가장 밝다. 두 배 크기로 그린다."""
    w, h, pad, radius, scale = 72, 96, 60, 12, 2
    yy, xx = np.mgrid[0:(h + pad * 2) * scale, 0:(w + pad * 2) * scale].astype(float)
    xx, yy = (xx + .5) / scale - pad, (yy + .5) / scale - pad
    ox, oy = np.abs(xx - w / 2) - (w / 2 - radius), np.abs(yy - h / 2) - (h / 2 - radius)
    d = np.hypot(np.maximum(ox, 0), np.maximum(oy, 0)) + np.minimum(np.maximum(ox, oy), 0) - radius
    out_side = np.maximum(d, 0)
    sun = np.hypot(xx - (w - 5), yy - 5)
    # 코로나의 결: 방향마다 빛의 길이가 조금씩 다르다
    a = np.arctan2(yy - h / 2, xx - w / 2)
    g = np.random.default_rng(seed)
    ray = sum(np.cos(a * k + g.uniform(0, 6.28)) / k ** .7 for k in (3, 5, 8, 13, 21)) / 1.6
    reach = 1 + .28 * ray
    rim = np.exp(-(out_side / 1.15) ** 2) * (.72 + .28 * np.exp(-sun / 52))
    glow = np.exp(-out_side / 5) * (.34 + .66 * np.exp(-sun / 50))
    halo = np.exp(-out_side / (19 * reach)) * (.26 + .74 * np.exp(-sun / 54))
    spark = np.exp(-(sun / 11) ** 2) + np.exp(-sun / 17) * .45
    near, mid, far = rgb(near), rgb(mid), rgb(far)
    t = np.clip((sun - 14) / 80, 0, 1)[..., None]
    tone = np.where(t < .45, near * (1 - t / .45) + mid * (t / .45), mid * (1 - (t - .45) / .55) + far * ((t - .45) / .55))
    parts = [(np.ones(3), rim), (np.ones(3) * .8 + near * .2, spark), (tone * .6 + .4, glow * .8), (tone, halo * .7)]
    alpha = np.zeros_like(d)
    color = np.zeros(d.shape + (3,))
    for c, k in parts:
        k = np.clip(k, 0, 1)
        color += (np.broadcast_to(c, color.shape) * k[..., None]) * (1 - alpha)[..., None]
        alpha += k * (1 - alpha)
    edge = np.minimum.reduce([xx + pad, yy + pad, w + pad - xx, h + pad - yy])
    alpha *= np.clip(edge / 26, 0, 1)
    color = color / np.maximum(alpha / np.maximum(np.clip(edge / 26, 0, 1), 1e-6), 1e-6)[..., None]
    out = np.dstack([color, alpha]).clip(0, 1)
    Image.fromarray((out * 255).astype("uint8"), "RGBA").save(ORBIT / f"card-corona-{name}.webp", quality=84, method=6)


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


def nebula(name, seed, core, rim, edge, width=1200, height=300, at=(880, 150), size=(330, 150)):
    g = np.random.default_rng(seed)
    yy, xx = np.mgrid[0:height, 0:width].astype(float)
    cx, cy = at
    wx, wy = noise(g, 3.6, width, height)[:height, :width], noise(g, 3.6, width, height)[:height, :width]
    gas, dust = noise(g, 3, width, height), noise(g, 2.9, width, height)
    # 무늬의 자리를 흔들어 가스가 소용돌이친 것처럼 만든다
    y, x = yy + height * .4 + wy * 26, xx + width * .4 + wx * 26
    gas, dust = pick(gas, y, x), pick(dust, y, x)
    r = np.hypot((xx - cx) / size[0], (yy - cy) / size[1]) + .132 * wx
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
    Image.fromarray((out.clip(0, 1) * 255).astype("uint8")).save(ORBIT / f"{name}.webp", quality=82, method=6)


def blue_way():
    """지원사업 배너의 하늘: 카드의 은하수 띠를 푸르게 물들인다. 이음매는 그대로 이어진다."""
    band = np.asarray(Image.open(ORBIT / "card-way.webp").convert("RGB"), float) / 255
    band = np.clip(band - .17, 0, 1) * 1.05
    out = rgb("#0a1238") * .95 + band * .45 + band.mean(-1, keepdims=True) * rgb("#4fc4ff") * .85
    Image.fromarray((out.clip(0, 1) * 255).astype("uint8")).save(ORBIT / "banner-way.webp", quality=72, method=6)


def blur(a, sigma):
    h, w = a.shape[:2]
    k = np.exp(-2 * (np.pi * sigma) ** 2 * (np.fft.fftfreq(h)[:, None] ** 2 + np.fft.rfftfreq(w)[None] ** 2))
    return np.fft.irfft2(np.fft.rfft2(a, axes=(0, 1)) * k[..., None], s=(h, w), axes=(0, 1))


def sculpture(name, points, haze, width, height):
    """별(x, y, 밝기, 크기, 색)만으로 그린 조형물. 빛만 남기고 바탕은 비운다."""
    light = np.zeros((height, width, 3))
    for x, y, b, size, tone in points:
        i, j, k = int(y), int(x), int(4 + size * 3)
        if k <= i < height - k - 1 and k <= j < width - k - 1:
            yy, xx = np.mgrid[i - k:i + k + 1, j - k:j + k + 1]
            light[i - k:i + k + 1, j - k:j + k + 1] += np.exp(-((xx - x) ** 2 + (yy - y) ** 2) / size ** 2)[..., None] * np.asarray(tone) * b
    glow = (blur(light, 3) * 1.6 + blur(light, 9) * 2.2) * rgb(haze)
    light = 1 - (1 - light.clip(0, 1)) * (1 - glow.clip(0, 1))
    alpha = light.max(-1, keepdims=True)
    out = np.dstack([light / np.maximum(alpha, 1e-4), alpha]).clip(0, 1)
    Image.fromarray((out * 255).astype("uint8"), "RGBA").save(ORBIT / f"{name}.webp", quality=80, method=6)


def cortex(side, u, v):
    """지원사업 화면의 뇌와 같은 겉면 (src/app/support/cortex.ts)."""
    a, b, c, t = np.cos(u) * np.cos(v), np.sin(v), np.sin(u) * np.cos(v), side * .65
    wave = np.sin(7 * a + 3 * c + t) + np.cos(6 * b - 4 * c)
    fold = np.sin(9 * b + 3 * a + 1.7 * wave) + .8 * np.cos(10 * a + 7 * c + 2 * np.sin(5 * b) + t)
    valley = np.exp(-fold * fold * 5)
    r = 1 + .031 * wave - .07 * valley + .024 * np.sin(9 * c - 5 * b)
    w = (.5 + .49 * a) * (1 - .17 * b * b) * (1 - .07 * b)
    return (side * (.014 + w * r - .12 * b * b + .014 * np.sin(b * 9 + c * 2)),
            b * r * .82 * (1 - .055 * a) + .022 * np.sin(4 * c + t), c * r * .61, .2 + .8 * (1 - valley))


def brain(width=460, height=380, radius=165, seed=4):
    g = np.random.default_rng(seed)
    palette = [rgb(c) for c in ("#b099ff", "#8a9aff", "#729fff", "#78ccff", "#77fbff", "#53eacd", "#9fffee")]
    cs, sn, cp, sp = np.cos(-.26), np.sin(-.26), np.cos(-.29), np.sin(-.29)
    points = []

    def add(side, us, vs, b, sizes):
        for x, y, z, l, size in zip(*np.broadcast_arrays(*cortex(side, us, vs), sizes)):
            near = y * sp + (z * cs - x * sn) * cp
            k = radius * 3.85 / (3.85 - near)
            tone = palette[int(np.clip(3.4 + x * 3.1, 0, 6))] * .75 + .25
            points.append((width / 2 + (x * cs + z * sn) * k, height / 2 + (y * cp - (z * cs - x * sn) * sp) * k,
                           b * l * (.35 + .65 * np.clip((near + .6) / 1.2, 0, 1)), size, tone))

    for side in (-1, 1):
        for _ in range(150):
            u, v, turn = g.random() * 6.283, (g.random() - .5) * 2.9, g.random() * 6.283
            q = np.linspace(-.5, .5, 34) * (.12 + g.random() * .82) * 1.55
            add(side, u + q * np.cos(turn) + .06 * np.sin(q * 10 + turn), v + q * np.sin(turn) + .08 * np.sin(q * 8 + u * 4), .34, .95)
        add(side, g.random(210) * 6.283, np.arcsin(2 * g.random(210) - 1), 1., 1.5 + 1.3 * g.random(210) ** 2)
    sculpture("banner-brain", points, "#5fb4ff", width, height)


def dna(width=520, height=380, length=440, tall=57, turn=-30, seed=4):
    g = np.random.default_rng(seed)
    cs, sn = np.cos(np.radians(turn)), np.sin(np.radians(turn))
    rose, ice = (1, .80, .93), (.78, .90, 1)
    points = []

    def put(u, v, b, size, tone):
        points.append((width / 2 + u * cs - v * sn, height / 2 + u * sn + v * cs, b * np.exp(-(abs(u) / (length * .46)) ** 6), size, tone))

    for _ in range(900):
        u = g.uniform(-length / 2, length / 2)
        for sign, tone in ((1, rose), (-1, ice)):
            near = np.sin(u / 42) * sign > 0
            put(u + g.normal(0, 1.2), np.cos(u / 42) * tall * sign + g.normal(0, 2.4), (.2 + .32 * near) * g.random() ** .6, .9 + .5 * g.random(), tone)
    for u in np.arange(-length / 2, length / 2, 13.2):
        for sign, tone in ((1, rose), (-1, ice)):
            z = np.sin(u / 42) * sign
            put(u, np.cos(u / 42) * tall * sign, .72 + .5 * z, 1.6 + .55 * (z + 1), tone)
        for t in np.linspace(-.86, .86, 13):
            put(u + g.normal(0, .5), np.cos(u / 42) * tall * t, .2, .9, (.85, .85, 1))
    sculpture("banner-dna", points, "#d9a8ff", width, height)


way()
stars()
corona("rose", "#ffb3d9", "#c3a4ff", "#8797ff")
corona("blue", "#b5dcff", "#93b0ff", "#8797ff")
corona("gold", "#ffd79a", "#ffab9c", "#b294ff")
nebula("card-nebula-rose", 3, "#ff9ad5", "#9a4dff", "#3a49d8")
nebula("card-nebula-dawn", 8, "#ffb0c8", "#a050f0", "#2f57d6")
nebula("card-nebula-violet", 21, "#e8a0ff", "#7a55ff", "#2a6fe0")
blue_way()
nebula("banner-nebula", 42, "#ff9ad5", "#9a4dff", "#3a49d8", width=2400, at=(1750, 150), size=(430, 190))
brain()
dna()
