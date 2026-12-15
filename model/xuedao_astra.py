"""VST-150. Local coordinates in metres along the street, away from it, up."""
import gzip
import math
import random
import tempfile
from collections import defaultdict
from math import cos, sin, tau
from pathlib import Path

import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[1]
SLOPE = 0.655
K = math.hypot(1, SLOPE)
rng = random.Random(150)
pick, uniform = rng.choice, rng.uniform
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(ROOT / "studio/xuedao.glb"))
batches = defaultdict(lambda: ([], [], []))
side = 1
end = False
walls = {"building", "boundary", "trunk", "post", "parked"}
ink, metal, ivory, trim = "333337", "71777a", "e6dfcd", "aba59b"
red, blue, brass = "b02331", "205797", "d4aa56"
windows = ["36474f", "586a70", "768789", "43555c", "344049"]
cube = [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]


def world(p):
    u, v, h = p
    if end:
        u, v = -v, u
    else:
        v *= side
    return ((u + SLOPE * v) / K, (v - SLOPE * u) / K, h)


def mesh(group, color, points, faces, smooth=False):
    vs, fs, shading = batches[group, color]
    n = len(vs)
    vs.extend(map(world, points))
    for f in faces:
        fs.append(tuple(n + i for i in (f[::-1] if side < 0 and not end else f)))
        shading.append(smooth)


def box(g, c, x, y, z, w, d, h):
    mesh(
        g,
        c,
        [
            (x + i * w / 2, y + j * d / 2, z + k * h / 2)
            for k in (-1, 1)
            for i, j in [(-1, -1), (1, -1), (1, 1), (-1, 1)]
        ],
        cube,
    )


def panel(g, c, x, y, z, w, h):
    mesh(
        g,
        c,
        [(x + i * w / 2, y, z + j * h / 2) for i, j in [(-1, -1), (1, -1), (1, 1), (-1, 1)]],
        [(0, 1, 2, 3)],
    )


def flat(g, c, x, y, z, w, d):
    p = [(x + i * w / 2, y + j * d / 2, z) for i, j in [(-1, -1), (1, -1), (1, 1), (-1, 1)]]
    if g in ("road", "path"):
        # walk.ts iterates POSITION triples directly, without reading indices.
        mesh(g, c, [p[0], p[1], p[2], p[0], p[2], p[3]], [(0, 1, 2), (3, 4, 5)])
    else:
        mesh(g, c, p, [(0, 1, 2, 3)])


def rod(g, c, a, b, r, top=None, n=7):
    axis = (Vector(b) - Vector(a)).normalized()
    u = axis.orthogonal().normalized()
    v = axis.cross(u)
    ring = [u * cos(tau * i / n) + v * sin(tau * i / n) for i in range(n)]
    pts = [Vector(p) + vec * radius for p, radius in ((a, r), (b, top or r)) for vec in ring]
    faces = [(i, (i + 1) % n, (i + 1) % n + n, i + n) for i in range(n)]
    mesh(g, c, pts, faces, True)
    if g not in ("twig", "wire", "spokes", "roots", "bracket"):
        mesh(g, c, pts, [tuple(reversed(range(n))), tuple(range(n, 2 * n))])


def base():
    # Keep the measured outer district. Replace whole foreground components,
    # never leave the old 5 m shells poking through new facades.
    def local(p):
        x, y, z = p
        return ((x - SLOPE * y) / K, (y + SLOPE * x) / K, z)

    def tris(name):
        obj = bpy.data.objects[name]
        pts = [local(obj.matrix_world @ v.co) for v in obj.data.vertices]
        return [[pts[i] for i in f.vertices] for f in obj.data.polygons]

    for t in tris("ground"):
        mesh("ground", "a49f92", t, [(0, 1, 2)])
    for name in ("road", "path"):
        for i, t in enumerate(tris(name)):
            if min(abs(v) for _, v, _ in t) > 80 and min(h for u, v, h in t) > 0.05:
                mesh(
                    "lanes",
                    "666668" if name == "road" else trim,
                    [(u, v, h + 0.00014 * i) for u, v, h in t],
                    [(0, 1, 2)],
                )
    parts = []
    for tri in tris("roof"):
        if len({p[2] for p in tri}) != 1 or tri[0][2] % 1 < 0.1:
            continue
        points, faces = set(tri), [tri]
        for other in parts[:]:
            if other[0] & points:
                parts.remove(other)
                points.update(other[0])
                faces.extend(other[1])
        parts.append((points, faces))
    for pts, faces in parts:
        if min(abs(y) for x, y, z in pts) < 29 and min(x for x, y, z in pts) < 165:
            continue
        h = faces[0][0][2]
        if h < 6:
            h = pick([10, 13, 16, 19, 22]) + 0.16
        edges = set()
        for tri in faces:
            mesh("roof", "898783", [(x, y, h) for x, y, _ in tri], [(0, 1, 2)])
            for a, b in zip(tri, tri[1:] + tri[:1]):
                if (b, a) in edges:
                    edges.remove((b, a))
                else:
                    edges.add((a, b))
        color = pick([ivory, trim, "c5b7a8", "bdbcb7"])
        for a, b in sorted(edges):
            x, y, _ = a
            dx, dy = b[0] - x, b[1] - y
            length = math.hypot(dx, dy)

            def strip(z1, z2, offset, c):
                mesh(
                    "district",
                    c,
                    [
                        (x + dx * t + offset * dy / length, y + dy * t - offset * dx / length, z)
                        for t, z in ((0, z1), (1, z1), (1, z2), (0, z2))
                    ],
                    [(0, 1, 2, 3)],
                )

            strip(0, h, 0, color)
            if length > 4:
                for i in range(2, int(h) - 1, 3):
                    strip(i - 1, i + 0.34, 0.014, windows[2])
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete()


def street():
    for i in range(-16, 16):
        flat("road", "54555a", 10 * i + 5, 0, 0.045, 10, 6.8)
    flat("road", "54555a", -160.5, 0, 0.045, 1, 6.8)
    flat("road", "54555a", 164, 0, 0.045, 8, 6.8)
    for x in [-157, 157, 37]:
        for s in (1, -1):
            if s == 1 and x == 37:
                continue
            depth = 27 if x * s > 0 else 63
            flat("junction", "54555a", x, s * (3.4 + depth / 2), 0.045, 8, depth)
    for x in range(-145, 149, 6):
        if min(abs(x - t) for t in (-149, 60, 137)) > 3.5:
            flat("paint", "d5ad58", x, 0, 0.051, 3, 0.088)
    for x in (-149, 60, 137):
        for i in range(-6, 7):
            flat("crosswalks", "ddd9c9", x, i * 0.52, 0.054, 3.9, 0.31)
        flat("paint", "ddd9c9", x + 2.9, -1.65, 0.052, 0.26, 3)
        flat("paint", "ddd9c9", x - 2.9, 1.65, 0.052, 0.26, 3)
    for x in (-157, 157):
        for i in range(-6, 7):
            for y in [-5.6, 5.6]:
                flat("crosswalks", "ddd9c9", x + i * 0.58, y, 0.054, 0.34, 3.2)
    for i in range(-140, 151, 24):
        rod("utility", ink, (i, 1.75, 0.046), (i, 1.75, 0.057), 0.34, n=16)
        rod("utility", metal, (i, 1.75, 0.057), (i, 1.75, 0.061), 0.3, n=16)
        for j in range(-2, 3):
            flat("utility", ink, i + j * 0.085, 1.75, 0.063, 0.024, 0.36)


def sidewalk():
    runs = [(-153, 153)] if side > 0 else [(-153, 33), (41, 153)]
    for left, right in runs:
        for a in range(left, right, 8):
            w = min(8, right - a)
            flat("path", "b1a99f", a + w / 2, 6.25, 0.17, w, 5.7)
            flat("paving", "918c85", a + 0.012, 6.25, 0.174, 0.024, 5.7)
        for a in range(left, right, 2):
            box("curbs", "c2beb6", a + 1, 3.49, 0.113, 1.986, 0.18, 0.146)
        for i in range(4):
            flat("paving", "d1b887", (left + right) / 2, 5.66 + i * 0.069, 0.178, right - left, 0.04)
        for y in [4.87, 6.42]:
            flat("paving", "827d75", (left + right) / 2, y, 0.175, right - left, 0.033)
    for x in (-136, -100, -67, 10, 83, 115):
        flat("paint", "c6c3b7", x, 3.11, 0.053, 11, 0.068)
        for dx in [-5.5, 0, 5.5]:
            flat("paint", "c6c3b7", x + dx, 2.2, 0.053, 0.064, 1.88)
    for x in [-143, -129, 66, 123]:
        for j in range(4):
            a = x + j * 1.6
            rod("post", metal, (a, 3.81, 0.17), (a, 3.81, 1.04), 0.057)
            box("post", ink, a, 3.81, 0.25, 0.23, 0.25, 0.16)
            if j < 3:
                for z in [0.49, 0.93]:
                    rod("rail", metal, (a, 3.81, z), (a + 1.6, 3.81, z), 0.039)


def awning(x, y, w, c):
    mesh(
        "shop_awning",
        c,
        [(x + i * w / 2, y + d, z) for d, z in [(-1.34, 2.94), (-0.14, 3.34)] for i in (-1, 1)],
        [(0, 1, 3, 2)],
    )
    box("shop_awning", c, x, y - 1.34, 2.87, w, 0.062, 0.16)
    for i in (-1, 1):
        rod("bracket", ink, (x + i * w * 0.45, y, 2.49), (x + i * w * 0.45, y - 1.31, 2.94), 0.026, n=5)


def shop(x, y, w, kind, i):
    colors = {
        "arches": [ink],
        "market": [red, "922636", ivory, "dcbf90"],
        "retail": [metal, metal, "685755", red, ivory],
        "mall": ["43605b", "665655"],
        "corner": ["574345", ink, red],
        "hotel": ["41434a"],
    }
    c = pick(colors[kind])
    box("steps", trim, x, y - 0.42, 0.255, w - 0.02, 0.84, 0.17)
    box("steps", "938d85", x, y - 0.23, 0.405, w - 0.02, 0.46, 0.13)
    box("jamb", metal, x - w / 2 + 0.11, y - 0.07, 1.9, 0.22, 0.26, 3.22)
    box("sign_board", c, x, y - 0.214, 3.73, w - 0.022, 0.42, 1.02)
    panel("inlay", brass if kind in ("market", "arches") else trim, x, y - 0.428, 3.29, w - 0.14, 0.039)
    box("lintel", ink, x, y - 0.25, 4.28, w, 0.56, 0.093)
    if kind == "retail" and i % 6 == 2:
        panel("shutter", metal, x, y - 0.03, 1.83, w - 0.35, 2.72)
        for j in range(18):
            panel("slat", trim, x, y - 0.05, 0.57 + j * 0.145, w - 0.38, 0.024)
        return
    panel("frame", ink, x, y - 0.02, 1.84, w - 0.22, 2.8)
    for j in range(4):
        a = x + (j - 1.5) * (w - 0.36) / 4
        panel(
            "glass",
            pick([windows[0], windows[4], "29353b", "58473f"]),
            a,
            y - 0.047,
            1.65,
            (w - 0.36) / 4 - 0.062,
            2.26,
        )
        if j in (1, 2):
            box(
                "pull",
                brass,
                a + (1.5 - j) * ((w - 0.36) / 4 - 0.19),
                y - 0.099,
                1.54,
                0.038,
                0.09,
                0.75,
            )
        elif i % 3 != 1:
            panel("display", pick(["daac71", "a3453b", "ceba93"]), a, y - 0.065, 1.37, 0.45, 0.71)
    panel("glass", windows[1], x, y - 0.052, 3.02, w - 0.35, 0.32)
    box("lights", "f4dba9", x, y - 0.16, 3.173, w * 0.77, 0.09, 0.064)
    for j in (-1, 1):
        panel("frame", metal, x + j * (w * 0.5 - 0.19), y - 0.07, 1.83, 0.057, 2.66)
    if kind in ("market", "retail") and i % 3 != 1:
        a = x - w * 0.32
        box("counter", "80544a", a, y - 0.66, 0.74, 1.16, 0.45, 0.86)
        for h in (0.71, 1.18):
            box("shelf", "dbc6a5", a, y - 0.68, h, 1.23, 0.52, 0.052)
            for j in range(5):
                box(
                    "goods",
                    detail.choice([red, ivory, brass, "668575"]),
                    a - 0.44 + j * 0.22,
                    y - 0.85,
                    h + 0.135,
                    0.18,
                    0.16,
                    0.218,
                )
    if kind == "arches":
        rod("roundel", brass, (x, y - 0.44, 3.76), (x, y - 0.5, 3.76), 0.345, n=20)
        rod("roundel", ink, (x, y - 0.5, 3.76), (x, y - 0.51, 3.76), 0.295, n=20)
    if kind in ("arches", "mall") or i % 4 == 0:
        awning(
            x, y, w - 0.07, {"arches": "494548", "mall": "39695c"}.get(kind, pick(["8e3546", "b28d61"]))
        )
    if kind in ("market", "arches"):
        for a in (x - w * 0.38, x + w * 0.38):
            rod("cord", ink, (a, y - 0.7, 4.63), (a, y, 4.76), 0.029)
            rod("lantern", red, (a, y - 0.7, 4.31), (a, y - 0.7, 4.65), 0.165, n=10)
            rod("tassel", brass, (a, y - 0.7, 4.19), (a, y - 0.7, 4.32), 0.034)


def ac(x, y, z):
    box("ac", "c6bfb1", x, y - 0.24, z, 0.84, 0.46, 0.58)
    panel("vent", metal, x, y - 0.48, z, 0.62, 0.44)
    for j in range(-2, 3):
        panel("grille", ivory, x, y - 0.493, z + 0.078 * j, 0.62, 0.023)


def window(x, y, z, w, bay, grille):
    c = pick(windows)
    if bay:
        box("bay", "845f57", x, y - 0.39, z - 0.68, w + 0.24, 0.82, 1.24)
        box("glass", c, x, y - 0.39, z + 0.65, w + 0.19, 0.78, 1.52)
        for h in (-0.1, 1.48):
            box("sill", trim, x, y - 0.4, z + h, w + 0.37, 0.91, 0.105)
        y -= 0.78
    else:
        panel("surround", ivory, x, y - 0.018, z + 0.65, w + 0.16, 1.91)
        panel("glass", c, x, y - 0.036, z + 0.65, w, 1.74)
        y -= 0.036
    for offset in (-0.23, 0.23):
        panel("mullion", ink, x + w * offset, y - 0.009, z + 0.65, 0.052, 1.67 if not bay else 1.48)
    panel("mullion", ink, x, y - 0.013, z + 1.085, w, 0.052)
    if grille:
        for j in range(-4, 5):
            panel("grille", trim, x + j * w / 10, y - 0.04, z + 0.57, 0.026, 1.45)
        for h in [0.04, 0.96]:
            panel("grille", trim, x, y - 0.05, z + h, w, 0.041)


def building(a, b, y, depth, floors, c, kind, store=None):
    w, x = b - a, (a + b) / 2
    step = 3.18 if kind in ("bay", "old") else 3.63
    height = 4.5 + step * (floors - 1)
    box("building", c, x, y + depth / 2, height / 2, w, depth, height)
    box("rim", trim, x, y + depth / 2, height + 0.085, w + 0.36, depth + 0.32, 0.17)
    for edge in (y + 0.1, y + depth - 0.1):
        box("parapet", c, x, edge, height + 0.44, w, 0.2, 0.64)
    for edge in (a + 0.1, b - 0.1):
        box("parapet", c, edge, y + depth / 2, height + 0.44, 0.2, depth - 0.4, 0.64)
    box("penthouse", c, x - 3, y + depth * 0.55, height + 1.52, 5.3, 4, 2.72)
    if kind in ("old", "bay"):
        rod("tank", metal, (x + 2, y + 4, height + 0.17), (x + 2, y + 4, height + 2.37), 1.06, n=12)
    box("belt", ivory, x, y - 0.21, 4.45, w + 0.14, 0.56, 0.21)
    if store:
        count = max(1, round(w / 4.65))
        for i in range(count):
            shop(a + (i + 0.5) * w / count, y, w / count, store, i)
    else:
        for i in range(round(w / 4)):
            u = a + 2 + i * 4
            panel("glass", windows[0], u, y - 0.017, 2.16, 2.65, 2.85)
            box("pier", ivory, u - 1.82, y - 0.53, 2.18, 0.48, 1.14, 4.36)
        box("portico", ivory, x, y - 1, 4.13, w, 2.02, 0.22)
    count = round(w / (4.45 if kind == "bay" else 3.65))
    spacing = w / count
    for j in range(floors - 1):
        z = 5.53 + step * j
        if kind in ("band", "mall", "tower"):
            panel(
                "glass",
                "59817e" if kind == "mall" else windows[1],
                x,
                y - 0.03,
                z + 0.61,
                w - 0.26,
                2.16,
            )
            box("sill", trim, x, y - 0.078, z - 0.51, w, 0.19, 0.1)
            for k in range(count * 2):
                panel("mullion", ink, a + 0.18 + k * spacing / 2, y - 0.041, z + 0.61, 0.062, 2.16)
        else:
            for i in range(count):
                u = a + (i + 0.5) * spacing
                bay = kind == "bay" and i % 3 != 0
                window(
                    u, y, z, spacing * (0.8 if bay else 0.59), bay, kind == "old" and (i + j) % 4 == 0
                )
                if kind in ("old", "bay", "office") and rng.random() < 0.47:
                    ac(u + spacing * 0.33, y, z - 0.76)
                if kind == "arches" and j == 0:
                    points = [(u, y - 0.07, z + 1.52)] + [
                        (u + 1.45 * cos(tau * k / 24), y - 0.07, z + 1.52 + 1.45 * sin(tau * k / 24))
                        for k in range(13)
                    ]
                    mesh("glass", windows[0], points, [(0, k, k + 1) for k in range(1, 13)])
                    panel("glass", windows[0], u, y - 0.067, z + 0.39, 2.9, 2.27)
                    panel("mullion", ink, u, y - 0.08, z + 1.06, 0.078, 3.54)
        for e, sign in [(a, -1), (b, 1)]:
            for i in range(int(depth / 3.6)):
                box(
                    "sideglass",
                    windows[1],
                    e + sign * 0.014,
                    y + 2 + i * 3.6,
                    z + 0.52,
                    0.04,
                    2.02,
                    1.76,
                )
        panel("glass", windows[2], x, y + depth + 0.025, z + 0.61, w - 1.2, 1.4)
    if kind == "bay":
        for j in range(floors - 1):
            h = 4.7 + j * step
            for i in range(0, count, 3):
                u = a + (i + 0.5) * spacing
                box("balcony", trim, u, y - 0.44, h, 3.44, 0.92, 0.158)
                box("balcony", "8c6859", u, y - 0.88, h + 0.3, 3.45, 0.13, 0.58)
                box("rail", metal, u, y - 0.89, h + 1.1, 3.42, 0.056, 0.05)
                for dx in range(-6, 7):
                    panel("rail", metal, u + dx * 0.273, y - 0.9, h + 0.82, 0.034, 0.53)
    if kind in ("old", "bay"):
        for u in (a + 0.38, b - 0.38):
            rod("pipe", metal, (u, y - 0.17, 4.5), (u, y - 0.17, height), 0.072)
        for j in range(floors - 1):
            box("belt", trim, x, y - 0.094, 4.72 + j * step, w, 0.21, 0.108)
    if kind == "band":
        for sign in [-1, 1]:
            for j in range(floors - 1):
                box(
                    "sideglass",
                    windows[1],
                    x + sign * (w / 2 + 0.044),
                    y + depth / 2,
                    6.14 + j * step,
                    0.039,
                    depth - 0.24,
                    2.16,
                )
    if kind in ("mall", "office", "tower"):
        for i in range(0, count, 2):
            box(
                "fin",
                "6296ad" if kind == "mall" else ivory,
                a + 0.2 + i * spacing,
                y - 0.19,
                height / 2 + 2.41,
                0.33,
                0.44,
                height - 4.06,
            )
    if kind == "office" and y > 14:
        box("glass", "708b91", x, y - 0.54, height * 0.48, 6.25, 1.1, height * 0.96)
        box("portico", trim, x, y - 2.2, 4.67, 8.3, 4.48, 0.38)
        for i in range(7):
            box("steps", trim, x, y - 1.15 - 0.35 * i, 0.09 * (7 - i), 7.8, 0.36, 0.18 * (7 - i))


def culture(a, b, y):
    x, w = (a + b) / 2, b - a
    box("boundary", "787574", x, y, 1.69, w, 0.45, 3.38)
    box("plinth", "514f4e", x, y - 0.2, 0.38, w, 0.18, 0.42)
    for c, h, d in [("87463e", 3.34, 0.68), ("ab655c", 3.45, 0.82), ("924742", 3.56, 0.48)]:
        box("cornice", c, x, y, h, w + 0.14, d, 0.12)
    for dy in [-0.45, 0.45]:
        mesh(
            "tiles",
            "9e544d",
            [(a, y + dy, 3.44), (b, y + dy, 3.44), (b, y, 3.65), (a, y, 3.65)],
            [(0, 1, 2, 3)],
        )
    for i in range(int(w / 0.24)):
        rod("tiles", "a85d54", (a + i * 0.24, y - 0.45, 3.44), (a + i * 0.24, y, 3.65), 0.067, n=5)
    for j in range(12):
        panel("courses", "918c86", x, y - 0.234, 0.64 + j * 0.222, w, 0.014)
        for k in range(int(w / 1.18)):
            panel(
                "courses",
                "918c86",
                a + 0.25 + k * 1.18 + j % 2 * 0.59,
                y - 0.236,
                0.75 + j * 0.222,
                0.013,
                0.215,
            )
    for i in range(int(w / 4.3)):
        u = a + 2.2 + 4.3 * i
        if i % 3 == 1:
            box("bulletin", "873e3c", u, y - 0.28, 1.86, 3.21, 0.16, 1.69)
            panel("notice", ivory, u, y - 0.37, 1.86, 3.04, 1.51)
            for k in range(3):
                panel(
                    "notice",
                    ["81ae9b", "deb470", "b6c6be"][k],
                    u + (k - 1) * 0.96,
                    y - 0.38,
                    1.86,
                    0.9,
                    1.25,
                )
        else:
            for j in range(2):
                box(
                    "relief",
                    "686464",
                    u + 0.74 * (j - 0.5),
                    y - 0.263,
                    1.25 + j * 1.08,
                    1.66,
                    0.102,
                    0.83,
                )
                panel("tablet", "48474a", u + 0.74 * (j - 0.5), y - 0.323, 1.25 + j * 1.08, 1.53, 0.7)


def fence(a, b):
    y = 7.78
    box("boundary", "b7a08f", (a + b) / 2, y, 0.47, b - a, 0.41, 0.94)
    for z in [1.1, 2.19, 2.37]:
        box("iron", ink, (a + b) / 2, y, z, b - a, 0.074, 0.05)
    for i in range(int((b - a) / 0.19)):
        rod("iron", ink, (a + 0.19 * i, y, 0.94), (a + 0.19 * i, y, 2.56), 0.021, n=4)
    for i in range(round((b - a) / 6) + 1):
        x = a + (b - a) * i / round((b - a) / 6)
        box("boundary", "baa999", x, y, 1.38, 0.62, 0.64, 2.76)
        box("cap", "796959", x, y, 2.8, 0.8, 0.82, 0.17)
        panel("tablet", "856e5e", x, y - 0.325, 1.66, 0.29, 1.21)


def blocks():
    global side, end
    side = -1
    building(-152, -111, 8.32, 14, 3, "ceb799", "old", "market")
    building(-110, -76, 8, 13, 2, "807878", "old", "market")
    building(-75, -44, 10.24, 13, 6, "c5ac92", "bay")
    building(-43, -18, 10.62, 16, 7, "dbc8b4", "bay")
    culture(-75, -18, 7.95)
    building(-17, 5, 8.25, 12, 5, "babec0", "office", "hotel")
    building(6, 31, 8.14, 15, 4, "c4b8a6", "old", "market")
    building(43, 68, 8.21, 15, 6, "c89884", "arches", "arches")
    building(72, 136, 20.3, 10, 7, "d9bfaf", "office")
    fence(72, 79)
    fence(88, 146)
    box("boundary", trim, 78, 9, 1.6, 3.1, 3.7, 3.2)
    box("gate", metal, 80.3, 9, 3.26, 8.5, 4.3, 0.22)
    box("post", "e7aa38", 83.65, 7.86, 1.02, 8.4, 0.13, 0.15)
    for i in range(8):
        panel("stripe", ink, 80 + i, 7.78, 1.02, 0.36, 0.136)
    flat("court", "908e86", 109, 14, 0.08, 74, 13)
    side = 1
    building(-152, -121, 8.2, 12, 5, "c5b398", "old", "retail")
    building(-120, -86, 8.57, 14, 6, "a29385", "bay", "retail")
    building(-84, -62, 10, 15, 4, "aca6a0", "old")
    building(-59, -9, 10.9, 16, 6, "c7afa2", "office")
    box("boundary", "a69f91", -33, 8.49, 0.65, 44, 0.53, 1.3)
    box("hedge", "597040", -33, 8.5, 1.37, 44, 0.5, 0.32)
    for h in (1.02, 0.31):
        box("belt", ivory, -33, 8.2, h, 44, 0.09, 0.054)
    building(-8, 24, 8.4, 16, 5, "aba5a1", "office", "hotel")
    building(25, 71, 9.6, 14, 6, "b6b1a7", "office")
    building(77, 111, 8, 14, 3, "d0b794", "band", "corner")
    building(116, 151, 8.72, 15, 7, "b9a99b", "band", "retail")
    end = True
    building(-18, 37, 165, 11, 3, ivory, "mall", "mall")
    building(18, 45, 179, 11, 15, "c1b6a9", "tower")
    end = False


detail = random.Random(52155)


def cluster(x, y, z, r, c):
    n = 8
    pts = [(x, y, z - 0.72 * r)]
    faces = []
    for k in range(3):
        for i in range(n):
            a = tau * (i + 0.49 * k) / n
            d = r * uniform(0.6, 1.27) * (1 if k == 1 else 0.74)
            pts.append((x + d * cos(a), y + d * sin(a), z + r * ((k - 1) * 0.49 + uniform(-0.29, 0.29))))
            p, q = 1 + k * n + i, 1 + k * n + (i + 1) % n
            if k == 0:
                faces.append((0, q, p))
            else:
                faces.extend([(p - n, q - n, p), (q - n, q, p)])
            if k == 2:
                faces.append((p, q, n * 3 + 1))
    pts.append((x, y, z + 0.84 * r))
    mesh("canopy", c, pts, faces, True)
    # Small, uneven leaf fans grow out of the existing silhouette vertices.
    for i in range(1, 25, 3):
        p = Vector(pts[i])
        normal = (p - Vector((x, y, z))).normalized()
        a = normal.orthogonal().normalized()
        b = a.cross(normal)
        fan = [p - normal * 0.13]
        for j in range(5):
            t = j * 1.47
            fan.append(
                p
                + normal * detail.uniform(0.1, 0.39)
                + (a * cos(t) + b * sin(t)) * detail.uniform(0.17, 0.46)
            )
        mesh("leaves", c, fan, [(0, 1, 2), (0, 2, 3), (0, 3, 4), (0, 4, 5)], True)


def stem(group, color, centers, radii, n=9, cap=False):
    # Shared cross sections close the wedges between successive bends.
    points = []
    faces = []
    for k, ((x, y, z), r) in enumerate(zip(centers, radii)):
        for i in range(n):
            a = tau * i / n
            d = r * (1 + 0.08 * sin(3 * a + z))
            points.append((x + d * cos(a), y + d * sin(a), z))
            if k:
                u = (k - 1) * n + i
                v = (k - 1) * n + (i + 1) % n
                faces.append((u, v, v + n, u + n))
    mesh(group, color, points, faces, True)
    if cap:
        mesh(group, color, points[-n:], [tuple(range(n))])


def tree(x, y, gold=False):
    bark = pick(["52443a", "665346", "4b413c"])
    r = uniform(0.195, 0.34)
    flat("pit", "514a40", x, y, 0.184, 1.37, 1.16)
    for i in [-1, 1]:
        box("edging", trim, x + i * 0.68, y, 0.2, 0.074, 1.25, 0.074)
        box("edging", trim, x, y + i * 0.58, 0.2, 1.29, 0.074, 0.074)
    root = (x, y, 0.17)
    knee = (x + uniform(-0.12, 0.12), y, uniform(1.1, 1.48))
    fork = (x + uniform(-0.43, 0.43), y + uniform(-0.19, 0.19), uniform(2.56, 3.5))
    flare = (x, y, 0.43)
    stem("trunk", "ddd9cd", [root, flare, knee], [r * 1.52, r * 1.13, r])
    bend = (knee[0] + uniform(-0.27, 0.27), y + uniform(-0.17, 0.17), knee[2] + 0.69)
    stem("trunk", bark, [knee, bend, fork], [r, r * 0.92, r * 0.82], cap=True)
    for i in range(5):
        a = i * tau / 5
        rod(
            "roots",
            "d5d1c4",
            (x + 0.43 * cos(a), y + 0.43 * sin(a), 0.196),
            (x + 0.16 * cos(a), y + 0.16 * sin(a), 0.64),
            0.103,
            0.059,
            n=5,
        )
    for j in range(4):
        a = j * tau / 4 + uniform(-0.6, 0.6)
        reach = uniform(2.04, 3.27)
        dx, dy = reach * cos(a), reach * sin(a) - 0.74
        elbow = (fork[0] + dx * 0.46, y + dy * 0.46, fork[2] + uniform(1.23, 2.43))
        tip = (x + dx, min(5.15, y + dy), uniform(6.81, 9.12))
        start = (fork[0], fork[1], fork[2] - 0.26)
        crook = (elbow[0] + uniform(-0.53, 0.53), elbow[1] + uniform(-0.26, 0.26), elbow[2] + 0.74)
        stem("branch", bark, [start, elbow, crook, tip], [r * 0.69, 0.124, 0.098, 0.039], n=7)
        colors = (
            ["b2a347", "d5b63e", "c3aa41"]
            if gold
            else ["385137", "49633d", "567044", "324d36", "62774a"]
        )
        cluster(*tip, uniform(1.36, 2.06), pick(colors))
        for sign in (-1, 1):
            p = (
                tip[0] + sign * 1.23 * sin(a),
                min(5.64, tip[1] - sign * 1.23 * cos(a)),
                tip[2] + uniform(-1.12, 1.3),
            )
            rod("twig", bark, elbow, p, 0.071, 0.024, n=5)
            cluster(*p, uniform(0.79, 1.36), pick(colors))
    cluster(x, y, 8.4, 2.67, pick(colors))


def lamp(x, signal=False):
    y = 3.88
    rod("post", metal, (x, y, 0.17), (x, y, 6.83), 0.119, 0.07)
    rod("post", ink, (x, y, 0.17), (x, y, 0.74), 0.18, 0.139)
    rod("streetlamp", metal, (x, y, 5.68), (x, y - 1.03, 6.6), 0.065)
    rod("streetlamp", metal, (x, y - 1.03, 6.6), (x, y - 2.86, 6.96), 0.063)
    box("streetlamp", metal, x, y - 2.9, 6.93, 0.48, 1.06, 0.149)
    box("streetlamp", ivory, x, y - 2.9, 6.84, 0.38, 0.87, 0.056)
    if signal:
        box("sign_board", blue, x, y, 2.86, 1.58, 0.14, 0.55)
        box("sign_board", blue, x, y + 0.82, 3.48, 0.14, 1.73, 0.56)
        box("bracket", metal, x, y + 0.82, 3.79, 0.19, 1.79, 0.07)
        for h in [-0.24, 0.24]:
            panel("border", ivory, x, y - 0.078, 2.86 + h, 1.54, 0.02)
        rod("streetlamp", metal, (x, y, 5.74), (x, y - 3.59, 5.74), 0.084)
        box("traffic", ink, x, y - 3.16, 5.21, 0.35, 0.46, 1.27)
        for j, c in enumerate(["367d5a", "9e6f31", "da3532"]):
            rod(
                "traffic",
                c,
                (x - 0.19, y - 3.16, 4.82 + j * 0.39),
                (x + 0.19, y - 3.16, 4.82 + j * 0.39),
                0.144,
                n=10,
            )
    else:
        box("cabinet", trim, x, y - 0.17, 3.43, 0.39, 0.24, 0.62)


def car(x, c):
    y = 2.47
    # Cross sections of bumper, bonnet, windscreen, cabin and rear hatch.
    profile = [
        (-2.22, 0.69, 0.69),
        (-2.01, 0.83, 0.91),
        (-1.24, 0.86, 0.98),
        (-0.49, 0.84, 1.47),
        (0.8, 0.84, 1.5),
        (1.78, 0.82, 1.02),
        (2.12, 0.74, 0.85),
    ]
    rings = []
    for dx, w, h in profile:
        rings.append(
            [
                (x + dx, y + sy, z)
                for sy, z in [
                    (-w * 0.93, 0.24),
                    (w * 0.93, 0.24),
                    (w, min(0.83, h - 0.09)),
                    (w * 0.83, h),
                    (-w * 0.83, h),
                    (-w, min(0.83, h - 0.09)),
                ]
            ]
        )
    for i, (a, b) in enumerate(zip(rings, rings[1:])):
        for j in range(6):
            glass = i in (2, 3, 4) and (j in (2, 4) or (j == 3 and i != 3))
            mesh(
                "glass" if glass else "parked",
                windows[4] if glass else c,
                [a[j], a[(j + 1) % 6], b[(j + 1) % 6], b[j]],
                [(0, 1, 2, 3)],
            )
    for k in [0, -1]:
        mesh("parked", c, rings[k], [tuple(range(6))[::-1] if k == 0 else tuple(range(6))])
    for s in [-1, 1]:
        box("lights", ivory, x - 2.226, y + s * 0.473, 0.583, 0.032, 0.319, 0.138)
        box("lights", red, x + 2.127, y + s * 0.51, 0.69, 0.023, 0.293, 0.16)
        rod("pillar", ink, (x + 0.17, y + s * 0.86, 0.8), (x + 0.14, y + s * 0.71, 1.51), 0.04)
        for dx in (-1.36, 1.31):
            rod(
                "rubber",
                "222327",
                (x + dx, y + s * 0.724, 0.38),
                (x + dx, y + s * 0.902, 0.38),
                0.337,
                n=12,
            )
            rod("hub", trim, (x + dx, y + s * 0.9, 0.38), (x + dx, y + s * 0.913, 0.38), 0.205, n=10)
        box("mirror", c, x - 0.84, y + s * 0.93, 1.01, 0.19, 0.21, 0.128)
        box("door", ink, x + 0.18, y + s * 0.855, 0.543, 0.016, 0.026, 0.54)
        for dx in (-0.1, 1.04):
            box("handle", metal, x + dx, y + s * 0.861, 0.725, 0.194, 0.024, 0.037)
    box("grill", ink, x - 2.235, y, 0.458, 0.04, 0.77, 0.25)
    for i in range(3):
        box("trim", metal, x - 2.26, y, 0.418 + 0.066 * i, 0.026, 0.72, 0.015)
    box("plate", "568374", x + 2.136, y, 0.494, 0.037, 0.47, 0.146)
    box("bumper", ink, x + 2.14, y, 0.307, 0.061, 1.28, 0.091)
    for dx in [-1.36, 1.31]:
        for sign in (-1, 1):
            for j in range(5):
                t = tau * j / 5
                rod(
                    "wheel",
                    ink,
                    (x + dx + 0.114 * cos(t), y + sign * 0.911, 0.38 + 0.114 * sin(t)),
                    (x + dx + 0.114 * cos(t), y + sign * 0.922, 0.38 + 0.114 * sin(t)),
                    0.052,
                    n=5,
                )


def cycle(x, c):
    y = 4.18
    for dx in (-0.54, 0.54):
        pts = []
        for i in range(14):
            a = tau * i / 14
            for r in (0.28, 0.331):
                pts.append((x + dx + r * cos(a), y, 0.513 + r * sin(a)))
        mesh("tyre", ink, pts, [(i, i + 1, (i + 3) % 28, (i + 2) % 28) for i in range(0, 28, 2)])
        for k in range(0, 7, 2):
            rod("spokes", metal, pts[2 * k], pts[2 * k + 14], 0.008, n=3)
    for a, b in [
        ((-0.54, 0.513), (-0.16, 1.05)),
        ((-0.54, 0.513), (0, 0.45)),
        ((0, 0.45), (-0.16, 1.05)),
        ((0, 0.45), (0.37, 0.833)),
        ((0.54, 0.513), (0.31, 1.31)),
    ]:
        rod("bike", c, (x + a[0], y, a[1]), (x + b[0], y, b[1]), 0.034, n=5)
    rod("handle", ink, (x + 0.31, y - 0.26, 1.31), (x + 0.31, y + 0.26, 1.31), 0.023)
    box("seat", ink, x - 0.16, y, 1.079, 0.26, 0.16, 0.061)
    for j in range(3):
        box("basket", c, x + 0.56, y, 0.947 + j * 0.086, 0.34, 0.35, 0.027)
    for sign in (-1, 1):
        box("basket", c, x + 0.56 + sign * 0.14, y, 1.024, 0.029, 0.34, 0.183)


def furniture():
    trees = []
    poles = (-147, -116, -84, -52, -20, 12, 44, 63, 91, 121, 141)
    supports = poles + (-104, -72, 75, 103)
    for i, x in enumerate(range(-145, 150, 10)):
        u = x + uniform(-1.4, 1.4) + (2 if side < 0 else 0)
        if abs(u - 60) < 3 or (side < 0 and (32 < u < 42 or 79 < u < 89)):
            continue
        if min(abs(u - p) for p in supports) < 1.45:
            u += 2.95
        trees.append(u)
        tree(u, 4.24, side < 0 and 66 < u < 102 and i % 2 == 0)
    for x in poles:
        lamp(x, x in (-147, 63, 141))
    for x in (-116, -84, 63, 91):

        def wire(t):
            return (x + t * 12, 3.88, 5.26 - 2.65 * t * (1 - t))

        for j in range(10):
            rod("wire", ink, wire(j / 10), wire((j + 1) / 10), 0.019, n=4)
        rod("post", metal, (x + 12, 3.88, 0.17), wire(1), 0.058)
    for i, x in enumerate([-136, -99, -69, -28, 8, 78, 109, 126]):
        if side < 0 and i % 3 == 0:
            continue
        car(
            x + (4.8 if side < 0 else 0),
            pick(["d9d8cf", "414654", "b7cec8", "7b2930", "33363a", "ebebe9"]),
        )
    for x in [-110, 18, 95]:
        y = 4.28
        if min(abs(x - t) for t in trees) > 1.55:
            box("post", "704f40", x, y, 0.69, 1.14, 0.57, 1.04)
            box("lid", "8a6b55", x, y, 1.24, 1.21, 0.61, 0.074)
            for dx, c in [(-0.28, blue), (0.28, "427d61")]:
                panel("opening", ink, x + dx, y - 0.292, 1.004, 0.43, 0.23)
                panel("label", c, x + dx, y - 0.296, 0.59, 0.23, 0.24)
            for j in range(11):
                panel("slats", "967963", x - 0.5 + j * 0.1, y - 0.29, 0.51, 0.023, 0.59)
    for x in [-137, -91, -73, -41, -12, -1, 26, 51, 72, 99, 131]:
        for i in range(2):
            a = x + 1.96 * i
            if min(abs(a - t) for t in trees + list(supports)) < 1.54:
                continue
            cycle(a, pick(["d7aa26", "22a38c", "368db9"]))


def build():
    global side
    base()
    street()
    blocks()
    for side in (-1, 1):
        sidewalk()
        furniture()
    mats = {}
    for (group, color), (vs, fs, shading) in batches.items():
        if color not in mats:
            m = bpy.data.materials.new("sRGB_" + color)
            m.diffuse_color = [((v / 255 + 0.055) / 1.055) ** 2.4 for v in bytes.fromhex(color)] + [1]
            m.roughness = 0.23 if color in windows + ["59817e", "708b91", "29353b", "58473f"] else 0.78
            m.metallic = 0.28 if color == metal else 0
            mats[color] = m
        name = group if group in ("road", "path", "roof") else group + "_" + color
        data = bpy.data.meshes.new(name)
        data.from_pydata(vs, [], fs)
        data.materials.append(mats[color])
        data.polygons.foreach_set("use_smooth", shading)
        data.update()
        obj = bpy.data.objects.new(name, data)
        bpy.context.collection.objects.link(obj)
        if group in walls:
            obj["wall"] = True
    with tempfile.TemporaryDirectory() as tmp:
        glb = Path(tmp) / "xuedao-astra.glb"
        result = bpy.ops.export_scene.gltf(
            filepath=str(glb),
            export_format="GLB",
            export_yup=True,
            export_extras=True,
            export_texcoords=False,
            export_animations=False,
            export_cameras=False,
            export_lights=False,
            export_tangents=False,
        )
        assert "FINISHED" in result
        data = glb.read_bytes()
    packed = gzip.compress(data, compresslevel=9, mtime=0)
    (ROOT / "public/xuedao-astra.glb.gz").write_bytes(packed)
    print("GLB", len(data), "gzip", len(packed))


if __name__ == "__main__":
    build()
    import sys, os

    sys.stdout.flush()
    os._exit(0)
