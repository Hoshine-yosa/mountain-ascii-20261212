#!/usr/bin/env python3
"""Render screenshots from the game's own frame data (pose + render modules).

The browser poses (?shot=start|play|end&seed=7, see shots.json) show the
identical frames; this script rasterises the same coloured character grid
the page draws, for environments without a browser. Requires Pillow and a
monospace font (DejaVu Sans Mono by default).
"""
import json
import subprocess
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
SEED = 7
SHOTS = [("1-cover.png", "play"), ("2-start.png", "start"), ("3-end.png", "end")]
FONT_PATH = "/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf"
CELL_W, CELL_H, FONT_SIZE, PAD, HEADER = 15, 19, 16, 14, 34

node_code = """
import { pose } from "./game/src/pose.js";
import { frameLines } from "./game/src/render.js";
const out = {};
for (const name of ["start", "play", "end"]) out[name] = frameLines(pose(name, %d));
console.log(JSON.stringify(out));
""" % SEED

frames = json.loads(subprocess.run(
    ["node", "--input-type=module", "-e", node_code],
    cwd=ROOT, capture_output=True, text=True, check=True).stdout)

font = ImageFont.truetype(FONT_PATH, FONT_SIZE)
title_font = ImageFont.truetype(FONT_PATH, 17)
for filename, pose_name in SHOTS:
    lines = frames[pose_name]
    cols = max(len(row) for row in lines)
    img = Image.new("RGB", (cols * CELL_W + PAD * 2,
                            len(lines) * CELL_H + PAD * 2 + HEADER), "#101826")
    draw = ImageDraw.Draw(img)
    draw.text((PAD, 8), "WHEN THE MOUNTAIN CALLS — an ASCII roguelike",
              font=title_font, fill="#ffe9a8")
    draw.text((img.width - 150, 8), f"seed {SEED}", font=title_font, fill="#8fa3bf")
    for y, row in enumerate(lines):
        for x, cell in enumerate(row):
            if cell["ch"] != " ":
                draw.text((PAD + x * CELL_W, HEADER + PAD + y * CELL_H),
                          cell["ch"], font=font, fill=cell["fg"])
    out = ROOT / "screenshots" / filename
    out.parent.mkdir(exist_ok=True)
    img.save(out, optimize=True)
    print(filename, img.size, out.stat().st_size, "bytes")
