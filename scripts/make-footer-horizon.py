"""푸터의 지평선: 홈 마지막 장면(horizon · sunrise)의 행성을 밝은 바탕 위로 옮긴다.

행성은 홈과 같은 빛(금빛 숨 · 햇빛)을 입혀 굽고, 바깥 하늘은 투명하게 비워 바탕색이 이어지게 한다.
실행: python -I scripts/make-footer-horizon.py  (Pillow · numpy)
"""
from pathlib import Path

import numpy as np
from PIL import Image

ORBIT = Path(__file__).resolve().parent.parent / "public" / "orbit"


def rgb(value):
    return np.array([int(value[i:i + 2], 16) for i in (1, 3, 5)]) / 255


def load(name, scale):
    art = Image.open(ORBIT / name).convert("RGBA")
    return np.asarray(art.resize((round(art.width * scale), round(art.height * scale)), Image.LANCZOS), float) / 255


def over(base, color, alpha):
    return base * (1 - alpha[..., None]) + color * alpha[..., None]


def ramp(t, stops):
    at = [s[0] for s in stops]
    return np.dstack([np.interp(t, at, [s[1][i] for s in stops]) for i in range(3)]), np.interp(t, at, [s[2] for s in stops])


# 홈의 .breath 와 같은 빛깔 (금빛 → 주황 → 장밋빛 → 보라)
DAWN = [(0, rgb("#ffc27a"), .85), (.18, rgb("#ff9a6a"), .55), (.4, rgb("#f77880"), .32), (.66, rgb("#c05c9c"), .14), (1, rgb("#c05c9c"), 0)]
# 밝은 바탕에 번지는 새벽빛은 더 맑게
AIR = [(0, rgb("#fff6e2"), 1), (.07, rgb("#ffe2ae"), .9), (.2, rgb("#ffbf96"), .55), (.45, rgb("#ff9db4"), .28), (.75, rgb("#d9a4ee"), .1), (1, rgb("#b9a4ff"), 0)]


def paint(source, name, center, radius, scale, sky, height, unit, warm, air, dark):
    """unit: css 1px 당 그림 px. sky: 꼭대기 위로 남길 하늘, height: 전체 높이 (css px)"""
    cx, cy, radius = center[0] * scale, center[1] * scale, radius * scale
    top = round(cy - radius - sky * unit)
    art = load(source, scale)
    H, W = round(height * unit), art.shape[1]
    art = np.pad(art, ((0, max(0, top + H - art.shape[0])), (0, 0), (0, 0)), mode="edge")[top:top + H]
    yy, xx = np.mgrid[0:H, 0:W].astype(float)
    x, y = (xx - cx) / unit, yy / unit
    out = (np.hypot(xx - cx, yy + top - cy) - radius) / unit  # 가장자리에서 밖으로 (css px)

    # 행성: 홈의 빛을 그대로 입힌다
    body = art[..., :3]
    gray = body.mean(-1, keepdims=True)
    body = np.clip(gray + (body - gray) * 1.35, 0, 1) ** 1.55 * np.array([1, .8, 1.08])  # 밝은 바탕에서 바래 보이지 않게 진하게
    color, alpha = ramp(np.hypot(x / warm[0], (y - sky) / warm[1]), DAWN)
    body = over(body, color, alpha * .62)
    sun = np.hypot(x / 1.5, y - sky)
    flare = .9 * np.exp(-(sun / 17) ** 2) + .26 * np.exp(-sun / 30)
    body = 1 - (1 - body) * (1 - flare[..., None] * np.array([1, .93, .8]))
    rim = np.exp(-((out + 1.4) / 1.5) ** 2) * (.55 + .45 * np.exp(-np.abs(x) / 260))
    body = over(body, np.array([1, .95, .97]), rim * .9)
    shade = np.interp(y, [sky + dark[0], sky + dark[1], height], [0, .72, 1])
    body = over(body, rgb("#0a0716"), shade)

    # 하늘: 가장자리를 따라 도는 푸른 대기 + 해에서 번지는 새벽빛
    far = np.abs(x) / (W / unit / 2)
    halo = .42 * np.exp(-np.maximum(out, 0) / 5) + .2 * np.exp(-np.maximum(out, 0) / 24)
    tone = rgb("#9aa8ff") + (rgb("#e6a8ee") - rgb("#9aa8ff")) * np.clip(1 - far * 1.5, 0, 1)[..., None]
    glow, strength = ramp(np.hypot(x / air[0], (y - sky) / air[1]), AIR)
    air_alpha = 1 - (1 - halo) * (1 - strength)
    air_color = (tone * (halo * (1 - strength))[..., None] + glow * strength[..., None]) / np.maximum(air_alpha, 1e-4)[..., None]
    air_alpha *= np.clip(y / (sky * .45), 0, 1) ** 1.5  # 위쪽 끝은 바탕으로 사라진다

    solid = np.clip(.5 - out * unit / 1.6, 0, 1)
    alpha = solid + air_alpha * (1 - solid)
    color = (body * solid[..., None] + air_color * (air_alpha * (1 - solid))[..., None]) / np.maximum(alpha, 1e-4)[..., None]
    file = ORBIT / f"{name}.webp"
    Image.fromarray((np.dstack([color, alpha]).clip(0, 1) * 255).round().astype("uint8"), "RGBA").save(file, quality=80, method=6)
    print(file.name, W, H, file.stat().st_size // 1024, "KB")


# 넓은 화면: 화면 폭의 180%로 깔려, 행성의 좌우 끝(꼭대기에서 92 아래)이 푸터의 가로선에 닿는다
paint("horizon.webp", "footer-horizon-low", (1199.5, 3405.9), 2415.9, 1, 75, 250, 1, (540, 150), (430, 74), (30, 120))
paint("horizon-mobile.webp", "footer-horizon-mobile", (424.8, 2344.2), 1130.9, 1, 84, 400, 2, (200, 140), (180, 80), (40, 160))
