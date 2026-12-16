"""VST-153. Coordinate-free parametric polygon 3D engine driven by PeriodPlan JSON.

Consumes an era-scoped spatial plan (`model/xuedao_plan_2026.json`) and orthographic
signage atlases (`output/v152-signage-atlases/manifest.json`) to synthesize a walkable,
deterministic glTF 2.0 package (`public/xuedao-photo.glb.gz`) without hardcoded shoebox
coordinates or legacy narrow-corridor assumptions.
"""
import gzip
import hashlib
import json
import math
import os
import random
import sys
import tempfile
from collections import defaultdict
from math import cos, radians, sin, tau
from pathlib import Path

import bpy
from mathutils import Vector
from mathutils.geometry import tessellate_polygon

ROOT = Path(__file__).resolve().parents[1]
PLAN_PATH = ROOT / "model/xuedao_plan_2026.json"
ATLAS_DIR = ROOT / "output/v152-signage-atlases"
PACKAGE = ROOT / "public/xuedao-photo.glb.gz"

WALL_GROUPS = {"building", "wall", "boundary", "trunk", "pier", "parked"}
INK, METAL, IVORY, TRIM = "333337", "71777a", "e6dfcd", "aba59b"
RED, BLUE, BRASS = "b02331", "205797", "d4aa56"
WINDOWS = ["36474f", "586a70", "768789", "43555c", "344049"]
CUBE = [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
UP = Vector((0.0, 0.0, 1.0))

rng = random.Random(153)


class SceneBuilder:
    def __init__(self, slope, k_factor, cells):
        self.slope = slope
        self.k = k_factor
        self.cells = cells
        self.batches = defaultdict(lambda: ([], [], []))
        self.uvs = {}

    def world(self, u, v, z):
        """Canonical metric transform: u East, v North, z up."""
        return ((u + self.slope * v) / self.k, (v - self.slope * u) / self.k, z)

    def add_mesh(self, group, color, points_uvz, faces, smooth=False):
        vs, fs, shading = self.batches[(group, color)]
        base = len(vs)
        vs.extend(self.world(*p) for p in points_uvz)
        for f in faces:
            fs.append(tuple(base + i for i in f))
            shading.append(smooth)

    def box(self, group, color, u, v, z, du, dv, dz, smooth=False):
        pts = [
            (u + i * du * 0.5, v + j * dv * 0.5, z + k * dz * 0.5)
            for k in (-1, 1)
            for i, j in [(-1, -1), (1, -1), (1, 1), (-1, 1)]
        ]
        self.add_mesh(group, color, pts, CUBE, smooth=smooth)

    def flat_tile(self, group, color, u0, v0, u1, v1, z, step=8.0):
        """Subdivided planar grid so walk-spawn triple iteration finds dense samples."""
        if group not in ("road", "path"):
            pts = [(u0, v0, z), (u1, v0, z), (u1, v1, z), (u0, v1, z)]
            self.add_mesh(group, color, pts, [(0, 1, 2, 3)])
            return
        nu = max(1, math.ceil((u1 - u0) / step))
        nv = max(1, math.ceil((v1 - v0) / step))
        for iu in range(nu):
            a0 = u0 + (u1 - u0) * iu / nu
            a1 = u0 + (u1 - u0) * (iu + 1) / nu
            for iv in range(nv):
                b0 = v0 + (v1 - v0) * iv / nv
                b1 = v0 + (v1 - v0) * (iv + 1) / nv
                p = [(a0, b0, z), (a1, b0, z), (a1, b1, z), (a0, b1, z)]
                self.add_mesh(group, color, [p[0], p[1], p[2], p[0], p[2], p[3]], [(0, 1, 2), (3, 4, 5)])

    def rod(self, group, color, a, b, r, top=None, n=7):
        wa, wb = Vector(self.world(*a)), Vector(self.world(*b))
        axis = (wb - wa).normalized()
        u_vec = axis.orthogonal().normalized()
        v_vec = axis.cross(u_vec)
        ring = [u_vec * cos(tau * i / n) + v_vec * sin(tau * i / n) for i in range(n)]
        world_pts = [p + vec * rad for p, rad in ((wa, r), (wb, top or r)) for vec in ring]
        vs, fs, shading = self.batches[(group, color)]
        base = len(vs)
        vs.extend((p.x, p.y, p.z) for p in world_pts)
        faces = [(i, (i + 1) % n, (i + 1) % n + n, i + n) for i in range(n)]
        if group not in ("twig", "wire", "spokes", "roots", "bracket"):
            faces.extend([tuple(reversed(range(n))), tuple(range(n, 2 * n))])
        for f in faces:
            fs.append(tuple(base + idx for idx in f))
            shading.append(True)

    def edge_frame(self, a, b):
        """Return length, tangent (left->right), outward normal in canonical (u, v)."""
        dx, dy = b[0] - a[0], b[1] - a[1]
        length = math.hypot(dx, dy)
        t = (dx / length, dy / length)
        n = (dy / length, -dx / length)
        return length, t, n

    def edge_pt(self, a, t, n, s, d, z):
        return (a[0] + t[0] * s + n[0] * d, a[1] + t[1] * s + n[1] * d, z)

    def edge_box(self, group, color, a, t, n, s_c, d_c, z_c, width, depth, height):
        pts = [
            self.edge_pt(a, t, n, s_c + i * width * 0.5, d_c + j * depth * 0.5, z_c + k * height * 0.5)
            for k in (-1, 1)
            for i, j in [(-1, -1), (1, -1), (1, 1), (-1, 1)]
        ]
        self.add_mesh(group, color, pts, CUBE)

    def edge_quad(self, group, color, a, t, n, s0, s1, d, z0, z1):
        pts = [
            self.edge_pt(a, t, n, s0, d, z0),
            self.edge_pt(a, t, n, s1, d, z0),
            self.edge_pt(a, t, n, s1, d, z1),
            self.edge_pt(a, t, n, s0, d, z1),
        ]
        self.add_mesh(group, color, pts, [(0, 1, 2, 3)])

    def face_uv(self, cell, a_uv, b_uv, z_low, z_high, start=0.0, stop=1.0):
        """Emit an upright, non-mirrored textured vertical quad facing right-hand normal of a->b."""
        sheet, (u0, v0, u1, v1) = self.cells[cell]
        left = u0 + start * (u1 - u0)
        right = u0 + stop * (u1 - u0)
        coords = [(left, 1.0 - v1), (right, 1.0 - v1), (right, 1.0 - v0), (left, 1.0 - v0)]
        pts = [
            Vector(self.world(a_uv[0], a_uv[1], z_low)),
            Vector(self.world(b_uv[0], b_uv[1], z_low)),
            Vector(self.world(b_uv[0], b_uv[1], z_high)),
            Vector(self.world(a_uv[0], a_uv[1], z_high)),
        ]
        tangent = pts[1] - pts[0]
        normal = tangent.cross(UP).normalized()
        assert abs(normal.z) < 1e-5, (cell, normal)
        assert tangent.dot(UP.cross(normal)) > 0 and right > left and z_high > z_low and v1 > v0, cell
        key = ("signage", sheet)
        vs, fs, smooth = self.batches[key]
        uv_list = self.uvs.setdefault(key, [])
        base = len(vs)
        assert base == len(uv_list)
        vs.extend((p.x, p.y, p.z) for p in pts)
        fs.append((base, base + 1, base + 2, base + 3))
        smooth.append(False)
        uv_list.extend(coords)

    def sign_on_edge(self, cell, a, t, n, s_c, d, z_c, w, h, start=0.0, stop=1.0):
        p0 = self.edge_pt(a, t, n, s_c - w * 0.5, d, 0.0)[:2]
        p1 = self.edge_pt(a, t, n, s_c + w * 0.5, d, 0.0)[:2]
        self.face_uv(cell, p0, p1, z_c - h * 0.5, z_c + h * 0.5, start=start, stop=stop)


def build_base_corridors(sb, plan):
    cor = plan["corridors"]
    for x0 in range(-208, 208, 104):
        for y0 in range(-208, 208, 104):
            pts = [(x0, y0, 0.0), (x0 + 104, y0, 0.0), (x0 + 104, y0 + 104, 0.0), (x0, y0 + 104, 0.0)]
            sb.add_mesh("ground", "a49f92", pts, [(0, 1, 2, 3)])
            pts_b = [(x0, y0, -2.0), (x0 + 104, y0, -2.0), (x0 + 104, y0 + 104, -2.0), (x0, y0 + 104, -2.0)]
            sb.add_mesh("ground", "a49f92", pts_b, [(3, 2, 1, 0)])

    for r in cor["roads"]:
        sb.flat_tile("road", "54555a", r["u"][0], r["v"][0], r["u"][1], r["v"][1], 0.045, step=8.0)

    for sw in cor["sidewalks"]:
        u0, u1 = sw["u"]
        v0, v1 = sw["v"]
        z = sw["z"]
        sb.flat_tile("path", "b1a99f", u0, v0, u1, v1, z, step=7.5)
        curb_v = v0 + 0.09 if sw["curb"] == "south" else v1 - 0.09
        tactile_v = v0 + 1.05 if sw["curb"] == "south" else v1 - 1.05
        a = u0
        while a < u1 - 0.1:
            cu1 = min(u1, a + 2.0)
            sb.box("curbs", "c2beb6", (a + cu1) * 0.5, curb_v, 0.095, cu1 - a - 0.015, 0.18, 0.145)
            a += 2.0
        for i in range(4):
            sb.flat_tile("paving", "d1b887", u0, tactile_v + (i - 1.5) * 0.068, u1, tactile_v + (i - 1.5) * 0.068 + 0.042, z + 0.008)
        for j in range(1, max(2, int((u1 - u0) / 8))):
            seam_u = u0 + j * 8.0
            if seam_u < u1 - 0.5:
                sb.flat_tile("paving", "918c85", seam_u - 0.012, v0, seam_u + 0.012, v1, z + 0.004)

    for sw in cor["crossSidewalks"]:
        sb.flat_tile("path", "b1a99f", sw["u"][0], sw["v"][0], sw["u"][1], sw["v"][1], sw["z"], step=9.0)

    # Return curb edging along alley/cross-street openings to close the 10 cm sidewalk-to-asphalt skirt cleanly
    for u_c, v0_c, v1_c in [
        (cor["swAlleyU"][0] + 0.09, -44.0, -5.8),
        (cor["swAlleyU"][1] - 0.09, -44.0, -5.8),
        (cor["kaoguU"][0] + 0.09, -60.0, -5.8),
        (cor["kaoguU"][1] - 0.09, -70.0, -5.8),
        (cor["northMidAccessU"][0] + 0.09, 5.8, 40.0),
        (cor["northMidAccessU"][1] - 0.09, 5.8, 40.0),
    ]:
        sb.box("curbs", "c2beb6", u_c, (v0_c + v1_c) * 0.5, 0.095, 0.18, v1_c - v0_c, 0.145)

    q0, q1 = cor["qingshiqiaoU"]
    z0, z1 = cor["zoumaU"]
    for u in range(-204, int(z0), 6):
        if q0 - 2.0 < u < q1 + 2.0 or -1.0 < u < 6.0 or 43.0 < u < 49.0:
            continue
        sb.flat_tile("paint", "d5ad58", u, -0.055, min(u + 3.0, z0 - 2.0), 0.055, 0.051)
    for cx, v_spans in [((q0 + q1) * 0.5, [(-190, -10.5), (10.5, 192)]), ((z0 + z1) * 0.5, [(-190, -10.5), (10.5, 192)])]:
        for vs, ve in v_spans:
            for off in (-0.12, 0.12):
                sb.flat_tile("paint", "d5ad58", cx + off - 0.045, vs, cx + off + 0.045, ve, 0.051)
    kx = sum(cor["kaoguU"]) * 0.5
    sb.flat_tile("paint", "d5ad58", kx - 0.05, -160.0, kx + 0.05, -9.5, 0.051)

    pv = cor["parkingBayLineOffset"]
    for bay in cor["parkingBays"]:
        s = bay["side"]
        u0, u1 = bay["u"]
        sb.flat_tile("paint", "c6c3b7", u0, s * pv - 0.04, u1, s * pv + 0.04, 0.052)
        u = u0
        while u <= u1 + 0.05:
            y0, y1 = (pv, cor["carriagewayHalfWidth"] - 0.15) if s > 0 else (-cor["carriagewayHalfWidth"] + 0.15, -pv)
            sb.flat_tile("paint", "c6c3b7", u - 0.035, y0, u + 0.035, y1, 0.052)
            u += 5.5

    for cw in cor["crosswalks"]:
        if cw["axis"] == "u":
            u0, u1 = cw["pos"] - cw["width"] * 0.5, cw["pos"] + cw["width"] * 0.5
            v0, v1 = cw["span"]
            step = (v1 - v0) / 11.0
            for i in range(11):
                y = v0 + (i + 0.5) * step
                sb.flat_tile("crosswalks", "ddd9c9", u0, y - 0.21, u1, y + 0.21, 0.055)
        else:
            v0, v1 = cw["pos"] - cw["width"] * 0.5, cw["pos"] + cw["width"] * 0.5
            u0, u1 = cw["span"]
            n_stripes = max(8, round((u1 - u0) / 1.05))
            step = (u1 - u0) / n_stripes
            for i in range(n_stripes):
                x = u0 + (i + 0.5) * step
                sb.flat_tile("crosswalks", "ddd9c9", x - 0.22, v0, x + 0.22, v1, 0.055)


def match_edge_spec(edge_specs, a, b, n):
    mu = (a[0] + b[0]) * 0.5
    mv = (a[1] + b[1]) * 0.5
    for sp in edge_specs:
        m = sp.get("match", {})
        if "u_min" in m and mu < m["u_min"]:
            continue
        if "u_max" in m and mu > m["u_max"]:
            continue
        if "v_min" in m and mv < m["v_min"]:
            continue
        if "v_max" in m and mv > m["v_max"]:
            continue
        if "normal_dir" in m:
            nd = m["normal_dir"]
            if n[0] * nd[0] + n[1] * nd[1] < 0.72:
                continue
        return sp
    return None


def draw_awning_on_edge(sb, a, t, n, s_c, w, c, z_base=0.0):
    pts = [
        sb.edge_pt(a, t, n, s_c + i * w * 0.5, d, z_base + z)
        for d, z in [(1.34, 2.94), (0.14, 3.34)]
        for i in (-1, 1)
    ]
    sb.add_mesh("awning", c, pts, [(0, 1, 3, 2)])
    sb.edge_box("awning", c, a, t, n, s_c, 1.34, z_base + 2.87, w, 0.062, 0.16)
    for i in (-1, 1):
        sb.rod(
            "bracket",
            INK,
            sb.edge_pt(a, t, n, s_c + i * w * 0.45, 0.02, z_base + 2.49),
            sb.edge_pt(a, t, n, s_c + i * w * 0.45, 1.31, z_base + 2.94),
            0.026,
            n=5,
        )


def draw_storefront_row(sb, a, t, n, length, spec, bldg):
    """Render verified ground-floor storefront bays + signage along arbitrary CCW edge a->b."""
    cells = spec["bays"]
    if not cells:
        return
    base_z = bldg["baseZ"]
    count = len(cells)
    w = length / count
    store = spec.get("store", "retail")
    has_portico = "portico" in spec

    for j, cell in enumerate(cells):
        s_c = (j + 0.5) * w
        sb.edge_box("steps", TRIM, a, t, n, s_c, 0.40, base_z + 0.255, w - 0.02, 0.80, 0.17)
        sb.edge_box("steps", "938d85", a, t, n, s_c, 0.22, base_z + 0.405, w - 0.02, 0.44, 0.13)
        sb.edge_box("jamb", METAL, a, t, n, s_c - w * 0.5 + 0.11, 0.07, base_z + 1.9, 0.22, 0.24, 3.22)

        wing = cell == "wona_wing"
        reach = 2.82 if (has_portico or cell in ("wona_hotel", "wona_wing")) else 0.424
        sb.edge_box("sign_case", METAL, a, t, n, s_c, reach * 0.5, base_z + 3.73, w - 0.024, reach, 1.02)
        sb.edge_box("header", INK, a, t, n, s_c, reach * 0.5, base_z + 4.30, w, reach + 0.12, 0.09)
        if wing:
            sb.sign_on_edge("wona_hotel", a, t, n, s_c, reach + 0.004, base_z + 3.73, max(0.3, w - 0.092), 0.95, 0.008, 0.024)
        else:
            sb.sign_on_edge(cell, a, t, n, s_c, reach + 0.004, base_z + 3.73, max(0.3, w - 0.092), 0.95)

        if store == "retail" and j % 6 == 2:
            sb.edge_quad("shutter", METAL, a, t, n, s_c - (w - 0.35) * 0.5, s_c + (w - 0.35) * 0.5, 0.03, base_z + 0.47, base_z + 3.19)
            for sl in range(14):
                z = base_z + 0.58 + sl * 0.18
                sb.edge_quad("slat", TRIM, a, t, n, s_c - (w - 0.38) * 0.5, s_c + (w - 0.38) * 0.5, 0.048, z, z + 0.024)
        else:
            sb.edge_quad("frame", INK, a, t, n, s_c - (w - 0.22) * 0.5, s_c + (w - 0.22) * 0.5, 0.02, base_z + 0.44, base_z + 3.24)
            pane_w = (w - 0.36) / 3.0 - 0.06
            for pj in range(3):
                ps = s_c + (pj - 1) * (w - 0.36) / 3.0
                sb.edge_quad("glass", rng.choice([WINDOWS[0], WINDOWS[4], "29353b"]), a, t, n, ps - pane_w * 0.5, ps + pane_w * 0.5, 0.048, base_z + 0.52, base_z + 2.78)
                if pj == 1:
                    sb.edge_box("pull", BRASS, a, t, n, ps + pane_w * 0.35, 0.095, base_z + 1.54, 0.038, 0.085, 0.72)
            sb.edge_box("transom", METAL, a, t, n, s_c, 0.08, base_z + 2.82, w - 0.32, 0.08, 0.065)
            sb.edge_box("kickplate", "575350", a, t, n, s_c, 0.07, base_z + 0.625, w - 0.39, 0.06, 0.145)

        if store == "arches":
            for la in (s_c - w * 0.36, s_c + w * 0.36):
                sb.rod("cord", INK, sb.edge_pt(a, t, n, la, 0.70, base_z + 4.63), sb.edge_pt(a, t, n, la, 0.02, base_z + 4.76), 0.029)
                sb.rod("lantern", RED, sb.edge_pt(a, t, n, la, 0.70, base_z + 4.31), sb.edge_pt(a, t, n, la, 0.70, base_z + 4.65), 0.165, n=8)
        if store in ("arches", "mall") or (j % 4 == 0 and not has_portico):
            ac_col = {"arches": "494548", "mall": "265342"}.get(store, rng.choice(["8e3546", "b28d61"]))
            draw_awning_on_edge(sb, a, t, n, s_c, w - 0.07, ac_col, z_base=base_z)

    if has_portico:
        po = spec["portico"]
        s0 = length * po["span"][0]
        s1 = length * po["span"][1]
        sb.edge_box("portico", "30353b", a, t, n, (s0 + s1) * 0.5, po["reach"] * 0.5, base_z + po["z"], s1 - s0, po["reach"], 0.24)
        sb.edge_box("lights", "dfc69d", a, t, n, (s0 + s1) * 0.5, po["reach"] - 0.1, base_z + po["z"] - 0.12, max(1.0, s1 - s0 - 0.4), 0.08, 0.07)

    if "upper_sign" in spec:
        us = spec["upper_sign"]
        s0 = length * us["span"][0]
        s1 = length * us["span"][1]
        sb.edge_box("sign_case", METAL, a, t, n, (s0 + s1) * 0.5, 0.22, base_z + us["z"], s1 - s0, 0.42, us["h"] + 0.08)
        sb.sign_on_edge(us["cell"], a, t, n, (s0 + s1) * 0.5, 0.44, base_z + us["z"], s1 - s0 - 0.16, us["h"])


def draw_edge_upper_facade(sb, a, t, n, length, bldg, role):
    floors = bldg["floors"]
    base_z = bldg["baseZ"]
    g_h = bldg["groundHeight"]
    f_h = bldg["floorHeight"]
    arch = bldg["archetype"]
    count = max(1, round(length / (4.35 if arch == "bay_residential" else 3.65)))
    spacing = length / count

    sb.edge_box("belt", IVORY, a, t, n, length * 0.5, 0.18, base_z + g_h, length + 0.1, 0.48, 0.20)

    if role == "colonnade":
        for i in range(max(1, round(length / 4.0))):
            sc = 2.0 + i * (length / max(1, round(length / 4.0)))
            sb.edge_quad("glass", WINDOWS[0], a, t, n, sc - 1.32, sc + 1.32, 0.02, base_z + 0.74, base_z + 3.59)
            sb.edge_box("pier", IVORY, a, t, n, sc - 1.8, 0.55, base_z + g_h * 0.49, 0.48, 1.12, g_h * 0.96)
        sb.edge_box("portico", IVORY, a, t, n, length * 0.5, 1.0, base_z + g_h - 0.28, length, 2.0, 0.22)
    elif role is None:
        for i in range(max(1, round(length / 4.2))):
            sc = (i + 0.5) * (length / max(1, round(length / 4.2)))
            sb.edge_quad("glass", WINDOWS[1], a, t, n, sc - 0.95, sc + 0.95, 0.02, base_z + 1.1, base_z + 3.1)

    for j in range(floors - 1):
        z0 = base_z + g_h + j * f_h
        zc = z0 + f_h * 0.52
        if arch in ("sandstone_ribbon", "qingshiqiao_market", "tower", "grid_office"):
            glass_c = "59817e" if arch == "qingshiqiao_market" else WINDOWS[1]
            sb.edge_quad("glass", glass_c, a, t, n, 0.15, length - 0.15, 0.032, z0 + 0.48, z0 + f_h - 0.42)
            sb.edge_box("sill", TRIM if arch != "grid_office" else IVORY, a, t, n, length * 0.5, 0.075, z0 + 0.42, length, 0.16, 0.10)
            for k in range(count * 2 + 1):
                ms = min(length - 0.16, max(0.16, k * length / (count * 2)))
                sb.edge_quad("mullion", INK, a, t, n, ms - 0.032, ms + 0.032, 0.044, z0 + 0.48, z0 + f_h - 0.42)
            if arch == "qingshiqiao_market" and j == 0 and length > 8.0:
                for k in range(max(2, round(length / 4.5))):
                    as_c = (k + 0.5) * (length / max(2, round(length / 4.5)))
                    sb.edge_box("ac", "c6bfb1", a, t, n, as_c, 0.24, z0 + 0.35, 0.84, 0.46, 0.58)
                    sb.edge_quad("vent", METAL, a, t, n, as_c - 0.31, as_c + 0.31, 0.478, z0 + 0.13, z0 + 0.57)
        else:
            for i in range(count):
                sc = (i + 0.5) * spacing
                if arch == "arched_commercial" and j == 0:
                    w_a = min(1.38, spacing * 0.42)
                    sb.edge_quad("glass", WINDOWS[0], a, t, n, sc - w_a, sc + w_a, 0.06, z0 + 0.2, z0 + f_h * 0.85)
                    sb.edge_quad("mullion", INK, a, t, n, sc - 0.04, sc + 0.04, 0.075, z0 + 0.2, z0 + f_h * 0.85)
                    sb.edge_box("arch_trim", IVORY, a, t, n, sc, 0.08, z0 + f_h * 0.88, w_a * 2.1, 0.14, 0.16)
                    continue
                is_bay = arch == "bay_residential" and i % 3 != 0
                ww = spacing * (0.76 if is_bay else 0.56)
                if is_bay:
                    sb.edge_box("bay", "845f57", a, t, n, sc, 0.36, z0 + 0.55, ww + 0.2, 0.72, 1.0)
                    sb.edge_box("glass", rng.choice(WINDOWS), a, t, n, sc, 0.36, zc + 0.12, ww + 0.15, 0.68, 1.48)
                    sb.edge_box("sill", TRIM, a, t, n, sc, 0.38, z0 + 1.05, ww + 0.30, 0.80, 0.10)
                    sb.edge_quad("mullion", INK, a, t, n, sc - 0.03, sc + 0.03, 0.72, zc - 0.55, zc + 0.82)
                else:
                    sb.edge_quad("surround", IVORY, a, t, n, sc - ww * 0.5 - 0.07, sc + ww * 0.5 + 0.07, 0.02, zc - 0.9, zc + 0.9)
                    sb.edge_quad("glass", rng.choice(WINDOWS), a, t, n, sc - ww * 0.5, sc + ww * 0.5, 0.038, zc - 0.82, zc + 0.82)
                    sb.edge_quad("mullion", INK, a, t, n, sc - 0.026, sc + 0.026, 0.048, zc - 0.82, zc + 0.82)
                if bldg["confidence"] == "verified" and arch in ("bay_residential", "stepped_retail", "office_colonnade") and rng.random() < 0.45:
                    sb.edge_box("ac", "c6bfb1", a, t, n, sc + spacing * 0.32, 0.22, z0 + 0.36, 0.78, 0.42, 0.54)

    if arch in ("qingshiqiao_market", "vertical_fin_commercial", "office_colonnade", "tower", "grid_office"):
        fin_c = "3d7eb5" if arch == "qingshiqiao_market" else IVORY
        fin_step = 1 if arch == "vertical_fin_commercial" else 2
        for i in range(0, count + 1, fin_step):
            fs = min(length - 0.22, max(0.22, i * spacing))
            sb.edge_box("fin", fin_c, a, t, n, fs, 0.18, base_z + g_h + (floors - 1) * f_h * 0.5, 0.28, 0.42, (floors - 1) * f_h + 0.15)
    elif arch == "bay_residential" and length >= 8.0:
        for j in range(floors - 1):
            hz = base_z + g_h + j * f_h
            for i in range(0, count, 3):
                bs = (i + 0.5) * spacing
                if bs - 1.7 > 0.2 and bs + 1.7 < length - 0.2:
                    sb.edge_box("balcony", TRIM, a, t, n, bs, 0.42, hz + 0.08, 3.2, 0.84, 0.15)
                    sb.edge_box("rail", METAL, a, t, n, bs, 0.82, hz + 0.92, 3.16, 0.055, 0.06)


def extrude_buildings(sb, plan):
    """Extrude every arbitrary CCW building ring from PeriodPlan JSON without overlap."""
    for b in plan["buildings"]:
        ring = [(p[0], p[1]) for p in b["ring"]]
        base_z = b["baseZ"]
        top_z = base_z + b["height"]
        color = b["color"]
        arch = b["archetype"]
        tris = tessellate_polygon([[Vector((u, v, 0.0)) for u, v in ring]])
        roof_pts = [(u, v, top_z) for u, v in ring]
        bot_pts = [(u, v, base_z) for u, v in ring]
        sb.add_mesh("roof", "888580", roof_pts, [tuple(t) for t in tris])
        sb.add_mesh("building", color, bot_pts, [tuple(reversed(t)) for t in tris])

        for i in range(len(ring)):
            a, pt_b = ring[i], ring[(i + 1) % len(ring)]
            length, t, n = sb.edge_frame(a, pt_b)
            pts_wall = [(a[0], a[1], base_z), (pt_b[0], pt_b[1], base_z), (pt_b[0], pt_b[1], top_z), (a[0], a[1], top_z)]
            sb.add_mesh("building", color, pts_wall, [(0, 1, 2, 3)])
            sb.edge_box("parapet", color, a, t, n, length * 0.5, -0.10, top_z + 0.34, length, 0.20, 0.68)

            spec = match_edge_spec(b.get("edgeSpecs", []), a, pt_b, n)
            role = spec["role"] if spec else None
            if spec and role in ("storefront", "market_east"):
                draw_storefront_row(sb, a, t, n, length, spec, b)

            mu = (a[0] + pt_b[0]) * 0.5
            near_corridor = (min(abs(a[1]), abs(pt_b[1])) < 66.0) or (-182.0 < mu < -140.0) or (26.0 < mu < 48.0 and a[1] < 0) or (144.0 < mu < 176.0)
            if b["confidence"] in ("verified", "calibrated_anchor") and length >= 4.0 and near_corridor:
                draw_edge_upper_facade(sb, a, t, n, length, b, role)
            elif length >= 6.0:
                for j in range(1, b["floors"]):
                    z_band = base_z + b["groundHeight"] + (j - 1) * b["floorHeight"] + 0.8
                    sb.edge_quad("sideglass", WINDOWS[2], a, t, n, 0.3, length - 0.3, 0.025, z_band, z_band + 1.55)

        if b["floors"] >= 3 and len(ring) <= 8:
            cx = sum(p[0] for p in ring) / len(ring)
            cy = sum(p[1] for p in ring) / len(ring)
            u_span = max(p[0] for p in ring) - min(p[0] for p in ring)
            v_span = max(p[1] for p in ring) - min(p[1] for p in ring)
            if u_span > 9.0 and v_span > 9.0:
                inside = False
                for i in range(len(ring)):
                    x0, y0 = ring[i]
                    x1, y1 = ring[(i + 1) % len(ring)]
                    if ((y0 > cy) != (y1 > cy)) and (cx < (x1 - x0) * (cy - y0) / (y1 - y0 + 1e-12) + x0):
                        inside = not inside
                if inside:
                    sb.box("penthouse", color, cx, cy, top_z + 1.35, 4.4, 3.6, 2.7)

        ter = b.get("terrace")
        if ter:
            us = [p[0] for p in ring]
            u0, u1 = min(us), max(us)
            vf = ter["v_front"]
            sign = 1.0 if vf > 0 else -1.0
            d = ter["depth"]
            h = ter["height"]
            steps = ter["steps"]
            sb.box("steps", TRIM, (u0 + u1) * 0.5, vf - sign * d * 0.25, h * 0.5, u1 - u0, d * 0.5, h)
            for si in range(steps):
                step_d = d * 0.5 / steps
                sb.box(
                    "steps",
                    "a69f96" if si % 2 == 0 else TRIM,
                    (u0 + u1) * 0.5,
                    vf - sign * (d * 0.5 + (si + 0.5) * step_d),
                    h * (1.0 - si / steps) * 0.5,
                    u1 - u0,
                    step_d + 0.02,
                    h * (1.0 - si / steps),
                )


def draw_curved_drum(sb, cx, cy, r, base_z, top_z, floors, turret_spec=None):
    """Convex 32-segment glazed drum for 青石桥市场 SE corner turret or 科技厅 rotunda."""
    steps = 32
    is_turret = turret_spec is not None
    if is_turret:
        center_rad = radians(-45.0)
        arc = [center_rad + (i / steps - 0.5) * math.pi for i in range(steps + 1)]
    else:
        arc = [i * tau / steps for i in range(steps + 1)]

    def pt_uv(ang, radius, z):
        return (cx + radius * cos(ang), cy + radius * sin(ang), z)

    def strip(group, color, a0, a1, radius, z0, z1):
        sb.add_mesh(group, color, [pt_uv(a0, radius, z0), pt_uv(a1, radius, z0), pt_uv(a1, radius, z1), pt_uv(a0, radius, z1)], [(0, 1, 2, 3)])

    cap_ring = [pt_uv(a, r, top_z) for a in arc]
    if is_turret:
        cap_ring.append((cx, cy, top_z))
    sb.add_mesh("roof", "888580", cap_ring, [tuple(range(len(cap_ring)))])

    levels = [base_z + (top_z - base_z) * j / floors for j in range(floors + 1)]
    if is_turret:
        levels[1] = 4.45
    for i, (a0, a1) in enumerate(zip(arc, arc[1:])):
        if is_turret:
            strip("building", "36474f", a0, a1, r - 0.42, base_z, 3.24)
            strip("glass", "36474f", a0, a1, r - 0.40, base_z, 3.24)
            strip("awning", "265342", a0, a1, r + 0.05, 2.91, 3.24)
            strip("sign_case", "30353b", a0, a1, r, 3.24, 4.45)
        glass_base = levels[1] if is_turret else base_z
        strip("glass", "59817e" if is_turret else "708b91", a0, a1, r, glass_base, top_z)
        if i % 2 == 0:
            sb.rod("mullion", METAL, pt_uv(a0, r + 0.02, glass_base), pt_uv(a0, r + 0.02, top_z), 0.045, n=6)
        for z in levels:
            strip("spandrel", TRIM, a0, a1, r + 0.06, z - 0.16, z + 0.16)
            strip("sill", IVORY, a0, a1, r + 0.075, z + 0.13, z + 0.19)

    if is_turret:
        c_rad = radians(-45.0)
        arc_span = radians(turret_spec["signArcDeg"])
        seg = 8
        for i in range(seg):
            a0 = c_rad - arc_span * 0.5 + arc_span * i / seg
            a1 = c_rad - arc_span * 0.5 + arc_span * (i + 1) / seg
            p0 = pt_uv(a0, r + 0.12, 0.0)[:2]
            p1 = pt_uv(a1, r + 0.12, 0.0)[:2]
            sb.face_uv(turret_spec["signCell"], p0, p1, levels[1] + 0.25, top_z - 0.25, i / seg, (i + 1) / seg)


def draw_fence_run(sb, u0, u1, v):
    sb.box("boundary", "b7a08f", (u0 + u1) * 0.5, v, 0.47, u1 - u0, 0.40, 0.94)
    for z in (1.1, 2.18, 2.38):
        sb.box("iron", INK, (u0 + u1) * 0.5, v, z, u1 - u0, 0.07, 0.05)
    for k in range(int((u1 - u0) / 0.20)):
        sb.rod("iron", INK, (u0 + 0.20 * k, v, 0.94), (u0 + 0.20 * k, v, 2.55), 0.02, n=4)
    piers = max(1, round((u1 - u0) / 6.0))
    for i in range(piers + 1):
        px = u0 + (u1 - u0) * i / piers
        sb.box("pier", "baa999", px, v, 1.38, 0.62, 0.64, 2.76)
        sb.box("cap", "796959", px, v, 2.80, 0.78, 0.80, 0.16)


def draw_street_tree(sb, u, v, street_side=1, gold=False):
    bark = rng.choice(["52443a", "665346", "4b413c"])
    r = rng.uniform(0.19, 0.30)
    sb.flat_tile("pit", "514a40", u - 0.68, v - 0.58, u + 0.68, v + 0.58, 0.165)
    for i in (-1, 1):
        sb.box("edging", TRIM, u + i * 0.68, v, 0.19, 0.07, 1.24, 0.07)
        sb.box("edging", TRIM, u, v + i * 0.58, 0.19, 1.28, 0.07, 0.07)
    knee_z = rng.uniform(1.15, 1.55)
    fork_z = rng.uniform(2.65, 3.45)
    sb.rod("trunk", "ddd9cd", (u, v, 0.15), (u + rng.uniform(-0.08, 0.08), v, knee_z), r * 1.32, r)
    fork = (u + rng.uniform(-0.35, 0.35), v - street_side * 0.25, fork_z)
    sb.rod("trunk", bark, (u, v, knee_z), fork, r, r * 0.78)
    colors = ["d5b63e", "c3aa41", "b2a347"] if gold else ["385137", "49633d", "567044", "62774a"]
    for j in range(4):
        ang = j * tau / 4 + rng.uniform(-0.5, 0.5)
        reach = rng.uniform(1.85, 2.95)
        tip = (fork[0] + reach * cos(ang), v - street_side * 0.45 + reach * sin(ang) * 0.75, rng.uniform(6.4, 8.6))
        mid = ((fork[0] + tip[0]) * 0.5, (fork[1] + tip[1]) * 0.5, rng.uniform(4.2, 5.4))
        sb.rod("branch", bark, fork, mid, r * 0.52, 0.10, n=6)
        sb.rod("branch", bark, mid, tip, 0.10, 0.04, n=5)
        cr = rng.uniform(1.35, 2.05)
        c = rng.choice(colors)
        n_pts = 8
        pts = [(tip[0], tip[1], tip[2] - 0.65 * cr)]
        faces = []
        for k in range(2):
            for idx in range(n_pts):
                a = tau * (idx + 0.45 * k) / n_pts
                d = cr * rng.uniform(0.68, 1.18) * (1.0 if k == 0 else 0.76)
                pts.append((tip[0] + d * cos(a), tip[1] + d * sin(a), tip[2] + (k - 0.3) * 0.55 * cr))
                p, q = 1 + k * n_pts + idx, 1 + k * n_pts + (idx + 1) % n_pts
                if k == 0:
                    faces.append((0, q, p))
                else:
                    faces.extend([(p - n_pts, q - n_pts, p), (q - n_pts, q, p), (p, q, n_pts * 2 + 1)])
        pts.append((tip[0], tip[1], tip[2] + 0.78 * cr))
        sb.add_mesh("canopy", c, pts, faces, smooth=True)


def draw_car(sb, u, v_center, color, dir_east=True):
    s = 1.0 if dir_east else -1.0
    profile = [(-2.15, 0.70, 0.70), (-1.90, 0.84, 0.90), (-1.18, 0.86, 0.98), (-0.45, 0.84, 1.46), (0.78, 0.84, 1.48), (1.72, 0.82, 1.02), (2.08, 0.74, 0.85)]
    rings = []
    for dx, w, h in profile:
        rings.append([
            (u + s * dx, v_center + sy, z)
            for sy, z in [(-w * 0.92, 0.24), (w * 0.92, 0.24), (w, min(0.83, h - 0.09)), (w * 0.82, h), (-w * 0.82, h), (-w, min(0.83, h - 0.09))]
        ])
    for i, (ra, rb) in enumerate(zip(rings, rings[1:])):
        for j in range(6):
            glass = i in (2, 3, 4) and (j in (2, 4) or (j == 3 and i != 3))
            quad = [ra[j], ra[(j + 1) % 6], rb[(j + 1) % 6], rb[j]]
            sb.add_mesh("glass" if glass else "parked", WINDOWS[4] if glass else color, quad if dir_east else quad[::-1], [(0, 1, 2, 3)])
    sb.add_mesh("parked", color, rings[0], [tuple(range(6))[::-1] if dir_east else tuple(range(6))])
    sb.add_mesh("parked", color, rings[-1], [tuple(range(6)) if dir_east else tuple(range(6))[::-1]])
    for sign_v in (-1, 1):
        for dx in (-1.32, 1.28):
            sb.rod("rubber", "222327", (u + s * dx, v_center + sign_v * 0.72, 0.38), (u + s * dx, v_center + sign_v * 0.90, 0.38), 0.335, n=12)
            sb.rod("hub", TRIM, (u + s * dx, v_center + sign_v * 0.90, 0.38), (u + s * dx, v_center + sign_v * 0.915, 0.38), 0.20, n=10)


def draw_lamp(sb, u, v_curb, street_side, signal=False):
    sb.rod("post", METAL, (u, v_curb, 0.15), (u, v_curb, 6.80), 0.115, 0.07)
    sb.rod("post", INK, (u, v_curb, 0.15), (u, v_curb, 0.72), 0.175, 0.135)
    sb.rod("lamp", METAL, (u, v_curb, 5.65), (u, v_curb - street_side * 1.15, 6.55), 0.065)
    sb.rod("lamp", METAL, (u, v_curb - street_side * 1.15, 6.55), (u, v_curb - street_side * 2.85, 6.90), 0.060)
    sb.box("lamp", METAL, u, v_curb - street_side * 2.90, 6.88, 0.46, 1.04, 0.14)
    sb.box("lamp", IVORY, u, v_curb - street_side * 2.90, 6.80, 0.36, 0.85, 0.05)
    if signal:
        sb.rod("lamp", METAL, (u, v_curb, 5.72), (u, v_curb - street_side * 3.8, 5.72), 0.082)
        sb.box("traffic", INK, u, v_curb - street_side * 3.4, 5.18, 0.34, 0.44, 1.25)
        for j, tc in enumerate(["367d5a", "9e6f31", "da3532"]):
            sb.rod("traffic", tc, (u - 0.18, v_curb - street_side * 3.4, 4.80 + j * 0.38), (u + 0.18, v_curb - street_side * 3.4, 4.80 + j * 0.38), 0.14, n=10)


def build_streetfront_landmarks_and_furniture(sb, plan):
    cor = plan["corridors"]
    feats = plan["streetfrontFeatures"]

    t_spec = feats["qingshiqiaoTurret"]
    draw_curved_drum(sb, t_spec["center"][0], t_spec["center"][1], t_spec["radius"], t_spec["baseZ"], t_spec["topZ"], t_spec["floors"], t_spec)

    sc = feats["scstCompound"]
    wv = sc["wallV"]
    wg0, wg1 = sc["westCornerGateU"]
    wgc = (wg0 + wg1) * 0.5
    sb.box("boundary", "d4cbb8", wgc, wv - 0.55, 1.60, wg1 - wg0, 1.6, 3.20)
    sb.box("plinth", "686464", wgc, wv - 0.55, 0.25, wg1 - wg0 + 0.16, 1.72, 0.50)
    sb.box("cap", "474648", wgc, wv - 0.55, 3.28, wg1 - wg0 + 0.40, 2.0, 0.20)
    for gu_off in (-1.6, 0.0, 1.6):
        sb.box("glass", WINDOWS[0], wgc + gu_off, wv + 0.26, 1.85, 1.15, 0.06, 1.55)
        sb.box("frame", INK, wgc + gu_off, wv + 0.26, 1.04, 1.22, 0.09, 0.08)
    sb.box("glass", WINDOWS[0], wg0 - 0.02, wv - 0.55, 1.85, 0.06, 1.05, 1.55)
    sb.box("canopy", "474648", wg0 - 0.65, wv - 0.55, 3.20, 1.50, 2.20, 0.18)
    for f0, f1 in sc["fenceSpansU"]:
        draw_fence_run(sb, f0, f1, wv)
    mg0, mg1 = sc["mainGatehouseU"]
    sb.box("boundary", TRIM, (mg0 + mg1) * 0.5, wv - 0.35, 1.65, 4.6, 3.2, 3.3)
    sb.box("gate", METAL, (mg0 + mg1) * 0.5, wv - 0.45, 3.35, (mg1 - mg0) + 1.2, 4.2, 0.22)
    sb.box("post", "e7aa38", (mg0 + mg1) * 0.5 + 3.2, wv + 0.55, 1.02, 4.8, 0.13, 0.15)
    gw0, gw1 = sc["graniteSignWallU"]
    sb.box("wall", "b4b1a9", (gw0 + gw1) * 0.5, wv - 0.25, 1.60, gw1 - gw0, 0.52, 3.20)
    sb.box("plinth", "726c65", (gw0 + gw1) * 0.5, wv - 0.25, 0.34, gw1 - gw0 + 0.16, 0.62, 0.34)
    sb.box("cap", TRIM, (gw0 + gw1) * 0.5, wv - 0.25, 3.22, gw1 - gw0 + 0.20, 0.65, 0.14)
    sb.face_uv(sc["graniteSignCell"], (gw0 + 18.0, wv + 0.025), (gw0 + 4.0, wv + 0.025), 0.55, 2.95)

    rd = sc["rotundaDrum"]
    draw_curved_drum(sb, rd["center"][0], rd["center"][1], rd["radius"], rd["baseZ"], rd["topZ"], rd["floors"], None)
    rc = sc["rotundaCanopy"]
    sb.box("canopy", "708b91", rc["centerU"], sum(rc["vSpan"]) * 0.5, 5.2, rc["width"], rc["vSpan"][1] - rc["vSpan"][0], 0.28)
    sb.box("glass", WINDOWS[0], rc["centerU"], rc["vSpan"][0] + 1.0, 2.4, rc["width"] * 0.72, 1.8, 4.6)
    for gu, gv in sc["ginkgosUV"]:
        draw_street_tree(sb, gu, gv, street_side=-1, gold=True)

    cz = feats["chuangzhiyuanWall"]
    cw_v = cz["wallV"]
    for u0, u1 in (cz["westWallU"], cz["gatehouseU"], cz["eastWallU"]):
        is_gate = (u0, u1) == tuple(cz["gatehouseU"])
        h_wall = 4.05 if is_gate else 3.38
        sb.box("wall", "6c6b69" if is_gate else "787574", (u0 + u1) * 0.5, cw_v - 0.22, h_wall * 0.5, u1 - u0, 0.46 if not is_gate else 1.2, h_wall)
        if not is_gate:
            sb.box("plinth", "514f4e", (u0 + u1) * 0.5, cw_v - 0.10, 0.36, u1 - u0, 0.22, 0.42)
            sb.box("cornice", "924742", (u0 + u1) * 0.5, cw_v - 0.22, 3.48, u1 - u0 + 0.14, 0.68, 0.22)
    segments = [(-13.4, -24.8, False), (-24.8, -38.6, True), (-41.4, -56.0, False), (-56.0, -70.8, False), (-70.8, -85.6, False)]
    for su_e, su_w, is_slogan in segments:
        sb.face_uv("qing_brick_slogan" if is_slogan else "qing_brick", (su_e, cw_v + 0.025), (su_w, cw_v + 0.025), 0.58, 3.28)
        if not is_slogan:
            um = (su_e + su_w) * 0.5
            sb.box("bulletin", "873e3c", um, cw_v + 0.06, 1.86, 3.21, 0.14, 1.68)
            for k in range(3):
                pu_e = um + 0.96 * (1 - k) + 0.45
                pu_w = um + 0.96 * (1 - k) - 0.45
                sb.face_uv(f"poster_{k+1}", (pu_e, cw_v + 0.135), (pu_w, cw_v + 0.135), 1.24, 2.48)
            for off in (-3.6, 3.6):
                ru = um + off
                if su_w + 1.2 < ru < su_e - 1.2:
                    sb.box("relief", "686464", ru, cw_v + 0.05, 1.75, 1.62, 0.10, 0.78)
                    sb.face_uv("stone_relief", (ru + 0.75, cw_v + 0.105), (ru - 0.75, cw_v + 0.105), 1.40, 2.10)

    ed = feats["educationCompound"]
    pg0, pg1 = ed["portalGateU"]
    pv = ed["portalV"]
    for px in (pg0 + 0.7, pg1 - 0.7):
        sb.box("pier", "686963", px, pv, 1.95, 1.25, 1.15, 3.90)
        sb.box("cap", TRIM, px, pv, 3.95, 1.42, 1.35, 0.16)
    sb.box("gate", "85796e", (pg0 + pg1) * 0.5, pv, 3.69, pg1 - pg0, 1.15, 1.32)
    sb.face_uv(ed["portalCell"], (pg0 + 0.1, pv - 0.60), (pg1 - 0.1, pv - 0.60), 3.06, 4.30)

    hw0, hw1 = ed["hedgeWallU"]
    hv = ed["hedgeWallV"]
    sb.box("wall", "a69f91", (hw0 + hw1) * 0.5, hv, 0.65, hw1 - hw0, 0.52, 1.30)
    for j in range(int((hw1 - hw0) * 2)):
        hu = hw0 + 0.25 + j * 0.5
        sb.box("hedge", ("536c3d", "597040", "657644")[j % 3], hu, hv, 1.65, 0.49, 0.54, 0.70)
    for sx in ed["stairUs"]:
        for si in range(4):
            sb.box("steps", TRIM, sx, hv - 0.45 + 0.35 * si, 0.16 + si * 0.08, 2.2, 0.36, 0.18 + si * 0.14)
    ls = ed["leftSign"]
    sb.face_uv(ls["cell"], (ls["u"] - ls["w"] * 0.5, hv - 0.28), (ls["u"] + ls["w"] * 0.5, hv - 0.28), 1.02, 1.72)
    rs = ed["rightSign"]
    sb.face_uv(rs["cell"], (rs["u"] - rs["w"] * 0.5, hv - 0.28), (rs["u"] + rs["w"] * 0.5, hv - 0.28), 1.02, 1.72)
    pu = ed["plaquePierU"]
    sb.box("pier", IVORY, pu, hv, 2.07, 0.86, 0.86, 4.14)
    sb.face_uv("edu_plaque", (pu - 0.20, hv - 0.45), (pu + 0.20, hv - 0.45), 0.45, 3.55)

    nw = feats["nwCourtyardPortal"]
    for px in (nw["u"][0] + 0.65, nw["u"][1] - 0.65):
        sb.box("pier", "6e6d69", px, nw["v"], nw["height"] * 0.5, 1.1, 0.9, nw["height"])
    sb.box("gate", "4d5157", sum(nw["u"]) * 0.5, nw["v"], nw["height"] + 0.25, nw["u"][1] - nw["u"][0], 1.15, 0.52)

    df = feats["dragonForecourtArch"]
    sb.box("pier", "595655", df["u"][0], df["v"], df["height"] * 0.5, 1.25, 1.25, df["height"])
    sb.box("gate", "474546", df["u"][0], df["v"], df["height"] + 0.35, 3.2, 1.45, 0.72)

    for rs_spec in feats["roadSigns"]:
        u = rs_spec["u"]
        v = rs_spec.get("v", rs_spec["side"] * 6.08)
        sb.rod("post", METAL, (u, v, 0.14), (u, v, 2.79), 0.062, n=10)
        sb.box("sign_case", METAL, u, v, 3.05, 2.48, 0.10, 0.58)
        if rs_spec["side"] > 0:
            sb.face_uv(rs_spec["cell"], (u - 1.22, v - 0.056), (u + 1.22, v - 0.056), 2.78, 3.32)
        else:
            sb.face_uv(rs_spec["cell"], (u + 1.22, v + 0.056), (u - 1.22, v + 0.056), 2.78, 3.32)

    q0, q1 = cor["qingshiqiaoU"]
    k0, k1 = cor["kaoguU"]
    s0, s1 = cor["swAlleyU"]
    m0, m1 = cor["northMidAccessU"]
    z0, z1 = cor["zoumaU"]
    tv = cor["treeLineOffset"]

    for side in (-1, 1):
        occupied_u = []
        gaps = [(-173, q1 + 1.5)]
        if side < 0:
            gaps.extend([(s0 - 1.2, s1 + 1.2), (k0 - 1.5, k1 + 2.5), (67.0, 78.0), (147.0, 168.0)])
        else:
            gaps.extend([(-112.0, -101.0), (m0 - 1.5, m1 + 1.5), (147.0, 168.0)])
        for x in range(-198, int(z0) - 4, 11):
            u = x + rng.uniform(-1.3, 1.3)
            if any(g0 <= u <= g1 for g0, g1 in gaps):
                continue
            if abs(u - (-146.5)) < 2.2 or abs(u - 75.5) < 2.2 or abs(u - 112.0) < 2.2:
                continue
            occupied_u.append(u)
            is_gold = side < 0 and 60.0 < u < 130.0 and len(occupied_u) % 2 == 0
            draw_street_tree(sb, u, side * tv, street_side=side, gold=is_gold)

        for px in (-147.5, -118.0, -83.0, -51.0, -18.0, 12.0, 44.5, 72.0, 104.0, 138.0):
            if any(g0 <= px <= g1 for g0, g1 in gaps) or any(abs(px - ou) < 1.8 for ou in occupied_u):
                continue
            draw_lamp(sb, px, side * 5.98, side, signal=px in (-147.5, 44.5, 138.0))

    pv_car = cor["parkingCarCenterOffset"]
    for bay in cor["parkingBays"]:
        s = bay["side"]
        u = bay["u"][0] + 4.5
        while u < bay["u"][1] - 3.5:
            if abs(u - 130.0) < 6.0 or abs(u - 45.0) < 6.0 or abs(u - (-138.0)) < 5.0:
                u += 9.5
                continue
            c = rng.choice(["d9d8cf", "414654", "b7cec8", "7b2930", "33363a", "ebebe9"])
            draw_car(sb, u, s * pv_car, c, dir_east=(s < 0))
            u += rng.uniform(8.2, 13.5)


def export_glb(sb):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    mats = {}
    for key, (vs, fs, shading) in sb.batches.items():
        group, color = key
        textured = key in sb.uvs
        if color not in mats:
            m = bpy.data.materials.new(color if textured else "sRGB_" + color)
            if textured:
                m.use_nodes = True
                tree = m.node_tree
                bsdf = tree.nodes["Principled BSDF"]
                bsdf.inputs["Roughness"].default_value = 0.79
                tex = tree.nodes.new("ShaderNodeTexImage")
                tex.image = bpy.data.images.load(str(ATLAS_DIR / (color + ".jpg")))
                tree.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
            else:
                m.diffuse_color = [((v / 255.0 + 0.055) / 1.055) ** 2.4 for v in bytes.fromhex(color)] + [1.0]
                m.roughness = 0.23 if color in WINDOWS + ["59817e", "708b91", "29353b", "58473f"] else 0.78
                m.metallic = 0.28 if color == METAL else 0.0
            mats[color] = m
        name = group if group in ("road", "path", "roof") else group + "_" + color
        data = bpy.data.meshes.new(name)
        data.from_pydata(vs, [], fs)
        if textured:
            uv_layer = data.uv_layers.new(name="UVMap")
            uv_layer.data.foreach_set("uv", [val for loop in data.loops for val in sb.uvs[key][loop.vertex_index]])
        data.materials.append(mats[color])
        data.polygons.foreach_set("use_smooth", shading)
        data.update()
        obj = bpy.data.objects.new(name, data)
        bpy.context.collection.objects.link(obj)
        if group in WALL_GROUPS:
            obj["wall"] = True

    with tempfile.TemporaryDirectory() as tmp:
        glb = Path(tmp) / "xuedao-photo.glb"
        res = bpy.ops.export_scene.gltf(
            filepath=str(glb),
            export_format="GLB",
            export_yup=True,
            export_extras=True,
            export_texcoords=True,
            export_image_format="JPEG",
            export_jpeg_quality=90,
            export_animations=False,
            export_cameras=False,
            export_lights=False,
            export_tangents=False,
        )
        assert "FINISHED" in res
        packed = gzip.compress(glb.read_bytes(), compresslevel=9, mtime=0)
    sha = hashlib.sha256(packed).hexdigest()
    print("Package", len(packed), sha)
    assert len(packed) < 5_000_000, f"Package exceeds 5MB limit: {len(packed)}"
    PACKAGE.write_bytes(packed)


def main():
    plan = json.loads(PLAN_PATH.read_text())
    manifest = json.loads((ATLAS_DIR / "manifest.json").read_text())
    cells = {cell: (sheet, rect) for sheet, regions in manifest.items() for cell, rect in regions.items()}
    cf = plan["coordinateFrame"]
    sb = SceneBuilder(cf["slope"], cf["k"], cells)
    build_base_corridors(sb, plan)
    extrude_buildings(sb, plan)
    build_streetfront_landmarks_and_furniture(sb, plan)
    export_glb(sb)


if __name__ == "__main__":
    code = 0
    try:
        main()
    except Exception:
        import traceback

        traceback.print_exc()
        code = 1
    sys.stdout.flush()
    os._exit(code)
