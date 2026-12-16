"""VST-151: depth-separated photographic street, CPU roundtrip and walk tests."""

import gzip
import hashlib
import itertools
import json
import struct
import subprocess
from pathlib import Path

import bpy

# Imports the studio base and exposes VST-150's street furniture and local basis.
import xuedao_astra as geo
from mathutils import Vector

ROOT = geo.ROOT
OUT = Path("/Volumes/ExtDisk/Projects/ReWorld/output")
ATLAS = OUT / "v151-photo-atlases"
RENDERS = OUT / "v151-photo-renders"
PACKAGE = ROOT / "public/xuedao-photo.glb.gz"
PANELS = json.loads((ATLAS / "panels.json").read_text())
UV = {}
box = geo.box


def photo(group, name, pts, uv, floor=False):
    # walk.ts reads consecutive POSITION triples, so don't share the ground vertices.
    order = [0, 1, 2, 0, 2, 3] if floor else [0, 1, 2, 3]
    faces = [(0, 1, 2), (3, 4, 5)] if floor else [(0, 1, 2, 3)]
    key = group, name
    coords = UV.setdefault(key, [])
    assert len(coords) == len(geo.batches[key][0])
    geo.mesh(group, name, [pts[j] for j in order], faces)
    coords.extend((uv[j][0], 1 - uv[j][1]) for j in order)


def pavement():
    geo.street()
    del geo.batches["road", "54555a"], geo.batches["paint", "d5ad58"]
    # Centroid (1, 1.133) gives walk.ts a clear westbound sight line.
    for left in range(-163, 161, 6):
        pts = [
            (x, y, 0.045) for x, y in ((left, -3.4), (left + 6, -3.4), (left + 6, 3.4), (left, 3.4))
        ]
        photo("road", "ground_atlas", pts, [(0, 0.654), (1, 0.654), (1, 0.002), (0, 0.002)], True)
    for side in (-1, 1):
        geo.side = side
        geo.sidewalk()
        del geo.batches["path", "b1a99f"]
        # Continuous pavement at the three test lines, including the dropped crossing.
        for a in range(-153, 153, 3):
            for j in range(4):
                y = 3.4 + j * 1.425
                pts = [(a + u, y + v, 0.17) for u, v in ((0, 0), (3, 0), (3, 1.425), (0, 1.425))]
                photo(
                    "path", "ground_atlas", pts, [(0, 0.998), (1, 0.998), (1, 0.659), (0, 0.659)], True
                )
        geo.furniture()


def slab(
    name,
    index,
    left,
    right,
    y,
    depth,
    base,
    top,
    v0,
    v1,
    c="baafa2",
):
    # U increases towards the viewer's right, including at the perpendicular junction.
    u0, u1 = PANELS[name][index]["u"]
    a, b = u0, u1
    s = 1 if geo.end else geo.side
    x0, x1 = (left, right) if s > 0 else (right, left)
    w = right - left
    # Allocate narrow margins to two returns. Each face uses a distinct photograph crop.
    d = min(0.65, w * 0.07)
    du = (b - a) * d / (w + 2 * d)
    box("building", c, (left + right) / 2, y + depth / 2, (base + top) / 2, w, depth, top - base)
    for p, q, l, r in [
        ((x0 - s * 0.006, y + d), (x0 - s * 0.006, y - 0.008), a, a + du),
        ((x0 - s * 0.006, y - 0.008), (x1 + s * 0.006, y - 0.008), a + du, b - du),
        ((x1 + s * 0.006, y - 0.008), (x1 + s * 0.006, y + d), b - du, b),
    ]:
        pts = [(*p, base), (*q, base), (*q, top), (*p, top)]
        if s < 0:
            pts.reverse()
            tex = [(l, v0), (r, v0), (r, v1), (l, v1)]
        else:
            tex = [(l, v1), (r, v1), (r, v0), (l, v0)]
        photo("elevation", name, pts, tex)


def crown(a, b, y, z, h, color):
    w = b - a
    box("building", color, (a + b) / 2, y + 5, z + h / 2, w, 10, h)
    for i in range(int(h / 3)):
        base = z + 3 * i
        box("belt", "a4998e", (a + b) / 2, y - 0.05, base + 0.12, w, 0.21, 0.18)
        n = round(w / 3.4)
        for j in range(n):
            x = a + w * (j + 0.5) / n
            box("sash", geo.pick(geo.windows), x, y - 0.04, base + 1.61, 1.91, 0.11, 1.63)
            box("frame", geo.trim, x, y - 0.12, base + 1.61, 0.05, 0.09, 1.63)
            box("transom", geo.trim, x, y - 0.12, base + 2.05, 1.93, 0.09, 0.045)
            if (i + 2 * j) % 4 == 1:
                box("ac", geo.ivory, x + 0.67, y - 0.24, base + 0.51, 0.78, 0.44, 0.48)
                for k in range(4):
                    box(
                        "louver",
                        "726e66",
                        x + 0.67,
                        y - 0.467,
                        base + 0.37 + k * 0.091,
                        0.68,
                        0.024,
                        0.041,
                    )
            box("sill", geo.ivory, x, y - 0.11, base + 0.77, 2.08, 0.27, 0.09)
    box("coping", geo.trim, (a + b) / 2, y + 5, z + h + 0.09, w + 0.16, 10.23, 0.18)
    box("plant", "aba298", (a + b) / 2, y + 6, z + h + 0.84, w * 0.36, 3.75, 1.36)


def shops(name, limits, depths, split, heights, colors, start=0):
    for i, (p, q) in enumerate(itertools.pairwise(limits)):
        a, b = sorted((p, q))
        w = b - a - 0.14
        a += 0.07
        b -= 0.07
        y = depths[i]
        h = heights[i]
        cut = split[i]
        t = 4.8 if name == "west_junction" else 3.9
        bottom = {
            "north_west": [0.96, 0.99, 0.88, 0.85, 0.86, 0.91, 0.86, 0.85, 0.84],
            "south_west": [0.87, 0.98, 0.86, 0.89, 0.85, 0.86],
            "south_east": [0.93, 0.94, 0.94],
            "north_east": [0.96, 0.92, 0.93, 0.95, 0.90, 0.93],
        }.get(name)
        end_v = bottom[i] if bottom else 0.97
        # Recess the storefront below the fascia, preserving the photograph's UV seam.
        if name in ("north_west", "north_east", "south_west") and not (
            name == "north_west" and i == 1
        ):
            line = {
                "north_west": [0.67, 0.5, 0.54, 0.48, 0.54, 0.67, 0.43, 0.46, 0.52],
                "north_east": [0.64, 0.8, 0.81, 0.82, 0.84, 0.83],
                "south_west": [0.67, 0.82, 0.69, 0.65, 0.67, 0.69],
            }[name][i]
            slab(name, i + start, a, b, y + 0.17, 9.83, 0.16, 2.44, line, end_v)
            slab(name, i + start, a, b, y - 0.10, 10.1, 2.44, t, cut, line)
            box("lintel", "655e57", (a + b) / 2, y - 0.06, 2.44, w, 0.43, 0.062)
            for j in range(1, round(w / 3.8)):
                x = a + w * j / round(w / 3.8)
                box("jamb", "484644", x, y + 0.094, 1.41, 0.065, 0.15, 2.0)
        else:
            slab(name, i + start, a, b, y, 10, 0.16, t, cut, end_v)
        slab(name, i + start, a, b, y - 0.22, 10.5, t, h, 0, cut)
        if name != "west_junction" and name != "south_west":
            crown(a, b, y + 0.4, h, geo.pick([6, 9, 12]), geo.pick(["c4b8ac", "aba19b", "c2a295"]))
        box("cornice", geo.trim, (a + b) / 2, y - 0.22, h + 0.05, w + 0.08, 0.54, 0.16)
        box("lintel", "635b55", (a + b) / 2, y - 0.27, t, w, 0.47, 0.11)
        for x in (a + 0.1, b - 0.1):
            box("post", "827b73", x, y - 0.22, t / 2, 0.2, 0.48, t)
        for j in range(2):
            box(
                "steps",
                "a6a09b",
                (a + b) / 2,
                y - 0.37 + j * 0.13,
                0.19 + j * 0.08,
                w,
                0.72 - j * 0.26,
                0.08,
            )
        if colors[i]:
            n = max(1, round(w / 5))
            for j in range(n):
                x = a + w * (j + 0.5) / n
                width = w / n - 0.13
                geo.mesh(
                    "awning",
                    colors[i],
                    [
                        (x + dx, y + dy, z)
                        for dy, z in [(-1.21, 2.52), (-0.02, 2.85)]
                        for dx in (-width / 2, width / 2)
                    ],
                    [(0, 1, 3, 2)],
                )
                box("awning", colors[i], x, y - 1.21, 2.46, width, 0.045, 0.14)
                geo.rod("bracket", geo.ink, (x, y, 2.22), (x, y - 1.18, 2.52), 0.023)


def build_meshes():
    mats = {}
    for key, (vs, fs, shading) in geo.batches.items():
        group, color = key
        if group in ("canopy", "leaves"):
            vs = [(x, y, max(z, 4.95)) for x, y, z in vs]
        if key in UV:
            mat = mats.get(color)
            if mat is None:
                mat = bpy.data.materials.new(color)
                mat.use_nodes = True
                tree = mat.node_tree
                bsdf = tree.nodes["Principled BSDF"]
                bsdf.inputs["Roughness"].default_value = 0.88
                bsdf.inputs["Metallic"].default_value = 0
                tex = tree.nodes.new("ShaderNodeTexImage")
                tex.image = bpy.data.images.load(str(ATLAS / (color + ".jpg")))
                tree.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
                mats[color] = mat
        else:
            alpha = 0.71 if group == "canopy" else 1.0
            if (color, alpha) not in mats:
                mat = bpy.data.materials.new("sRGB_" + color)
                mat.diffuse_color = [
                    ((v / 255 + 0.055) / 1.055) ** 2.4 for v in bytes.fromhex(color)
                ] + [alpha]
                mat.roughness = 0.28 if color in geo.windows else 0.8
                if alpha < 1:
                    mat.blend_method = "BLEND"
                    mat.use_nodes = True
                    node = mat.node_tree.nodes["Principled BSDF"]
                    node.inputs["Alpha"].default_value = alpha
                    node.inputs["Base Color"].default_value = mat.diffuse_color
                mats[color, alpha] = mat
            mat = mats[color, alpha]
        name = group if group in ("road", "path", "roof") else group + "_" + color
        data = bpy.data.meshes.new(name)
        data.from_pydata(vs, [], fs)
        if key in UV:
            uv = data.uv_layers.new(name="UVMap")
            uv.data.foreach_set("uv", [v for loop in data.loops for v in UV[key][loop.vertex_index]])
        data.materials.append(mat)
        data.polygons.foreach_set("use_smooth", shading)
        data.update()
        obj = bpy.data.objects.new(name, data)
        bpy.context.collection.objects.link(obj)
        if group in geo.walls | {"district", "iron", "rail", "elevation"}:
            obj["wall"] = True


def export():
    raw_glb = str(RENDERS / "xuedao-photo.glb")
    result = bpy.ops.export_scene.gltf(
        filepath=raw_glb,
        export_format="GLB",
        export_yup=True,
        export_extras=True,
        export_texcoords=True,
        export_image_format="JPEG",
        export_jpeg_quality=82,
        export_animations=False,
        export_cameras=False,
        export_lights=False,
    )
    assert "FINISHED" in result
    raw = Path(raw_glb).read_bytes()
    packed = gzip.compress(raw, compresslevel=9, mtime=0)
    info = {"size": len(packed), "sha256": hashlib.sha256(packed).hexdigest()}
    print("Package", info)
    assert len(packed) <= 12_000_000
    PACKAGE.write_bytes(packed)
    raw = gzip.decompress(PACKAGE.read_bytes())
    Path(raw_glb).write_bytes(raw)
    length = struct.unpack_from("<I", raw, 12)[0]
    gltf = json.loads(raw[20 : 20 + length])
    assert gltf["asset"]["version"] == "2.0" and len(gltf["buffers"]) == 1
    assert len(gltf["images"]) == 8 and all("uri" not in i for i in gltf["buffers"] + gltf["images"])
    for image in gltf["images"]:
        offset = gltf["bufferViews"][image["bufferView"]].get("byteOffset", 0) + 28 + length
        assert image["mimeType"] == "image/jpeg" and raw[offset : offset + 2] == b"\xff\xd8"
    for name in ("road", "path"):
        (node,) = [n for n in gltf["nodes"] if n["name"] == name]
        assert len(gltf["meshes"][node["mesh"]]["primitives"]) == 1
    for n in gltf["nodes"]:
        if n["name"].startswith(("canopy", "awning", "streetlamp", "wire", "sign")):
            assert not n.get("extras", {}).get("wall")
    stats = dict(
        **info,
        glb=len(raw),
        nodes=len(gltf["nodes"]),
        images=len(gltf["images"]),
        triangles=sum(
            gltf["accessors"][p["indices"]]["count"] // 3
            for m in gltf["meshes"]
            for p in m["primitives"]
        ),
    )
    print(stats)
    (RENDERS / "package.json").write_text(json.dumps(stats, indent=2))
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=raw_glb)
    for name in ("road", "path"):
        assert len(bpy.data.objects[name].material_slots) == 1
    checked = 0
    up = Vector((0, 0, 1))
    for ob in bpy.context.scene.objects:
        if not ob.name.startswith("elevation_"):
            continue
        mesh = ob.data
        coords = mesh.uv_layers.active.data
        for face in mesh.polygons:
            right = up.cross(ob.matrix_world.to_3x3() @ face.normal)
            for k, l in zip(face.loop_indices, list(face.loop_indices)[1:] + [face.loop_start]):
                a, b = [ob.matrix_world @ mesh.vertices[mesh.loops[n].vertex_index].co for n in (k, l)]
                u, v = coords[l].uv - coords[k].uv
                if abs(u) > 1e-6:
                    assert right.dot(b - a) * u > 0, ob.name
                if abs(v) > 1e-6:
                    assert (b.z - a.z) * v > 0, ob.name
            checked += 1
    assert checked
    print("Verified UV triangles", checked)


def buildings():
    geo.side = -1
    se, sm = "south_east", "south_mid"
    for i, a, b, y, h in [(0, 121, 150, 17, 13), (1, 74, 121, 19, 16)]:
        slab(se, i, a, b, y, 9, 0, h, 0, 0.92)
        box("cornice", geo.ivory, (a + b) / 2, y + 4.5, h + 0.15, b - a + 0.4, 9.6, 0.3)
        box("plant", "c6bba9", (a + b) / 2, y + 5, h + 1, 12, 5, 1.5)
    geo.flat("court", "918f84", 111, 14, 0.105, 78, 10)
    geo.fence(112, 149)
    geo.fence(94, 104)
    slab(se, 2, 78, 94, 7.77, 0.62, 0.16, 2.54, 0, 1)
    box("cap", "88786a", 86, 8.08, 2.6, 16.16, 0.76, 0.13)
    slab(se, 3, 69, 78, 8.04, 3.1, 0.16, 4.84, 0.39, 0.98)
    box("gate", geo.metal, 73.5, 9.5, 4.9, 9.65, 4.5, 0.22)
    box("post", "ebb541", 108, 8, 1.02, 8, 0.14, 0.15)
    for j in range(8):
        geo.panel("stripe", geo.ink, 104.5 + j, 7.92, 1.02, 0.44, 0.15)
    shops(
        se,
        [68, 59, 48, 41],
        [8.8, 8.5, 8.6],
        [0.18, 0.25, 0.15],
        [5.2, 5.62, 5.1],
        [geo.ink, None, geo.ink],
        4,
    )
    shops(sm, [33, 19, 0], [8.5, 8.95], [0.23, 0.31], [7.6, 7.5], [None, None])
    for i, (b, a) in enumerate(zip([0, -14, -28, -45, -58], [-14, -28, -45, -58, -72])):
        y = 15.95 + 0.35 * (i % 2)
        slab(sm, i + 2, a, b, 7.95, 0.5, 0.17, 2.97, 0.58, 0.868)
        slab(sm, i + 2, a + 0.08, b - 0.08, y, 11, 2.65, 9.32, 0.01, 0.58)
        box("building", "92867a", (a + b) / 2, y + 5.5, 1.325, b - a, 11, 2.65)
        crown(a + 0.08, b - 0.08, y + 0.62, 9.32, 9, "cebbaa")
        box("cap", "9c5049", (a + b) / 2, 8.2, 3.02, b - a, 0.74, 0.12)
        box("coping", "d19177", (a + b) / 2, 8.2, 3.11, b - a, 0.44, 0.08)
        for j in range(a, b, 4):
            box("pier", "817c75", j, 8.1, 1.54, 0.19, 0.55, 2.84)
    shops(
        "south_west",
        [-73, -88, -99, -111, -121, -136, -152],
        [8.7, 8.4, 8.8, 8.35, 8.7, 9.1],
        [0.43, 0.42, 0.46, 0.42, 0.4, 0.34],
        [8.1, 8.1, 8.1, 7.4, 7.8, 8.2],
        [None, None, None, "9c2a24", None, "783c30"],
    )
    geo.side = 1
    shops(
        "north_west",
        [-152, -143, -131, -116, -106, -93, -83, -72, -62, -52],
        [8.55, 11, 8.65, 8.47, 8.42, 8.75, 8.9, 8.69, 8.73],
        [0.29, 0.36, 0.27, 0.18, 0.22, 0.3, 0.18, 0.17, 0.12],
        [5.65, 6.5, 5.48, 4.95, 5.14, 5.65, 4.97, 4.85, 4.65],
        ["7c3541"] + [None] * 8,
    )
    nm = "north_mid"
    shops(nm, [-52, -44, -31], [8.75, 9.1], [0.12, 0.2], [6.4, 6.4], [None, None])
    for i, (a, b) in enumerate([(-30, -18), (-18, 2), (2, 14)]):
        slab(nm, i + 2, a, b, 12.8, 10, 0.16, 7.5, 0, [0.96, 0.72, 0.8][i])
        crown(a, b, 12, 7.5, 9, "c2aba1")
        if i:
            slab(nm, i + 2, a, b, 8.35, 0.55, 0.17, 1.58, [0.72, 0.8][i - 1], [0.842, 0.931][i - 1])
            box("hedge", "576643", (a + b) / 2, 8.65, 1.63, b - a, 0.52, 0.19)
    box("portico", geo.ivory, -8, 10.78, 4.41, 44, 4.1, 0.33)
    geo.flat("court", "aaa394", -8, 11, 0.15, 44, 3.8)
    for x in range(-29, 15, 6):
        geo.rod("post", geo.ivory, (x, 9.35, 0.15), (x, 9.35, 4.37), 0.24, n=12)
    shops(nm, [15, 26, 42], [8.6, 9], [0.44, 0.55], [8.1, 9.6], [None, None], 5)
    shops(
        "north_east",
        [43, 62, 84, 101, 118, 135, 151],
        [9.6, 8.7, 8.7, 9.4, 9, 8.6],
        [0.45, 0.64, 0.62, 0.66, 0.56, 0.57],
        [9, 9.4, 9.4, 10.6, 9.8, 9.8],
        [None] * 6,
    )
    geo.end = True
    shops("west_junction", [-21, 7, 25], [163, 162.5], [0.53, 0.66], [13, 13], ["30534d", "345a51"])
    for x in range(-20, 25, 5):
        box("post", geo.ivory, x, 161.9, 2.4, 0.44, 0.5, 4.8)
    for x in (-19.18, -15.1, -9.17, -4.25, 3.28):
        box("rib", "6c91ad", x, 162.62, 9, 0.3, 0.41, 8.5)
    geo.end = False


def render():
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 7
    scene.cycles.max_bounces = 3
    scene.cycles.use_denoising = True
    scene.render.resolution_x = 960
    scene.render.resolution_y = 540
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "JPEG"
    scene.render.image_settings.quality = 94
    scene.view_settings.view_transform = "Standard"
    world = bpy.data.worlds.new("Cloud")
    scene.world = world
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs[0].default_value = (0.94, 0.97, 1, 1)
    world.node_tree.nodes["Background"].inputs[1].default_value = 1.55
    bpy.ops.object.light_add(type="SUN")
    sun = bpy.context.object
    sun.data.energy = 1.35
    sun.data.angle = 0.26
    sun.rotation_euler = (0.45, -0.44, 0.8)
    bpy.ops.object.camera_add()
    cam = bpy.context.object
    scene.camera = cam
    views = {
        "east-court": ((101, 3, 1.72), (95, -11, 4)),
        "arches": ((60, 2.8, 1.72), (55, -8, 3.57)),
        "culture": ((-29, 3.2, 1.72), (-30, -9, 3.45)),
        "market": ((-104, 3.1, 1.72), (-105, -8, 3.4)),
        "junction": ((-141, 0, 1.72), (-163, 1, 5.9)),
        "shops": ((-68, -3.2, 1.72), (-65, 8, 3.1)),
        "office": ((-11, -3, 1.72), (-6, 10, 3.72)),
        "corner": ((68, -3.2, 1.72), (74, 9, 4.06)),
        "overview": ((91, -217, 249), (0, 0, 1)),
    }
    for name, (origin, aim) in views.items():
        cam.data.lens = 19 if name != "overview" else 29
        cam.location = geo.world(origin)
        cam.rotation_euler = (
            (Vector(geo.world(aim)) - cam.location).to_track_quat("-Z", "Y").to_euler()
        )
        scene.render.filepath = str(RENDERS / (name + ".jpg"))
        bpy.ops.render.render(write_still=True)


def verify_walk():
    # Intercept local resources in Chrome. Exercise the repository's actual walker.
    script = r"""import {chromium} from 'playwright'
import ts from 'typescript'
import fs from 'node:fs'
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader']})
try {
 const page=await browser.newPage({viewport:{width:960,height:540}})
 page.on('pageerror',e=>console.error(e))
 await page.route('**/*',async route=>{
  const path=new URL(route.request().url()).pathname
  if(path==='/')return route.fulfill({contentType:'text/html',body:'<style>body{margin:0}</style><script type="importmap">{"imports":{"three":"/build/three.module.js"}}</script>'})
  if(path==='/walk.js')return route.fulfill({contentType:'text/javascript',body:ts.transpile(fs.readFileSync('studio/walk.ts','utf8'),{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext})})
  if(path==='/model')return route.fulfill({path:'public/xuedao-photo.glb.gz',contentType:'application/gzip'})
  return route.fulfill({path:'node_modules/three'+path})
 })
 await page.goto('http://localhost/')
 const result=await page.evaluate(async()=>{
  const T=await import('three')
  const {GLTFLoader}=await import('/examples/jsm/loaders/GLTFLoader.js')
  const {walker}=await import('/walk.js')
  const raw=await new Response((await fetch('/model')).body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
  const {scene}=await new GLTFLoader().parseAsync(raw,'')
  scene.updateMatrixWorld(true)
  const walls=[],roads=[],maps=new Set()
  scene.traverse(o=>{
   if(!o.isMesh)return
   if(o.userData.wall||['stone','facade','roof'].includes(o.name))walls.push(o)
   if(['road','path'].includes(o.name))roads.push(o)
   if(o.material.map)maps.add(o.material.map.image)
  })
  if(maps.size!==8||roads.length!==2||!roads.find(o=>o.name==='path')||roads.some(o=>Array.isArray(o.material)))throw Error('mesh or texture contract')
  const ray=new T.Raycaster()
  function check(x,z){
   ray.set(new T.Vector3(x,950,z),new T.Vector3(0,-1,0))
   return [ray.intersectObjects(walls,true)[0]?.object.name,ray.intersectObjects(roads,true)[0]?.object.name]
  }
  const lines=[]
  for(const offset of [0,-5.7,5.7]){
   let blocked=0,missing=0
   for(let i=0;i<=960;i++){
    const x=i/4-120,d=offset/Math.hypot(1,.655)
    const [wall,floor]=check(x+.655*d,.655*x-d)
    if(wall)blocked++
    if(!floor)missing++
   }
   lines.push({offset,blocked,missing})
  }
  const r=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true})
  r.setSize(960,540)
  document.body.append(r.domElement)
  const camera=new T.PerspectiveCamera(60,16/9,.1,1200)
  const view=new T.Scene()
  view.background=new T.Color(0xe8edf2)
  view.add(scene,new T.HemisphereLight(0xffffff,0xf2efe8,2.8))
  let tick
  window.requestAnimationFrame=f=>{tick=f;return 1}
  const w=walker(r.domElement,camera,{target:new T.Vector3()},scene,()=>{},()=>{})
  w.start()
  tick(performance.now())
  const p=camera.position.clone()
  r.render(view,camera)
  const spawn=check(p.x,p.z),yaw=camera.rotation.y
  const t=performance.now()
  tick(t)
  w.move('w',true)

  for(let i=1;i<=102;i++)tick(t+50*i)
  w.move('w',false)
  const end=camera.position.clone()
  const out={walls:walls.length,roads:roads.map(o=>o.name),textures:maps.size,lines,spawn,position:p.toArray(),yaw,end:end.toArray(),distance:p.distanceTo(end),drawCalls:r.info.render.calls}
  w.dispose()
  return out
 })
 console.log(JSON.stringify(result,null,2))
 await page.screenshot({path:process.argv[2]+'/webgl.jpg'})
 if(result.lines.some(l=>l.blocked||l.missing)||result.spawn[1]!=='road'||result.spawn[0]||result.end[0]>=result.position[0]||result.distance<20)throw Error('walk failed')
}finally{await browser.close()}
"""
    with (RENDERS / "walk.log").open("w") as log:
        subprocess.run(
            ["node", "--input-type=module", "-", str(RENDERS)],
            input=script,
            cwd=ROOT,
            text=True,
            stdout=log,
            check=True,
            timeout=150,
        )
    print((RENDERS / "walk.log").read_text())


if __name__ == "__main__":
    RENDERS.mkdir(exist_ok=True)
    geo.base()
    pavement()
    buildings()
    build_meshes()
    export()
    render()
    verify_walk()

    import sys, os
    sys.stdout.flush()
    os._exit(0)
