"""Draw the VST-152 panels in elevation. No camera imagery enters the JPEGs."""
import io
import json
import math
from functools import lru_cache
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont

OUT = Path(__file__).resolve().parents[1] / "output/v152-signage-atlases"
FONTS = Path("/System/Library/Fonts")
SANS = ("STHeiti Medium.ttc", 1)
BOLD = ("Supplemental/Songti.ttc", 1)
BLACK = ("Supplemental/Songti.ttc", 0)
IVORY, GOLD, RED, INK = "#e4dfd4", "#dfaf59", "#ab2027", "#282a30"
STONE, CHARCOAL, SLATE = "#d6cebf", "#242528", "#30353b"
SCALE = 2
GUTTER = 8
RESAMPLE = Image.Resampling.LANCZOS

# Cell name, transcription, ground, lettering, optional mark and secondary line.
SOUTH = [
    ("road_sign_xuedao", "学道街", "#1b4f9c", "#e3dfd5"),
    ("taolin_1", "饕林 · 小河帮川菜", CHARCOAL, GOLD, "round"),
    ("taolin_2", "饕林餐厅", CHARCOAL, "#d42b30", "round"),
    ("yuangong", "缘贡川菜馆", "#9e1f24", IVORY, "seal", "猛火爆炒 · 地道川味"),
    ("wona_hotel", "西旅万澳酒店", SLATE, "#d8dad9", "W", "WON HOTELS"),
    ("pengpengma", "鹏鹏妈老火锅", "#d7ac62", RED, None, "← 左侧车行巷道进门"),
    ("yibin_bbq", "宜宾特色烧烤", "#86171e", GOLD),
    ("caoshi", "正宗 曹氏鸭脖", "#b41824", IVORY, "badge"),
    ("leshan_bbq", "乐山烧烤 · 爆炒江湖菜", "#e2dfd7", RED),
    ("wangpo_1", "王婆荞面 · 成都名小吃", STONE, RED),
    ("wangpo_2", "王婆海鲜码头", STONE, "#886027"),
    ("meiweixuan", "美味轩 · 海鲜烧烤大排档", "#1c73b8", "#e4b84d"),
    ("doutangfan", "71号豆汤饭 · 青石桥总店", "#7a2226", IVORY),
    ("xinmao_seafood", "欣茂水产", "#293735", IVORY, "wave"),
    ("lidoutang_seafood", "李豆汤水产", "#273533", IVORY, "wave"),
    ("road_sign_xuedao_south", "学道街", "#1b4f9c", "#e3dfd5"),
    ("road_sign_kaogu", "考古街", "#1b4f9c", "#e3dfd5"),
    ("blank_charcoal", "", CHARCOAL, None),
    ("blank_travertine", "", STONE, None),
    ("blank_wood", "", "#875e43", None),
]
NORTH = [
    ("fengapo", "冯阿婆卤肥肠", "#e3e0d6", "#223b99", "crest"),
    ("yanjiu", "烟酒水 · 酒店用品", "#af2128", IVORY),
    ("bafangyuan", "八方缘酒店用品", "#b8b5ae", INK),
    ("bukou_massage", "牛市口盲人按摩", "#a1212a", IVORY),
    ("sanli_hotel", "三利酒店用品", "#b4afaa", RED),
    ("shuijingshi", "水晶石广告 · 设计制作", "#bab8b2", RED, "diamond"),
    ("jinlong", "金龙鱼专卖店", "#b8b6af", INK),
    ("hongfa_glass", "鸿发玻璃店", "#9d9b95", INK, None, "HONG FA BO LI DIAN"),
    ("zhushi_hardware", "竹师修车五金", "#afaead", INK),
    ("shidaimeishi", "时代美视广告", IVORY, RED, "tri"),
    ("tiane_laundry", "天鹅干洗店", "#e2dfd7", INK),
    ("deyou", "deyou 德佑", "#c42129", IVORY),
    ("jinhuang_tea", "锦皇茶业", STONE, "#795222"),
    ("huigui_beauty", "回归美容", SLATE, IVORY),
    ("sports_lottery", "中国体育彩票", "#2c2e32", IVORY, "ribbon"),
    ("sorona", "SORONA", "#1e1e20", "#cbcac8"),
    ("xingaobang", "兴奥邦服饰", "#3b302a", GOLD),
    ("lifa_tools", "理发工具", SLATE, IVORY),
    ("huaman", "花鬘", "#2d3154", IVORY),
    ("laolinju", "老邻居", "#b13922", "#e4c988"),
    ("print_green", "广告印刷", "#1e6e47", IVORY),
    ("jinhua_dental", "锦华口腔", "#1674b0", IVORY),
    ("kuaiyin_ad", "快印广告", "#af202b", IVORY),
    ("kaisuo_hardware", "开锁匠五金店", "#1f3e73", IVORY),
    ("liunuo_dessert", "榴诺", "#cfab3a", "#9c2224"),
    ("yuxu_qingbai", "域栩清柏", "#dbd9d3", "#2b2f36"),
]


@lru_cache(None)
def font(face):
    path, index = face
    return ImageFont.truetype(str(FONTS / path), 224, index=index)


def letter(im, text, color, area, face=SANS, depth=0, tracking=0):
    """Fit actual ink to a normalized rectangle, including Songti's overshoots."""
    f = font(face)
    for c in set(text) - {" "}:
        assert f.getmask(c).getbbox() is not None, (face, c)
    x, y, w, h = [round(a * b) for a, b in zip(area, im.size * 2)]
    advance = [round(f.getlength(c)) + tracking for c in text]
    mask = Image.new("L", (sum(advance) + 60, 400))
    draw = ImageDraw.Draw(mask)
    cursor = 24
    for c, delta in zip(text, advance):
        draw.text((cursor, 24), c, 255, font=f, stroke_width=3 if face == SANS else 1)
        cursor += delta
    mask = mask.crop(mask.getbbox())
    # Keep short names compact and long ones tall enough for street-level reading.
    w2 = min(w, round(h * mask.width / mask.height * 1.08))
    h2 = min(h, round(w2 * mask.height / mask.width * 1.28))
    mask = mask.resize((w2, h2), RESAMPLE)
    pos = x + (w - w2) // 2, y + (h - h2) // 2
    assert min(pos) >= 0 and pos[0] + w2 <= im.width and pos[1] + h2 <= im.height
    if depth:
        for i in range(depth * SCALE, 0, -1):
            im.paste("#302b27", (pos[0] + i // 2, pos[1] + i), mask)
        im.paste("#d7cab2", (pos[0], pos[1] - SCALE), mask)
    im.paste(color, pos, mask)


def texture(im, name):
    w, h = im.size
    rng = np.random.default_rng(list(name.encode()))
    x = np.arange(w) / w
    y = np.arange(h)[:, None] / h
    grain = rng.normal(0, 0.48, (h, w)) + 3 * np.sin(x * 8) - 12 * np.exp(-y * 22)
    if name in ("scst_wall", "blank_travertine", "wangpo_1", "wangpo_2", "edu_press"):
        grain += rng.normal(0, 5 if name == "scst_wall" else 1.4, (h, w))
        grain += 2 * np.sin(30 * y + 4 * np.cos(17 * x)) - 5 * y**5
        for i in range(1, 12 if name == "scst_wall" else 4):
            a = round(w * i / (12 if name == "scst_wall" else 4))
            grain[:, a : a + 3] -= 31
            grain[:, a + 3 : a + 5] += 16
    elif name == "blank_wood":
        grain += rng.normal(0, 6, w) + 4 * np.cos(x * 240 + np.sin(y * 3))
        grain[:, (x * 23) % 1 < 0.085] -= 48
        for a in (0.18, 0.5, 0.82):
            grain += 77 * np.exp(-y * 3.5 - ((x - a) / (0.034 + 0.1 * y)) ** 2)
    else:
        grain += rng.normal(0, 0.9, (h, 1)) + 4 * np.sin(4 * y)
    return Image.fromarray(np.clip(np.asarray(im) + grain[:, :, None], 0, 228).astype("uint8"))


def emblem(im, kind, cx, cy, r):
    d = ImageDraw.Draw(im)

    def points(*pairs):
        return [(cx + x * r, cy + y * r) for x, y in pairs]

    def disc(radius, fill, edge=None):
        d.ellipse(points((-radius, -radius), (radius, radius)), fill, edge, max(2, int(r * 0.06)))

    if kind == "W":
        d.line(
            points((-0.98, -0.78), (-0.44, 0.72), (0, -0.38), (0.44, 0.72), (0.98, -0.78)),
            "#35bbbf",
            int(r * 0.26),
            "curve",
        )
    elif kind in ("tri", "ribbon"):
        for i, c in enumerate(("#378bc0", "#dfae43", "#c83a36")):
            a = i * 0.52 - 0.47
            d.polygon(
                points((a - 0.52, 0.68), (a + 0.08, -0.74), (a + 0.54, -0.74), (a - 0.04, 0.68)), c
            )
    elif kind == "seal":
        d.rounded_rectangle(points((-0.83, -0.94), (0.83, 0.94)), r * 0.15, IVORY)
        for s in (-1, 1):
            d.line(
                points(
                    (s * 0.13, 0.62),
                    (s * 0.55, 0.62),
                    (s * 0.55, -0.61),
                    (s * 0.13, -0.61),
                    (s * 0.13, 0.23),
                    (s * 0.34, 0.23),
                ),
                RED,
                int(r * 0.12),
            )
    elif kind == "diamond":
        d.polygon(points((0, -1), (1, 0), (0, 1), (-1, 0)), RED)
        d.line(
            points((-0.53, 0), (0, -0.56), (0.53, 0), (0, 0.55), (0, -0.28)), IVORY, int(r * 0.1)
        )
    elif kind in ("wave", "badge", "community"):
        disc(1, "#25755e" if kind == "wave" else "#275d95", IVORY)
        for j in range(2):
            d.line(
                points(
                    *[(i / 100, 0.31 * j - 0.1 + 0.16 * math.sin(i / 21)) for i in range(-70, 71)]
                ),
                IVORY,
                int(r * 0.105),
            )
        if kind == "community":
            d.polygon(points((-0.32, -0.28), (0, -0.68), (0.4, -0.28)), IVORY)
    else:
        disc(0.99, "#302923" if kind == "round" else "#956428", GOLD)
        disc(0.83, None, GOLD)
        for i in range(8):
            a = i * math.pi / 4
            p = [
                (t * math.cos(a + b), t * math.sin(a + b))
                for t, b in ((0.21, 0), (0.56, -0.34), (0.75, 0), (0.56, 0.34))
            ]
            d.polygon(points(*p), GOLD)
        disc(0.17, RED)


def shop(im, name, text, bg, fg, mark=None, sub=None):
    im.paste(bg, (0, 0, *im.size))
    im = texture(im, name)
    w, h = im.size
    d = ImageDraw.Draw(im)
    if name.startswith("road_sign_"):
        d.rounded_rectangle((8, 8, w - 9, h - 9), 19, outline=fg, width=9)
        if name.endswith("_kaogu"):
            letter(im, text, fg, (0.28, 0.1, 0.44, 0.48), tracking=24)
            letter(im, "KAOGU ST.", fg, (0.29, 0.69, 0.42, 0.19), tracking=18)
            dirs = (("← 南", 0.045), ("北 →", 0.77))
        else:
            letter(im, text, fg, (0.25, 0.1, 0.5, 0.51), tracking=61)
            letter(im, "XUEDAO ST.", fg, (0.27, 0.69, 0.46, 0.19), tracking=22)
            left, right = "东西" if name.endswith("_south") else "西东"
            dirs = (("← " + left, 0.05), (right + " →", 0.765))
        for label, x in dirs:
            letter(im, label, fg, (x, 0.33, 0.185, 0.32))
        return im
    if not text:
        return im
    if mark:
        emblem(im, mark, 0.126 * w, 0.5 * h, 0.337 * h)
    if name == "pengpengma":
        d.rectangle((0, h * 0.64, w, h), RED)
    left = 0.24 if mark else 0.055
    face = (
        BLACK
        if name.startswith(("taolin", "wangpo", "yuangong", "jinhuang", "xingaobang", "huaman"))
        else SANS
    )
    depth = 2 if name.startswith(("taolin", "wangpo", "hongfa", "wona", "xingaobang")) else 0
    area = (left, 0.09 if sub else 0.18, 0.952 - left, 0.465 if sub else 0.64)
    letter(im, text, fg, area, face, depth, 28 if len(text) <= 6 else 0)
    if sub:
        letter(
            im,
            sub,
            IVORY if name == "pengpengma" else fg,
            (left, 0.7, 0.952 - left, 0.22),
            tracking=22,
        )
    return im


def landmark(im, name, text, bg, fg):
    im.paste(bg, (0, 0, *im.size))
    im = texture(im, name)
    w, h = im.size
    d = ImageDraw.Draw(im)
    if name in ("edu_plaque", "qingshiqiao_turret"):
        if name == "edu_plaque":
            d.rectangle((9, 9, w - 10, h - 10), outline="#837458", width=4)
        else:
            for x in (0.06, 0.94):
                d.rectangle((x * w, 0, x * w + 8, h), "#72908e")
            for i in range(1, 10):
                d.rectangle((0, i * h / 10, w, i * h / 10 + 6), "#547775")
        for i, c in enumerate(text):
            s = 0.92 / len(text)
            area = (
                (0.41, 0.04 + (i + 0.41) * s, 0.18, 0.18 * s)
                if c == "·"
                else (0.12, 0.04 + (i + 0.1) * s, 0.76, 0.8 * s)
            )
            letter(im, c, fg, area, BLACK, 3 if name == "qingshiqiao_turret" else 0)
    elif name.startswith("edu_brain"):
        leaf = np.array(im)
        leaf[h // 4 :] = (52, 71, 50)
        leaf = leaf.astype(float) + np.random.default_rng(152).normal(0, 7, (h, w, 1))
        im = Image.fromarray(leaf.clip(0, 165).astype("uint8"))
        ImageDraw.Draw(im).rectangle((0, h * 0.94, w, h), "#484747")
        letter(im, text, fg, (0.145, 0.105, 0.71, 0.79), SANS, 3, 36)
    else:
        area = (0.235, 0.225, 0.53, 0.55) if name == "scst_wall" else (0.115, 0.16, 0.77, 0.68)
        letter(im, text, fg, area, BLACK if name == "scst_wall" else BOLD, 4, 74)
    return im


def brick(im):
    w, h = im.size
    rng = np.random.default_rng(152)
    d = ImageDraw.Draw(im)
    d.rectangle((0, 0, w, h), "#92918b")
    rows, cols = 20, 26
    for j in range(rows):
        y = round(j * h / rows)
        for i in range(cols):
            x = round((i - (j % 2) / 2) * w / cols)
            tint = int(rng.integers(-10, 10))
            for a in (x, x + w) if x < 0 else (x,):
                rect = (a + 2, y + 2, a + round(w / cols) - 2, y + round(h / rows) - 2)
                d.rectangle(rect, tuple(v + tint for v in (100, 103, 104)))
                d.line((a + 2, y + 2, rect[2], y + 2), "#505457", 2)
    x, y = np.arange(w) / w, np.arange(h)[:, None] / h
    noise = rng.normal(0, 2, (h, w)) + 3 * np.sin(2 * math.pi * x * 7 + 3 * y) - 13 * y**7
    return Image.fromarray((np.asarray(im) + noise[:, :, None]).clip(0, 154).astype("uint8"))


def slogan(im):
    im = brick(im)
    w, h = im.size
    emblem(im, "community", 0.105 * w, 0.5 * h, 0.23 * h)
    letter(im, "创·智院 — 在社区，爱社区", IVORY, (0.195, 0.34, 0.76, 0.32), SANS, 4)
    return im


def art(im, variant):
    w, h = im.size
    d = ImageDraw.Draw(im)
    sage, clay, ochre = "#729489", "#b6644d", "#d09b50"
    color = [sage, ochre, clay][variant]
    d.rectangle((0, 0, w, h), IVORY)
    d.rectangle((18, 18, w - 18, h - 18), color)
    d.rectangle((27, 27, w - 27, h - 27), "#dfd5bc")
    d.ellipse((w * 0.38, h * 0.16, w * 0.82, h * 0.47), [ochre, clay, sage][variant])
    for i in range(3):
        x = w * (0.34 * i - 0.54)
        d.ellipse((x, h * (0.32 + 0.06 * i), x + w, h * 1.02), ["#a2b49e", sage, "#476964"][i])
    for i in range(3):
        x = (0.06 + 0.29 * i) * w
        y = (0.58 + 0.075 * ((i + variant) % 3)) * h
        d.rectangle((x, y, x + w * 0.29, h * 0.9), [IVORY, color, "#dfbd8b"][i])
        d.polygon(
            [
                (x - w * 0.03, y),
                (x + w * 0.07, y - h * 0.073),
                (x + w * 0.22, y - h * 0.073),
                (x + w * 0.32, y),
                (x + w * 0.28, y + h * 0.016),
                (x, y + h * 0.016),
            ],
            "#394952",
        )
        for a in (0.04, 0.11, 0.18):
            d.rectangle((x + w * a, y + h * 0.038, x + w * (a + 0.05), y + h * 0.10), "#515659")
    d.rectangle((0, h * 0.86, w, h), color)
    for i in range(4):
        d.arc((-0.3 * w, h * (0.9 + i * 0.03), 1.3 * w, 1.15 * h), 180, 360, IVORY, 4)
    d.rectangle((0, 0, w - 1, h - 1), outline=IVORY, width=19)
    return im


def relief(im):
    im.paste("#494f51", (0, 0, *im.size))
    im = texture(im, "stone_relief")
    w, h = im.size
    d = ImageDraw.Draw(im)
    for i in range(2):
        d.rectangle(
            (14 + i * 9, 14 + i * 9, w - 15 - i * 9, h - 15 - i * 9), outline="#858886", width=3
        )
    for off, c in ((4, "#252b30"), (0, "#949690")):

        def line(*pts):
            d.line([(x * w, y * h + off) for x, y in pts], c, 4)

        line((0.06, 0.84), (0.94, 0.84))
        for x, r, y in ((0.23, 0.15, 0.58), (0.77, 0.15, 0.58), (0.5, 0.19, 0.36)):
            line(
                (x - r, y - 0.06),
                (x - r * 0.64, y - 0.025),
                (x - r * 0.4, y - 0.155),
                (x + r * 0.4, y - 0.155),
                (x + r * 0.64, y - 0.025),
                (x + r, y - 0.06),
                (x + r * 0.74, y + 0.033),
                (x - r * 0.74, y + 0.033),
                (x - r, y - 0.06),
            )
            for i in range(-5, 6):
                a = x + r * i * 0.14
                line((a, y + 0.037), (a, y + 0.47 if y < 0.4 else 0.84))
        d.chord((w * 0.414, h * 0.475 + off, w * 0.586, h * 0.855 + off), 180, 360, "#494f51", c, 5)
        d.rectangle((w * 0.414, h * 0.66 + off, w * 0.586, h * 0.83 + off), "#494f51")
        for a in (0.414, 0.586):
            line((a, 0.66), (a, 0.84))
    return im


class Atlas:
    def __init__(self, height=2048):
        self.im = Image.new("RGB", (2048, height), "#484746")
        self.cells = {}

    def put(self, name, x, y, width, height, draw, *args):
        g = GUTTER
        w, h = width - 2 * g, height - 2 * g
        panel = draw(Image.new("RGB", (w * SCALE, h * SCALE)), *args)
        panel = panel.resize((w, h), RESAMPLE)
        data = np.pad(np.asarray(panel), ((g, g), (g, g), (0, 0)), mode="edge")
        self.im.paste(Image.fromarray(data), (x, y))
        self.cells[name] = [
            (x + g) / self.im.width,
            (y + g) / self.im.height,
            (x + width - g) / self.im.width,
            (y + height - g) / self.im.height,
        ]

    def save(self, name):
        # JPEG ringing can exceed the source ceiling. Correct only affected blocks.
        data = np.asarray(self.im).clip(0, 228)
        for _ in range(10):
            buf = io.BytesIO()
            Image.fromarray(data).save(buf, "JPEG", quality=92, subsampling=0, optimize=True)
            pixels = np.asarray(Image.open(buf))
            peak = pixels.max(axis=2)
            if peak.max() <= 228:
                break
            over = peak.reshape(self.im.height // 8, 8, 256, 8).max(axis=(1, 3)).astype(int) - 228
            correction = np.where(over > 0, over + 2, 0).repeat(8, 0).repeat(8, 1)
            data = (data - correction[:, :, None]).clip(0, 228).astype("uint8")
        assert peak.max() <= 228, peak.max()
        if "qing_brick" in self.cells:
            assert peak[8:368, 8:1528].max() <= 165
        (OUT / (name + ".jpg")).write_bytes(buf.getvalue())
        print(name, len(self.cells), len(buf.getvalue()), "peak", peak.max())
        return self.cells


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    south, north, culture = Atlas(), Atlas(), Atlas(1024)
    for i, spec in enumerate(SOUTH[:-4]):
        south.put(spec[0], i % 2 * 880, i // 2 * 200, 880, 200, shop, *spec)
    for spec, x, width in zip(SOUTH[-4:], (0, 704, 1056, 1408), (704, 352, 352, 352)):
        south.put(spec[0], x, 1600, width, 200, shop, *spec)
    for i, spec in enumerate(NORTH):
        north.put(spec[0], i % 3 * 624, i // 3 * 156, 624, 156, shop, *spec)
    south.put(
        "scst_wall", 0, 1800, 2048, 248, landmark, "scst_wall", "四川省科学技术厅", "#b4b1a9", "#534334"
    )
    south.put(
        "qingshiqiao_turret",
        1760,
        0,
        288,
        1800,
        landmark,
        "qingshiqiao_turret",
        "青石桥市场",
        "#254b49",
        GOLD,
    )
    north.put(
        "edu_plaque", 1872, 0, 176, 1408, landmark, "edu_plaque", "四川省教育厅·智慧教育中心", IVORY, "#243959"
    )
    north.put("edu_press", 0, 1408, 2048, 352, landmark, "edu_press", "四川省教育报刊社", "#85796e", IVORY)
    for i, (name, text) in enumerate(
        [("edu_brain_left", "四川省智慧教育大脑运行指挥中心"), ("edu_brain_right", "教育部高校毕业生就业状况跟踪调查四川分中心")]
    ):
        north.put(name, 0, 1760 + i * 144, 2048, 144, landmark, name, text, "#454341", "#d7d7d0")
    culture.put("qing_brick", 0, 0, 1536, 376, brick)
    culture.put("qing_brick_slogan", 0, 376, 1536, 376, slogan)
    for i in range(3):
        culture.put("poster_" + str(i + 1), 1536 + i % 2 * 256, i // 2 * 352, 256, 352, art, i)
    culture.put("stone_relief", 0, 752, 576, 272, relief)
    manifest = {
        name: sheet.save(name)
        for name, sheet in [
            ("south_signs", south),
            ("north_signs", north),
            ("culture_wall", culture),
        ]
    }
    (OUT / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n")


if __name__ == "__main__":
    main()
