"""VST-152. Astra architecture with independently mounted, orthographic signage."""
import gzip
import hashlib
import json
import math
import os
import sys
import tempfile
from pathlib import Path

import bpy
from mathutils import Vector

import xuedao_astra as geo
from xuedao_astra import ac, box, building, fence, ink, ivory, metal, panel, rod, trim

ATLAS = Path("/Volumes/ExtDisk/Projects/ReWorld/output/v152-signage-atlases")
PACKAGE = geo.ROOT / "public/xuedao-photo.glb.gz"
CELLS = {
    cell: (sheet, rect)
    for sheet, regions in json.loads((ATLAS / "manifest.json").read_text()).items()
    for cell, rect in regions.items()
}
UV = {}
UP = Vector((0, 0, 1))


def face(cell, a, b, low, high, outward=(0, -1), start=0, stop=1):
    """a and b are the observer's left and right in Astra's current local frame."""
    sheet, (u0, v0, u1, v1) = CELLS[cell]
    left, right = (u0 + t * (u1 - u0) for t in (start, stop))
    coords = [(left, 1 - v1), (right, 1 - v1), (right, 1 - v0), (left, 1 - v0)]
    points = [geo.world((*p, z)) for p, z in ((a, low), (b, low), (b, high), (a, high))]
    tangent = Vector(points[1]) - Vector(points[0])
    normal = tangent.cross(UP).normalized()
    assert normal.dot(Vector(geo.world((*outward, 0))).normalized()) > 0.999, cell
    assert tangent.dot(UP.cross(normal)) > 0 and right > left and high > low and v1 > v0
    key = "signage", sheet
    vs, fs, smooth = geo.batches[key]
    uv = UV.setdefault(key, [])
    index = len(vs)
    assert index == len(uv)
    vs.extend(points)
    fs.append(tuple(range(index, index + 4)))
    smooth.append(False)
    uv.extend(coords)


def sign(cell, x, y, z, w, h, start=0, stop=1):
    half = w / 2 if geo.side > 0 or geo.end else -w / 2
    face(cell, (x - half, y), (x + half, y), z - h / 2, z + h / 2, start=start, stop=stop)


def street_sign(x):
    y = 4.05
    rod("post", metal, (x, y, 0.17), (x, y, 2.79), 0.063, n=12)
    box("sign_case", metal, x, y, 3.05, 2.52, 0.1, 0.58)
    sign(
        "road_sign_xuedao_south" if geo.side < 0 else "road_sign_xuedao",
        x,
        y - 0.057,
        3.05,
        2.49,
        0.55,
    )


def shops(a, b, y, depth, floors, color, kind, store, sequence):
    # Astra derives a bay count from width. Ground-floor divisions here follow the survey.
    cells = sequence.split()
    width = (b - a) / len(cells)
    original = geo.shop

    def row(_x, _y, _w, _kind, i):
        if i:
            return
        for j, cell in enumerate(cells):
            x = a + (j + 0.5) * width
            original(x, y, width, store, j)
            wing = cell == "wona_wing"
            reach = 2.82 if cell in ("wona_hotel", "wona_wing") else 0.424
            box("sign_case", metal, x, y - reach / 2, 3.73, width - 0.022, reach, 1.02)
            if wing:
                sign("wona_hotel", x, y - reach - 0.004, 3.73, width - 0.092, 0.95, 0.008, 0.024)
            else:
                sign(cell, x, y - reach - 0.004, 3.73, width - 0.092, 0.95)
            box("header", ink, x, y - reach / 2, 4.30, width, reach + 0.12, 0.09)
            if store != "retail" or j % 6 != 2:
                for edge in (-1, 1):
                    box(
                        "sill",
                        metal,
                        x + edge * (width - 0.37) / 2,
                        y - 0.081,
                        1.65,
                        0.048,
                        0.08,
                        2.32,
                    )
                box("transom", metal, x, y - 0.083, 2.82, width - 0.32, 0.08, 0.065)
                panel("kickplate", "575350", x, y - 0.071, 0.625, width - 0.39, 0.147)

    geo.shop = row
    try:
        building(a, b, y, depth, floors, color, kind, store)
    finally:
        geo.shop = original


def culture():
    y = 7.95
    geo.culture(-75, -18, y)
    # Keep the tiled cap, coping, plinth and wall. Leave a full bay clear for the inscription.
    discard({"courses", "notice", "tablet", "relief", "bulletin"})
    for i in range(5):
        x = -75 + (i + 0.5) * 11.4
        sign("qing_brick_slogan" if i == 3 else "qing_brick", x, y - 0.24, 1.935, 11.4, 2.7)
        if i == 3:
            continue
        if i in (0, 1, 2):
            box("bulletin", "873e3c", x, y - 0.28, 1.86, 3.21, 0.16, 1.69)
            panel("notice", ivory, x, y - 0.37, 1.86, 3.04, 1.51)
            for k in range(3):
                sign(f"poster_{k+1}", x - (k - 1) * 0.96, y - 0.38, 1.86, 0.9, 1.25)
        for offset in [-3.68, 3.68] if i != 4 else [-3.68, 0, 3.68]:
            for j in range(2):
                u, z = x + offset + 0.74 * (j - 0.5), 1.25 + j * 1.08
                box("relief", "686464", u, y - 0.263, z, 1.66, 0.102, 0.83)
                panel("tablet", "48474a", u, y - 0.323, z, 1.53, 0.7)
                sign("stone_relief", u, y - 0.331, z, 1.5, 0.67)


def cylinder(x, y, r, base, top, floors, market=False):
    """Convex half drum with separate glazing, transoms, cap and vertical fins."""

    def point(angle, radius, z):
        return (x + radius * math.sin(angle), y - radius * math.cos(angle), z)

    def strip(group, color, a, b, radius, z0, z1):
        geo.mesh(
            group,
            color,
            [point(t, radius, z) for t, z in ((a, z0), (b, z0), (b, z1), (a, z1))],
            [(0, 1, 2, 3)],
        )

    steps = 32
    arc = [(i / steps - 0.5) * math.pi for i in range(steps + 1)]
    geo.mesh("roof_cap", trim, [point(a, r, top) for a in arc], [tuple(range(len(arc)))])
    geo.mesh("soffit", ivory, [point(a, r, base) for a in arc], [tuple(reversed(range(len(arc))))])
    levels = [base + (top - base) * j / floors for j in range(floors + 1)]
    if market:
        levels[1] = 4.45
    for i, (a, b) in enumerate(zip(arc, arc[1:])):
        if market:
            strip("building", "36474f", a, b, r - 0.47, base, 3.24)
            strip("glass", "36474f", a, b, r - 0.46, base, 3.24)
            strip("shop_awning", "265342", a, b, r + 0.03, 2.91, 3.24)
            strip("sign_case", "30353b", a, b, r, 3.24, 4.45)
            if i % 2 == 0:
                rod(
                    "mullion", metal, point(a, r - 0.46, base), point(a, r - 0.46, 3.24), 0.061, n=6
                )
            if i in (6, 15, 24):
                rod("pier", ivory, point(a, r - 0.25, base), point(a, r - 0.25, 4.45), 0.14, n=10)
        glass_base = levels[1] if market else base
        strip("glass", "59817e" if market else "708b91", a, b, r, glass_base, top)
        if i % 2 == 0:
            rod("mullion", metal, point(a, r, glass_base), point(a, r, top), 0.046, n=6)
        for z in levels:
            strip("spandrel", trim, a, b, r + 0.06, z - 0.165, z + 0.165)
            strip("sill", ivory, a, b, r + 0.075, z + 0.13, z + 0.19)
    if market:
        for i in (1, 4, 5, 6, 7, 8, 9):
            a, b = arc[i * 3 - 1], arc[i * 3 + 1]
            points = [
                point(t, radius, z)
                for z in (4.55, 5.11)
                for t, radius in ((a, r + 0.1), (b, r + 0.1), (b, r - 0.26), (a, r - 0.26))
            ]
            geo.mesh("ac", "c6bfb1", points, geo.cube)
            strip("vent", metal, a + 0.024, b - 0.024, r + 0.118, 4.62, 5.04)
            for j in range(5):
                z = 4.66 + 0.077 * j
                strip("grille", ivory, a + 0.024, b - 0.024, r + 0.13, z, z + 0.023)
        # The road approaches from the south-east of the drum. Wrap one continuous inscription.
        for i in range(8):
            a, b = (-0.74 + (j / 8 - 0.5) * 0.395 for j in (i, i + 1))
            mid = (a + b) / 2
            face(
                "qingshiqiao_turret",
                point(a, r + 0.115, 0)[:2],
                point(b, r + 0.115, 0)[:2],
                levels[1] + 0.2,
                top - 0.2,
                (math.sin(mid), -math.cos(mid)),
                i / 8,
                (i + 1) / 8,
            )


def east_court():
    building(72, 136, 20.3, 10, 7, "d9bfaf", "office")
    cylinder(110, 19.6, 6, 4.68, 26.28, 6)
    box("building", "d9bfaf", 110, 19.98, 15.48, 12, 0.78, 21.6)
    fence(72, 79)
    fence(116, 146)
    box("boundary", trim, 80.5, 9.2, 1.6, 5, 3.7, 3.2)
    for u in (79, 80.5, 82):
        panel("glass", "36474f", u, 7.33, 1.87, 1.36, 1.56)
    box("gate", metal, 81, 9, 3.26, 6.8, 4.3, 0.22)
    box("post", "e7aa38", 85.5, 7.86, 1.02, 5, 0.13, 0.15)
    for i in range(5):
        panel("stripe", ink, 83.5 + i, 7.78, 1.02, 0.36, 0.136)
    geo.flat("court", "908e86", 109, 14, 0.08, 74, 13)
    box("boundary", "b4b1a9", 102, 7.78, 1.56, 28, 0.5, 3.12)
    box("plinth", "726c65", 102, 7.78, 0.33, 28.16, 0.61, 0.33)
    box("cap", trim, 102, 7.78, 3.16, 28.18, 0.64, 0.14)
    sign("scst_wall", 91, 7.52, 1.79, 6, 2.6, 0.01, 0.05)
    sign("scst_wall", 102, 7.52, 1.79, 16, 2.6)
    sign("scst_wall", 113, 7.52, 1.79, 6, 2.6, 0.95, 0.99)
    street_sign(75.5)


def south():
    geo.side = -1
    shops(
        -152,
        -111,
        8.32,
        14,
        3,
        "ceb799",
        "old",
        "market",
        "doutangfan blank_charcoal meiweixuan wangpo_2 blank_travertine wangpo_1 blank_wood",
    )
    shops(
        -110,
        -76,
        8,
        13,
        2,
        "807878",
        "old",
        "market",
        "leshan_bbq blank_travertine caoshi yibin_bbq pengpengma blank_charcoal",
    )
    building(-75, -44, 10.24, 13, 6, "c5ac92", "bay")
    building(-43, -18, 10.62, 16, 7, "dbc8b4", "bay")
    culture()
    shops(
        -17,
        5,
        8.25,
        12,
        5,
        "babec0",
        "office",
        "hotel",
        "blank_charcoal wona_wing wona_hotel wona_wing blank_charcoal",
    )
    box("portico", "30353b", -6, 6.84, 3.04, 13.2, 2.82, 0.26)
    box("lights", "dfc69d", -6, 5.55, 2.92, 12.8, 0.075, 0.07)
    shops(
        6,
        31,
        8.14,
        15,
        4,
        "c4b8a6",
        "old",
        "market",
        "blank_charcoal blank_travertine yuangong blank_wood blank_charcoal",
    )
    shops(
        43,
        68,
        8.21,
        15,
        6,
        "c89884",
        "arches",
        "arches",
        "blank_charcoal taolin_2 blank_charcoal taolin_1 blank_charcoal",
    )
    east_court()


def education():
    building(-84, -62, 10, 15, 4, "aca6a0", "old")
    for x in (-79, -67):
        box("boundary", "686963", x, 8.3, 1.95, 1.28, 1.18, 3.9)
        box("cap", trim, x, 8.3, 3.93, 1.47, 1.42, 0.18)
        face("qing_brick", (x - 0.64, 7.695), (x + 0.64, 7.695), 0.2, 3.8, stop=0.085)
    box("gate", "85796e", -73, 8.22, 3.69, 12.6, 1.2, 1.35)
    sign("edu_press", -73, 7.61, 3.69, 12.44, 1.27)
    building(-59, -9, 10.9, 16, 6, "c7afa2", "office")
    box("boundary", "a69f91", -33, 8.49, 0.65, 44, 0.53, 1.3)
    box("hedge", "597040", -33, 8.5, 1.47, 44, 0.56, 0.74)
    for j in range(88):
        box(
            "hedge",
            ("536c3d", "597040", "657644")[j % 3],
            -54.75 + 0.5 * j,
            8.5,
            1.84 + 0.021 * math.sin(j * 2.3),
            0.497,
            0.54,
            0.11,
        )
    for x in (-57.25, -10):
        for j in range(4):
            box(
                "steps",
                trim,
                x,
                8.55 + 0.42 * j,
                0.21 + 0.062 * j,
                2.76 if x < -50 else 1.92,
                0.43,
                0.13 + 0.124 * j,
            )
    for h in (0.96, 0.31):
        box("belt", ivory, -33, 8.2, h, 44, 0.09, 0.054)
    sign("edu_brain_left", -45.5, 8.21, 1.37, 19, 0.7)
    sign("edu_brain_right", -23.5, 8.21, 1.37, 25, 0.7)
    box("pier", ivory, -55.46, 8.49, 2.07, 0.86, 0.86, 4.14)
    sign("edu_plaque", -55.46, 8.05, 2.02, 0.38, 3.13)


def north():
    geo.side = 1
    shops(
        -152,
        -121,
        8.2,
        12,
        5,
        "c5b398",
        "old",
        "retail",
        "fengapo blank_travertine yanjiu blank_charcoal bafangyuan blank_charcoal",
    )
    shops(
        -120,
        -86,
        8.57,
        14,
        6,
        "a29385",
        "bay",
        "retail",
        "bukou_massage sanli_hotel shuijingshi hongfa_glass zhushi_hardware shidaimeishi tiane_laundry deyou",
    )
    education()
    shops(
        -8,
        24,
        8.4,
        16,
        5,
        "aba5a1",
        "office",
        "hotel",
        "jinhuang_tea blank_travertine huigui_beauty blank_travertine blank_charcoal blank_wood blank_travertine",
    )
    building(25, 71, 9.6, 14, 6, "b6b1a7", "office")
    shops(
        77,
        111,
        8,
        14,
        3,
        "d0b794",
        "band",
        "corner",
        "sports_lottery sorona xingaobang lifa_tools huaman blank_charcoal laolinju",
    )
    shops(
        116,
        151,
        8.72,
        15,
        7,
        "b9a99b",
        "band",
        "retail",
        "blank_travertine deyou blank_charcoal print_green jinhua_dental kuaiyin_ad kaisuo_hardware",
    )
    street_sign(112)


def west():
    geo.end = True
    shops(
        -18,
        37,
        165,
        11,
        3,
        ivory,
        "mall",
        "mall",
        "blank_charcoal xinmao_seafood blank_charcoal blank_charcoal lidoutang_seafood "
        "blank_wood blank_charcoal blank_charcoal blank_charcoal blank_charcoal",
    )
    for i in range(6):
        x = -17.8 + i * 55 / 7.5
        box("fin", "3d7eb5", x, 164.71, 8.31, 0.39, 0.5, 8.19)
        box("cap", "3d7eb5", x, 164.71, 12.38, 0.64, 0.63, 0.22)
    for i in range(12):
        x = -18 + (i + 0.5) * 55 / 12
        box("sill", metal, x, 164.4, 4.48, 4.58, 1.18, 0.12)
        if x < 25:
            ac(x, 164.7, 4.84)
    geo.batches["shop_awning", "265342"] = geo.batches.pop(("shop_awning", "39695c"))
    cylinder(30.5, 165, 4.5, 0.16, 12.29, 3, True)
    building(18, 45, 179, 11, 15, "c1b6a9", "tower")
    geo.end = False


def discard(groups):
    for key in list(geo.batches):
        if key[0] in groups:
            del geo.batches[key]


def furniture():
    # Keep the curb at u=-138 clear on the junction camera's side.
    positions = [-138, -104, -78, -22, 18, 86, 120, 134]
    north_curb = {-104, -22, 86, 120}
    for x in positions:
        if (x in north_curb) == (geo.side > 0):
            geo.car(x, geo.pick(["d9d8cf", "414654", "b7cec8", "7b2930", "33363a", "ebebe9"]))

    # Place trees, lights and cable stays together so the posts miss both street plates.
    if geo.side < 0:
        trees = [
            -142,
            -133,
            -122,
            -113,
            -101,
            -94,
            -82,
            -74,
            -64,
            -50,
            -44,
            -28.8,
            -23,
            -13,
            1.5,
            8,
            18,
            26,
            46,
            67,
            78,
            93.25,
            111.4,
            117,
            127,
            138,
            148,
        ]
    else:
        trees = [
            -144,
            -134,
            -125,
            -113,
            -102,
            -98,
            -82,
            -78.8,
            -64,
            -56,
            -46,
            -34,
            -24,
            -14,
            -6,
            4,
            14,
            24,
            35,
            46,
            58.35,
            65,
            76.4,
            88.55,
            94,
            105,
            116,
            126,
            135,
            145,
        ]
    poles = [-147, -119, -84, -52, -20, 12, 44, 63, 91, 121, 141]
    stays = [(-119, -105), (-84, -66), (63, 72.8), (91, 109)]
    for j, x in enumerate(trees):
        geo.tree(x, 4.24, geo.side < 0 and 66 < x < 102 and j % 2 == 0)
    for x in poles:
        geo.lamp(x, x in (-147, 63, 141))
    for start, end in stays:

        def wire(t):
            return (start + (end - start) * t, 3.88, 5.26 - 2.65 * t * (1 - t))

        for j in range(10):
            rod("wire", ink, wire(j / 10), wire((j + 1) / 10), 0.019, n=4)
        rod("post", metal, (end, 3.88, 0.17), wire(1), 0.058)

    occupied = trees + poles + [b for _, b in stays] + [75.5, 112]
    for x in (-110, 18, 95):
        if min(abs(x - u) for u in occupied) < 1.55:
            continue
        box("post", "704f40", x, 4.28, 0.69, 1.14, 0.57, 1.04)
        box("lid", "8a6b55", x, 4.28, 1.24, 1.21, 0.61, 0.074)
        for dx, c in [(-0.28, geo.blue), (0.28, "427d61")]:
            panel("opening", ink, x + dx, 3.988, 1.004, 0.43, 0.23)
            panel("label", c, x + dx, 3.984, 0.59, 0.23, 0.24)
        for j in range(11):
            panel("slats", "967963", x - 0.5 + j * 0.1, 3.99, 0.51, 0.023, 0.59)
        occupied.append(x)
    for x in (-137, -91, -73, -41, -12, -1, 26, 51, 72, 99, 131):
        for u in (x, x + 1.96):
            if min(abs(u - t) for t in occupied) > 1.54:
                geo.cycle(u, geo.pick(["d7aa26", "22a38c", "368db9"]))


def material(color, textured):
    m = bpy.data.materials.new(color if textured else "sRGB_" + color)
    if textured:
        m.use_nodes = True
        tree = m.node_tree
        bsdf = tree.nodes["Principled BSDF"]
        bsdf.inputs["Roughness"].default_value = 0.79
        tex = tree.nodes.new("ShaderNodeTexImage")
        tex.image = bpy.data.images.load(str(ATLAS / (color + ".jpg")))
        tree.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    else:
        m.diffuse_color = [((v / 255 + 0.055) / 1.055) ** 2.4 for v in bytes.fromhex(color)] + [1.0]
        m.roughness = (
            0.23 if color in geo.windows + ["59817e", "708b91", "29353b", "58473f"] else 0.78
        )
        m.metallic = 0.28 if color == metal else 0
    return m


def build_meshes():
    mats = {}
    for key, (vs, fs, shading) in geo.batches.items():
        group, color = key
        if color not in mats:
            mats[color] = material(color, key in UV)
        name = group if group in ("road", "path", "roof") else group + "_" + color
        data = bpy.data.meshes.new(name)
        data.from_pydata(vs, [], fs)
        if key in UV:
            uv = data.uv_layers.new(name="UVMap")
            uv.data.foreach_set(
                "uv", [v for loop in data.loops for v in UV[key][loop.vertex_index]]
            )
        data.materials.append(mats[color])
        data.polygons.foreach_set("use_smooth", shading)
        data.update()
        obj = bpy.data.objects.new(name, data)
        bpy.context.collection.objects.link(obj)
        if group in geo.walls:
            obj["wall"] = True


def export():
    with tempfile.TemporaryDirectory() as tmp:
        glb = Path(tmp) / "xuedao-photo.glb"
        result = bpy.ops.export_scene.gltf(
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
        assert "FINISHED" in result
        packed = gzip.compress(glb.read_bytes(), compresslevel=9, mtime=0)
    print("Package", len(packed), hashlib.sha256(packed).hexdigest())
    assert len(packed) < 5_000_000
    PACKAGE.write_bytes(packed)


if __name__ == "__main__":
    geo.base()
    geo.street()
    south()
    north()
    west()
    discard({"sign_board", "inlay", "roundel", "lintel"})

    for geo.side in (-1, 1):
        geo.sidewalk()
        furniture()
    build_meshes()
    export()
    sys.stdout.flush()
    os._exit(0)
