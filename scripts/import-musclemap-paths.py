#!/usr/bin/env python3
"""
Extracts SVG path data from melihcolpan/MuscleMap Swift source files (MIT License,
Copyright (c) 2026 Melih Colpan) into typed JSON datasets for React Native and
standalone Citron Cadre-styled SVG files under assets/anatomy/.

Usage:
  python3 scripts/import-musclemap-paths.py /path/to/MuscleMap
"""

import json
import pathlib
import re
import sys

VIEWS = [
    ("MaleFrontPaths.swift", "maleFront", "male-front.svg", {"x": 0, "y": 95, "width": 727, "height": 1280}),
    ("MaleBackPaths.swift", "maleBack", "male-back.svg", {"x": 718, "y": 95, "width": 727, "height": 1280}),
    ("FemaleFrontPaths.swift", "femaleFront", "female-front.svg", {"x": 0, "y": 0, "width": 650, "height": 1450}),
    ("FemaleBackPaths.swift", "femaleBack", "female-back.svg", {"x": 823, "y": 0, "width": 650, "height": 1450}),
]

ALWAYS_HIDDEN_SUBGROUPS = {
    "upper-chest", "lower-chest", "inner-quad", "outer-quad", "hip-flexors",
    "upper-abs", "lower-abs", "front-deltoid", "rear-deltoid",
    "upper-trapezius", "lower-trapezius", "serratus",
}
OVERLAY_REGIONS = {"rhomboids"}


def swift_case_to_slug(case_name: str) -> str:
    return re.sub(r"([A-Z])", r"-\1", case_name).lower()


def parse_swift_paths(text: str) -> list[dict]:
    items = []
    blocks = re.split(r"BodyPartPathData\s*\(", text)[1:]
    for block in blocks:
        depth = 1
        in_str = False
        esc = False
        end = 0
        for i, ch in enumerate(block):
            if in_str:
                if esc:
                    esc = False
                elif ch == "\\":
                    esc = True
                elif ch == '"':
                    in_str = False
            else:
                if ch == '"':
                    in_str = True
                elif ch == "(":
                    depth += 1
                elif ch == ")":
                    depth -= 1
                    if depth == 0:
                        end = i
                        break
        body = block[:end]
        m_slug = re.search(r"slug\s*:\s*\.(\w+)", body)
        if not m_slug:
            raise ValueError(f"Missing slug in block: {body[:80]!r}")
        slug = swift_case_to_slug(m_slug.group(1))
        entry: dict = {"slug": slug, "common": [], "left": [], "right": []}
        for key in ("common", "left", "right"):
            mk = re.search(rf"\b{key}\s*:\s*\[", body)
            if not mk:
                continue
            in_s = False
            strs: list[str] = []
            cur: list[str] = []
            idx = mk.end()
            while idx < len(body):
                ch = body[idx]
                if in_s:
                    if ch == "\\" and idx + 1 < len(body):
                        cur.append(body[idx + 1])
                        idx += 2
                        continue
                    if ch == '"':
                        in_s = False
                        strs.append("".join(cur))
                        cur = []
                    else:
                        cur.append(ch)
                else:
                    if ch == '"':
                        in_s = True
                    elif ch == "]":
                        break
                idx += 1
            entry[key] = strs
        items.append(entry)
    return items


# --- Lightweight SVG path bounding box extractor for tendon anchor calibration ---
NUM_RE = re.compile(r"[a-zA-Z]|[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?")


def path_bbox(d: str):
    tokens = NUM_RE.findall(d)
    i = 0
    cmd = ""
    cx = cy = sx = sy = 0.0
    xs: list[float] = []
    ys: list[float] = []

    def pt(x: float, y: float):
        xs.append(x)
        ys.append(y)

    def read_f() -> float:
        nonlocal i
        v = float(tokens[i])
        i += 1
        return v

    # Note: SVG arc flags can be compacted (e.g., 01.94 -> 0, 1, .94)
    def read_flag() -> int:
        nonlocal i
        t = tokens[i]
        if t in ("0", "1"):
            i += 1
            return int(t)
        if t[0] in ("0", "1") and len(t) > 1:
            tokens[i] = t[1:]
            return int(t[0])
        raise ValueError(f"Bad arc flag token: {t}")

    while i < len(tokens):
        if len(tokens[i]) == 1 and tokens[i].isalpha():
            cmd = tokens[i]
            i += 1
            if cmd in ("Z", "z"):
                cx, cy = sx, sy
                continue

        rel = cmd.islower()
        c = cmd.upper()

        if c == "M":
            x, y = read_f(), read_f()
            if rel:
                x += cx
                y += cy
            cx, cy = x, y
            sx, sy = x, y
            pt(cx, cy)
            cmd = "l" if rel else "L"
        elif c == "L":
            x, y = read_f(), read_f()
            if rel:
                x += cx
                y += cy
            cx, cy = x, y
            pt(cx, cy)
        elif c == "H":
            x = read_f()
            cx = cx + x if rel else x
            pt(cx, cy)
        elif c == "V":
            y = read_f()
            cy = cy + y if rel else y
            pt(cx, cy)
        elif c == "C":
            x1, y1, x2, y2, x, y = [read_f() for _ in range(6)]
            if rel:
                x1 += cx; y1 += cy; x2 += cx; y2 += cy; x += cx; y += cy
            pt(x1, y1); pt(x2, y2); pt(x, y)
            cx, cy = x, y
        elif c == "S":
            x2, y2, x, y = [read_f() for _ in range(4)]
            if rel:
                x2 += cx; y2 += cy; x += cx; y += cy
            pt(x2, y2); pt(x, y)
            cx, cy = x, y
        elif c == "Q":
            x1, y1, x, y = [read_f() for _ in range(4)]
            if rel:
                x1 += cx; y1 += cy; x += cx; y += cy
            pt(x1, y1); pt(x, y)
            cx, cy = x, y
        elif c == "T":
            x, y = read_f(), read_f()
            if rel:
                x += cx; y += cy
            pt(x, y)
            cx, cy = x, y
        elif c == "A":
            _rx = read_f(); _ry = read_f(); _rot = read_f()
            _laf = read_flag(); _sw = read_flag()
            x, y = read_f(), read_f()
            if rel:
                x += cx; y += cy
            pt(x, y)
            cx, cy = x, y
        else:
            i += 1

    if not xs:
        return None
    return (min(xs), min(ys), max(xs), max(ys))


def render_standalone_svg(parts: list[dict], vb: dict, title: str) -> str:
    vb_str = f"{vb['x']} {vb['y']} {vb['width']} {vb['height']}"
    lines = [
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{vb_str}" width="{vb["width"]}" height="{vb["height"]}">',
        f'  <title>{title} — MuscleMap (MIT, Copyright © 2026 Melih Colpan)</title>',
        f'  <rect x="{vb["x"]}" y="{vb["y"]}" width="{vb["width"]}" height="{vb["height"]}" fill="#0C0C0D"/>',
    ]
    for part in parts:
        slug = part["slug"]
        if slug in ALWAYS_HIDDEN_SUBGROUPS or slug in OVERLAY_REGIONS:
            continue
        if slug == "hair":
            fill = "#242429"
        elif slug == "head":
            fill = "#2C2C33"
        elif slug in ("hands", "feet", "knees", "ankles", "neck"):
            fill = "#34343C"
        else:
            fill = "#4A4A55"
        for side_key in ("common", "left", "right"):
            for d in part[side_key]:
                lines.append(
                    f'  <path data-muscle="{slug}" data-side="{side_key}" d="{d}" '
                    f'fill="{fill}" stroke="#121216" stroke-width="2" stroke-linejoin="round"/>'
                )
    lines.append("</svg>")
    return "\n".join(lines) + "\n"


def main():
    if len(sys.argv) < 2:
        print("Usage: import-musclemap-paths.py /path/to/MuscleMap", file=sys.stderr)
        sys.exit(1)

    mm_root = pathlib.Path(sys.argv[1]) / "Sources" / "MuscleMap" / "Data"
    app_root = pathlib.Path(__file__).resolve().parent.parent
    data_out = app_root / "src" / "components" / "bodygraph" / "musclemap" / "data"
    svg_out = app_root / "assets" / "anatomy"
    data_out.mkdir(parents=True, exist_ok=True)
    svg_out.mkdir(parents=True, exist_ok=True)

    bboxes: dict = {}

    for swift_file, key, svg_name, vb in VIEWS:
        parts = parse_swift_paths((mm_root / swift_file).read_text(encoding="utf-8"))
        out_json = {
            "license": "MIT — Copyright (c) 2026 Melih Colpan (github.com/melihcolpan/MuscleMap)",
            "viewBox": vb,
            "parts": parts,
        }
        (data_out / f"{key}.json").write_text(json.dumps(out_json, separators=(",", ":")), encoding="utf-8")
        (svg_out / svg_name).write_text(render_standalone_svg(parts, vb, key), encoding="utf-8")

        view_boxes = {}
        for part in parts:
            slug = part["slug"]
            sbox = {}
            for sk in ("common", "left", "right"):
                if not part[sk]:
                    continue
                bs = [path_bbox(d) for d in part[sk]]
                bs = [b for b in bs if b is not None]
                if bs:
                    sbox[sk] = [
                        round(min(b[0] for b in bs), 1),
                        round(min(b[1] for b in bs), 1),
                        round(max(b[2] for b in bs), 1),
                        round(max(b[3] for b in bs), 1),
                    ]
            view_boxes[slug] = sbox
        bboxes[key] = {"viewBox": vb, "slugs": view_boxes}
        print(f"Wrote {key}.json & {svg_name} ({len(parts)} parts, {sum(len(p['common'])+len(p['left'])+len(p['right']) for p in parts)} paths)")

    # Print key joint/anchor reference boxes for tendon calibration
    print("\n--- KEY JOINT BBOXES [minX, minY, maxX, maxY] ---")
    keys = ["deltoids", "biceps", "triceps", "forearm", "hands", "knees", "gluteal", "lower-back", "hamstring", "calves", "ankles", "feet", "upper-back"]
    for key in ["maleFront", "maleBack", "femaleFront", "femaleBack"]:
        vb = bboxes[key]["viewBox"]
        print(f"\n[{key}] viewBox={vb}")
        for slug in keys:
            if slug in bboxes[key]["slugs"]:
                print(f"  {slug:12s}: {bboxes[key]['slugs'][slug]}")


if __name__ == "__main__":
    main()
