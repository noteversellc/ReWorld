"""Host daemon for two-stage video keyframe extraction and restore evidence staging.

Single writer for <videos>/<id>-dense/ and <restore>/video_evidence.json.
Never modifies <videos>/index.json. Compatible with CentOS 7 Python 3.6.8.
"""
import datetime
import fcntl
import hashlib
import io
import json
import os
import re
import shutil
import subprocess
import tarfile
import time
from pathlib import Path

DEFAULT_VIDEOS_DIR = '/opt/reworld-trial/data/videos'
DEFAULT_RESTORE_DIR = '/opt/reworld/restore'
DEFAULT_LOCK_PATH = '/opt/reworld/video_worker.lock'
DEFAULT_IMAGE = 'reworld-render:92'

ID_RE = re.compile(r'^[a-f0-9]{32}$')
DENSE_FILE_RE = re.compile(r'^dense-(\d+)\.jpg$')
MAX_DENSE_FRAMES = 64
MAX_DENSE_FRAME_BYTES = 800 * 1024
MIN_JPEG_BYTES = 128
MAX_RESTORE_FRAMES = 12
TURNAROUND_KEYWORDS = ('调头', '掉头', '折返', '对面', '往返', '来回')


def unlink_quiet(path):
    try:
        path.unlink()
    except FileNotFoundError:
        pass


def safe_chown(path, uid, gid):
    if uid is None or gid is None:
        return
    try:
        os.chown(str(path), uid, gid)
    except (PermissionError, OSError):
        pass


def safe_chmod(path, mode):
    try:
        os.chmod(str(path), mode)
    except OSError:
        pass


def write_json_atomic(path, payload, uid=None, gid=None, mode=0o600):
    tmp = path.parent / (path.name + '.tmp.%d' % os.getpid())
    tmp.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding='utf-8')
    safe_chmod(tmp, mode)
    safe_chown(tmp, uid, gid)
    tmp.replace(path)
    safe_chmod(path, mode)
    safe_chown(path, uid, gid)


def classify_route_mode(note):
    text = (note or '').strip()
    if '东' in text and '西' in text:
        first_e = text.find('东')
        first_w = text.find('西')
        last_e = text.rfind('东')
        last_w = text.rfind('西')
        has_turn = (
            any(kw in text for kw in TURNAROUND_KEYWORDS)
            or (first_e < first_w < last_e)
            or (first_w < first_e < last_w)
        )
        if has_turn:
            return 'east_west_roundtrip' if first_e < first_w else 'west_east_roundtrip'
        return 'east_to_west' if first_e < first_w else 'west_to_east'
    return 'chronological'


def annotate_route_position(route_mode, progress):
    p = max(0.0, min(1.0, float(progress)))
    if route_mode == 'east_west_roundtrip':
        if p < 0.45:
            segment = 'east_to_west_south'
            facing = 'south'
            east_to_west = round(p / 0.45, 3)
        elif p <= 0.55:
            segment = 'west_turnaround'
            facing = 'west_intersection'
            east_to_west = 1.0
        else:
            segment = 'west_to_east_north'
            facing = 'north'
            east_to_west = round(max(0.0, 1.0 - (p - 0.55) / 0.45), 3)
    elif route_mode == 'west_east_roundtrip':
        if p < 0.45:
            segment = 'west_to_east_north'
            facing = 'north'
            east_to_west = round(max(0.0, 1.0 - p / 0.45), 3)
        elif p <= 0.55:
            segment = 'east_turnaround'
            facing = 'east_intersection'
            east_to_west = 0.0
        else:
            segment = 'east_to_west_south'
            facing = 'south'
            east_to_west = round(min(1.0, (p - 0.55) / 0.45), 3)
    elif route_mode == 'east_to_west':
        east_to_west = round(p, 3)
        facing = 'street'
        if p < 0.35:
            segment = 'front_segment'
        elif p <= 0.7:
            segment = 'middle_segment'
        else:
            segment = 'end_segment'
    elif route_mode == 'west_to_east':
        east_to_west = round(max(0.0, 1.0 - p), 3)
        facing = 'street'
        if p < 0.35:
            segment = 'front_segment'
        elif p <= 0.7:
            segment = 'middle_segment'
        else:
            segment = 'end_segment'
    else:
        east_to_west = round(p, 3)
        facing = 'street'
        if p < 0.35:
            segment = 'front_segment'
        elif p <= 0.7:
            segment = 'middle_segment'
        else:
            segment = 'end_segment'
    approx_x = round(125.0 - 250.0 * east_to_west, 1)
    return {
        'segment': segment,
        'facing': facing,
        'eastToWest': east_to_west,
        'approxX': approx_x,
    }


def laplacian_variance_2d(grid):
    """Compute discrete 4-neighbor Laplacian variance on a 2D grayscale grid."""
    h = len(grid)
    if h < 3:
        return 0.0
    w = len(grid[0])
    if w < 3:
        return 0.0
    values = []
    for y in range(1, h - 1):
        prev_row = grid[y - 1]
        cur_row = grid[y]
        next_row = grid[y + 1]
        for x in range(1, w - 1):
            lap = (
                float(prev_row[x])
                + float(next_row[x])
                + float(cur_row[x - 1])
                + float(cur_row[x + 1])
                - 4.0 * float(cur_row[x])
            )
            values.append(lap)
    n = len(values)
    if n == 0:
        return 0.0
    mean = sum(values) / float(n)
    return sum((v - mean) ** 2 for v in values) / float(n)


def target_window_count(duration_sec):
    if duration_sec <= 0:
        return 6
    return min(48, max(6, int(round(float(duration_sec) / 11.0))))


def select_sharp_frames(candidates, duration_sec):
    """Select the sharpest well-exposed frame in each uniform time window."""
    if not candidates:
        return []
    dur = float(duration_sec)
    if dur <= 0:
        dur = max(float(c.get('timeSec', 0.0)) for c in candidates)
    if dur <= 0:
        best = max(candidates, key=lambda c: float(c.get('sharpness', 0.0)))
        return [best]

    k = target_window_count(dur)
    span = dur / float(k)
    buckets = [[] for _ in range(k)]
    for cand in candidates:
        t = max(0.0, float(cand.get('timeSec', 0.0)))
        idx = int(t / span) if span > 0 else 0
        if idx >= k:
            idx = k - 1
        buckets[idx].append(cand)

    selected = []
    for i, bucket in enumerate(buckets):
        if not bucket:
            continue
        center = (i + 0.5) * span
        normal = [c for c in bucket if 15.0 <= float(c.get('luma', 128.0)) <= 248.0]
        pool = normal if normal else bucket
        best = max(
            pool,
            key=lambda c: (float(c.get('sharpness', 0.0)), -abs(float(c.get('timeSec', 0.0)) - center)),
        )
        selected.append(best)

    if not selected:
        best = max(candidates, key=lambda c: float(c.get('sharpness', 0.0)))
        selected.append(best)
    selected.sort(key=lambda c: float(c.get('timeSec', 0.0)))
    return selected


CONTAINER_EXTRACT_SCRIPT = r"""
import hashlib
import io
import json
import os
import subprocess
import sys
import tarfile
import numpy as np
from PIL import Image

MAX_FRAME_BYTES = 800 * 1024
TURNAROUND_KEYWORDS = ('调头', '掉头', '折返', '对面', '往返', '来回')


def classify_route_mode(note):
    text = (note or '').strip()
    if '东' in text and '西' in text:
        first_e = text.find('东')
        first_w = text.find('西')
        last_e = text.rfind('东')
        last_w = text.rfind('西')
        has_turn = (
            any(kw in text for kw in TURNAROUND_KEYWORDS)
            or (first_e < first_w < last_e)
            or (first_w < first_e < last_w)
        )
        if has_turn:
            return 'east_west_roundtrip' if first_e < first_w else 'west_east_roundtrip'
        return 'east_to_west' if first_e < first_w else 'west_to_east'
    return 'chronological'


def annotate_route_position(route_mode, progress):
    p = max(0.0, min(1.0, float(progress)))
    if route_mode == 'east_west_roundtrip':
        if p < 0.45:
            segment, facing, e2w = 'east_to_west_south', 'south', round(p / 0.45, 3)
        elif p <= 0.55:
            segment, facing, e2w = 'west_turnaround', 'west_intersection', 1.0
        else:
            segment, facing, e2w = 'west_to_east_north', 'north', round(max(0.0, 1.0 - (p - 0.55) / 0.45), 3)
    elif route_mode == 'west_east_roundtrip':
        if p < 0.45:
            segment, facing, e2w = 'west_to_east_north', 'north', round(max(0.0, 1.0 - p / 0.45), 3)
        elif p <= 0.55:
            segment, facing, e2w = 'east_turnaround', 'east_intersection', 0.0
        else:
            segment, facing, e2w = 'east_to_west_south', 'south', round(min(1.0, (p - 0.55) / 0.45), 3)
    elif route_mode == 'east_to_west':
        e2w, facing = round(p, 3), 'street'
        segment = 'front_segment' if p < 0.35 else ('middle_segment' if p <= 0.7 else 'end_segment')
    elif route_mode == 'west_to_east':
        e2w, facing = round(max(0.0, 1.0 - p), 3), 'street'
        segment = 'front_segment' if p < 0.35 else ('middle_segment' if p <= 0.7 else 'end_segment')
    else:
        e2w, facing = round(p, 3), 'street'
        segment = 'front_segment' if p < 0.35 else ('middle_segment' if p <= 0.7 else 'end_segment')
    return {
        'segment': segment,
        'facing': facing,
        'eastToWest': e2w,
        'approxX': round(125.0 - 250.0 * e2w, 1),
    }


def probe_video(path):
    proc = subprocess.run(
        ['ffprobe', '-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', path],
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        timeout=60,
    )
    if proc.returncode != 0:
        raise RuntimeError('ffprobe failed: ' + proc.stderr.decode('utf-8', errors='replace')[:200])
    info = json.loads(proc.stdout.decode('utf-8', errors='replace'))
    duration = 0.0
    fmt = info.get('format') or {}
    if fmt.get('duration'):
        try:
            duration = float(fmt['duration'])
        except (TypeError, ValueError):
            duration = 0.0
    width = 0
    height = 0
    for st in info.get('streams') or []:
        if st.get('codec_type') == 'video':
            width = int(st.get('width') or 0)
            height = int(st.get('height') or 0)
            if duration <= 0 and st.get('duration'):
                try:
                    duration = float(st['duration'])
                except (TypeError, ValueError):
                    pass
            break
    return duration, width, height


def score_jpeg(raw_jpg):
    with Image.open(io.BytesIO(raw_jpg)) as im:
        im = im.convert('RGB')
        w, h = im.size
        gray = im.convert('L')
        gray.thumbnail((480, 480))
        arr = np.asarray(gray, dtype=np.float32)
        luma = float(arr.mean()) if arr.size else 0.0
        if arr.shape[0] >= 3 and arr.shape[1] >= 3:
            lap = arr[:-2, 1:-1] + arr[2:, 1:-1] + arr[1:-1, :-2] + arr[1:-1, 2:] - 4.0 * arr[1:-1, 1:-1]
            sharpness = float(lap.var())
        else:
            sharpness = 0.0
    return w, h, sharpness, luma


def reencode_clean_jpeg(raw_jpg):
    with Image.open(io.BytesIO(raw_jpg)) as im:
        rgb = im.convert('RGB')
        rgb.thumbnail((1280, 1280))
        w, h = rgb.size
        for q in (88, 78, 68, 56):
            buf = io.BytesIO()
            rgb.save(buf, format='JPEG', quality=q, optimize=True)
            out = buf.getvalue()
            if len(out) <= MAX_FRAME_BYTES:
                return out, w, h
        return out, w, h


def iter_mjpeg_frames(stream):
    buf = bytearray()
    while True:
        chunk = stream.read(65536)
        if not chunk:
            break
        buf.extend(chunk)
        while True:
            start = buf.find(b'\xff\xd8')
            if start < 0:
                buf.clear()
                break
            if start > 0:
                del buf[:start]
            end = buf.find(b'\xff\xd9', 2)
            if end < 0:
                break
            frame = bytes(buf[:end + 2])
            del buf[:end + 2]
            yield frame


def main():
    job = json.loads(os.environ.get('VIDEO_JOB_JSON', '{}'))
    duration, probed_w, probed_h = probe_video('/input.bin')
    if duration > 600:
        sample_fps = 0.5
    elif 0 < duration < 12:
        sample_fps = 2.0
    else:
        sample_fps = 1.0

    vf = "fps=%s,scale='min(1280,iw)':-2,format=yuvj420p" % (sample_fps,)
    proc = subprocess.Popen(
        [
            'ffmpeg', '-nostdin', '-hide_banner', '-loglevel', 'error',
            '-i', '/input.bin', '-map', '0:v:0', '-an', '-sn', '-dn', '-vf', vf,
            '-f', 'image2pipe', '-vcodec', 'mjpeg', '-q:v', '3', '-',
        ],
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
    )

    known_duration = duration > 0
    k = min(48, max(6, int(round(duration / 11.0)))) if known_duration else 0
    span = (duration / float(k)) if known_duration else 0.0
    best_normal = {}
    best_any = {}
    buffered = []
    total_sampled = 0
    out_w, out_h = probed_w, probed_h

    for raw in iter_mjpeg_frames(proc.stdout):
        t_sec = round((total_sampled + 0.5) / sample_fps, 2)
        if known_duration and t_sec > duration:
            t_sec = round(duration, 2)
        total_sampled += 1
        try:
            w, h, sharpness, luma = score_jpeg(raw)
        except Exception:
            continue
        out_w, out_h = w, h
        cand = {
            'timeSec': t_sec,
            'sharpness': round(sharpness, 2),
            'luma': round(luma, 1),
            'raw': raw,
        }
        if known_duration:
            win = min(k - 1, int(t_sec / span)) if span > 0 else 0
            center = (win + 0.5) * span
            score_key = (cand['sharpness'], -abs(t_sec - center))
            prev_any = best_any.get(win)
            if prev_any is None or score_key > prev_any[0]:
                best_any[win] = (score_key, cand)
            if 15.0 <= luma <= 248.0:
                prev_norm = best_normal.get(win)
                if prev_norm is None or score_key > prev_norm[0]:
                    best_normal[win] = (score_key, cand)
        else:
            if len(buffered) < 600:
                buffered.append(cand)

    stderr_bytes = proc.stderr.read()
    ret = proc.wait()
    if ret != 0 and total_sampled == 0:
        raise RuntimeError('ffmpeg failed: ' + stderr_bytes.decode('utf-8', errors='replace')[:200])

    if not known_duration:
        duration = round(total_sampled / sample_fps, 2) if total_sampled > 0 else 0.0
        k = min(48, max(6, int(round(duration / 11.0)))) if duration > 0 else 1
        span = (duration / float(k)) if duration > 0 else 1.0
        for cand in buffered:
            win = min(k - 1, int(cand['timeSec'] / span)) if span > 0 else 0
            center = (win + 0.5) * span
            score_key = (cand['sharpness'], -abs(cand['timeSec'] - center))
            prev_any = best_any.get(win)
            if prev_any is None or score_key > prev_any[0]:
                best_any[win] = (score_key, cand)
            if 15.0 <= cand['luma'] <= 248.0:
                prev_norm = best_normal.get(win)
                if prev_norm is None or score_key > prev_norm[0]:
                    best_normal[win] = (score_key, cand)

    chosen = []
    for win in range(k):
        entry = best_normal.get(win) or best_any.get(win)
        if entry is not None:
            chosen.append(entry[1])
    chosen.sort(key=lambda c: c['timeSec'])
    if not chosen:
        raise RuntimeError('no decodable video frames')

    route_mode = classify_route_mode(job.get('note', ''))
    segments = {}
    frames_meta = []
    jpg_blobs = []
    final_w, final_h = out_w, out_h
    for idx, cand in enumerate(chosen):
        jpg, fw, fh = reencode_clean_jpeg(cand['raw'])
        final_w, final_h = fw, fh
        progress = (cand['timeSec'] / duration) if duration > 0 else 0.0
        pos = annotate_route_position(route_mode, progress)
        seg = pos['segment']
        segments[seg] = segments.get(seg, 0) + 1
        fname = 'dense-%d.jpg' % idx
        frames_meta.append({
            'index': idx,
            'file': fname,
            'timeSec': cand['timeSec'],
            'sharpness': cand['sharpness'],
            'luma': cand['luma'],
            'sha256': hashlib.sha256(jpg).hexdigest(),
            'bytes': len(jpg),
            'segment': seg,
            'facing': pos['facing'],
            'eastToWest': pos['eastToWest'],
            'approxX': pos['approxX'],
        })
        jpg_blobs.append((fname, jpg))

    manifest = {
        'version': 1,
        'uploadId': job.get('uploadId', ''),
        'videoSha256': job.get('sha256', ''),
        'routeMode': route_mode,
        'width': final_w,
        'height': final_h,
        'durationSec': round(duration, 2),
        'sampleFps': sample_fps,
        'totalSampled': total_sampled,
        'frameCount': len(frames_meta),
        'segments': segments,
        'frames': frames_meta,
    }
    manifest_bytes = json.dumps(manifest, ensure_ascii=False, indent=2).encode('utf-8')
    with tarfile.open(fileobj=sys.stdout.buffer, mode='w|') as tf:
        info = tarfile.TarInfo(name='manifest.json')
        info.size = len(manifest_bytes)
        info.mode = 0o600
        tf.addfile(info, io.BytesIO(manifest_bytes))
        for fname, jpg in jpg_blobs:
            fi = tarfile.TarInfo(name=fname)
            fi.size = len(jpg)
            fi.mode = 0o600
            tf.addfile(fi, io.BytesIO(jpg))


if __name__ == '__main__':
    main()
"""


def build_docker_command(bin_path, job, image=DEFAULT_IMAGE):
    job_payload = {
        'uploadId': job.get('uploadId', ''),
        'sha256': job.get('sha256', ''),
        'note': job.get('note', ''),
    }
    try:
        st = os.stat(str(bin_path))
        user_spec = ('%d:%d' % (st.st_uid, st.st_gid)) if st.st_uid != 0 else '65534:65534'
    except OSError:
        user_spec = '65534:65534'
    return [
        'docker', 'run', '--rm',
        '--log-driver', 'none',
        '--network', 'none',
        '--read-only',
        '--cap-drop', 'ALL',
        '--security-opt', 'no-new-privileges',
        '--user', user_spec,
        '--cpus', '2',
        '--memory', '1536m',
        '--pids-limit', '96',
        '--tmpfs', '/tmp:rw,noexec,nosuid,nodev,size=384m',
        '-e', 'HOME=/tmp',
        '-e', 'VIDEO_JOB_JSON=' + json.dumps(job_payload, ensure_ascii=False),
        '-v', str(bin_path.resolve()) + ':/input.bin:ro',
        image,
        '/usr/bin/python3', '-B', '-c', CONTAINER_EXTRACT_SCRIPT,
    ]


def run_docker_extractor(bin_path, job, image=DEFAULT_IMAGE):
    command = build_docker_command(bin_path, job, image)
    proc = subprocess.run(
        command,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        timeout=900,
    )
    if proc.returncode != 0:
        err = proc.stderr.decode('utf-8', errors='replace').strip()
        raise ValueError('extract container failed: ' + (err[-200:] or ('exit %d' % proc.returncode)))
    return proc.stdout


def parse_and_validate_tar(tar_bytes, expected_upload_id, expected_sha256):
    if not tar_bytes:
        raise ValueError('empty tar output')
    files = {}
    with tarfile.open(fileobj=io.BytesIO(tar_bytes), mode='r:*') as tf:
        for member in tf.getmembers():
            if not member.isfile():
                raise ValueError('unexpected tar entry type')
            name = member.name.lstrip('./')
            if '/' in name or '..' in name or not name:
                raise ValueError('invalid tar entry name')
            if member.size > MAX_DENSE_FRAME_BYTES and name != 'manifest.json':
                raise ValueError('frame too large')
            fobj = tf.extractfile(member)
            if fobj is None:
                raise ValueError('unreadable tar entry')
            files[name] = fobj.read()

    if 'manifest.json' not in files:
        raise ValueError('missing manifest.json')
    manifest = json.loads(files['manifest.json'].decode('utf-8'))
    if not isinstance(manifest, dict):
        raise ValueError('invalid manifest')
    frames = manifest.get('frames')
    if not isinstance(frames, list) or not (1 <= len(frames) <= MAX_DENSE_FRAMES):
        raise ValueError('invalid frame count')

    validated_jpgs = {}
    for idx, frame in enumerate(frames):
        if not isinstance(frame, dict):
            raise ValueError('invalid frame entry')
        fname = frame.get('file')
        if not isinstance(fname, str) or not DENSE_FILE_RE.match(fname):
            raise ValueError('invalid frame file name')
        if fname != ('dense-%d.jpg' % idx) or frame.get('index') != idx:
            raise ValueError('misaligned frame index')
        jpg = files.get(fname)
        if not jpg or len(jpg) < MIN_JPEG_BYTES or len(jpg) > MAX_DENSE_FRAME_BYTES:
            raise ValueError('invalid jpeg size')
        if not jpg.startswith(b'\xff\xd8') or not jpg.endswith(b'\xff\xd9'):
            raise ValueError('invalid jpeg header')
        actual_sha = hashlib.sha256(jpg).hexdigest()
        declared_sha = frame.get('sha256')
        if declared_sha and declared_sha != actual_sha:
            raise ValueError('frame sha256 mismatch')
        frame['sha256'] = actual_sha
        frame['bytes'] = len(jpg)
        validated_jpgs[fname] = jpg

    if expected_upload_id:
        manifest['uploadId'] = expected_upload_id
    if expected_sha256:
        manifest['videoSha256'] = expected_sha256
    manifest['frameCount'] = len(frames)
    return manifest, validated_jpgs


def replace_dense_dir(dense_dir, manifest, jpgs, uid, gid):
    parent = dense_dir.parent
    tmp_dir = parent / (dense_dir.name + '.tmp.%d' % os.getpid())
    old_dir = parent / (dense_dir.name + '.old.%d' % os.getpid())
    shutil.rmtree(str(tmp_dir), ignore_errors=True)
    shutil.rmtree(str(old_dir), ignore_errors=True)
    try:
        tmp_dir.mkdir(mode=0o700)
        safe_chmod(tmp_dir, 0o700)
        safe_chown(tmp_dir, uid, gid)
        for fname, jpg in jpgs.items():
            fpath = tmp_dir / fname
            fpath.write_bytes(jpg)
            safe_chmod(fpath, 0o600)
            safe_chown(fpath, uid, gid)
        mpath = tmp_dir / 'manifest.json'
        mpath.write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding='utf-8')
        safe_chmod(mpath, 0o600)
        safe_chown(mpath, uid, gid)
        if dense_dir.exists():
            dense_dir.rename(old_dir)
        tmp_dir.rename(dense_dir)
        safe_chmod(dense_dir, 0o700)
        safe_chown(dense_dir, uid, gid)
    except Exception:
        if old_dir.exists() and not dense_dir.exists():
            try:
                old_dir.rename(dense_dir)
            except OSError:
                pass
        shutil.rmtree(str(tmp_dir), ignore_errors=True)
        raise
    finally:
        shutil.rmtree(str(old_dir), ignore_errors=True)


def select_restore_frames(manifest, max_frames=MAX_RESTORE_FRAMES):
    frames = manifest.get('frames') or []
    if not frames:
        return []
    route_mode = manifest.get('routeMode', 'chronological')
    by_seg = {}
    for frame in frames:
        seg = frame.get('segment') or 'default'
        by_seg.setdefault(seg, []).append(frame)
    for seg_list in by_seg.values():
        seg_list.sort(key=lambda f: float(f.get('sharpness', 0.0)), reverse=True)

    if route_mode == 'east_west_roundtrip':
        quotas = [
            ('east_to_west_south', 5),
            ('west_turnaround', 2),
            ('west_to_east_north', 5),
        ]
    elif route_mode == 'west_east_roundtrip':
        quotas = [
            ('west_to_east_north', 5),
            ('east_turnaround', 2),
            ('east_to_west_south', 5),
        ]
    else:
        seg_names = list(by_seg.keys())
        base = max_frames // max(1, len(seg_names))
        rem = max_frames % max(1, len(seg_names))
        quotas = [
            (seg_names[i], base + (1 if i < rem else 0))
            for i in range(len(seg_names))
        ]

    picked = []
    picked_indices = set()
    for seg_name, quota in quotas:
        for frame in by_seg.get(seg_name, [])[:quota]:
            if len(picked) >= max_frames:
                break
            idx = frame['index']
            if idx not in picked_indices:
                picked.append(frame)
                picked_indices.add(idx)

    if len(picked) < max_frames:
        remaining = [f for f in frames if f['index'] not in picked_indices]
        remaining.sort(key=lambda f: float(f.get('sharpness', 0.0)), reverse=True)
        for frame in remaining:
            if len(picked) >= max_frames:
                break
            picked.append(frame)
            picked_indices.add(frame['index'])

    picked.sort(key=lambda f: float(f.get('timeSec', 0.0)))
    return picked


def classify_restore_view(route_mode, segment, seg_rank):
    if segment in ('west_turnaround', 'east_turnaround'):
        return '反向'
    if route_mode == 'east_west_roundtrip':
        if segment == 'east_to_west_south':
            return '街道' if seg_rank % 2 == 0 else '近景'
        if segment == 'west_to_east_north':
            return '反向' if seg_rank % 2 == 0 else '街道'
    elif route_mode == 'west_east_roundtrip':
        if segment == 'west_to_east_north':
            return '街道' if seg_rank % 2 == 0 else '近景'
        if segment == 'east_to_west_south':
            return '反向' if seg_rank % 2 == 0 else '街道'
    else:
        if segment == 'front_segment':
            return '街道'
        if segment == 'middle_segment':
            return '近景'
        if segment == 'end_segment':
            return '反向'
    return '街道'


def stage_restore_evidence(upload_id, job, dense_dir, manifest, restore_dir):
    if not restore_dir or not restore_dir.exists():
        return 0
    selected = select_restore_frames(manifest, MAX_RESTORE_FRAMES)
    if not selected:
        return 0

    evidence_dir = restore_dir / 'evidence'
    evidence_dir.mkdir(parents=True, exist_ok=True)
    safe_chmod(evidence_dir, 0o700)

    year = job.get('year')
    if isinstance(year, int) and 1800 <= year <= 2026:
        date_str = '%04d' % year
    else:
        ts = job.get('time') or int(time.time() * 1000)
        if ts > 1e12:
            ts = ts / 1000.0
        date_str = datetime.datetime.utcfromtimestamp(ts).strftime('%Y-%m-%d')

    route_mode = manifest.get('routeMode', 'chronological')
    file_name = job.get('fileName') or (upload_id + '.bin')
    note = (job.get('note') or '').strip()
    device = (job.get('device') or '').strip()
    page_uri = 'first-party-video://xuedao/' + upload_id

    seg_counts = {}
    new_rows = []
    for frame in selected:
        src = dense_dir / frame['file']
        if not src.exists():
            continue
        jpg_bytes = src.read_bytes()
        digest = frame.get('sha256') or hashlib.sha256(jpg_bytes).hexdigest()
        dest = evidence_dir / (digest + '.jpg')
        tmp = evidence_dir / (digest + '.jpg.tmp.%d' % os.getpid())
        tmp.write_bytes(jpg_bytes)
        safe_chmod(tmp, 0o600)
        tmp.replace(dest)
        safe_chmod(dest, 0o600)

        seg = frame.get('segment') or 'default'
        rank = seg_counts.get(seg, 0)
        seg_counts[seg] = rank + 1
        view = classify_restore_view(route_mode, seg, rank)
        t_sec = frame.get('timeSec', 0)
        approx_x = frame.get('approxX', 0.0)
        facing = frame.get('facing', 'street')
        facts_parts = [
            '第一方实拍步行录像抽帧',
            '时间=%ss' % t_sec,
            '区段=%s' % seg,
            '朝向=%s' % facing,
            '估计x=%.1fm' % float(approx_x),
            '清晰度=%.1f' % float(frame.get('sharpness', 0.0)),
        ]
        if device:
            facts_parts.append('设备=' + device)
        if note:
            facts_parts.append('路线说明=' + note)
        new_rows.append({
            'uploadId': upload_id,
            'sha256': digest,
            'index': frame.get('index', 0),
            'timeSec': t_sec,
            'sharpness': frame.get('sharpness', 0.0),
            'segment': seg,
            'facing': facing,
            'eastToWest': frame.get('eastToWest', 0.0),
            'approxX': approx_x,
            'page': page_uri,
            'image': '%s#t=%s' % (page_uri, t_sec),
            'title': '学道街实拍录像 %s @ %ss (%s)' % (file_name, t_sec, seg),
            'date': date_str,
            'location': '成都锦江区学道街 x≈%.1fm (%s)' % (float(approx_x), seg),
            'view': view,
            'facts': '；'.join(facts_parts),
        })

    ev_file = restore_dir / 'video_evidence.json'
    existing_videos = _load_existing_video_entries(ev_file, upload_id)
    video_entry = {
        'uploadId': upload_id,
        'sha256': manifest.get('videoSha256') or job.get('sha256', ''),
        'durationSec': manifest.get('durationSec', 0),
        'device': device,
        'year': year if isinstance(year, int) else 0,
        'note': note,
        'routeMode': route_mode,
        'frameCount': manifest.get('frameCount', len(manifest.get('frames') or [])),
        'selected': new_rows,
    }
    existing_videos.append(video_entry)
    write_json_atomic(ev_file, {'updated': int(time.time()), 'videos': existing_videos}, mode=0o600)
    return len(new_rows)


def _load_existing_video_entries(ev_file, exclude_upload_id):
    existing_videos = []
    if ev_file.exists():
        try:
            loaded = json.loads(ev_file.read_text(encoding='utf-8'))
            if isinstance(loaded, dict) and isinstance(loaded.get('videos'), list):
                existing_videos = [
                    v for v in loaded['videos']
                    if isinstance(v, dict) and v.get('uploadId') != exclude_upload_id
                ]
        except Exception:
            existing_videos = []
    return existing_videos


def remove_restore_evidence(upload_id, restore_dir):
    if not restore_dir or not restore_dir.exists():
        return
    ev_file = restore_dir / 'video_evidence.json'
    if not ev_file.exists():
        return
    try:
        loaded = json.loads(ev_file.read_text(encoding='utf-8'))
    except Exception:
        return
    if not isinstance(loaded, dict) or not isinstance(loaded.get('videos'), list):
        return
    kept = [
        v for v in loaded['videos']
        if isinstance(v, dict) and v.get('uploadId') != upload_id
    ]
    if len(kept) != len(loaded['videos']):
        write_json_atomic(ev_file, {'updated': int(time.time()), 'videos': kept}, mode=0o600)


def process_queue(
    videos_dir=None,
    restore_dir=None,
    lock_path=None,
    image=None,
    extractor=None,
):
    videos_path = Path(videos_dir or os.environ.get('REWORLD_VIDEOS_DIR', DEFAULT_VIDEOS_DIR))
    restore_path = Path(restore_dir or os.environ.get('REWORLD_RESTORE_DIR', DEFAULT_RESTORE_DIR))
    lock_file = Path(lock_path or os.environ.get('REWORLD_VIDEO_LOCK', DEFAULT_LOCK_PATH))
    image_name = image or os.environ.get('REWORLD_VIDEO_IMAGE', DEFAULT_IMAGE)
    extract_fn = extractor or run_docker_extractor

    lock_file.parent.mkdir(parents=True, exist_ok=True)
    processed = 0
    failed = 0
    staged = 0

    with lock_file.open('a') as lf:
        fcntl.flock(lf, fcntl.LOCK_EX)
        queue_dir = videos_path / 'queue'
        if not queue_dir.exists():
            return {'processed': 0, 'failed': 0, 'staged': 0}

        try:
            vstat = os.stat(str(videos_path))
            v_uid, v_gid = vstat.st_uid, vstat.st_gid
        except OSError:
            v_uid, v_gid = None, None

        while True:
            entries = sorted(queue_dir.glob('*.json'))
            if not entries:
                break
            for qpath in entries:
                upload_id = qpath.stem
                raw_text = None
                try:
                    raw_text = qpath.read_text(encoding='utf-8')
                except Exception:
                    raw_text = None
                # Always remove queue entry immediately to avoid PathExistsGlob loops.
                unlink_quiet(qpath)

                if not ID_RE.match(upload_id):
                    failed += 1
                    continue
                if raw_text is None:
                    failed += 1
                    continue
                try:
                    job = json.loads(raw_text)
                    if not isinstance(job, dict):
                        raise ValueError('invalid job json')
                except Exception:
                    failed += 1
                    continue

                bin_path = videos_path / (upload_id + '.bin')
                dense_dir = videos_path / (upload_id + '-dense')
                if not bin_path.exists():
                    shutil.rmtree(str(dense_dir), ignore_errors=True)
                    remove_restore_evidence(upload_id, restore_path)
                    processed += 1
                    continue

                manifest_path = dense_dir / 'manifest.json'
                manifest = None
                need_extract = bool(job.get('reextract')) or not manifest_path.exists()
                if not need_extract:
                    try:
                        manifest = json.loads(manifest_path.read_text(encoding='utf-8'))
                        if not isinstance(manifest, dict) or manifest.get('videoSha256') != job.get('sha256'):
                            need_extract = True
                            manifest = None
                    except Exception:
                        need_extract = True
                        manifest = None

                if need_extract:
                    dense_dir.mkdir(mode=0o700, exist_ok=True)
                    safe_chmod(dense_dir, 0o700)
                    safe_chown(dense_dir, v_uid, v_gid)
                    write_json_atomic(
                        dense_dir / 'status.json',
                        {'state': 'processing', 'updated': int(time.time())},
                        uid=v_uid,
                        gid=v_gid,
                        mode=0o600,
                    )
                    try:
                        tar_bytes = extract_fn(bin_path, job, image_name)
                        manifest, jpgs = parse_and_validate_tar(
                            tar_bytes,
                            upload_id,
                            job.get('sha256', ''),
                        )
                        replace_dense_dir(dense_dir, manifest, jpgs, v_uid, v_gid)
                    except Exception as exc:
                        dense_dir.mkdir(mode=0o700, exist_ok=True)
                        safe_chmod(dense_dir, 0o700)
                        safe_chown(dense_dir, v_uid, v_gid)
                        write_json_atomic(
                            dense_dir / 'status.json',
                            {
                                'state': 'failed',
                                'reason': str(exc)[:160],
                                'updated': int(time.time()),
                            },
                            uid=v_uid,
                            gid=v_gid,
                            mode=0o600,
                        )
                        failed += 1
                        continue

                if (
                    job.get('approvedForRestore') is True
                    and job.get('site') == 'xuedao'
                    and manifest is not None
                    and manifest_path.exists()
                    and restore_path.exists()
                ):
                    staged += stage_restore_evidence(upload_id, job, dense_dir, manifest, restore_path)
                elif job.get('approvedForRestore') is False and restore_path.exists():
                    remove_restore_evidence(upload_id, restore_path)

                processed += 1

    return {'processed': processed, 'failed': failed, 'staged': staged}


if __name__ == '__main__':
    os.umask(0o077)
    print(json.dumps(process_queue(), ensure_ascii=False))
