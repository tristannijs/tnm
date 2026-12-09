#!/usr/bin/env python3
"""1000 px wide copies of the project covers (assets/covers/t/), shown in the work grid instead of the full 1600 px
pictures. Run after adding covers by hand:  python3 tools/thumbs.py   (/admin makes them itself)"""
import glob, os
from PIL import Image
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
for src in sorted(glob.glob(os.path.join(ROOT, "assets", "covers", "*.jpg"))):
    out = os.path.join(ROOT, "assets", "covers", "t", os.path.basename(src))
    if os.path.exists(out) and os.path.getmtime(out) >= os.path.getmtime(src): continue
    im = Image.open(src).convert("RGB")
    if im.width > 1000: im = im.resize((1000, round(im.height * 1000 / im.width)), Image.LANCZOS)
    im.save(out, quality=82, optimize=True, progressive=True)
    print(os.path.basename(src))
