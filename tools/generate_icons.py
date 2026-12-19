"""Generate the Kisan Dost PWA icons.

Usage: python tools/generate_icons.py
Requires Pillow and numpy.
"""

from __future__ import annotations

from math import pi, sin
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "client" / "public" / "icons"
OUT.mkdir(parents=True, exist_ok=True)
S = 1024


def lerp(a: tuple[int, int, int], b: tuple[int, int, int], t: float) -> tuple[int, int, int]:
    return tuple(round(a[i] + (b[i] - a[i]) * t) for i in range(3))


def make_icon(size: int, rounded: bool, safe_scale: float, name: str) -> None:
    # Lime-to-leaf gradient background.
    bg = Image.new("RGB", (S, S), (0, 0, 0))
    top = (232, 251, 151)
    bottom = (188, 228, 69)
    draw_bg = ImageDraw.Draw(bg)
    for y in range(S):
        draw_bg.line([(0, y), (S, y)], fill=lerp(top, bottom, y / (S - 1)))

    # Soft light bloom.
    bloom = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    bd = ImageDraw.Draw(bloom)
    bd.ellipse((-S * 0.25, -S * 0.4, S * 0.65, S * 0.5), fill=(255, 255, 255, 42))
    bd.ellipse((S * 0.55, S * 0.6, S * 1.3, S * 1.35), fill=(35, 85, 48, 26))
    bg = Image.alpha_composite(bg.convert("RGBA"), bloom)

    if rounded:
        canvas = Image.new("RGBA", (S, S), (0, 0, 0, 0))
        mask = Image.new("L", (S, S), 0)
        ImageDraw.Draw(mask).rounded_rectangle((0, 0, S - 1, S - 1), radius=int(S * 0.225), fill=255)
        canvas.paste(bg, (0, 0), mask)
    else:
        canvas = bg

    def point(x: float, y: float) -> tuple[float, float]:
        cx, cy = 0.5, 0.5
        return ((cx + (x - cx) * safe_scale) * S, (cy + (y - cy) * safe_scale) * S)

    draw = ImageDraw.Draw(canvas)

    # Sun behind the leaf.
    sx, sy = point(0.755, 0.245)
    sr = 0.086 * S * safe_scale
    draw.ellipse((sx - sr * 1.24, sy - sr * 1.24, sx + sr * 1.24, sy + sr * 1.24), fill=(240, 178, 74, 255))
    draw.ellipse((sx - sr, sy - sr, sx + sr, sy + sr), fill=(240, 178, 74, 255))

    # Leaf from a curved axis and a sine width profile.
    base = np.array([0.285, 0.865]) * S
    tip = np.array([0.655, 0.215]) * S
    axis = tip - base
    length = float(np.linalg.norm(axis))
    along = axis / length
    perp = np.array([-along[1], along[0]])
    max_width = 0.155 * S

    def safe(vector: np.ndarray) -> tuple[float, float]:
        x, y = vector / S
        return point(float(x), float(y))

    left: list[np.ndarray] = []
    right: list[np.ndarray] = []
    for i in range(81):
        t = i / 80
        center = base + axis * t
        width = (sin(pi * t) ** 0.82) * max_width
        left.append(center + perp * width)
        right.append(center - perp * width)
    outline = [safe(vector) for vector in left] + [safe(vector) for vector in reversed(right)]
    leaf_color = (14, 59, 45, 255)
    draw.polygon(outline, fill=leaf_color)

    # Midrib and veins.
    midrib = [safe(base + axis * (0.035 + 0.93 * i / 21)) for i in range(22)]
    draw.line(midrib, fill=(216, 243, 107, 255), width=max(7, int(S * 0.013 * safe_scale)), joint="curve")
    vein_width = max(5, int(S * 0.0085 * safe_scale))
    for t in (0.24, 0.38, 0.52, 0.66, 0.78):
        center = base + axis * t
        for side in (1, -1):
            t2 = min(0.97, t + 0.105)
            center2 = base + axis * t2
            width2 = (sin(pi * t2) ** 0.82) * max_width
            end = center2 + perp * side * width2 * 0.86
            draw.line([safe(center), safe(end)], fill=(216, 243, 107, 235), width=vein_width)

    # Stem.
    stem_end = base - along * S * 0.075
    draw.line([safe(base), safe(stem_end)], fill=leaf_color, width=max(9, int(S * 0.018 * safe_scale)))

    canvas = canvas.resize((size, size), Image.LANCZOS)
    target = OUT / f"{name}.png"
    canvas.save(target)
    print(f"wrote {target}")


def main() -> None:
    make_icon(512, True, 1.0, "icon-512")
    make_icon(192, True, 1.0, "icon-192")
    make_icon(180, False, 1.0, "apple-touch-icon")
    make_icon(512, False, 0.82, "maskable-512")


if __name__ == "__main__":
    main()
