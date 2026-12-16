"""Validate two independent builds and render the shipped VST-152 member in Cycles."""
import gzip
import hashlib
import json
import os
import struct
import subprocess
import sys
import tempfile
from pathlib import Path

import bpy
from mathutils import Vector

import render_xuedao_astra as astra

ROOT = astra.ROOT
OUT = Path("/Volumes/ExtDisk/Projects/ReWorld/output/v152-photo-renders")
PACKAGE = ROOT / "public/xuedao-photo.glb.gz"
UP = Vector((0, 0, 1))


def rebuild():
    hashes = []
    for i in range(2):
        with (OUT / f"build-{i+1}.log").open("w") as log:
            subprocess.run(
                [sys.executable, "-u", "model/xuedao_photo.py"],
                cwd=ROOT,
                stdout=log,
                stderr=subprocess.STDOUT,
                check=True,
            )
        hashes.append(hashlib.sha256(PACKAGE.read_bytes()).hexdigest())
    print("Rebuild SHA-256", hashes)
    assert hashes[0] == hashes[1]


def load():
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
                assert uv == ["TEXCOORD_0"]
                mapped.add(pbr["baseColorTexture"]["index"])
            else:
                assert not uv and "baseColorTexture" not in pbr, name
            if name.startswith("canopy"):
                assert mat.get("alphaMode", "OPAQUE") == "OPAQUE" and pbr["baseColorFactor"][3] == 1
    assert mapped == {0, 1, 2}
    print(
        "GLB",
        size,
        "gzip",
        len(packed),
        "sha256",
        hashlib.sha256(packed).hexdigest(),
        "images",
        len(mapped),
        "external URIs",
        0,
        "nodes",
        len(doc["nodes"]),
        "triangles",
        triangles,
    )
    bpy.ops.wm.read_factory_settings(use_empty=True)
    with tempfile.TemporaryDirectory() as tmp:
        path = Path(tmp) / "review.glb"
        path.write_bytes(data)
        assert "FINISHED" in bpy.ops.import_scene.gltf(filepath=str(path))
    bpy.context.view_layer.update()


def orientation():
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
            mirrored += du.normalized().dot(UP.cross(normal)) < 0.99999
            inverted += dv.normalized().dot(UP) < 0.99999
            count += 1
    print("UV triangles", count, "mirrored", mirrored, "upside-down", inverted)
    assert count > 0 and mirrored == inverted == 0


def sightlines():
    meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    tower = next(o for o in meshes if o.name == "building_c1b6a9")
    assert (
        abs(max((tower.matrix_world @ v.co).z for v in tower.data.vertices) - (4.5 + 14 * 3.63))
        < 0.001
    )
    cars = astra.bvh([o for o in meshes if o.name.startswith("parked_")])
    for label, eye, target in astra.VIEWS:
        if label == "overview":
            continue
        # A car just below eye level can hide much of the road in front of the camera.
        start = astra.point(*eye)
        direction = astra.point(*target) - start
        direction.z = 0
        direction.normalize()
        for j in range(-3, 4):
            ray = (direction + UP.cross(direction) * (0.095 * j) - UP * 0.18).normalized()
            assert cars.ray_cast(start, ray, 5)[0] is None, label
    # Sample the lettering area against the actual imported trim, posts and uprights.
    trim = astra.bvh(
        [
            o
            for o in meshes
            if o.name.startswith(
                ("jamb_", "header_", "lintel_", "post_", "roundel_", "inlay_", "pier_", "belt_")
            )
        ]
    )
    samples = 0
    for o in meshes:
        if not o.name.startswith("signage_"):
            continue
        for f in o.data.polygons:
            a, b, c = [o.matrix_world @ o.data.vertices[i].co for i in f.vertices]
            normal = (b - a).cross(c - a).normalized()
            for i in range(1, 10):
                for j in range(1, 10 - i):
                    p = a + (b - a) * (i / 10) + (c - a) * (j / 10)
                    assert trim.ray_cast(p + normal * 0.16, -normal, 0.159)[0] is None, (o.name, p)
                    samples += 1
    print("15-storey tower intact, near car sightlines clear, trim samples clear", samples)


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    rebuild()
    load()
    orientation()
    astra.check()
    sightlines()
    astra.OUT = OUT
    astra.render()
    sys.stdout.flush()
    os._exit(0)
