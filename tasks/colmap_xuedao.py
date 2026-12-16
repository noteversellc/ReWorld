"""VST-151 | CPU SfM on the private 1 Hz export. Reuse completed mapped models."""

import itertools
import json
from pathlib import Path

import cv2
import numpy as np
import pycolmap as pc

OUT = Path("/Volumes/ExtDisk/Projects/ReWorld/output")
SOURCE = OUT / "private/xuedao-video/frames-1fps-1600"
WORK = OUT / "v151-colmap"
IMAGES = WORK / "images"
SPARSE = WORK / "sparse"
DB = str(WORK / "database.db")
SCALE = 1280 / 1600


def select_frames():
    IMAGES.mkdir(parents=True, exist_ok=True)
    files = sorted(SOURCE.glob("f-*.jpg"))
    assert len(files) == 522
    records = {}
    for i in range(0, len(files), 2):
        candidates = []
        for path in files[i : i + 2]:
            frame = cv2.imread(str(path))
            assert frame.shape[:2] == (900, 1600)
            gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
            lum = float(gray.mean())
            if 40 < lum < 218:
                score = float(cv2.Laplacian(gray, cv2.CV_32F).var())
                candidates.append((score, path.stem + ".png", lum, frame))
        score, name, lum, frame = max(candidates)
        records[name] = {"timeSec": int(name[2:6]) - 0.5, "sharpness": score, "luma": lum}
        if not cv2.imwrite(
            str(IMAGES / name),
            cv2.resize(frame, (1280, 720), interpolation=cv2.INTER_AREA),
            [cv2.IMWRITE_PNG_COMPRESSION, 1],
        ):
            raise OSError(IMAGES / name)
    (WORK / "selected.json").write_text(json.dumps(records, indent=2))
    return records


def reconstruct():
    if Path(DB).exists():
        raise FileExistsError("Use a clean v151-colmap directory for a new feature database")
    records = select_frames()
    SPARSE.mkdir(exist_ok=True)
    pc.extract_features(
        DB,
        str(IMAGES),
        image_names=list(records),
        camera_mode=pc.CameraMode.SINGLE,
        camera_model="SIMPLE_RADIAL",
        reader_options=pc.ImageReaderOptions(default_focal_length_factor=0.82),
        sift_options=pc.SiftExtractionOptions(
            use_gpu=False, num_threads=8, first_octave=0, max_num_features=3072
        ),
        device=pc.Device.cpu,
    )
    db = pc.Database()
    db.open(DB)
    count = db.num_images
    db.close()
    if count != len(records):
        raise RuntimeError(f"Only {count} images decoded, check the COLMAP bitmap reader")
    pc.match_sequential(
        DB,
        sift_options=pc.SiftMatchingOptions(use_gpu=False, num_threads=8),
        matching_options=pc.SequentialMatchingOptions(overlap=12, quadratic_overlap=False),
        device=pc.Device.cpu,
    )
    options = pc.IncrementalPipelineOptions(
        num_threads=8,
        min_model_size=6,
        ba_global_frames_ratio=1.2,
        ba_global_points_ratio=1.2,
        ba_local_max_num_iterations=15,
        ba_global_max_num_iterations=30,
        ba_global_max_refinements=2,
        ba_local_function_tolerance=1e-5,
        ba_global_function_tolerance=1e-5,
    )
    options.mapper.init_min_tri_angle = 9
    return pc.incremental_mapping(DB, str(IMAGES), str(SPARSE), options)


def transition(t):
    # Context visible near each cut, not a causal classification by COLMAP.
    return next(
        note
        for end, note in [
            (5, "片头从沿街转向横拍"),
            (57, "院前树干、停靠车辆与垃圾箱遮挡"),
            (78, "院门处摇镜，斑马线与大树遮挡"),
            (118, "拱窗底商至十字路口，侧向视角变化"),
            (174, "酒店至灰墙，近车、摊档与树干穿画"),
            (209, "底商段斜视及车流遮挡"),
            (220, "厢式货车及近树遮挡"),
            (251, "西口多次转向与横穿"),
            (288, "返程院门、货车、行人与回摆"),
            (347, "连续相似底商、车辆与树干遮挡"),
            (399, "回望对街及柱廊，近车与路树遮挡"),
            (468, "反复仰拍、回看南院、近距离门柱"),
            (522, "转角、仰拍、路口横摇与片尾"),
        ]
        if t <= end
    )


def camera_info(camera):
    f, cx, cy, k = map(float, camera.params)

    def scaled(s):
        return {
            "fx": f * s,
            "fy": f * s,
            "cx": cx * s,
            "cy": cy * s,
            "k1": k,
            "hfov_deg": float(np.degrees(2 * np.arctan(640 / f))),
        }

    return dict(
        **scaled(1),
        model="SIMPLE_RADIAL",
        resolution=[1280, 720],
        equivalent={f"{w}x{w * 9 // 16}": scaled(w / 1280) for w in (1600, 1920)},
    )


def plot(ax, model, frames, title):
    rotations = np.array([im.cam_from_world().rotation.matrix() for im in frames])
    up = -rotations[:, 1].mean(0)
    up /= np.linalg.norm(up)
    right = np.cross(rotations[0, 2], up)
    right /= np.linalg.norm(right)
    plane = np.column_stack((right, np.cross(up, right)))
    centers = np.stack([im.projection_center() for im in frames]) @ plane
    forward = rotations[:, 2] @ plane
    cloud = np.stack([p.xyz for p in model.points3D.values()]) @ plane
    lo, hi = np.percentile(cloud, [2, 98], axis=0)
    lo, hi = np.minimum(lo, centers.min(0)), np.maximum(hi, centers.max(0))
    scale = np.max(hi - lo)
    ax.scatter(*cloud.T, s=0.5, c="#96abb4", alpha=0.5, linewidths=0)
    ax.quiver(
        *centers.T,
        *forward.T,
        color="#178481",
        angles="xy",
        scale_units="xy",
        scale=13 / scale,
        width=0.003,
    )
    ax.scatter(*centers.T, c=np.arange(len(frames)), cmap="plasma", s=15, zorder=3)
    ax.set(
        xlim=(lo[0] - 0.09 * scale, hi[0] + 0.09 * scale),
        ylim=(lo[1] - 0.09 * scale, hi[1] + 0.09 * scale),
        aspect="equal",
        title=title,
    )
    ax.grid(alpha=0.18)


def summarize(models):
    import matplotlib

    matplotlib.use("Agg")
    import matplotlib.pyplot as plt

    records = json.loads((WORK / "selected.json").read_text())
    assert models, "No registered models"
    rows = (len(models) + 1) // 2
    fig, axes = plt.subplots(rows, 2, figsize=(15, 4.7 * rows), squeeze=False, layout="constrained")
    stats, unique = [], set()
    for ax, (key, model) in zip(
        axes.flat, sorted(models.items(), key=lambda x: -x[1].num_reg_images())
    ):
        frames = sorted([model.images[i] for i in model.reg_image_ids()], key=lambda im: im.name)
        names = [im.name for im in frames]
        unique.update(names)
        times = [records[n]["timeSec"] for n in names]
        t, u = times[0], times[-1]
        model.update_point_3d_errors()
        stats.append(
            {
                "id": key,
                "start_timeSec": t,
                "end_timeSec": u,
                "registered_images": len(names),
                "points3d": model.num_points3D(),
                "mean_track_length": model.compute_mean_track_length(),
                "mean_reprojection_error_px": model.compute_mean_reprojection_error(),
                "camera": camera_info(frames[0].camera),
                "images": names,
                "boundary_hypotheses": [transition(t), transition(u)],
                "gaps_over_5s": [
                    [a, b, transition((a + b) / 2)] for a, b in itertools.pairwise(times) if b - a > 5
                ],
            }
        )
        plot(
            ax,
            model,
            frames,
            f"#{key}    {t} – {u} s    /    {len(names)} views    /    {model.num_points3D():,} points",
        )
    if len(stats) % 2:
        axes.flat[-1].axis("off")
    main = stats[0]
    summary = {
        "input_frames": len(records),
        "source_frames": 522,
        "colmap_scale": SCALE,
        "num_submodels": len(stats),
        "largest_model_registered_images": main["registered_images"],
        "total_registered_images": len(unique),
        "largest_model_points3d": main["points3d"],
        "total_points3d": sum(m["points3d"] for m in stats),
        "calibrated_camera": main["camera"],
        "mean_track_length": main["mean_track_length"],
        "mean_reprojection_error_px": main["mean_reprojection_error_px"],
        "metric_scope": "largest model, 1280x720, mean over points",
        "submodels": stats,
    }
    (WORK / "colmap_summary.json").write_text(json.dumps(summary, indent=2, ensure_ascii=False))
    fig.suptitle(
        f"Xuedao   /   {len(stats)} independent SfM models   /   {len(unique)} of {len(records)} views\n"
        "Local arbitrary units per panel · mean camera up · purple to yellow in time · teal viewing directions"
    )
    fig.savefig(WORK / "colmap_trajectory.png", dpi=190)


if __name__ == "__main__":
    saved = {int(p.parent.name): pc.Reconstruction(str(p.parent)) for p in SPARSE.glob("*/images.bin")}
    summarize(saved or reconstruct())
