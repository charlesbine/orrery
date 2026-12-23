# /// script
# requires-python = ">=3.11"
# dependencies = ["numpy", "scipy", "pillow"]
# ///
"""Draw the two texture sheets every modelled ship shares.

    uv run dev/shipyard/sheets.py

plate.webp  hull plating, which repeats
trim.webp   four squares: solar cells, foil blanket, stencils, machinery
*-n.webp    the normals of each, and in blue how open each spot is to the sky

Colour is stored as its square root, and multiplies the material's own. Its alpha is
polish: under a half is shinier than the material, over is duller.
"""

from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy.ndimage import gaussian_filter

OUT = Path(__file__).resolve().parents[2] / "src/ships"
N, S = 2048, 1024
rng = np.random.default_rng(7)


def noise(n: int, sigma: float) -> np.ndarray:
    """Soft noise that tiles, one standard deviation either side of nothing."""
    a = gaussian_filter(rng.standard_normal((n, n)), sigma, mode="wrap")
    return a / a.std()


def normals(height: np.ndarray, soft: float = 0.7) -> np.ndarray:
    """Height in texels to a normal map, its blue the shelter of the hollows."""
    h = gaussian_filter(height, soft, mode="wrap")
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / 2
    dy = (np.roll(h, 1, 0) - np.roll(h, -1, 0)) / 2  # up the sheet is up the ship
    k = 1 / np.sqrt(dx**2 + dy**2 + 1)
    low = np.clip(1 - np.clip(gaussian_filter(h, 7, mode="wrap") - h, 0, None) * 0.16, 0.25, 1)
    return np.dstack([-dx * k * 0.5 + 0.5, -dy * k * 0.5 + 0.5, low])


class Sheet:
    """Something to stamp plates on, that wraps round at the edges."""

    def __init__(self, n: int) -> None:
        self.n, self.h = n, np.zeros((n, n))
        self.tone, self.dull = np.ones((n, n)), np.full((n, n), 0.5)

    def window(self, x: float, y: float, w: float, h: float) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
        """The texels of a box, and how deep inside its (rounded) edge each lies."""
        ix, iy = np.arange(int(x) - 2, int(x + w) + 3), np.arange(int(y) - 2, int(y + h) + 3)
        r = min(5.0, w / 4, h / 4)
        qx = np.abs(ix + 0.5 - x - w / 2)[None] - w / 2 + r
        qy = np.abs(iy + 0.5 - y - h / 2)[:, None] - h / 2 + r
        out = np.hypot(np.clip(qx, 0, None), np.clip(qy, 0, None)) + np.minimum(np.maximum(qx, qy), 0) - r
        return iy[:, None] % self.n, ix[None] % self.n, -out

    def groove(self, x: float, y: float, w: float, h: float, wide: float = 3, deep: float = 3, dark: float = 0.58) -> None:
        r, c, d = self.window(x, y, w, h)
        cut = np.clip(1.5 - np.abs(d - wide / 2) / (wide / 2), 0, 1)
        self.h[r, c] -= deep * cut
        self.tone[r, c] *= 1 - (1 - dark) * cut

    def raise_(self, x: float, y: float, w: float, h: float, by: float, tone: float = 1, dull: float = 0) -> None:
        r, c, d = self.window(x, y, w, h)
        inside = np.clip(d / 2, 0, 1)
        self.h[r, c] += by * inside
        self.tone[r, c] *= 1 + (tone - 1) * inside
        self.dull[r, c] += dull * inside

    def bolt(self, x: float, y: float, r: float = 4.5) -> None:
        i, j, _ = self.window(x - r - 2, y - r - 2, 2 * r + 4, 2 * r + 4)
        ix, iy = np.arange(int(x - r - 2) - 2, int(x + r + 2) + 3), np.arange(int(y - r - 2) - 2, int(y + r + 2) + 3)
        d = np.hypot(ix[None] + 0.5 - x, iy[:, None] + 0.5 - y)
        self.h[i, j] += 1.6 * np.clip(r - d, 0, 1.5) - 1.4 * np.clip(1.2 - np.abs(d - r - 1), 0, 1)
        self.tone[i, j] *= 1 - 0.30 * np.clip(1.5 - np.abs(d - r - 0.7), 0, 1)


def plate() -> Sheet:
    s = Sheet(N)
    y = 0
    rows = [300, 212, 340, 236, 180, 396, 384]
    for tall in rows:
        x, end = int(rng.integers(0, 500)), 0
        start = x
        while end < N:
            wide = min(int(rng.choice([150, 210, 280, 360, 460])), N - end)
            if N - end - wide < 130:
                wide = N - end
            tone = 1 + rng.normal(0, 0.05)
            s.raise_(start + end, y, wide, tall, rng.uniform(0, 0.8), tone, rng.normal(0, 0.10))
            s.groove(start + end, y, wide, tall)
            inset = 15
            if rng.random() < 0.75:  # riveted all round
                for t in np.arange(inset, wide - inset + 1, (wide - 2 * inset) / max(1, round((wide - 2 * inset) / 40))):
                    s.bolt(start + end + t, y + inset, 3.4)
                    s.bolt(start + end + t, y + tall - inset, 3.4)
            else:
                for a in (inset, wide - inset):
                    for b in (inset, tall - inset):
                        s.bolt(start + end + a, y + b, 5.5)
            pick, a, b = rng.random(), start + end + wide * 0.5, y + tall * 0.5
            if pick < 0.20:  # an access panel
                w, h = wide * 0.5, tall * 0.46
                s.raise_(a - w / 2, b - h / 2, w, h, 1.2, 0.93, 0.08)
                s.groove(a - w / 2, b - h / 2, w, h, 2.5, 3)
                for i in (-1, 1):
                    for j in (-1, 1):
                        s.bolt(a + i * (w / 2 - 11), b + j * (h / 2 - 11), 4)
            elif pick < 0.32:  # louvres
                w, n = wide * 0.42, 7
                for i in range(n):
                    s.raise_(a - w / 2, b + (i - n / 2) * 15, w, 8, -5, 0.35)
            elif pick < 0.44:  # a doubler plate
                s.raise_(start + end + 34, y + 34, wide - 68, tall - 68, 2.2, 1.03, -0.12)
            elif pick < 0.52:  # a fuel point
                s.groove(a - 24, b - 24, 48, 48, 3, 4)
                s.bolt(a, b, 11)
            end += wide
        y += tall
    s.tone *= 1 + 0.018 * noise(N, 90) + 0.012 * noise(N, 14)
    s.dull += 0.05 * noise(N, 40) + 0.03 * noise(N, 5)
    streak = gaussian_filter(rng.standard_normal((N, N)), (60, 1.5), mode="wrap")
    s.tone *= 1 - 0.05 * np.clip(streak / streak.std() - 1.2, 0, 2)
    return s


def font(px: int) -> ImageFont.FreeTypeFont:
    return ImageFont.truetype("/System/Library/Fonts/Supplemental/DIN Condensed Bold.ttf", px)


def decals() -> Image.Image:
    im = Image.new("RGB", (S, S), (243, 243, 243))
    d, ink = ImageDraw.Draw(im), (26, 30, 38)

    def text(x: int, y: int, w: int, h: int, words: str, px: int, fg=ink, bg=None) -> None:
        if bg:
            d.rectangle([x, y, x + w - 1, y + h - 1], fill=bg)
        d.text((x + w / 2, y + h / 2 + px * 0.06), words, font=font(px), fill=fg, anchor="mm")

    d.rectangle([0, 0, S, 103], fill=(246, 188, 30))
    for x in range(-128, S + 128, 128):
        d.polygon([(x, 104), (x + 64, 104), (x + 168, 0), (x + 104, 0)], fill=(24, 24, 26))
    text(0, 112, 512, 96, "O R R E R Y", 96)
    text(512, 112, 256, 96, "CAUTION", 70, (24, 24, 26), (246, 188, 30))
    d.rectangle([768, 112, 1023, 207], fill=(243, 243, 243))
    for i in range(3):
        x = 790 + i * 76
        d.polygon([(x, 122), (x + 30, 122), (x + 62, 160), (x + 30, 198), (x, 198), (x + 32, 160)], fill=(196, 40, 30))
    for i, c in enumerate("1234"):
        text(i * 128, 224, 128, 160, c, 170)
    text(512, 224, 256, 64, "NO STEP", 54, (196, 40, 30))
    text(768, 224, 256, 64, "RESCUE  >", 50, (243, 243, 243), (196, 40, 30))
    for x in range(520, 768, 16):
        d.line([x, 304, x, 383], fill=(150, 156, 164), width=2)
    for y in range(308, 384, 16):
        d.line([512, y, 767, y], fill=(150, 156, 164), width=2)
    d.rectangle([768, 304, 1023, 383], fill=(243, 243, 243))
    x = 780
    while x < 1008:
        w = int(rng.integers(3, 12))
        d.rectangle([x, 312, x + w, 356], fill=ink)
        x += w + int(rng.integers(3, 10))
    d.text((780, 360), "OR-1846  SEC 4  LOT 09", font=font(22), fill=ink)
    d.rectangle([0, 400, 511, 655], fill=(38, 42, 50))
    for i in range(6):
        for j in range(3):
            x, y, r = 48 + i * 83, 446 + j * 82, int(rng.integers(12, 28))
            d.ellipse([x - r, y - r, x + r, y + r], fill=(18, 20, 24), outline=(160, 166, 174), width=3)
            a = rng.uniform(0, 6.28)
            d.line([x, y, x + r * 0.8 * np.cos(a), y + r * 0.8 * np.sin(a)], fill=(238, 120, 40), width=3)
    d.rectangle([512, 400, 767, 655], fill=(60, 64, 72))
    for y in range(412, 650, 20):
        d.rectangle([526, y, 753, y + 9], fill=(14, 15, 18))
    d.rectangle([768, 400, 1023, 655], fill=(246, 188, 30))
    d.polygon([(896, 420), (1000, 610), (792, 610)], fill=(24, 24, 26))
    d.polygon([(896, 456), (972, 596), (820, 596)], fill=(246, 188, 30))
    d.text((896, 545), "!", font=font(120), fill=(24, 24, 26), anchor="mm")
    d.text((896, 634), "HIGH VOLTAGE", font=font(34), fill=(24, 24, 26), anchor="mm")
    return im


def trim() -> tuple[np.ndarray, np.ndarray]:
    colour, normal = np.ones((N, N, 4)) * 0.5, np.ones((N, N, 3))
    # solar cells, eight by eight, each clipped at the corners and crossed by fingers
    y, x = np.mgrid[0:S, 0:S] + 0.5
    u, v = x % 128 - 64, y % 128 - 64
    cell = np.clip(np.minimum(59 - np.maximum(abs(u), abs(v)), (104 - abs(u) - abs(v)) * 0.7), 0, 1)
    tint = np.repeat(np.repeat(rng.normal(1, 0.14, (8, 8)), 128, 0), 128, 1).clip(0.6, 1.5)
    blue = np.array([0.020, 0.045, 0.190]) * tint[..., None] * (1 + 0.25 * (u + v)[..., None] / 128)
    finger = np.clip(1.6 - abs(y % 8 - 4), 0, 1) * 0.10 + np.clip(2.4 - abs(abs(u) - 26), 0, 1) * 0.75
    line = np.array([0.50, 0.53, 0.58])
    c = blue * (1 - finger[..., None]) + line * finger[..., None]
    c = c * cell[..., None] + np.array([0.10, 0.105, 0.12]) * (1 - cell[..., None])
    colour[:S, :S, :3], colour[:S, :S, 3] = np.sqrt(c), 0.30 + 0.3 * (1 - cell)
    normal[:S, :S] = normals(cell * 1.2 + 0.4 * noise(S, 60))
    # a foil blanket: creases running every way, quilted by lines of stitches
    fold = sum(np.abs(noise(S, s)) * -s * k for s, k in ((60, 0.34), (30, 0.30), (14, 0.20)))
    quilt = -5 * (np.exp(-((x % 256 - 128) / 5) ** 2) + np.exp(-((y % 256 - 128) / 5) ** 2))
    colour[:S, S:, :3] = np.sqrt(np.clip(0.92 + 0.07 * noise(S, 18), 0.5, 1.2) * (1 + quilt * 0.06))[..., None]
    colour[:S, S:, 3] = 0.45 + 0.05 * noise(S, 9)
    normal[:S, S:] = normals(fold + quilt, 2.0)
    # the stencils
    colour[S:, :S, :3], colour[S:, :S, 3] = np.asarray(decals(), float) / 255, 0.5
    normal[S:, :S] = [0.5, 0.5, 1]
    # machinery: boxes on boxes, and pipes laid across them
    m = Sheet(S)
    for i in range(420):
        w, h = rng.uniform(18, 170) * 0.996**i + 10, rng.uniform(14, 120) * 0.996**i + 8
        a, b = rng.uniform(0, S, 2)
        m.raise_(a, b, w, h, rng.uniform(3, 12), rng.uniform(0.6, 1.25), rng.normal(0, 0.12))
        m.groove(a, b, w, h, 2, 1, 0.6)
    for _ in range(16):
        r, at = rng.uniform(5, 13), rng.uniform(0, S)
        across = rng.random() < 0.5
        d = np.abs(((x if across else y) - at + S / 2) % S - S / 2)
        rod = np.sqrt(np.clip(r * r - d * d, 0, None))
        top = np.clip(d < r, 0, 1)
        m.h = np.where(top, np.maximum(m.h, 26 + rod), m.h)
        m.tone = np.where(top, rng.uniform(0.7, 1.4), m.tone)
    colour[S:, S:, :3], colour[S:, S:, 3] = np.sqrt(np.clip(m.tone, 0.3, 1.5) * 0.6)[..., None], m.dull
    normal[S:, S:] = normals(m.h * 0.8, 1.0)
    return colour, normal


def save(name: str, colour: np.ndarray, normal: np.ndarray) -> None:
    for tag, a, how in (("", colour, {"quality": 90}), ("-n", normal, {"lossless": True})):
        a = (a.clip(0, 1) * 255).round().astype(np.uint8)
        Image.fromarray(a).save(OUT / f"{name}{tag}.webp", method=5, exact=True, **how)
        print(name + tag, (OUT / f"{name}{tag}.webp").stat().st_size // 1024, "kB")


if __name__ == "__main__":
    s = plate()
    save("plate", np.dstack([np.sqrt(np.clip(s.tone * 0.9, 0, 1))] * 3 + [s.dull]), normals(s.h))
    save("trim", *trim())
