#!/usr/bin/env python3
"""Regenerate the unicode-range Inter subsets bundled by ui/src/index.css.

The app serves one @font-face per script so a browser fetches only the subset
its rendered text needs (a page of Latin text no longer downloads the full
352 kB all-scripts face). The per-script ranges are the ranges Google Fonts
serves for Inter (fonts.googleapis.com/css2?family=Inter), extended so the
union covers the full upstream cmap minus Private Use Area glyphs: combining
diacritics ride with latin-ext and the remaining symbol ranges ride with
latin, keeping every character the upstream face covers on the same font data.

Provenance: input is the unmodified upstream rsms/inter v4.1 WOFF2 files in
ui/vendor/fonts (see public/fonts/NOTICE.md). Output subsets are written to
ui/public/fonts as InterVariable[-Italic]-<Script>.woff2.

Requires fontTools + brotli (e.g. `pip install --target <dir> fonttools brotli`
and PYTHONPATH=<dir>). Usage: PYTHONPATH=<dir> python3 ui/scripts/subset-inter-fonts.py
"""

import os
import re
import sys

from fontTools import subset
from fontTools.ttLib import TTFont

UI_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FONT_DIR = os.path.join(UI_ROOT, "public", "fonts")
UPSTREAM_DIR = os.path.join(UI_ROOT, "vendor", "fonts")
PUA = range(0xE000, 0xF900)

# Google Fonts' Inter css2 unicode-ranges, in declaration order.
BASE_RANGES = [
    ("Cyrillic-Ext", "U+0460-052F, U+1C80-1C8A, U+20B4, U+2DE0-2DFF, U+A640-A69F, U+FE2E-FE2F"),
    ("Cyrillic", "U+0301, U+0400-045F, U+0490-0491, U+04B0-04B1, U+2116"),
    ("Greek-Ext", "U+1F00-1FFF"),
    ("Greek", "U+0370-0377, U+037A-037F, U+0384-038A, U+038C, U+038E-03A1, U+03A3-03FF"),
    ("Vietnamese", "U+0102-0103, U+0110-0111, U+0128-0129, U+0168-0169, U+01A0-01A1, U+01AF-01B0, U+0300-0301, U+0303-0304, U+0308-0309, U+0323, U+0329, U+1EA0-1EF9, U+20AB"),
    ("Latin-Ext", "U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF"),
    ("Latin", "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+2074, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD"),
]
# Combining diacritics Google leaves in range holes ride with latin-ext.
LATIN_EXT_EXTRA = [0x02CD, 0x02D8, 0x02D9, 0x02DB] + list(range(0x0300, 0x0370)) + list(range(0x1DC0, 0x1E00))

STYLES = [("InterVariable", "normal"), ("InterVariable-Italic", "italic")]


def parse_range(spec):
    cps = set()
    for part in spec.split(","):
        part = part.strip().replace("U+", "")
        if "-" in part:
            lo, hi = part.split("-")
            cps |= set(range(int(lo, 16), int(hi, 16) + 1))
        else:
            cps.add(int(part, 16))
    return cps


def cmap_codepoints(path):
    font = TTFont(path)
    cps = set()
    for table in font["cmap"].tables:
        if table.isUnicode():
            cps |= set(table.cmap.keys())
    font.close()
    return cps


CSS_PATH = os.path.join(UI_ROOT, "src", "index.css")


def css_faces(css_text):
    """Map subset file name -> (style, unicode-range codepoints, position)."""
    faces = {}
    for position, block in enumerate(re.findall(r"@font-face \{(.*?)\}", css_text, re.S)):
        src = re.search(r'url\("/fonts/([^"]+)"\)', block)
        style = re.search(r"font-style: (\w+);", block)
        ur = re.search(r"unicode-range: ([^;]+);", block)
        if not src or not style or not ur:
            continue
        faces[src.group(1)] = (style.group(1), parse_range(ur.group(1)), position)
    return faces


def verify_css(ranges, style_names, source, style):
    """Fail when index.css unicode-ranges or face order drift from the subsets."""
    css_text = open(CSS_PATH, encoding="utf8").read()
    faces = css_faces(css_text)
    problems = []
    for name in style_names:
        face = faces.get(f"{source}-{name}.woff2")
        if face is None:
            problems.append(f"{source}-{name}.woff2 has no @font-face in index.css")
        elif face[0] != style:
            problems.append(f"{source}-{name}.woff2 face style is {face[0]}, expected {style}")
        elif face[1] != ranges[name]:
            problems.append(f"{source}-{name}.woff2 unicode-range drifted from the generated range")
    declared = [fname[len(source) + 1:-6] for _, fname in sorted(
        (pos, fname) for fname, (fstyle, _, pos) in faces.items()
        if fname.startswith(source + "-") and fstyle == style)]
    if declared != style_names:
        problems.append(f"{style} face order {declared} != {style_names}")
    if problems:
        sys.exit("index.css out of sync with the generated subsets:\n  " + "\n  ".join(problems))


def main():
    for source, style in STYLES:
        src = os.path.join(UPSTREAM_DIR, f"{source}.woff2")
        cmap = {cp for cp in cmap_codepoints(src) if cp not in PUA}
        base = {name: parse_range(spec) for name, spec in BASE_RANGES}
        assigned = set(LATIN_EXT_EXTRA)
        for cps in base.values():
            assigned |= cps
        # Whatever the upstream face covers beyond the Google ranges (symbol,
        # arrow, number-form and stray-script glyphs) rides with latin so no
        # character loses its bundled face.
        latin_extra = (cmap - assigned)
        ranges = dict(base)
        ranges["Latin-Ext"] = base["Latin-Ext"] | {cp for cp in LATIN_EXT_EXTRA if cp in cmap}
        ranges["Latin"] = base["Latin"] | latin_extra
        covered = set()
        style_names = [n for n, _ in BASE_RANGES]
        verify_css(ranges, style_names, source, style)
        for name in style_names:
            font = TTFont(src)
            options = subset.Options()
            options.layout_features = ["*"]
            options.name_IDs = [0, 1, 2, 3, 4, 5, 6, 13, 14]
            subsetter = subset.Subsetter(options)
            subsetter.populate(unicodes=ranges[name])
            subsetter.subset(font)
            present = set()
            for table in font["cmap"].tables:
                if table.isUnicode():
                    present |= set(table.cmap.keys())
            if not present:
                font.close()
                sys.exit(f"{source}: subset {name} is empty; upstream coverage changed")
            covered |= present
            out = os.path.join(FONT_DIR, f"{source}-{name}.woff2")
            font.flavor = "woff2"
            font.save(out)
            font.close()
            print(f"{os.path.basename(out)}: {len(present)} glyphs, {os.path.getsize(out)} bytes")
        missing = cmap - covered
        if missing:
            sys.exit(f"{source}: {len(missing)} cmap codepoints uncovered by the subsets")
        print(f"{source}: union covers all {len(cmap)} non-PUA cmap codepoints")


if __name__ == "__main__":
    main()