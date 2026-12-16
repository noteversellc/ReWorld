"""Photographic elevations, with surveyed panel limits to reset drift across occlusions."""

import itertools
import json
from functools import lru_cache
from pathlib import Path

import cv2 as cv
import numpy as np

OUT = Path("/Volumes/ExtDisk/Projects/ReWorld/output")
WORK = OUT / "v151-colmap"
DEST = OUT / "v151-photo-atlases"
SOURCE = OUT / "private/xuedao-video/frames-1fps-1600"
# On the 480x270 inspection grid: zero-based second, left/right x, top and
# bottom at left then right, relative width. Boundaries follow jambs/corners.
PLAN = {
    "south_east": [
        (460, 48, 253, 12, 149, 5, 134, 14),
        (445, 182, 407, 35, 134, 2, 116, 20),
        (435, 179, 476, 126, 206, 91, 242, 15),
        (70, 9, 243, 15, 162, 37, 148, 16),
        (84, 44, 178, 4, 134, 23, 129, 11),
        (87, 64, 277, 3, 125, 45, 130, 13),
        (102, 6, 153, 3, 102, 32, 102, 10),
    ],
    "south_mid": [
        (116, 55, 202, 14, 160, 39, 153, 14),
        (127, 15, 217, 7, 136, 40, 133, 18),
        (138, 62, 189, 7, 140, 20, 143, 12),
        (146, 48, 177, 5, 157, 20, 151, 12),
        (148, 86, 266, 8, 135, 27, 132, 17),
        (157, 11, 157, 7, 154, 28, 147, 13),
        (170, 43, 178, 5, 145, 17, 142, 14),
    ],
    "south_west": [
        (186, 24, 177, 3, 157, 24, 144, 17),
        (190, 48, 183, 19, 132, 34, 130, 13),
        (195, 6, 128, 7, 144, 11, 134, 14),
        (199, 58, 144, 6, 138, 7, 130, 10),
        (203, 40, 177, 5, 113, 7, 109, 19),
        (231, 206, 362, 13, 170, 6, 165, 17),
    ],
    "west_junction": [(226, 6, 189, 24, 122, 1, 117, 23), (225, 107, 254, 2, 109, 5, 108, 14)],
    "north_west": [
        (261, 39, 195, 2, 115, 12, 114, 9),
        (263, 43, 257, 5, 142, 22, 139, 12),
        (268, 104, 327, 8, 134, 39, 127, 15),
        (285, 153, 345, 4, 145, 21, 139, 11),
        (294, 137, 311, 3, 121, 19, 117, 12),
        (304, 46, 184, 5, 126, 33, 124, 11),
        (317, 25, 165, 4, 119, 28, 116, 10),
        (321, 86, 235, 6, 113, 25, 109, 11),
        (327, 105, 284, 26, 111, 41, 108, 13),
    ],
    "north_mid": [
        (340, 174, 336, 2, 111, 25, 115, 12),
        (346, 203, 460, 17, 135, 3, 132, 17),
        (403, 35, 217, 45, 201, 39, 199, 16),
        (401, 100, 398, 4, 148, 4, 146, 24),
        (405, 164, 396, 15, 156, 2, 143, 16),
        (416, 14, 194, 52, 188, 85, 176, 15),
        (449, 46, 372, 70, 268, 70, 268, 21),
    ],
    "north_east": [
        (466, 11, 184, 14, 173, 15, 170, 12),
        (472, 181, 437, 20, 174, 22, 168, 22),
        (489, 84, 291, 9, 184, 19, 181, 16),
        (505, 137, 343, 62, 224, 57, 226, 17),
        (489, 318, 467, 66, 181, 63, 179, 15),
        (510, 236, 388, 54, 191, 36, 184, 13),
    ],
}


def gray(im):
    return cv.cvtColor(im, cv.COLOR_BGR2GRAY)


def straighten(im):
    lines = cv.HoughLinesP(
        cv.Canny(gray(im)[:550], 65, 155), 1, np.pi / 720, 55, minLineLength=62, maxLineGap=12
    )
    data = []
    if lines is not None:
        for x, y, a, b in lines[:, 0]:
            if abs(b - y) > 55 and abs(a - x) < 0.16 * abs(b - y):
                data.append(((x + a) / 2 - 800, (a - x) / (b - y)))
    slope, roll = 0.0, 0.0
    if len(data) >= 5:
        x, y = np.array(data).T
        roll = np.median(y)
        if np.ptp(x) > 450:
            # dx/dy = roll + (x-cx) / (y-cy+vanishing_distance)
            vx, vy, _x0, _y0 = cv.fitLine(
                np.array([x / 800, y]).T, cv.DIST_HUBER, 0, 0.001, 0.001
            ).ravel()
            if abs(vx) > 0.9:
                slope = np.clip(vy / vx / 800, -0.00014, 0.00014)
                roll = np.median(y - x * slope)
    angle = float(np.clip(-np.degrees(np.arctan(roll)), -4, 4))
    rot = np.vstack((cv.getRotationMatrix2D((800, 450), angle, 1), [0, 0, 1]))
    origin = np.array([[1, 0, -800], [0, 1, -450], [0, 0, 1.0]])
    return np.linalg.inv(origin) @ np.array(
        [[1, 0, 0], [0, 1, 0], [0, slope, 1]]
    ) @ origin @ rot, angle


def features(im):
    band = gray(im)[45:504]
    kp, desc = cv.ORB_create(nfeatures=2400, fastThreshold=12).detectAndCompute(band, None)
    return np.float32([k.pt for k in kp]).reshape(-1, 2) + [0, 45], desc


def pair(first, second):
    a, d = first
    b, e = second
    if d is None or e is None or min(len(d), len(e)) < 12:
        return None
    good = [
        (m.queryIdx, m.trainIdx)
        for m, n in cv.BFMatcher(cv.NORM_HAMMING).knnMatch(d, e, k=2)
        if m.distance < 0.76 * n.distance
    ]
    if len(good) < 12:
        return None
    i, j = np.array(good).T
    H, keep = cv.findHomography(a[i], b[j], cv.RANSAC, 3.5, maxIters=1500)
    if H is None or keep.sum() < 12:
        return None
    src = a[i][keep.ravel() > 0]
    if np.ptp(src[:, 0]) < 160 or np.ptp(src[:, 1]) < 58:
        return None
    dx, dy = np.median((b[j] - a[i])[keep.ravel() > 0], axis=0)
    return {"dx": float(dx), "dy": float(dy), "inliers": len(src), "H": H.tolist()}


def scan():
    prev = None
    log = []
    for i in range(522):
        im = undistort(i)
        T, angle = straighten(im)
        feat = features(cv.warpPerspective(im, T, (1600, 900)))
        log.append(
            {
                "timeSec": i + 0.5,
                "roll": angle,
                "T": T.tolist(),
                "from_previous": pair(prev, feat) if prev else None,
            }
        )
        prev = feat
    return log


@lru_cache(8)
def undistort(i):
    im = cv.imread(str(SOURCE / f"f-{i + 1:04}.jpg"))
    assert im.shape == (900, 1600, 3)
    return cv.remap(im, *maps, cv.INTER_LINEAR, borderMode=cv.BORDER_REPLICATE)


def calibrate():
    global maps
    cam = json.loads((WORK / "colmap_summary.json").read_text())["calibrated_camera"]["equivalent"][
        "1600x900"
    ]
    K = np.array([[cam["fx"], 0, cam["cx"]], [0, cam["fy"], cam["cy"]], [0, 0, 1.0]])
    distortion = np.array([cam["k1"], 0.0, 0.0, 0.0])
    maps = cv.initUndistortRectifyMap(K, distortion, None, K, (1600, 900), cv.CV_32FC1)
    DEST.mkdir(exist_ok=True)
    cache = DEST / "motion.json"
    if cache.exists():
        data = json.loads(cache.read_text())
        if data["camera"] == cam:
            return data["frames"]
    frames = scan()
    cache.write_text(json.dumps({"camera": cam, "frames": frames}))
    return frames


def panel(spec, log):
    i, x1, x2, t1, b1, t2, b2, _ = spec
    w = int((x2 - x1) / 0.3)
    h = int((b1 + b2 - t1 - t2) / 0.6)
    quad = np.float32([[x1, t1], [x2, t2], [x2, b2], [x1, b1]]) / 0.3
    T = np.array(log[i]["T"])
    # Locate the control lines after stabilization. Keep the vertical axes parallel.
    q = cv.perspectiveTransform(quad[None], T)[0]
    q[:, 0] = [q[0, 0], q[1, 0], q[1, 0], q[0, 0]]
    M = cv.getPerspectiveTransform(q, np.float32([[0, 0], [w, 0], [w, h], [0, h]]))
    candidates = []
    for j in (i, i - 1, i + 1):
        H = np.eye(3)
        if j != i:
            p = log[max(i, j)]["from_previous"]
            if not p or p["inliers"] < 24:
                continue
            H = np.array(p["H"])
            if j > i:
                H = np.linalg.inv(H)
        transform = M @ H @ np.array(log[j]["T"])
        coords = cv.perspectiveTransform(
            np.float32([[[0, 0], [w, 0], [w, h], [0, h]]]), np.linalg.inv(transform)
        )[0]
        if j != i and (
            not cv.isContourConvex(coords) or cv.contourArea(coords, oriented=True) < w * h * 0.65
        ):
            continue
        im = cv.warpPerspective(undistort(j), transform, (w, h), borderMode=cv.BORDER_REPLICATE)
        candidates.append((j, im, gray(im), coords))
    anchor = candidates[0][2]
    target = np.zeros((h, w, 3), np.float32)
    weights = np.zeros(w, np.float32)
    ids = []
    edges = np.linspace(0, w, max(2, round(w / 172) + 1), dtype=int)
    for a, b in itertools.pairwise(edges):
        l, r = max(0, a - 24), min(w, b + 24)
        scores = []
        for j, im, g, coords in candidates:
            region = g[:, l:r]
            delta = cv.absdiff(region, anchor[:, l:r])
            u = (a + b) / 2 / w
            x = coords[[0, 3], 0] * (1 - u) + coords[[1, 2], 0] * u
            if j != i and (min(x) < 120 or max(x) > 1480 or np.percentile(delta, 80) > 30):
                continue
            sharp = cv.Laplacian(region, cv.CV_32F).var()
            score = np.log(1 + sharp) - abs(x.mean() - 800) / 800 - delta.mean() / 65
            scores.append((score, j, im))
        score, j, im = max(scores, key=lambda s: s[0])
        ids.append(j)
        ramp = np.minimum(np.arange(1, r - l + 1), np.arange(r - l, 0, -1)).clip(max=48) / 48
        conf = ramp * np.exp(0.3 * score)
        weights[l:r] += conf
        target[:, l:r] += im[:, l:r] * conf[None, :, None]
    return (target / weights[None, :, None]).astype(np.uint8), ids


# Measured eaves in the rectified patches. Register both sides of the red
# coping to a common UV break without stretching the apartment over the wall.
COPING = {
    138: (0.531, 0.594),
    146: (0.589, 0.674),
    148: (0.613, 0.705),
    157: (0.52, 0.59),
    170: (0.426, 0.444),
}


def align_coping(im, anchor):
    h, w = im.shape[:2]
    eave = np.linspace(*COPING[anchor], w)
    x, y = np.meshgrid(np.arange(w), np.arange(h) / h)
    v = np.where(y < 0.58, y * eave / 0.58, eave + (y - 0.58) * (1 - eave) / 0.42)
    return cv.remap(
        im, x.astype("f"), (v * h).astype("f"), cv.INTER_LINEAR, borderMode=cv.BORDER_REPLICATE
    )


def save(name, im):
    preview = cv.resize(im, (min(1536, im.shape[1]), min(520, im.shape[0])))
    for suffix, image, quality in [(".jpg", im, 95), ("-review.jpg", preview, 94)]:
        path = DEST / (name + suffix)
        if not cv.imwrite(str(path), image, [cv.IMWRITE_JPEG_QUALITY, quality]):
            raise OSError(path)


def ground():
    def sample(i, pts, w, h):
        M = cv.getPerspectiveTransform(
            np.float32(pts) * 2, np.float32([[0, 0], [w, 0], [w, h], [0, h]])
        )
        return cv.warpPerspective(undistort(i), M, (w, h))

    road = sample(45, [(102, 365), (380, 329), (474, 387), (54, 436)], 512, 336)
    road = np.clip(road.astype(float) - cv.GaussianBlur(road, (0, 0), 35) + 129, 0, 255)
    road = np.vstack([road, road[::-1]])
    road = np.hstack([road, road[:, ::-1]])
    road[331:341, 258:766] = road[331:341, 258:766] * 0.25 + np.array([63, 171, 212]) * 0.75
    brick = sample(174, [(672, 396), (768, 401), (789, 440), (669, 436)], 256, 176)
    brick = np.vstack([brick, brick[::-1]])
    save(
        "ground_atlas",
        np.vstack([road, np.tile(np.hstack([brick, brick[:, ::-1]]), (1, 2, 1))]).astype("uint8"),
    )


def build():
    log = calibrate()
    audit = {}
    for name, specs in PLAN.items():
        W = 2048 if name == "west_junction" else 4096
        edges = np.rint(
            np.cumsum([0] + [s[-1] for s in specs]) * W / sum(s[-1] for s in specs)
        ).astype(int)
        atlas = np.empty((1024, W, 3), np.uint8)
        audit[name] = []
        for s, l, r in zip(specs, edges, edges[1:]):
            im, ids = panel(s, log)
            if s[0] in COPING:
                im = align_coping(im, s[0])
            pad = 0 if l == 0 else 8
            tile = cv.resize(im, (int(r - l) + pad, 1024), interpolation=cv.INTER_CUBIC)
            if pad:
                ramp = np.linspace(0, 1, pad)[None, :, None]
                tile[:, :pad] = tile[:, :pad] * ramp + atlas[:, l - pad : l] * (1 - ramp)
            atlas[:, l - pad : r] = tile
            audit[name].append({"u": [l / W, r / W], "anchor": s[0], "strips": ids})
        save(name, atlas)
        print(name, audit[name])
    (DEST / "panels.json").write_text(json.dumps(audit, indent=2))
    ground()


if __name__ == "__main__":
    build()
