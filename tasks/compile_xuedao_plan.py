"""Compile an era-scoped spatial plan JSON (PeriodPlan v1) for Chengdu Xuedao Street.

Separates spatial corridor geometry & cadastral footprint anchors (2026: studio/xuedao.glb
OSM polygons calibrated with first-party walking video metrology) from architectural semantics
and surface evidence so historical or contemporary eras can share one coordinate-free 3D engine.
"""
import hashlib
import json
import math
import os
import sys
from collections import defaultdict
from pathlib import Path

import bpy
from mathutils import Vector
from mathutils.geometry import tessellate_polygon

ROOT = Path(__file__).resolve().parents[1]
SOURCE_GLB = ROOT / "studio/xuedao.glb"
OUT_PLAN = ROOT / "model/xuedao_plan_2026.json"

SLOPE = 0.655
K = math.hypot(1.0, SLOPE)

# Calibrated street & cross-avenue corridor bounds in canonical (u East, v North) metres.
XUEDAO_CARRIAGEWAY_HALF = 5.80  # 11.6 m asphalt: two 3.55 m lanes + two 2.25 m curb parking bays
SIDEWALK_OUTER = 9.35  # 3.55 m herringbone sidewalk each side
TREE_LINE_V = 6.45  # 12.9 m trunk-to-trunk clear canopy avenue
PARKING_BAY_LINE_V = 3.55
PARKING_CAR_V = 4.65

QINGSHIQIAO_U = (-170.0, -148.0)  # 22.0 m 4-lane N-S avenue
ZOUMA_U = (150.0, 166.0)  # 16.0 m East cross-street
KAOGU_U = (31.3, 42.2)  # 10.9 m South branch street
SW_ALLEY_U = (-93.2, -85.9)  # 7.3 m South-West vehicle alley
NORTH_MID_ACCESS_U = (-0.7, 5.6)  # 6.3 m mid-North driveway/access lane


def to_local(pt):
    x, y, z = pt
    return ((x - SLOPE * y) / K, (y + SLOPE * x) / K, z)


def signed_area(ring):
    total = 0.0
    for i in range(len(ring)):
        x0, y0 = ring[i]
        x1, y1 = ring[(i + 1) % len(ring)]
        total += x0 * y1 - x1 * y0
    return 0.5 * total


def ensure_ccw(ring):
    clean = []
    for p in ring:
        pt = (round(float(p[0]), 3), round(float(p[1]), 3))
        if not clean or math.hypot(pt[0] - clean[-1][0], pt[1] - clean[-1][1]) > 0.05:
            clean.append(pt)
    if len(clean) >= 2 and math.hypot(clean[0][0] - clean[-1][0], clean[0][1] - clean[-1][1]) <= 0.05:
        clean.pop()
    if signed_area(clean) < 0:
        clean.reverse()
    return clean


def rect_ccw(u0, v0, u1, v1):
    assert u1 > u0 and v1 > v0, (u0, v0, u1, v1)
    return [[round(u0, 3), round(v0, 3)], [round(u1, 3), round(v0, 3)], [round(u1, 3), round(v1, 3)], [round(u0, 3), round(v1, 3)]]


def point_in_poly(u, v, ring):
    inside = False
    n = len(ring)
    for i in range(n):
        x0, y0 = ring[i]
        x1, y1 = ring[(i + 1) % n]
        if ((y0 > v) != (y1 > v)) and (u < (x1 - x0) * (v - y0) / (y1 - y0 + 1e-12) + x0):
            inside = not inside
    return inside


def clamp_ring_halfspace(ring, *, min_u=None, max_u=None, min_v=None, max_v=None):
    """Clip a polygon loop cleanly against axis-aligned half-planes (Sutherland-Hodgman)."""
    pts = list(ring)

    def clip_edge(poly, inside_fn, intersect_fn):
        if not poly:
            return []
        out = []
        prev = poly[-1]
        prev_in = inside_fn(prev)
        for cur in poly:
            cur_in = inside_fn(cur)
            if cur_in:
                if not prev_in:
                    out.append(intersect_fn(prev, cur))
                out.append(cur)
            elif prev_in:
                out.append(intersect_fn(prev, cur))
            prev, prev_in = cur, cur_in
        return out

    if min_u is not None:
        pts = clip_edge(
            pts,
            lambda p: p[0] >= min_u,
            lambda a, b: (min_u, a[1] + (b[1] - a[1]) * (min_u - a[0]) / ((b[0] - a[0]) or 1e-12)),
        )
    if max_u is not None:
        pts = clip_edge(
            pts,
            lambda p: p[0] <= max_u,
            lambda a, b: (max_u, a[1] + (b[1] - a[1]) * (max_u - a[0]) / ((b[0] - a[0]) or 1e-12)),
        )
    if min_v is not None:
        pts = clip_edge(
            pts,
            lambda p: p[1] >= min_v,
            lambda a, b: (a[0] + (b[0] - a[0]) * (min_v - a[1]) / ((b[1] - a[1]) or 1e-12), min_v),
        )
    if max_v is not None:
        pts = clip_edge(
            pts,
            lambda p: p[1] <= max_v,
            lambda a, b: (a[0] + (b[0] - a[0]) * (max_v - a[1]) / ((b[1] - a[1]) or 1e-12), max_v),
        )
    return ensure_ccw(pts) if len(pts) >= 3 else []


def assert_tessellates(ring, tag):
    tris = tessellate_polygon([[Vector((u, v, 0.0)) for u, v in ring]])
    assert len(tris) >= 1 and signed_area(ring) > 1.0, (tag, len(ring), signed_area(ring))


def extract_osm_footprints():
    """Extract all exterior building rings and reference heights from studio/xuedao.glb."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(SOURCE_GLB))
    obj = bpy.data.objects["roof"]
    pts = [to_local(obj.matrix_world @ v.co) for v in obj.data.vertices]
    tris = [[pts[i] for i in f.vertices] for f in obj.data.polygons]
    parts = []
    for tri in tris:
        if len({round(p[2], 3) for p in tri}) != 1 or tri[0][2] % 1 < 0.1:
            continue
        kpts = {(round(p[0], 3), round(p[1], 3)) for p in tri}
        faces = [tri]
        for other in parts[:]:
            if other[0] & kpts:
                parts.remove(other)
                kpts.update(other[0])
                faces.extend(other[1])
        parts.append((kpts, faces))

    extracted = []
    ordered = sorted(parts, key=lambda item: (min(abs(y) for _, y in item[0]), min(x for x, _ in item[0])))
    for fp_id, (kpts, faces) in enumerate(ordered):
        area = sum(
            abs((t[1][0] - t[0][0]) * (t[2][1] - t[0][1]) - (t[2][0] - t[0][0]) * (t[1][1] - t[0][1])) * 0.5
            for t in faces
        )
        if area < 12.0:
            continue
        edges = set()
        for tri in faces:
            ring = [(round(p[0], 3), round(p[1], 3)) for p in tri]
            for a, b in zip(ring, ring[1:] + ring[:1]):
                if (b, a) in edges:
                    edges.remove((b, a))
                else:
                    edges.add((a, b))
        adj = defaultdict(list)
        for a, b in edges:
            adj[a].append(b)
        loops = []
        rem = set(edges)
        while rem:
            a, b = next(iter(rem))
            rem.remove((a, b))
            loop = [a, b]
            while loop[-1] != loop[0]:
                cur = loop[-1]
                nxt = next(n for n in adj[cur] if (cur, n) in rem)
                rem.remove((cur, nxt))
                loop.append(nxt)
            loops.append(ensure_ccw(loop[:-1]))
        # Use outer hull loop by max area for each component.
        outer = max(loops, key=lambda r: signed_area(r))
        us = [p[0] for p in outer]
        vs = [p[1] for p in outer]
        extracted.append(
            {
                "fp_id": fp_id,
                "osm_height": round(faces[0][0][2], 2),
                "area": round(area, 1),
                "u_range": (round(min(us), 2), round(max(us), 2)),
                "v_range": (round(min(vs), 2), round(max(vs), 2)),
                "ring": [[u, v] for u, v in outer],
            }
        )
    return extracted


def build_corridors():
    """Define calibrated roads, crosswalks, markings, sidewalks, and courtyard plazas."""
    west_limit, east_limit = -206.0, ZOUMA_U[1]
    south_limit, north_limit = -195.0, 198.0

    # Walkable / drivable asphalt carriageway rectangles (u0, v0, u1, v1) - strictly pairwise disjoint
    # Xuedao St continues West across Qingshiqiao Ave to -206 and terminates East into Zouma St (T-junction).
    roads = [
        {"id": "xuedao_west", "u": [west_limit, QINGSHIQIAO_U[0]], "v": [-XUEDAO_CARRIAGEWAY_HALF, XUEDAO_CARRIAGEWAY_HALF]},
        {"id": "xuedao_east", "u": [QINGSHIQIAO_U[1], ZOUMA_U[0]], "v": [-XUEDAO_CARRIAGEWAY_HALF, XUEDAO_CARRIAGEWAY_HALF]},
        {"id": "qingshiqiao_ave", "u": [QINGSHIQIAO_U[0], QINGSHIQIAO_U[1]], "v": [south_limit, north_limit]},
        {"id": "zouma_st", "u": [ZOUMA_U[0], ZOUMA_U[1]], "v": [south_limit, north_limit]},
        {"id": "kaogu_st", "u": [KAOGU_U[0], KAOGU_U[1]], "v": [-165.0, -XUEDAO_CARRIAGEWAY_HALF]},
        {"id": "sw_alley", "u": [SW_ALLEY_U[0], SW_ALLEY_U[1]], "v": [-44.0, -XUEDAO_CARRIAGEWAY_HALF]},
        {"id": "north_mid_access", "u": [NORTH_MID_ACCESS_U[0], NORTH_MID_ACCESS_U[1]], "v": [XUEDAO_CARRIAGEWAY_HALF, 62.0]},
    ]

    # Walkable sidewalks & recessed forecourt/courtyard plazas
    north_runs = [(-206.0, QINGSHIQIAO_U[0]), (QINGSHIQIAO_U[1], NORTH_MID_ACCESS_U[0]), (NORTH_MID_ACCESS_U[1], ZOUMA_U[0])]
    south_runs = [(-206.0, QINGSHIQIAO_U[0]), (QINGSHIQIAO_U[1], SW_ALLEY_U[0]), (SW_ALLEY_U[1], KAOGU_U[0]), (KAOGU_U[1], ZOUMA_U[0])]

    sidewalks = []
    for u0, u1 in north_runs:
        sidewalks.append({"id": f"sw_n_{int(u0)}", "u": [u0, u1], "v": [XUEDAO_CARRIAGEWAY_HALF, SIDEWALK_OUTER], "z": 0.145, "curb": "south"})
    for u0, u1 in south_runs:
        sidewalks.append({"id": f"sw_s_{int(u0)}", "u": [u0, u1], "v": [-SIDEWALK_OUTER, -XUEDAO_CARRIAGEWAY_HALF], "z": 0.145, "curb": "north"})

    # Cross-street sidewalks & recessed plazas outside Xuedao sidewalks (strictly disjoint rectangles)
    cross_sidewalks = [
        # Qingshiqiao West & East sidewalks
        {"id": "qsq_w_s", "u": [-173.4, QINGSHIQIAO_U[0]], "v": [south_limit, -SIDEWALK_OUTER], "z": 0.145},
        {"id": "qsq_w_n", "u": [-173.4, QINGSHIQIAO_U[0]], "v": [SIDEWALK_OUTER, north_limit], "z": 0.145},
        {"id": "qsq_e_s", "u": [QINGSHIQIAO_U[1], -144.6], "v": [south_limit, -SIDEWALK_OUTER], "z": 0.145},
        {"id": "qsq_e_n", "u": [QINGSHIQIAO_U[1], -144.6], "v": [SIDEWALK_OUTER, north_limit], "z": 0.145},
        # Zouma St sidewalks (West split around Xuedao T-junction; East continuous past FP#00)
        {"id": "zm_w_s", "u": [146.8, ZOUMA_U[0]], "v": [south_limit, -SIDEWALK_OUTER], "z": 0.145},
        {"id": "zm_w_n", "u": [146.8, ZOUMA_U[0]], "v": [SIDEWALK_OUTER, north_limit], "z": 0.145},
        {"id": "zm_e_cont", "u": [ZOUMA_U[1], 169.2], "v": [south_limit, north_limit], "z": 0.145},
        # Kaogu St flanking sidewalks
        {"id": "kg_w", "u": [29.6, KAOGU_U[0]], "v": [-60.0, -SIDEWALK_OUTER], "z": 0.145},
        {"id": "kg_e", "u": [KAOGU_U[1], 44.0], "v": [-70.0, -SIDEWALK_OUTER], "z": 0.145},
        # Open forecourt plazas, compound yards & terraces between sidewalk and building frontages
        {"id": "plaza_qsq_nw", "u": [-206.0, -173.4], "v": [SIDEWALK_OUTER, 64.0], "z": 0.145},
        {"id": "plaza_sw_wangpo_apron", "u": [-116.0, SW_ALLEY_U[0]], "v": [-24.0, -SIDEWALK_OUTER], "z": 0.145},
        {"id": "plaza_sw_seafood_court", "u": [-144.6, -116.0], "v": [-36.5, -SIDEWALK_OUTER], "z": 0.145},
        {"id": "plaza_czy_yard", "u": [-85.9, -13.2], "v": [-52.0, -SIDEWALK_OUTER], "z": 0.145},
        {"id": "plaza_scst_court", "u": [44.0, 146.8], "v": [-68.0, -SIDEWALK_OUTER], "z": 0.145},
        {"id": "plaza_nw_fengapo", "u": [-144.6, -111.0], "v": [SIDEWALK_OUTER, 25.0], "z": 0.145},
        {"id": "plaza_nw_lane", "u": [-111.0, -102.1], "v": [SIDEWALK_OUTER, 32.0], "z": 0.145},
        {"id": "plaza_fp09_terrace", "u": [-102.1, -52.9], "v": [SIDEWALK_OUTER, 11.4], "z": 0.145},
        {"id": "plaza_edu_court", "u": [-52.9, NORTH_MID_ACCESS_U[0]], "v": [SIDEWALK_OUTER, 40.0], "z": 0.145},
        {"id": "plaza_fp07_apron", "u": [NORTH_MID_ACCESS_U[1], 70.4], "v": [SIDEWALK_OUTER, 13.0], "z": 0.145},
        {"id": "plaza_fp01_terrace", "u": [70.4, 98.1], "v": [SIDEWALK_OUTER, 11.0], "z": 0.145},
        {"id": "plaza_ne_gap", "u": [98.1, 107.9], "v": [SIDEWALK_OUTER, 55.0], "z": 0.145},
        {"id": "plaza_fp02_apron", "u": [107.9, 146.8], "v": [SIDEWALK_OUTER, 11.2], "z": 0.145},
    ]

    # Parallel parking bay spans along North and South curbs (avoiding intersections, alleys, crosswalks)
    parking_bays = [
        {"side": 1, "u": [-141.0, -113.0]},
        {"side": 1, "u": [-101.0, -55.0]},
        {"side": 1, "u": [-44.0, -4.0]},
        {"side": 1, "u": [10.0, 62.0]},
        {"side": 1, "u": [74.0, 138.0]},
        {"side": -1, "u": [-141.0, -116.0]},
        {"side": -1, "u": [-84.0, -16.0]},
        {"side": -1, "u": [-12.0, 28.0]},
        {"side": -1, "u": [50.0, 140.0]},
    ]

    crosswalks = [
        # Xuedao main E-W crossings (11 stripes spanning v = -5.4 .. +5.4)
        {"id": "cw_qsq_e", "axis": "u", "pos": -146.5, "span": [-5.2, 5.2], "width": 3.4},
        {"id": "cw_mid", "axis": "u", "pos": 2.4, "span": [-5.2, 5.2], "width": 3.2},
        {"id": "cw_kaogu_e", "axis": "u", "pos": 45.8, "span": [-5.2, 5.2], "width": 3.4},
        {"id": "cw_zouma_w", "axis": "u", "pos": 147.8, "span": [-5.2, 5.2], "width": 3.4},
        {"id": "cw_qsq_w", "axis": "u", "pos": -172.0, "span": [-5.2, 5.2], "width": 3.4},
        # Cross-street crossings
        {"id": "cw_qsq_n", "axis": "v", "pos": 8.0, "span": [-169.2, -148.8], "width": 3.8},
        {"id": "cw_qsq_s", "axis": "v", "pos": -8.0, "span": [-169.2, -148.8], "width": 3.8},
        {"id": "cw_zouma_n", "axis": "v", "pos": 8.0, "span": [150.6, 165.4], "width": 3.4},
        {"id": "cw_zouma_s", "axis": "v", "pos": -8.0, "span": [150.6, 165.4], "width": 3.4},
        {"id": "cw_kaogu_mouth", "axis": "v", "pos": -7.3, "span": [31.6, 41.9], "width": 2.8},
    ]

    return {
        "carriagewayHalfWidth": XUEDAO_CARRIAGEWAY_HALF,
        "sidewalkOuterOffset": SIDEWALK_OUTER,
        "treeLineOffset": TREE_LINE_V,
        "parkingBayLineOffset": PARKING_BAY_LINE_V,
        "parkingCarCenterOffset": PARKING_CAR_V,
        "qingshiqiaoU": list(QINGSHIQIAO_U),
        "zoumaU": list(ZOUMA_U),
        "kaoguU": list(KAOGU_U),
        "swAlleyU": list(SW_ALLEY_U),
        "northMidAccessU": list(NORTH_MID_ACCESS_U),
        "roads": roads,
        "sidewalks": sidewalks,
        "crossSidewalks": cross_sidewalks,
        "parkingBays": parking_bays,
        "crosswalks": crosswalks,
    }


def make_building(
    bid,
    ring,
    floors,
    color,
    archetype,
    *,
    confidence="calibrated_anchor",
    base_z=0.0,
    floor_height=3.25,
    ground_height=4.4,
    edge_specs=None,
    terrace=None,
    notes="",
    osm_id=None,
):
    ccw = ensure_ccw(ring)
    assert_tessellates(ccw, bid)
    height = round(ground_height + floor_height * max(0, floors - 1), 2)
    return {
        "id": bid,
        "osmFpId": osm_id,
        "confidence": confidence,
        "archetype": archetype,
        "color": color,
        "floors": floors,
        "baseZ": round(base_z, 3),
        "groundHeight": round(ground_height, 2),
        "floorHeight": round(floor_height, 2),
        "height": height,
        "ring": [[round(u, 3), round(v, 3)] for u, v in ccw],
        "edgeSpecs": edge_specs or [],
        "terrace": terrace,
        "notes": notes,
    }


def calibrate_foreground_edge(ring, *, min_v=None, max_v=None):
    """Push only the street-facing vertices past GPS drift out to the calibrated sidewalk setback."""
    out = []
    for u, v in ring:
        nv = v
        if min_v is not None and v < min_v and v > 0:
            nv = min_v
        if max_v is not None and v > max_v and v < 0:
            nv = max_v
        out.append((u, nv))
    return ensure_ccw(out)


def build_buildings(extracted):
    by_id = {fp["fp_id"]: fp for fp in extracted}
    consumed_osm_ids = set()
    buildings = []

    def take(fp_id):
        consumed_osm_ids.add(fp_id)
        return [(p[0], p[1]) for p in by_id[fp_id]["ring"]]

    # 1.青石桥市场 (FP#08): North-West quadrant across the 22 m 4-way Qingshiqiao Ave!
    fp8 = clamp_ring_halfspace(take(8), max_u=-172.0, min_v=10.4)
    # Trim any vertex at v < 10.4 cleanly while keeping NW diagonal wing intact
    buildings.append(
        make_building(
            "QSQ-MARKET",
            fp8,
            floors=3,
            color="e6dfcd",
            archetype="qingshiqiao_market",
            ground_height=4.45,
            floor_height=3.95,
            osm_id=8,
            confidence="verified",
            notes="NW corner complex across 22m Qingshiqiao Ave; leaves Xuedao West completely open.",
            edge_specs=[
                {
                    "match": {"v_max": 12.0, "normal_dir": [0.0, -1.0]},
                    "role": "storefront",
                    "store": "mall",
                    "bays": ["xinmao_seafood", "lidoutang_seafood", "blank_charcoal"],
                },
                {
                    "match": {"u_min": -177.0, "normal_dir": [1.0, 0.0]},
                    "role": "market_east",
                    "store": "mall",
                    "bays": [
                        "blank_charcoal",
                        "xinmao_seafood",
                        "blank_charcoal",
                        "blank_travertine",
                        "lidoutang_seafood",
                        "blank_charcoal",
                        "blank_wood",
                        "blank_charcoal",
                    ],
                },
            ],
        )
    )
    # 15F high-rise tower behind Qingshiqiao Market + SW corner context across Qingshiqiao Ave (visible in f-0226 / f-0221)
    buildings.append(
        make_building(
            "QSQ-NW-TOWER",
            rect_ccw(-204.0, 32.0, -182.0, 56.0),
            floors=15,
            color="c1b6a9",
            archetype="tower",
            floor_height=3.55,
            ground_height=4.5,
            confidence="calibrated_anchor",
            notes="Tall light-stone residential tower rising directly behind Qingshiqiao Market in f-0221 & f-0226.",
        )
    )
    buildings.append(
        make_building(
            "QSQ-SW-BLOCK",
            rect_ccw(-204.0, -48.0, -175.0, -11.5),
            floors=7,
            color="c8bfb0",
            archetype="bay_residential",
            confidence="unverified_mass",
            notes="SW quadrant corner massing across Qingshiqiao South Ave.",
        )
    )

    # 2. SW Stepped Market & Seafood Courtyard (FP#10: u=[-144.2, -93.2])
    # Real 9-vertex OSM L-step polygon! East wing front at v=-11.2, West rear step + corner 71号豆汤饭/美味轩 wing
    fp10 = clamp_ring_halfspace(take(10), min_u=-144.2, max_u=-93.25)
    # Recalibrate main front step subtly so 王婆海鲜码头 wraps cleanly at u=-115.4
    fp10_cal = []
    for u, v in fp10:
        if u > -117.0 and v > -13.0:
            fp10_cal.append((u, -11.2 if abs(v + 12.0) < 2.0 else v))
        else:
            fp10_cal.append((u, v))
    fp10_cal = ensure_ccw(fp10_cal)
    buildings.append(
        make_building(
            "XD-S13-MARKET",
            fp10_cal,
            floors=3,
            color="ceb799",
            archetype="stepped_retail",
            osm_id=10,
            ground_height=4.35,
            floor_height=3.15,
            confidence="verified",
            notes="Real 9-vertex stepped footprint east of Qingshiqiao South & west of 7.3m SW vehicle alley.",
            edge_specs=[
                {
                    "match": {"u_min": -117.0, "v_min": -13.5, "normal_dir": [0.0, 1.0]},
                    "role": "storefront",
                    "store": "market",
                    "bays": ["pengpengma", "yibin_bbq", "caoshi", "leshan_bbq", "wangpo_1"],
                },
                {
                    "match": {"u_min": -117.0, "u_max": -114.0, "normal_dir": [-1.0, 0.0]},
                    "role": "storefront",
                    "store": "market",
                    "bays": ["blank_wood", "wangpo_2", "blank_charcoal"],
                },
                {
                    "match": {"v_min": -38.0, "v_max": -35.0, "normal_dir": [0.0, 1.0]},
                    "role": "storefront",
                    "store": "market",
                    "bays": ["meiweixuan", "blank_travertine", "doutangfan", "blank_charcoal"],
                },
            ],
        )
    )
    # Corner 2F pavilion inside SW recessed seafood courtyard facing N/NW (`71号豆汤饭` upper + `美味轩` lower, f-0221)
    buildings.append(
        make_building(
            "XD-S13-71DTF",
            rect_ccw(-141.5, -28.0, -122.0, -17.5),
            floors=2,
            color="b65d49",
            archetype="stepped_retail",
            ground_height=4.2,
            floor_height=3.2,
            confidence="verified",
            notes="Recessed corner 2F dining hall (`美味轩` 1F + `71号豆汤饭` 2F) inside FP#10's deep tiled forecourt.",
            terrace={"v_front": -17.5, "depth": 1.6, "height": 0.56, "steps": 4},
            edge_specs=[
                {
                    "match": {"v_min": -18.5, "normal_dir": [0.0, 1.0]},
                    "role": "storefront",
                    "store": "market",
                    "bays": ["blank_charcoal", "meiweixuan", "blank_wood"],
                    "upper_sign": {"cell": "doutangfan", "z": 5.55, "h": 1.45, "span": [0.14, 0.86]},
                }
            ],
        )
    )

    # 3. 创·智院 Walled Residential Blocks (FP#05 & FP#04, behind brick cultural wall at v=-9.55)
    fp5 = calibrate_foreground_edge(take(5), max_v=-12.8)
    buildings.append(
        make_building(
            "XD-S11-RES",
            fp5,
            floors=6,
            color="c5ac92",
            archetype="bay_residential",
            osm_id=5,
            floor_height=3.18,
            ground_height=4.35,
            confidence="verified",
            notes="6F residential block behind west half of Chuangzhiyuan cultural wall; separated from S13 by 7.3m SW alley.",
        )
    )
    fp4 = calibrate_foreground_edge(clamp_ring_halfspace(take(4), max_u=-13.2), max_v=-12.6)
    buildings.append(
        make_building(
            "XD-S08-RES",
            fp4,
            floors=7,
            color="dbc8b4",
            archetype="bay_residential",
            osm_id=4,
            floor_height=3.18,
            ground_height=4.35,
            confidence="verified",
            notes="7F residential block behind east half of Chuangzhiyuan cultural wall, leaving real 2.1m gate gap at u=-40.",
        )
    )

    # 4. Mid-South Commercial & Hotel Block West of 考古街 (rear OSM FP#13 + 3 video-verified streetfront wings)
    fp13 = clamp_ring_halfspace(take(13), max_u=29.5)
    buildings.append(
        make_building(
            "XD-S-REAR13",
            fp13,
            floors=5,
            color="c6bbae",
            archetype="office",
            osm_id=13,
            floor_height=3.28,
            ground_height=4.4,
            confidence="calibrated_anchor",
            notes="Real OSM rear courtyard wing behind Taolin / Yuangong / Wona streetfront buildings.",
        )
    )
    buildings.append(
        make_building(
            "S-WONA",
            rect_ccw(-13.0, -20.2, 1.5, -9.65),
            floors=5,
            color="babec0",
            archetype="hotel_portico",
            floor_height=3.45,
            ground_height=4.5,
            confidence="verified",
            notes="西旅万澳酒店 5F front wing with projecting dark entrance canopy.",
            edge_specs=[
                {
                    "match": {"normal_dir": [0.0, 1.0]},
                    "role": "storefront",
                    "store": "hotel",
                    "bays": ["blank_charcoal", "wona_wing", "wona_hotel", "wona_wing"],
                    "portico": {"reach": 2.82, "z": 3.04, "span": [0.1, 0.92]},
                }
            ],
        )
    )
    buildings.append(
        make_building(
            "S-YUANGONG",
            rect_ccw(1.5, -20.2, 14.5, -9.55),
            floors=5,
            color="dbd6ce",
            archetype="vertical_fin_commercial",
            floor_height=3.45,
            ground_height=4.5,
            confidence="verified",
            notes="缘贡川菜馆 crisp off-white vertical-fin facade (f-0095).",
            edge_specs=[
                {
                    "match": {"normal_dir": [0.0, 1.0]},
                    "role": "storefront",
                    "store": "market",
                    "bays": ["blank_wood", "yuangong", "blank_travertine"],
                }
            ],
        )
    )
    buildings.append(
        make_building(
            "S-TAOLIN",
            rect_ccw(14.5, -20.2, 29.5, -9.65),
            floors=6,
            color="c89884",
            archetype="arched_commercial",
            floor_height=3.45,
            ground_height=4.5,
            confidence="verified",
            notes="饕林·小河帮川菜 6F arched salmon facade directly WEST of Kaogu St (f-0072 & f-0355).",
            edge_specs=[
                {
                    "match": {"normal_dir": [0.0, 1.0]},
                    "role": "storefront",
                    "store": "arches",
                    "bays": ["taolin_1", "blank_charcoal", "taolin_2", "blank_charcoal"],
                },
                {
                    "match": {"normal_dir": [1.0, 0.0]},
                    "role": "storefront",
                    "store": "arches",
                    "bays": ["blank_charcoal", "taolin_1"],
                },
            ],
        )
    )

    # 5. 四川省科学技术厅 Deep Ginkgo Compound (u=[44.2, 148.5], buildings set 20..50 m back!)
    fp12 = clamp_ring_halfspace(take(12), min_u=138.0, max_u=146.5, max_v=-19.8)
    buildings.append(
        make_building(
            "SCST-EAST-WING",
            fp12,
            floors=4,
            color="d9bfaf",
            archetype="office",
            osm_id=12,
            floor_height=3.45,
            ground_height=4.4,
            confidence="verified",
            notes="SCST East courtyard wing (OSM 11.16m+ height).",
        )
    )
    fp21 = take(21)
    buildings.append(
        make_building(
            "SCST-ROTUNDA",
            fp21,
            floors=5,
            color="ded4c4",
            archetype="rotunda_office",
            osm_id=21,
            floor_height=3.6,
            ground_height=4.68,
            confidence="verified",
            notes="15-vertex SCST courtyard cylindrical glass/stone hall seen behind yellow ginkgos in f-0020.",
        )
    )
    fp25 = take(25)
    buildings.append(
        make_building(
            "SCST-MAIN-SLAB",
            fp25,
            floors=7,
            color="d5c2b2",
            archetype="office",
            osm_id=25,
            floor_height=3.62,
            ground_height=4.4,
            confidence="verified",
            notes="7F (26.16m OSM) main Science & Technology Department slab 50m back from street.",
        )
    )

    # 6. North Side (West -> East)
    # FP#11: NW deeply recessed 5F compound with tiled forecourt
    fp11 = clamp_ring_halfspace(take(11), min_u=-144.3, max_u=-111.0, min_v=14.8)
    buildings.append(
        make_building(
            "XD-N-NW11",
            fp11,
            floors=5,
            color="c5b398",
            archetype="stepped_retail",
            osm_id=11,
            floor_height=3.2,
            ground_height=4.4,
            confidence="verified",
            notes="14-vertex NW courtyard compound behind 5.4m tiled forecourt plaza.",
            edge_specs=[
                {
                    "match": {"v_max": 17.0, "normal_dir": [0.0, -1.0]},
                    "role": "storefront",
                    "store": "retail",
                    "bays": ["fengapo", "blank_travertine", "yanjiu", "bafangyuan", "blank_charcoal"],
                }
            ],
        )
    )
    # FP#09: Raised 4-step terrace block (u=[-102.1, -52.9], v=[11.2, 23.0])
    fp9 = calibrate_foreground_edge(take(9), min_v=11.4)
    buildings.append(
        make_building(
            "XD-N-TERRACE09",
            fp9,
            floors=6,
            color="a29385",
            archetype="bay_residential",
            osm_id=9,
            base_z=0.48,
            floor_height=3.18,
            ground_height=4.3,
            confidence="verified",
            terrace={"v_front": 11.4, "depth": 1.85, "height": 0.48, "steps": 4},
            notes="6F block on 4-step raised sidewalk terrace (f-0315 & f-0250).",
            edge_specs=[
                {
                    "match": {"normal_dir": [0.0, -1.0]},
                    "role": "storefront",
                    "store": "retail",
                    "bays": [
                        "bukou_massage",
                        "sanli_hotel",
                        "shuijingshi",
                        "jinlong",
                        "hongfa_glass",
                        "zhushi_hardware",
                        "shidaimeishi",
                        "tiane_laundry",
                        "deyou",
                    ],
                }
            ],
        )
    )
    # FP#03 & FP#16: 18-vertex U-courtyard Education Dept / Smart Brain Center wrapping inner courtyard building
    fp3 = calibrate_foreground_edge(take(3), min_v=11.6)
    buildings.append(
        make_building(
            "XD-N-EDU03",
            fp3,
            floors=6,
            color="c7afa2",
            archetype="office_colonnade",
            osm_id=3,
            floor_height=3.55,
            ground_height=4.5,
            confidence="verified",
            notes="18-vertex U-shaped courtyard building for 四川省教育厅 / 智慧教育大脑运行指挥中心 (f-0385).",
            edge_specs=[
                {
                    "match": {"v_max": 14.0, "normal_dir": [0.0, -1.0]},
                    "role": "colonnade",
                }
            ],
        )
    )
    fp16 = take(16)
    buildings.append(
        make_building(
            "XD-N-EDU-INNER",
            fp16,
            floors=4,
            color="aca6a0",
            archetype="stepped_retail",
            osm_id=16,
            floor_height=3.2,
            ground_height=4.3,
            confidence="calibrated_anchor",
            notes="Inner courtyard building visible through 四川省教育报刊社 portal gate.",
        )
    )
    # FP#07: Mid-East Modern Grid Corner & Office Wing (u=[5.6, 65.3])
    fp7 = calibrate_foreground_edge(clamp_ring_halfspace(take(7), min_u=5.6, max_u=65.3), min_v=10.6)
    buildings.append(
        make_building(
            "XD-N-EAST07",
            fp7,
            floors=6,
            color="d5d2cc",
            archetype="grid_office",
            osm_id=7,
            floor_height=3.5,
            ground_height=4.5,
            confidence="verified",
            notes="Light-stone modern grid corner east of 6.3m mid-North access lane (f-0385 center).",
            edge_specs=[
                {
                    "match": {"u_max": 27.0, "normal_dir": [0.0, -1.0]},
                    "role": "storefront",
                    "store": "hotel",
                    "bays": ["jinhuang_tea", "blank_travertine", "huigui_beauty", "blank_travertine"],
                }
            ],
        )
    )
    # FP#01 & FP#14: 3F Sandstone Ribbon Podium on 5-step terrace + 9F Rear Tower
    fp1 = calibrate_foreground_edge(take(1), min_v=10.35)
    # Ensure minimum 7.6m podium depth
    fp1 = [(u, max(v, 18.0) if v > 13.0 else v) for u, v in fp1]
    buildings.append(
        make_building(
            "XD-N-PODIUM01",
            ensure_ccw(fp1),
            floors=3,
            color="d0b794",
            archetype="sandstone_ribbon",
            osm_id=1,
            base_z=0.56,
            floor_height=3.75,
            ground_height=4.4,
            confidence="verified",
            terrace={"v_front": 10.35, "depth": 1.0, "height": 0.56, "steps": 5},
            notes="3F warm sandstone ribbon-window podium on 5-step sidewalk terrace (f-0002 right).",
            edge_specs=[
                {
                    "match": {"normal_dir": [0.0, -1.0]},
                    "role": "storefront",
                    "store": "corner",
                    "bays": ["sports_lottery", "sorona", "xingaobang", "lifa_tools", "huaman", "laolinju"],
                }
            ],
        )
    )
    fp14 = take(14)
    buildings.append(
        make_building(
            "XD-N-TOWER14",
            fp14,
            floors=9,
            color="c5bbb0",
            archetype="office",
            osm_id=14,
            floor_height=3.45,
            ground_height=4.5,
            confidence="calibrated_anchor",
            notes="Recessed 9F building rising directly behind 3F sandstone podium FP#01.",
        )
    )
    # FP#02: North-East 7F block + dark charcoal corner wing at Zouma St (u=[107.9, 146.5])
    fp2_raw = take(2)
    # Extend East edge cleanly to 146.2 (leaving Zouma St West sidewalk at 146.8 clear) & calibrate front to v=10.3
    fp2_cal = []
    for u, v in fp2_raw:
        nu = 146.2 if u > 130.0 else u
        nv = 10.3 if v < 15.0 else v
        fp2_cal.append((nu, nv))
    buildings.append(
        make_building(
            "XD-N-EAST02",
            ensure_ccw(fp2_cal),
            floors=7,
            color="b9a99b",
            archetype="sandstone_ribbon",
            osm_id=2,
            floor_height=3.4,
            ground_height=4.45,
            confidence="verified",
            notes="NE 7F apartment/commercial block extending to Zouma St intersection with dark-stone NE wing (f-0518).",
            edge_specs=[
                {
                    "match": {"normal_dir": [0.0, -1.0]},
                    "role": "storefront",
                    "store": "retail",
                    "bays": [
                        "blank_travertine",
                        "deyou",
                        "print_green",
                        "jinhua_dental",
                        "kuaiyin_ad",
                        "kaisuo_hardware",
                        "liunuo_dessert",
                        "yuxu_qingbai",
                    ],
                }
            ],
        )
    )

    # 7. Remaining real OSM footprints (second-row residential + East Zouma high-rises + outer blocks),
    # automatically clipped outside every calibrated road/sidewalk corridor!
    palette = ["c5b7a8", "d2cabd", "bdbcb7", "c7bcae", "b8b4ac"]
    for fp in extracted:
        fid = fp["fp_id"]
        if fid in consumed_osm_ids:
            continue
        ring = [(p[0], p[1]) for p in fp["ring"]]
        # Clip away from Zouma St (146.8..169.5) and Qingshiqiao Ave (-173.4..-144.6) and Kaogu St (29.5..44.0 if v<0)
        u0, u1 = fp["u_range"]
        v0, v1 = fp["v_range"]
        if u0 < -144.4 and u1 > -173.5:
            if u0 < -160:
                ring = clamp_ring_halfspace(ring, max_u=-173.6)
            else:
                ring = clamp_ring_halfspace(ring, min_u=-144.4)
        if ring and u0 < 169.5 and u1 > 146.8:
            if u1 > 168.0:
                ring = clamp_ring_halfspace(ring, min_u=169.6)
            else:
                ring = clamp_ring_halfspace(ring, max_u=146.6)
        if ring and v0 < 0 and u0 < 44.2 and u1 > 29.4:
            if (u0 + u1) * 0.5 > 36.8:
                ring = clamp_ring_halfspace(ring, min_u=44.2)
            else:
                ring = clamp_ring_halfspace(ring, max_u=29.4)
        if not ring or signed_area(ring) < 16.0:
            continue

        osm_h = fp["osm_height"]
        if osm_h >= 24.0:
            floors = max(7, round((osm_h - 4.4) / 3.55) + 1)
            arch = "tower"
        elif osm_h >= 10.0:
            floors = max(3, round((osm_h - 4.4) / 3.5) + 1)
            arch = "office"
        else:
            floors = 4 + (fid * 3) % 4  # 4..7F calibrated district massing matching Chengdu inner blocks
            arch = "bay_residential" if v1 < -15 else "office"

        h_m = round(4.4 + 3.45 * (floors - 1), 2)
        buildings.append(
            make_building(
                f"OSM-FP{fid:02d}",
                ring,
                floors=floors,
                color=palette[fid % len(palette)],
                archetype=arch,
                osm_id=fid,
                floor_height=3.45,
                ground_height=4.4,
                confidence="unverified_mass" if abs(v0) > 55 and abs(v1) > 55 else "calibrated_anchor",
                notes=f"Preserved real OSM footprint FP#{fid:02d} (osm_h={osm_h:.2f}m, rendered {h_m:.1f}m).",
            )
        )

    return buildings


def build_streetfront_features():
    """Courtyard walls, iron fences, gatehouses, cultural wall, rotunda drum, turret, trees & signs."""
    return {
        "qingshiqiaoTurret": {
            "center": [-175.2, 13.6],
            "radius": 4.2,
            "baseZ": 0.16,
            "topZ": 12.35,
            "floors": 3,
            "signCell": "qingshiqiao_turret",
            "signCenterAngleDeg": 135.0,  # Faces SE directly across 4-way Qingshiqiao intersection into Xuedao St
            "signArcDeg": 36.0,
        },
        "scstCompound": {
            "wallV": -9.55,
            "uSpan": [44.2, 148.0],
            "westCornerGateU": [44.2, 50.8],
            "fenceSpansU": [[50.8, 67.5], [77.5, 87.5], [116.5, 147.8]],
            "mainGatehouseU": [67.5, 77.5],
            "graniteSignWallU": [87.5, 116.5],
            "graniteSignCell": "scst_wall",
            "rotundaDrum": {"center": [110.4, -36.5], "radius": 6.4, "baseZ": 4.68, "topZ": 22.8, "floors": 5},
            "rotundaCanopy": {"centerU": 110.4, "vSpan": [-31.0, -21.0], "width": 11.5, "height": 6.2},
            "ginkgosUV": [
                [56.0, -15.5], [64.0, -16.2], [75.0, -17.5], [85.0, -16.0],
                [95.0, -15.0], [105.0, -15.8], [118.0, -16.2], [128.0, -15.5],
                [135.0, -17.0], [60.0, -28.0], [82.0, -29.0], [126.0, -27.5],
            ],
        },
        "chuangzhiyuanWall": {
            "wallV": -9.55,
            "westWallU": [-85.6, -41.4],
            "gatehouseU": [-41.4, -38.6],
            "eastWallU": [-38.6, -13.4],
            "sloganSpanU": [-38.6, -24.5],
        },
        "educationCompound": {
            "portalGateU": [-52.9, -45.6],
            "portalV": 10.1,
            "portalCell": "edu_press",
            "hedgeWallU": [-45.3, -1.3],
            "hedgeWallV": 9.55,
            "leftSign": {"cell": "edu_brain_left", "u": -35.8, "w": 18.6},
            "rightSign": {"cell": "edu_brain_right", "u": -14.2, "w": 24.4},
            "plaquePierU": -44.6,
            "stairUs": [-43.4, -5.8],
        },
        "nwCourtyardPortal": {"u": [-111.0, -102.1], "v": 11.2, "height": 3.7},
        "dragonForecourtArch": {"u": [-117.5, -114.8], "v": -13.8, "height": 4.1},
        "roadSigns": [
            {"u": 75.5, "side": -1, "cell": "road_sign_xuedao_south"},
            {"u": 112.0, "side": 1, "cell": "road_sign_xuedao"},
            {"u": -128.0, "side": -1, "cell": "road_sign_xuedao_south"},
            {"u": 43.2, "side": -1, "v": -6.8, "cell": "road_sign_kaogu", "facing": "north"},
        ],
    }


def validate_plan(plan):
    """Fail loudly if any building overlaps road lanes, sidewalks, or cross-streets."""
    corridors = plan["corridors"]
    clearance_boxes = []
    # Main Xuedao Street carriageway + sidewalks (west across Qingshiqiao Ave, east into Zouma St T-junction)
    clearance_boxes.append(("xuedao_street", -206.0, -9.2, ZOUMA_U[1], 9.2))
    # Cross-streets & alleys
    q0, q1 = corridors["qingshiqiaoU"]
    clearance_boxes.append(("qingshiqiao_ave", q0 - 2.0, -195.0, q1 + 2.0, 198.0))
    z0, z1 = corridors["zoumaU"]
    clearance_boxes.append(("zouma_st", z0 - 2.0, -195.0, z1 + 2.0, 198.0))
    k0, k1 = corridors["kaoguU"]
    clearance_boxes.append(("kaogu_st", k0 - 1.2, -165.0, k1 + 1.2, 0.0))
    s0, s1 = corridors["swAlleyU"]
    clearance_boxes.append(("sw_alley", s0 + 0.1, -44.0, s1 - 0.1, 0.0))
    m0, m1 = corridors["northMidAccessU"]
    clearance_boxes.append(("north_mid_access", m0 + 0.1, 0.0, m1 - 0.1, 60.0))

    for b in plan["buildings"]:
        ring = b["ring"]
        assert_tessellates(ring, b["id"])
        us = [p[0] for p in ring]
        vs = [p[1] for p in ring]
        samples = list(ring) + [((ring[i][0] + ring[(i + 1) % len(ring)][0]) * 0.5, (ring[i][1] + ring[(i + 1) % len(ring)][1]) * 0.5) for i in range(len(ring))]
        # Also test interior centroid / grid inside bounding box
        cx = sum(us) / len(us)
        cy = sum(vs) / len(vs)
        if point_in_poly(cx, cy, ring):
            samples.append((cx, cy))
        for cname, c_u0, c_v0, c_u1, c_v1 in clearance_boxes:
            if max(us) <= c_u0 or min(us) >= c_u1 or max(vs) <= c_v0 or min(vs) >= c_v1:
                continue
            for su, sv in samples:
                assert not (c_u0 + 0.05 < su < c_u1 - 0.05 and c_v0 + 0.05 < sv < c_v1 - 0.05), (
                    f"Building {b['id']} sample ({su:.2f}, {sv:.2f}) intrudes into corridor {cname} [{c_u0},{c_u1}]x[{c_v0},{c_v1}]"
                )
    for label, group in (("roads", corridors["roads"]), ("sidewalks", corridors["sidewalks"] + corridors["crossSidewalks"])):
        for i in range(len(group)):
            a = group[i]
            au0, au1 = a["u"]
            av0, av1 = a["v"]
            for j in range(i + 1, len(group)):
                b = group[j]
                bu0, bu1 = b["u"]
                bv0, bv1 = b["v"]
                if min(au1, bu1) - max(au0, bu0) > 1e-3 and min(av1, bv1) - max(av0, bv0) > 1e-3:
                    raise AssertionError(f"Coplanar {label} overlap between {a['id']} and {b['id']}")
    print(f"Verified {len(plan['buildings'])} building polygons clear all {len(clearance_boxes)} calibrated corridors and zero coplanar road/sidewalk overlaps.")


def main():
    extracted = extract_osm_footprints()
    corridors = build_corridors()
    buildings = build_buildings(extracted)
    features = build_streetfront_features()
    source_sha = hashlib.sha256(SOURCE_GLB.read_bytes()).hexdigest()

    plan = {
        "schemaVersion": "reworld.period-plan.v1",
        "place": "chengdu-xuedao",
        "era": "2026",
        "coordinateFrame": {
            "slope": SLOPE,
            "k": round(K, 10),
            "note": "u: metres East along Xuedao centerline; v: metres North across street; h: metres up",
        },
        "eraCompatibility": {
            "anchorSources": [
                {"id": "osm_footprints_2026", "path": "studio/xuedao.glb", "sha256": source_sha},
                {"id": "first_party_video_metrology", "file": "IMG_5674.mov", "durationSec": 521.55, "fxPx1080p": 1638.1},
            ],
            "confidenceTiers": {
                "verified": "Geometry & ground-floor signage verified against first-party street video frames",
                "calibrated_anchor": "Spatial footprint anchored from cadastral/OSM polygons and video-calibrated setbacks",
                "unverified_mass": "Surrounding urban massing preserved for bird's-eye context (pending field verification)",
            },
            "historicalExtensionNote": "Earlier eras (e.g. era='1926') supply the exact same JSON structure from georeferenced historical maps + archival photo typology.",
        },
        "corridors": corridors,
        "buildings": buildings,
        "streetfrontFeatures": features,
    }
    validate_plan(plan)
    OUT_PLAN.write_text(json.dumps(plan, ensure_ascii=False, indent=2) + "\n")
    print(f"Wrote {OUT_PLAN} ({OUT_PLAN.stat().st_size} bytes, {len(buildings)} buildings)")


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
