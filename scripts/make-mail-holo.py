"""메일 머리용 움직이는 홀로그램 GIF를 만든다 (사이트 .holo 띠와 같은 파스텔 4색 원뿔 그라데이션이 돈다).

실행: python scripts/make-mail-holo.py
결과: public/mentoring/mail/holo-<word>.gif
"""
import math
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

W, H = 600, 150  # 메일에 보이는 크기 그대로 (용량 때문에 1배)
FRAMES = 24
FRAME_MS = 170  # 한 바퀴 약 4초
STOPS = ["#c6d6ff", "#f3d3ff", "#d2fff1", "#fff3c4", "#c6d6ff"]  # globals.css --spectrum-stops
CENTER = (0.65, 0.54)  # .motion-spectrum 중심
FONT = Path("C:/Windows/Fonts/Anton-Regular.ttf")
OUT = Path(__file__).resolve().parent.parent / "public" / "mentoring" / "mail"


def hex_rgb(h: str):
    h = h.lstrip("#")
    return np.array([int(h[i : i + 2], 16) for i in (0, 2, 4)], dtype=np.float32)


stops = np.stack([hex_rgb(c) for c in STOPS])
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
base_angle = (np.degrees(np.arctan2(yy - CENTER[1] * H, xx - CENTER[0] * W)) + 90) % 360  # CSS conic은 위쪽에서 시작


def gradient(rotation: float) -> np.ndarray:
    t = ((base_angle - rotation) % 360) / 360 * (len(stops) - 1)
    i = np.floor(t).astype(int)
    f = (t - i)[..., None]
    i = np.clip(i, 0, len(stops) - 2)
    return stops[i] * (1 - f) + stops[i + 1] * f


# 도트 매트릭스 질감 (.dots: 18px 간격, 아주 옅게)
dots = Image.new("L", (W, H), 0)
d = ImageDraw.Draw(dots)
step = 9
for y in range(step // 2, H, step):
    for x in range(step // 2, W, step):
        d.ellipse((x - 0.8, y - 0.8, x + 0.8, y + 0.8), fill=255)
dots_a = np.asarray(dots, dtype=np.float32)[..., None] / 255 * 0.07  # 검정 7%


def word_layer(word: str):
    font = ImageFont.truetype(str(FONT), 76)
    layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    shadow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    x, y = 26, H - 16
    bbox = font.getbbox(word, anchor="ls")
    ImageDraw.Draw(shadow).text((x, y + 6), word, font=font, anchor="ls", fill=(40, 80, 160, 45))
    shadow = shadow.filter(ImageFilter.GaussianBlur(8))
    ImageDraw.Draw(layer).text((x, y), word, font=font, anchor="ls", fill=(255, 255, 255, 235))
    small = ImageFont.truetype(str(FONT), 15)
    ImageDraw.Draw(layer).text((x + 2, y + bbox[1] - 9), "ONAIR PLANET · MENTORING", font=small, anchor="ls", fill=(33, 90, 152, 215))
    return shadow, layer


def build(word: str):
    shadow, layer = word_layer(word)
    frames = []
    for k in range(FRAMES):
        rgb = gradient(360 * k / FRAMES)
        rgb = rgb * (1 - dots_a)
        img = Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8), "RGB").convert("RGBA")
        img = Image.alpha_composite(img, shadow)
        img = Image.alpha_composite(img, layer).convert("RGB")
        frames.append(img.quantize(colors=128, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.FLOYDSTEINBERG))
    OUT.mkdir(parents=True, exist_ok=True)
    path = OUT / f"holo-{word.lower()}.gif"
    frames[0].save(path, save_all=True, append_images=frames[1:], duration=FRAME_MS, loop=0, optimize=True, disposal=1)
    print(path.name, f"{path.stat().st_size / 1024:.0f}KB")


for w in ["INVITATION", "MENTORING"]:
    build(w)
