"""Validate VST-153 deterministic PeriodPlan build, corridor metrology, UV uprightness, and render 12 views."""
import gzip
import hashlib
import json
import math
import os
import struct
import subprocess
import sys
import tempfile
from pathlib import Path

import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "output/v153-photo-renders"
PACKAGE = ROOT / "public/xuedao-photo.glb.gz"
PLAN_PATH = ROOT / "model/xuedao_plan_2026.json"
SLOPE = 0.655
K = math.hypot(1.0, SLOPE)
UP = Vector((0.0, 0.0, 1.0))

# 12 viewpoints matching bird's-eye overview & key walking video frames (u East, v North, z up).
VIEWS = [
    ("overview", (-18, -105, 235), (-10, 0, 0)),
    ("east-gate", (142, -1.5, 1.85), (105, 4.0, 4.2)),
    ("east-court", (128, 3.0, 1.85), (100, -22.0, 6.2)),
    ("kaogu-junction", (56, 3.2, 1.85), (26, -12.0, 3.8)),
    ("hotel-mid", (22, 3.0, 1.85), (-14, -12.0, 4.2)),
    ("culture-wall", (-18, 3.2, 1.85), (-48, -15.0, 5.0)),
    ("sw-alley-market", (-82, 3.0, 1.85), (-124, -15.0, 4.2)),
    ("qingshiqiao-4way", (-134, -3.5, 1.95), (-180, 18.0, 7.5)),
    ("nw-shops", (-112, -3.0, 1.85), (-72, 12.0, 4.2)),
    ("edu-courtyard", (-38, -3.0, 1.85), (-8, 14.0, 5.2)),
    ("ne-podium", (66, -3.5, 1.85), (106, 14.0, 5.5)),
    ("centerline-walk", (24, 0.0, 1.75), (-52, 0.0, 2.2)),
]


def point(u, v, h):
    return Vector(((u + SLOPE * v) / K, (v - SLOPE * u) / K, h))


def rebuild():
    hashes = []
    for i in range(2):
        with (OUT / f"build-{i + 1}.log").open("w") as log:
            subprocess.run(
                [sys.executable, "-u", "tasks/compile_xuedao_plan.py"],
                cwd=ROOT,
                stdout=log,
                stderr=subprocess.STDOUT,
                check=True,
            )
            subprocess.run(
                [sys.executable, "-u", "model/xuedao_photo.py"],
                cwd=ROOT,
                stdout=log,
                stderr=subprocess.STDOUT,
                check=True,
            )
        hashes.append(hashlib.sha256(PACKAGE.read_bytes()).hexdigest())
    print("Rebuild SHA-256", hashes, flush=True)
    assert hashes[0] == hashes[1], "Non-deterministic rebuild!"


def load_glb():
    packed = PACKAGE.read_bytes()
    data = gzip.decompress(packed)
    magic, version, size, length, kind = struct.unpack_from("<4sIII4s", data)
    assert (magic, version, size, kind) == (b"glTF", 2, len(data), b"JSON")
    doc = json.loads(data[20 : 20 + length])
    binary, tag = struct.unpack_from("<I4s", data, 20 + length)
    assert tag == b"BIN\0" and 28 + length + binary == size
    assert len(doc["buffers"]) == 1 and 0 <= binary - doc["buffers"][0]["byteLength"] < 4
    assert not any("uri" in item for item in doc["images"] + doc["buffers"])
    assert len(doc["images"]) == len(doc["textures"]) == 3
    assert all(i["mimeType"] == "image/jpeg" and "bufferView" in i for i in doc["images"])
    assert len(packed) < 5_000_000 and packed[4:8] == bytes(4)
    triangles = 0
    mapped = set()
    for node in doc["nodes"]:
        name = node["name"]
        for p in doc["meshes"][node["mesh"]]["primitives"]:
            assert p.get("mode", 4) == 4
            triangles += doc["accessors"][p["indices"]]["count"] // 3
            mat = doc["materials"][p["material"]]
            pbr = mat["pbrMetallicRoughness"]
            uv = [attr for attr in p["attributes"] if attr.startswith("TEXCOORD")]
            if name.startswith("signage_"):
                assert uv == ["TEXCOORD_0"], name
                mapped.add(pbr["baseColorTexture"]["index"])
            else:
                assert not uv and "baseColorTexture" not in pbr, name
            if name.startswith(("canopy", "awning")):
                assert mat.get("alphaMode", "OPAQUE") == "OPAQUE" and pbr["baseColorFactor"][3] == 1
    assert mapped == {0, 1, 2}, mapped
    print(
        "GLB",
        size,
        "gzip",
        len(packed),
        "sha256",
        hashlib.sha256(packed).hexdigest(),
        "images",
        len(mapped),
        "nodes",
        len(doc["nodes"]),
        "triangles",
        triangles,
        flush=True,
    )
    bpy.ops.wm.read_factory_settings(use_empty=True)
    with tempfile.TemporaryDirectory() as tmp:
        path = Path(tmp) / "review.glb"
        path.write_bytes(data)
        assert "FINISHED" in bpy.ops.import_scene.gltf(filepath=str(path))
    bpy.context.view_layer.update()


def bvh(objects):
    points, faces = [], []
    for obj in objects:
        offset = len(points)
        points.extend(obj.matrix_world @ v.co for v in obj.data.vertices)
        faces.extend(tuple(offset + i for i in f.vertices) for f in obj.data.polygons)
    return BVHTree.FromPolygons(points, faces, all_triangles=True)


def check_orientation():
    count = mirrored = inverted = 0
    for obj in bpy.context.scene.objects:
        if obj.type != "MESH" or not obj.data.uv_layers.active:
            continue
        mesh = obj.data
        uv = mesh.uv_layers.active.data
        for f in mesh.polygons:
            a, b, c = [obj.matrix_world @ mesh.vertices[i].co for i in f.vertices]
            t, s, r = [uv[i].uv for i in f.loop_indices]
            e1, e2 = b - a, c - a
            d1, d2 = s - t, r - t
            det = d1.x * d2.y - d2.x * d1.y
            assert abs(det) > 1e-10
            du = (e1 * d2.y - e2 * d1.y) / det
            dv = (e2 * d1.x - e1 * d2.x) / det
            normal = e1.cross(e2).normalized()
            assert abs(normal.z) < 1e-5
            mirrored += du.normalized().dot(UP.cross(normal)) < 0.9999
            inverted += dv.normalized().dot(UP) < 0.9999
            count += 1
    print("UV triangles", count, "mirrored", mirrored, "upside-down", inverted, flush=True)
    assert count > 0 and mirrored == 0 and inverted == 0


def check_true_corridor():
    meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    road_objs = [o for o in meshes if o.name == "road"]
    path_objs = [o for o in meshes if o.name == "path"]
    assert len(road_objs) == 1 and len(road_objs[0].data.materials) == 1
    assert len(path_objs) == 1 and len(path_objs[0].data.materials) == 1
    road = bvh(road_objs)
    path = bvh(path_objs)

    walls = [o for o in meshes if o.get("wall")]
    assert all(not o.name.startswith(("canopy", "awning", "lamp", "branch", "sign_")) for o in walls)
    collision = bvh(walls)

    def hit(tree, u, v):
        return tree.ray_cast(point(u, v, 950.0), (0.0, 0.0, -1.0))[0] is not None

    # 1. 11.6 m Xuedao carriageway check (u in [-144..+144], v in (-5.4, -3.2, 0.0, +3.2, +5.4))
    for v in (-5.4, -3.2, 0.0, 3.2, 5.4):
        u = -144.0
        while u <= 144.0:
            assert hit(road, u, v), f"Missing road surface at (u={u}, v={v})"
            if abs(v) <= 3.3:
                assert not hit(collision, u, v), f"Wall obstacle on driving lane at (u={u}, v={v})"
            u += 0.5

    # 2. Bilateral walkable sidewalks at v = +-7.8 m (stride 0.25 m -> 1,153 samples per side)
    for v in (-7.8, 7.8):
        u = -144.0
        samples = 0
        while u <= 144.0:
            assert not hit(collision, u, v), f"Sidewalk collision at (u={u}, v={v})"
            assert hit(path, u, v) or hit(road, u, v), f"Missing sidewalk/crossing at (u={u}, v={v})"
            samples += 1
            u += 0.25
        print(f"Sidewalk v={v:+.1f}m clear across {samples} samples", flush=True)

    # 3. Open 4-way West Qingshiqiao intersection (22 m N-S avenue & open West continuation)
    for u in (-167.0, -159.0, -151.0):
        for v in range(-80, 81):
            assert hit(road, u, float(v)) and not hit(collision, u, float(v)), f"Qingshiqiao blocked at ({u},{v})"
    for i in range(729):
        u = -200.0 + i * 0.5
        assert hit(road, u, 0.0) and not hit(collision, u, 0.0), f"Xuedao E-W centerline blocked at u={u}"
    print("Open 4-way Qingshiqiao intersection & West continuation verified clear.", flush=True)

    # 4. Side streets & alleys (Kaogu St, SW alley, Zouma St)
    for v in range(-90, -5):
        assert hit(road, 36.8, float(v)) and not hit(collision, 36.8, float(v)), f"Kaogu St blocked at v={v}"
    for v in range(-40, -5):
        assert hit(road, -89.5, float(v)) and not hit(collision, -89.5, float(v)), f"SW alley blocked at v={v}"
    for v in range(-80, 81):
        assert hit(road, 158.0, float(v)) and not hit(collision, 158.0, float(v)), f"Zouma St blocked at v={v}"

    # 5. Courtyard setbacks: SCST buildings >= 19.5 m south of street; Chuangzhiyuan residential behind brick wall
    buildings_bvh = bvh([o for o in meshes if o.name.startswith("building_")])
    for u in range(52, 136, 4):
        for v in (-12.0, -15.0, -18.0):
            assert not hit(buildings_bvh, float(u), float(v)), f"SCST courtyard building encroachment at ({u},{v})"
    for u in range(-84, -14, 4):
        for v in (-10.5, -11.5):
            assert not hit(buildings_bvh, float(u), float(v)), f"Chuangzhiyuan setback encroachment at ({u},{v})"

    # 6. Camera sightlines & trim-to-signage raycasts
    cars = bvh([o for o in meshes if o.name.startswith("parked_")])
    for label, eye, target in VIEWS:
        if eye[2] > 3.0:
            continue
        start = point(*eye)
        direction = point(*target) - start
        direction.z = 0.0
        direction.normalize()
        for j in range(-3, 4):
            ray = (direction + UP.cross(direction) * (0.095 * j) - UP * 0.18).normalized()
            assert cars.ray_cast(start, ray, 5.0)[0] is None, f"Car blocks {label}"

    trim = bvh(
        [
            o
            for o in meshes
            if o.name.startswith(("jamb_", "header_", "lintel_", "post_", "pier_", "belt_"))
        ]
    )
    samples = 0
    for o in meshes:
        if not o.name.startswith("signage_"):
            continue
        for f in o.data.polygons:
            a, b, c = [o.matrix_world @ o.data.vertices[i].co for i in f.vertices]
            normal = (b - a).cross(c - a).normalized()
            for i in range(1, 10, 2):
                for j in range(1, 10 - i, 2):
                    p = a + (b - a) * (i / 10.0) + (c - a) * (j / 10.0)
                    assert trim.ray_cast(p + normal * 0.16, -normal, 0.159)[0] is None, (o.name, p)
                    samples += 1
    print(f"All side streets, courtyards, sightlines & {samples} signage trim checks passed.", flush=True)


def render_views():
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 6
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 3
    scene.render.resolution_x, scene.render.resolution_y = 960, 540
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "JPEG"
    scene.render.image_settings.quality = 93
    scene.render.use_persistent_data = True
    scene.world = bpy.data.worlds.new("Overcast")
    scene.world.color = (0.84, 0.91, 1.0)
    scene.cycles.use_fast_gi = True
    scene.cycles.fast_gi_method = "ADD"
    scene.world.light_settings.ao_factor = 0.26
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.look = "AgX - Medium High Contrast"
    scene.view_settings.exposure = 1.16
    bpy.ops.object.light_add(type="SUN", location=(0, 0, 60))
    sun = bpy.context.object
    sun.rotation_euler = (0.55, -0.38, 0.5)
    sun.data.energy = 1.14
    sun.data.angle = 0.2
    bpy.ops.object.camera_add()
    cam = scene.camera = bpy.context.object
    cam.data.clip_end = 700
    OUT.mkdir(exist_ok=True, parents=True)
    for label, eye, target in VIEWS:
        cam.location = point(*eye)
        cam.rotation_euler = (point(*target) - cam.location).to_track_quat("-Z", "Y").to_euler()
        cam.data.lens = 22 if label == "overview" else 21
        scene.render.filepath = str(OUT / (label + ".jpg"))
        assert "FINISHED" in bpy.ops.render.render(write_still=True)
    print(f"Rendered {len(VIEWS)} views to {OUT}", flush=True)


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    code = 0
    try:
        rebuild()
        load_glb()
        check_orientation()
        check_true_corridor()
        render_views()
    except Exception:
        import traceback

        traceback.print_exc()
        code = 1
    sys.stdout.flush()
    os._exit(code)
