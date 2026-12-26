#!/usr/bin/env python3
"""Generate Expo app assets from the same artwork as the Android launcher icon.

Outputs (mobile/assets/):
    icon.png          1024x1024  rounded-square app icon (full bleed with rounded corners)
    adaptive-icon.png 1024x1024  transparent foreground for Android adaptive icon
    splash-icon.png    512x512   transparent mark used on the splash screen
    favicon.png         64x64    rounded favicon for the web build

Requires Pillow.  Run from the repository root:  python tools/make_expo_icons.py
"""
from __future__ import annotations

import math
import pathlib

from PIL import Image, ImageDraw

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "mobile" / "assets"

BG_TOP = (19, 63, 60)      # #133F3C
BG_BOTTOM = (36, 112, 105) # #247069
CREAM = (247, 244, 238)    # #F7F4EE
GREEN = (22, 78, 74)       # #164E4A
ORANGE = (242, 107, 58)    # #F26B3A

# Artwork authored in a 108 x 108 coordinate space (same as the vector drawable).
CX, CY = 54.0, 51.25


def bezier(p0, p1, p2, p3, steps=32):
    pts = []
    for i in range(steps + 1):
        t = i / steps
        mt = 1 - t
        x = mt**3 * p0[0] + 3 * mt**2 * t * p1[0] + 3 * mt * t**2 * p2[0] + t**3 * p3[0]
        y = mt**3 * p0[1] + 3 * mt**2 * t * p1[1] + 3 * mt * t**2 * p2[1] + t**3 * p3[1]
        pts.append((x, y))
    return pts


def star_points(cx, cy, outer, inner, n=5):
    pts = []
    for i in range(n * 2):
        ang = -math.pi / 2 + i * math.pi / n
        r = outer if i % 2 == 0 else inner
        pts.append((cx + r * math.cos(ang), cy + r * math.sin(ang)))
    return pts


def gradient_square(size: int) -> Image.Image:
    grad = Image.new("RGB", (size, size))
    px = grad.load()
    for y in range(size):
        for x in range(size):
            t = (x + y) / (2 * (size - 1))
            px[x, y] = (
                round(BG_TOP[0] + (BG_BOTTOM[0] - BG_TOP[0]) * t),
                round(BG_TOP[1] + (BG_BOTTOM[1] - BG_TOP[1]) * t),
                round(BG_TOP[2] + (BG_BOTTOM[2] - BG_TOP[2]) * t),
            )
    return grad


def draw_artwork(img: Image.Image, size: int, span_ratio: float) -> Image.Image:
    """Draw the open book + orange star centred on `img` (RGBA of `size`)."""
    d = ImageDraw.Draw(img)
    k = size * span_ratio / 46.0  # artwork spans 46 vector units

    def P(pt):
        return (size / 2 + (pt[0] - CX) * k, size / 2 + (pt[1] - CY) * k)

    def poly(pts, fill):
        d.polygon([P(p) for p in pts], fill=fill)

    left = (
        bezier((31, 37), (38, 34.5), (46, 35.2), (54, 39.6))
        + [(54, 73)]
        + bezier((54, 73), (46, 68.8), (38, 68.2), (31, 70.6))
    )
    poly(left, CREAM)
    right = (
        bezier((77, 37), (70, 34.5), (62, 35.2), (54, 39.6))
        + [(54, 73)]
        + bezier((54, 73), (62, 68.8), (70, 68.2), (77, 70.6))
    )
    poly(right, CREAM)

    line_w = max(1, round(1.7 * k))
    curves = [
        ((36, 44.5), (40, 43.5), (44, 44), (48, 46)),
        ((36, 51), (40, 50), (44, 50.5), (48, 52.5)),
        ((36, 57.5), (40, 56.5), (44, 57), (48, 59)),
        ((60, 46), (64, 44), (68, 43.5), (72, 44.5)),
        ((60, 52.5), (64, 50.5), (68, 50), (72, 51)),
        ((60, 59), (64, 57), (68, 56.5), (72, 57.5)),
    ]
    for c in curves:
        pts = [P(p) for p in bezier(*c)]
        d.line(pts, fill=GREEN, width=line_w, joint="curve")
        r = line_w / 2
        for end in (pts[0], pts[-1]):
            d.ellipse([end[0] - r, end[1] - r, end[0] + r, end[1] + r], fill=GREEN)

    poly(star_points(54, 39.65, 10.2, 5.2), ORANGE)
    return img


def make_icon(size: int) -> Image.Image:
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    grad = gradient_square(size)
    mask = Image.new("L", (size, size), 0)
    # App icons are masked by the launcher; keep corners only slightly rounded
    # so the plain PNG still looks intentional in Expo Go and browsers.
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, size - 1, size - 1], radius=int(size * 0.22), fill=255)
    img.paste(grad, (0, 0), mask)
    return draw_artwork(img, size, 0.62)


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)

    # Full icon (App Store / Expo Go / web favicon source).
    make_icon(1024).save(OUT / "icon.png", optimize=True)
    make_icon(64).resize((64, 64), Image.LANCZOS).save(OUT / "favicon.png", optimize=True)

    # Android adaptive foreground: transparent, artwork inside the central 66%
    # safe zone so circular / squircle launcher masks never clip it.
    fg = Image.new("RGBA", (1024, 1024), (0, 0, 0, 0))
    draw_artwork(fg, 1024, 0.46)
    fg.save(OUT / "adaptive-icon.png", optimize=True)

    # Splash mark: transparent, generous margins (shown at imageWidth 160).
    splash = Image.new("RGBA", (512, 512), (0, 0, 0, 0))
    draw_artwork(splash, 512, 0.76)
    splash.save(OUT / "splash-icon.png", optimize=True)

    for name in ("icon.png", "adaptive-icon.png", "splash-icon.png", "favicon.png"):
        p = OUT / name
        print(f"mobile/assets/{name}: {p.stat().st_size} bytes")


if __name__ == "__main__":
    main()
