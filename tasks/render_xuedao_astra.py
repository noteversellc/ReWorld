"""Validate the shipped member, then render street-level comparisons in Cycles."""
import gzip
import hashlib
import json
import math
import struct
import tempfile
from pathlib import Path

import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

ROOT = Path(__file__).resolve().parents[1]
OUT = Path("/Volumes/ExtDisk/Projects/ReWorld/output/v150-astra-renders")
SLOPE = 0.655
K = math.hypot(1, SLOPE)
VIEWS = [
    # Along-axis distance, signed perpendicular distance (north +), absolute height.
    ("east-court", (101, 5.6, 1.72), (89, -10, 3.9)),
    ("arches", (58, 5.7, 1.72), (42, -7.4, 3.4)),
    ("culture", (-27, 5.7, 1.72), (-41, -7.9, 3.2)),
    ("market", (-92, 5.7, 1.72), (-107, -7.8, 3.3)),
    ("junction", (-135, 1.15, 1.72), (-165, 6, 4.42)),
    ("shops", (-117, -5.7, 1.72), (-103, 8, 3.16)),
    ("office", (-42, -5.7, 1.72), (-25, 9, 3.5)),
    ("corner", (79, -5.7, 1.72), (91, 8, 3.32)),
    ("walk", (9, 0, 1.72), (-26, 0, 2.14)),
    ("sidewalk", (-81, -5.7, 1.72), (-102, -6, 1.8)),
    ("overview", (-20, -84, 210), (0, 0, 0)),
]


def point(u, v, h):
    return Vector(((u + SLOPE * v) / K, (v - SLOPE * u) / K, h))


def load():
    raw = (ROOT / "public/xuedao-astra.glb.gz").read_bytes()
    data = gzip.decompress(raw)
    magic, version, size, length, kind = struct.unpack_from("<4sIII4s", data)
    assert (magic, version, size, kind) == (b"glTF", 2, len(data), b"JSON")
    doc = json.loads(data[20 : 20 + length])
    binary, tag = struct.unpack_from("<I4s", data, 20 + length)
    assert tag == b"BIN\0" and 28 + length + binary == size
    assert len(doc["buffers"]) == 1 and "uri" not in doc["buffers"][0]
    assert 0 <= binary - doc["buffers"][0]["byteLength"] < 4
    counts = {
        k: len(doc.get(k, []))
        for k in ("images", "textures", "animations", "extensionsUsed", "extensionsRequired")
    }
    prims = [p for m in doc["meshes"] for p in m["primitives"]]
    vertices = sum(doc["accessors"][p["attributes"]["POSITION"]]["count"] for p in prims)
    indices = sum(doc["accessors"][p["indices"]]["count"] for p in prims)
    nodes = doc["nodes"]
    print(
        "GLB",
        size,
        counts,
        "vertices",
        vertices,
        "triangles",
        indices // 3,
        "nodes",
        len(nodes),
        "primitives",
        len(prims),
        "materials",
        len(doc["materials"]),
    )
    print("gzip", len(raw), "sha256", hashlib.sha256(raw).hexdigest())
    assert not any(counts.values()) and vertices < 450000 and size < 10000000 and len(nodes) <= 500
    assert all(p.get("mode", 4) == 4 and "TEXCOORD_0" not in p["attributes"] for p in prims)
    for node in nodes:
        if node.get("extras", {}).get("wall") or node["name"] in (
            "road",
            "path",
            "roof",
            "stone",
            "facade",
        ):
            assert len(doc["meshes"][node["mesh"]]["primitives"]) == 1, node
    bpy.ops.wm.read_factory_settings(use_empty=True)
    with tempfile.TemporaryDirectory() as tmp:
        file = Path(tmp) / "review.glb"
        file.write_bytes(data)
        assert "FINISHED" in bpy.ops.import_scene.gltf(filepath=str(file))
    bpy.context.view_layer.update()


def bvh(objects):
    points, faces = [], []
    for obj in objects:
        offset = len(points)
        points.extend(obj.matrix_world @ v.co for v in obj.data.vertices)
        faces.extend(tuple(offset + i for i in f.vertices) for f in obj.data.polygons)
    return BVHTree.FromPolygons(points, faces, all_triangles=True)


def check():
    meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    ground = {}
    for name in ["road", "path"]:
        objs = [o for o in meshes if o.name == name]
        slots = [len(o.data.materials) for o in objs]
        print(name, "objects", len(objs), "slots", slots)
        assert slots == [1]
        ground[name] = bvh(objs)
    walls = [o for o in meshes if o.name in {"stone", "facade", "roof"} or o.get("wall")]
    assert all(
        not o.name.startswith(("canopy", "shop_awning", "streetlamp", "branch", "sign_board"))
        for o in walls
    )
    print("wall meshes", len(walls))
    assert any(o.name.startswith("building") for o in walls)
    collision = bvh(walls)
    junction = bvh([o for o in meshes if o.name.startswith("junction")])
    for label, eye, _ in VIEWS:
        if eye[2] < 2:
            assert collision.ray_cast(point(eye[0], eye[1], 950), (0, 0, -1))[0] is None, label
    for stride in (4, 0.25):
        for v in (0, -5.7, 5.7):
            blocked, missing = [], []
            count = round(240 / stride) + 1
            for i in range(count):
                x = -120 + i * stride
                origin = point(x * K, v, 950)

                def hit(tree):
                    return tree.ray_cast(origin, (0, 0, -1))[0] is not None

                if hit(collision):
                    blocked.append(x)
                if not hit(ground["path" if v else "road"]) and not (v and hit(junction)):
                    missing.append(x)
            print(
                "clear offset",
                v,
                "stride",
                stride,
                "samples",
                count,
                "blocked",
                blocked,
                "missing",
                missing,
                flush=True,
            )
            assert not blocked and not missing


def render():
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
    cam.data.clip_end = 600
    OUT.mkdir(exist_ok=True, parents=True)
    for label, eye, target in VIEWS:
        cam.location = point(*eye)
        cam.rotation_euler = (point(*target) - cam.location).to_track_quat("-Z", "Y").to_euler()
        cam.data.lens = 22 if label == "overview" else 21
        scene.render.filepath = str(OUT / (label + ".jpg"))
        assert "FINISHED" in bpy.ops.render.render(write_still=True)


if __name__ == "__main__":
    load()
    check()
    render()
    import sys, os

    sys.stdout.flush()
    os._exit(0)
