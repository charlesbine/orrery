# /// script
# requires-python = ">=3.11"
# dependencies = ["numpy>=2", "pillow>=11"]
# ///
"""maps.py: build the surface maps in src/maps/ from their published sources.

    uv run dev/maps.py [--cache DIR]

Sources are downloaded once into the cache and never committed. Every output is
a 2:1 equirectangular WebP, north up, in two sizes: a 512px one for a body on
the wide chart and a 2048px one for when it is framed. Credits and licences are
in src/maps/CREDITS.md; change them together with this table.
"""
from __future__ import annotations

import argparse
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
from PIL import Image

Image.MAX_IMAGE_PIXELS = None
OUT = Path(__file__).resolve().parent.parent / "src" / "maps"
SSS = "https://www.solarsystemscope.com/textures/download/"
WMC = "https://upload.wikimedia.org/wikipedia/commons/"

SOURCES: dict[str, str] = {
    "sol": SSS + "2k_sun.jpg",
    "mercury": SSS + "2k_mercury.jpg",
    "venus": SSS + "2k_venus_atmosphere.jpg",
    "terra": SSS + "2k_earth_daymap.jpg",
    "luna": SSS + "2k_moon.jpg",
    "mars": SSS + "2k_mars.jpg",
    "jupiter": SSS + "2k_jupiter.jpg",
    "saturn": SSS + "2k_saturn.jpg",
    "uranus": SSS + "2k_uranus.jpg",
    "neptune": SSS + "2k_neptune.jpg",
    "io": WMC + "4/48/Io_for_GeoHacks.jpg",
    "europa": WMC + "thumb/3/33/Moon_Europa_color_map.jpg/3840px-Moon_Europa_color_map.jpg",
    "ganymede": WMC + "thumb/8/81/Ganymede_map_by_Askaniy.png/3840px-Ganymede_map_by_Askaniy.png",
    "callisto": WMC + "thumb/a/a1/Callisto_map_by_Askaniy.png/3840px-Callisto_map_by_Askaniy.png",
    "enceladus": WMC + "thumb/a/aa/Enceladus_Color_Map.jpg/3840px-Enceladus_Color_Map.jpg",
    "triton": WMC + "thumb/6/61/Triton_map_no_grid.jpg/3840px-Triton_map_no_grid.jpg",
    "pluto": WMC + "thumb/a/ad/Pluto_color_mapmosaic.jpg/3840px-Pluto_color_mapmosaic.jpg",
    "ceres": WMC + "4/4c/PIA20354-Ceres-DwarfPlanet-MercatorMap-HAMO-20160322-0DegreeLongitude.jpg",
    "miranda": WMC + "8/81/Miranda_map_JPL_USGS.jpg",
}
NIGHT, CLOUDS = SSS + "2k_earth_nightmap.jpg", SSS + "2k_earth_clouds.jpg"
RING = SSS + "2k_saturn_ring_alpha.png"


def fetch(url: str, cache: Path) -> Image.Image:
    path = cache / url.rsplit("/", 1)[1]
    if not path.exists():
        req = urllib.request.Request(url, headers={"User-Agent": "orrery-maps/1.0"})
        path.write_bytes(urllib.request.urlopen(req, timeout=120).read())
        time.sleep(2)  # these are free services; ask politely
    return Image.open(path)


def rgb(img: Image.Image, width: int) -> np.ndarray:
    size = (width, width // 2)
    return np.asarray(img.convert("RGB").resize(size, Image.Resampling.LANCZOS), np.float32) / 255


def blur_wrapped(a: np.ndarray, radius: int) -> np.ndarray:
    """Box blur, three passes. Longitude wraps; latitude clamps."""
    for _ in range(3):
        for axis, mode in ((1, "wrap"), (0, "edge")):
            pad = [(0, 0)] * a.ndim
            pad[axis] = (radius + 1, radius)
            c = np.cumsum(np.pad(a, pad, mode=mode), axis=axis, dtype=np.float64)
            n = a.shape[axis]
            hi = np.take(c, range(2 * radius + 1, 2 * radius + 1 + n), axis=axis)
            lo = np.take(c, range(0, n), axis=axis)
            a = ((hi - lo) / (2 * radius + 1)).astype(np.float32)
    return a


def resize(a: np.ndarray, width: int) -> np.ndarray:
    size = (width, width // 2)
    chans = np.atleast_3d(a)
    out = [np.asarray(Image.fromarray(chans[..., i]).resize(size, Image.Resampling.BILINEAR))
           for i in range(chans.shape[2])]
    return np.dstack(out) if a.ndim == 3 else out[0]


def fill_unseen(a: np.ndarray) -> np.ndarray:
    """No spacecraft has seen all of these worlds, and the missing part is black
    in the source, which would read as shadow. Carry the nearest known colour
    across the gap, blurred: plainly low detail, not invented terrain. Worked
    out at quarter size, since a blur has nothing to lose there."""
    full = a.shape[1]
    s = resize(a, full // 4)
    seen = (s.max(axis=2) > 0.035).astype(np.float32)
    seen = (blur_wrapped(seen, 2) > 0.97).astype(np.float32)  # drop the ragged edge
    mean = (s * seen[..., None]).sum((0, 1)) / seen.sum()
    fill, weight = np.zeros_like(s), np.zeros(s.shape[:2], np.float32)
    for radius in (3, 10, 30, 75):
        w = blur_wrapped(seen, radius)
        c = blur_wrapped(s * seen[..., None], radius) / np.maximum(w, 1e-3)[..., None]
        take = np.clip(w * 4, 0, 1) * (1 - weight)
        fill += c * take[..., None]
        weight += take
    fill += mean * (1 - weight)[..., None]
    soft = resize(np.clip(blur_wrapped(seen, 3) * 2 - 1, 0, 1), full)[..., None]
    return a * soft + resize(fill, full) * (1 - soft)


def neutral(a: np.ndarray, tint: tuple[float, float, float]) -> np.ndarray:
    """Drop false colour, keep brightness."""
    lum = np.median(a, axis=2)
    return np.clip(lum[..., None] * np.array(tint, np.float32), 0, 1)


def saturate(a: np.ndarray, k: float) -> np.ndarray:
    lum = (a @ np.array([0.30, 0.59, 0.11], np.float32))[..., None]
    return np.clip(lum + (a - lum) * k, 0, 1)


def save(name: str, a: np.ndarray, quality: int = 82) -> None:
    img = Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8), "RGB")
    img.save(OUT / f"{name}.webp", quality=quality, method=6)
    img.resize((512, 256), Image.Resampling.LANCZOS).save(
        OUT / f"{name}-lo.webp", quality=80, method=6)


def surface(name: str, img: Image.Image) -> None:
    a = rgb(img, 1024 if name in ("io", "miranda") else 2048)
    if name == "ceres":
        # Colour here is a filter composite with saturated poles. Ceres is grey.
        a = fill_unseen(neutral(a, (1.30, 1.25, 1.18)))
    elif name == "enceladus":
        # Enhanced colour, down to the near-white ice it is to the eye.
        a = 0.30 + 0.70 * saturate(a, 0.35)
    elif name == "miranda":
        a = fill_unseen(a) * np.array([1.12, 1.15, 1.18], np.float32)
    elif name == "triton":
        a = saturate(fill_unseen(a), 0.55) * np.array([1.10, 1.02, 1.0], np.float32)
    elif name == "pluto":
        a = saturate(fill_unseen(a), 0.80)
    elif name == "europa":
        a = np.clip((a - 0.62) * 1.55 + 0.72, 0, 1)  # published very flat
    save(name, a)


def terra_aux(cache: Path) -> None:
    """Terra's second map: R city lights, G cloud, B open water."""
    day, night, cloud = (rgb(fetch(u, cache), 2048) for u in (SOURCES["terra"], NIGHT, CLOUDS))
    # The night map paints moonlit land dark blue; lights are what is warm in it.
    lights = np.clip((night[..., 0] - 0.55 * night[..., 2] - 0.05) * 1.9, 0, 1)
    water = np.clip((day[..., 2] - day[..., 0] - 0.05) * 12, 0, 1) * (day.max(2) < 0.62)
    save("terra-aux", np.dstack([lights, cloud.mean(2), water]))


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--cache", type=Path, default=Path.home() / ".cache" / "orrery-maps")
    cache: Path = ap.parse_args().cache
    cache.mkdir(parents=True, exist_ok=True)
    OUT.mkdir(parents=True, exist_ok=True)

    # Downloads one at a time, then the pixel work in parallel (it releases the GIL).
    images = {name: fetch(url, cache) for name, url in SOURCES.items()}
    for url in (NIGHT, CLOUDS):
        fetch(url, cache)
    with ThreadPoolExecutor(6) as pool:
        jobs = [pool.submit(surface, n, im) for n, im in images.items()]
        jobs.append(pool.submit(terra_aux, cache))
        for job in jobs:
            job.result()

    # The strip is graded for a white-lit scene; lifted here so it holds its own
    # against the planet, with the gaps left where they are.
    strip = fetch(RING, cache).convert("RGBA").resize((1024, 1), Image.Resampling.BOX)
    r = np.asarray(strip, np.float32) / 255
    r = np.dstack([np.clip(r[..., :3] * 1.45, 0, 1), np.clip(r[..., 3:] ** 0.75 * 1.15, 0, 1)])
    ring = Image.fromarray((r * 255 + 0.5).astype(np.uint8), "RGBA")
    ring.resize((1024, 4)).save(OUT / "saturn-ring.png", optimize=True)

    total = sum(p.stat().st_size for p in OUT.glob("*.*"))
    small = sum(p.stat().st_size for p in OUT.glob("*-lo.webp"))
    print(f"{total / 1e6:.1f} MB in {OUT}, {small / 1e3:.0f} kB of it the wide-chart set")


if __name__ == "__main__":
    main()
