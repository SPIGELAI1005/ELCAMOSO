#!/usr/bin/env python3
"""Generate versioned WebP/AVIF copies of public/hero PNGs. Does not replace PNGs."""
from __future__ import annotations

import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "public" / "hero"
# Versioned directory so filenames can be cached immutable without replacing PNGs.
DST = ROOT / "public" / "hero" / "opt" / "v1"
VERSION_NOTE = "v1"
WEBP_QUALITY = 80
AVIF_QUALITY = 50
EXPECTED_SIZE = (1672, 941)


def convert(src: Path) -> str:
    rel = src.relative_to(SRC)
    dest_dir = DST / rel.parent
    dest_dir.mkdir(parents=True, exist_ok=True)
    stem = rel.stem
    im = Image.open(src)
    if im.mode != "RGB":
        im = im.convert("RGB")
    if im.size != EXPECTED_SIZE:
        raise SystemExit(f"{src} is {im.size}, expected {EXPECTED_SIZE} (no rescaling/cropping).")
    webp = dest_dir / f"{stem}.webp"
    avif = dest_dir / f"{stem}.avif"
    im.save(webp, format="WEBP", quality=WEBP_QUALITY, method=6)
    im.save(avif, format="AVIF", quality=AVIF_QUALITY)
    return f"{rel}: webp={webp.stat().st_size} avif={avif.stat().st_size}"


def main() -> None:
    files = sorted(SRC.rglob("*.png"))
    files = [p for p in files if "opt/" not in p.as_posix()]
    if not files:
        raise SystemExit("no hero PNGs found")
    DST.mkdir(parents=True, exist_ok=True)
    with ProcessPoolExecutor() as pool:
        for line in pool.map(convert, files):
            print(line)
    print(f"wrote {len(files)} webp+avif pairs under {DST} ({VERSION_NOTE})")


if __name__ == "__main__":
    sys.exit(main())
