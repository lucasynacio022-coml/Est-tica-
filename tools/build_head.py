"""Generate the female head used in the hero (from MakeHuman CC0 base mesh + targets).

Usage: python3 tools/build_head.py <makehuman/data dir> <out.obj> [<morphs.json>]
Writes an OBJ with the morphed mesh, keeping only the groups needed for a bust.
"""
import json
import sys
from pathlib import Path

import numpy as np

DATA = Path(sys.argv[1])
OUT = Path(sys.argv[2])

# Macro proportions: young adult woman, mixed (Brazilian) ancestry.
RACE = {"caucasian": 0.55, "african": 0.25, "asian": 0.20}
# MakeHuman age 0.5 = 25y, 1.0 = 90y; ~35y -> 15% "old", 85% "young".
OLD = 0.08
MACRO = [("universal-female-young-averagemuscle-averageweight", 1 - OLD),
         ("universal-female-old-averagemuscle-averageweight", OLD)] + [
    (f"{r}-female-young", w * (1 - OLD)) for r, w in RACE.items()] + [
    (f"{r}-female-old", w * OLD) for r, w in RACE.items()]

# Facial detail targets (name relative to targets/, weight 0..1).
DETAIL = {
    "head/head-oval": 0.55,
    "head/head-fat-incr": 0.1,
    "cheek/l-cheek-bones-incr": 0.45,
    "cheek/r-cheek-bones-incr": 0.45,
    "cheek/l-cheek-volume-incr": 0.2,
    "cheek/r-cheek-volume-incr": 0.2,
    "cheek/l-cheek-inner-incr": 0.3,
    "cheek/r-cheek-inner-incr": 0.3,
    "chin/chin-width-decr": 0.35,
    "chin/chin-prominent-incr": 0.2,
    "eyes/l-eye-scale-incr": 0.25,
    "eyes/r-eye-scale-incr": 0.25,
    "eyes/l-eye-corner1-up": 0.15,
    "eyes/r-eye-corner1-up": 0.15,
    "eyebrows/eyebrows-angle-up": 0.25,
    "nose/nose-scale-horiz-decr": 0.3,
    "nose/nose-point-width-decr": 0.4,
    "nose/nose-width1-decr": 0.25,
    "mouth/mouth-lowerlip-volume-incr": 0.35,
    "mouth/mouth-upperlip-volume-incr": 0.6,
    "mouth/mouth-upperlip-height-incr": 0.4,
    "mouth/mouth-cupidsbow-incr": 0.4,
    "mouth/mouth-angles-up": 0.5,
    "nose/nose-point-up": 0.2,
    "nose/nose-volume-decr": 0.2,
    "eyes/l-eye-height2-incr": 0.2,
    "eyes/r-eye-height2-incr": 0.2,
    "neck/neck-scale-horiz-decr": 0.3,
}
if len(sys.argv) > 3:
    DETAIL.update(json.loads(Path(sys.argv[3]).read_text()))

KEEP = {"body", "helper-l-eye", "helper-r-eye", "helper-hair",
        "helper-upper-teeth", "helper-lower-teeth"}
KEEP_PREFIX = ("helper-l-eyelashes", "helper-r-eyelashes")


def load_target(name):
    p = DATA / "targets" / f"{name}.target"
    if not p.exists():
        print("missing target", name, file=sys.stderr)
        return None
    rows = [l.split() for l in p.read_text().splitlines() if l and not l.startswith("#")]
    if not rows:
        return None
    idx = np.array([int(r[0]) for r in rows], dtype=int)
    d = np.array([[float(x) for x in r[1:4]] for r in rows])
    return idx, d


lines = (DATA / "3dobjs" / "base.obj").read_text().splitlines()
verts = np.array([[float(x) for x in l.split()[1:4]] for l in lines if l.startswith("v ")])

for name, w in MACRO:
    t = load_target(f"macrodetails/{name}")
    if t is not None:
        verts[t[0]] += w * t[1]
for name, w in DETAIL.items():
    t = load_target(name)
    if t is not None:
        verts[t[0]] += w * t[1]

out = []
group = None
for l in lines:
    if l.startswith("v "):
        continue
    if l.startswith("g "):
        group = l[2:].strip()
    keep = group in KEEP or (group or "").startswith(KEEP_PREFIX)
    if l.startswith(("f ", "usemtl", "s ")) and not keep:
        continue
    if l.startswith("g ") and not keep:
        continue
    out.append(l)

with OUT.open("w") as f:
    for v in verts:
        f.write(f"v {v[0]:.5f} {v[1]:.5f} {v[2]:.5f}\n")
    f.write("\n".join(l for l in out if not l.startswith(("mtllib",))) + "\n")
print("wrote", OUT, len(verts), "verts")
