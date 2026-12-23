"""광장 카드 머리에 쓰는 하늘 그림을 만든다. 다시 돌려도 같은 그림이 나온다.

  python -I scripts/make-card-skies.py

- card-way.webp   지원사업 카드: 홈의 은하수(milkyway.webp)를 눕혀, 반 바퀴 돌린 것과 번갈아 겹쳐 이은 띠. 끝과 처음이 이어져 끊기지 않고 흐른다.
- card-star-*.webp 멘토 카드: 사진 뒤에서 빛나는 별 하나.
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


way()
for name, tone, seed in (("blue", "#8fb4ff", 11), ("white", "#c9d8ff", 12), ("gold", "#ffd9a0", 13)):
    star(name, tone, seed)
