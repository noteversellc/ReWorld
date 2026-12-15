"""Offline unit tests for ops/reworld/video_worker.py (Python 3.6.8 compatible)."""
import hashlib
import io
import json
import os
import tarfile
from pathlib import Path
from tempfile import TemporaryDirectory

import video_worker as vw


def make_fake_jpeg(seed_byte, size=256):
    body = bytes([seed_byte & 0x7F]) * (size - 4)
    return b'\xff\xd8' + body + b'\xff\xd9'


def build_tar_bytes(manifest, jpg_map):
    buf = io.BytesIO()
    with tarfile.open(fileobj=buf, mode='w') as tf:
        mbytes = json.dumps(manifest, ensure_ascii=False).encode('utf-8')
        info = tarfile.TarInfo(name='manifest.json')
        info.size = len(mbytes)
        tf.addfile(info, io.BytesIO(mbytes))
        for fname, data in jpg_map.items():
            fi = tarfile.TarInfo(name=fname)
            fi.size = len(data)
            tf.addfile(fi, io.BytesIO(data))
    return buf.getvalue()


def test_laplacian_and_sharp_selection():
    # Checkerboard / high-contrast edge grid vs flat/blurry grid
    sharp_grid = [[220 if (x + y) % 2 == 0 else 30 for x in range(16)] for y in range(16)]
    blurry_grid = [[120 + (x % 2) for x in range(16)] for y in range(16)]
    s_var = vw.laplacian_variance_2d(sharp_grid)
    b_var = vw.laplacian_variance_2d(blurry_grid)
    assert s_var > 5000.0, 'expected high sharpness variance, got %s' % s_var
    assert b_var < 10.0, 'expected low blurry variance, got %s' % b_var

    # 66s duration -> K = round(66 / 11) = 6 windows of 11s each
    candidates = []
    for w in range(6):
        base_t = w * 11.0
        # Blurry frame
        candidates.append({'id': 'blur-%d' % w, 'timeSec': base_t + 2.0, 'sharpness': 12.0, 'luma': 120.0})
        # Overexposed frame with huge sharpness (should be avoided in favor of normal exposure)
        candidates.append({'id': 'over-%d' % w, 'timeSec': base_t + 4.0, 'sharpness': 999.0, 'luma': 253.0})
        # Dark frame with huge sharpness (should be avoided)
        candidates.append({'id': 'dark-%d' % w, 'timeSec': base_t + 5.0, 'sharpness': 998.0, 'luma': 8.0})
        # Sharp well-exposed frame
        candidates.append({'id': 'sharp-%d' % w, 'timeSec': base_t + 6.0, 'sharpness': 350.0 + w, 'luma': 135.0})

    picked = vw.select_sharp_frames(candidates, 66.0)
    assert len(picked) == 6
    assert [p['id'] for p in picked] == ['sharp-%d' % w for w in range(6)]
    print('PASS laplacian variance & exposure-aware sharp frame selection')


def test_route_classification():
    real_note = '从东口右侧进入街道 镜头对着街对面 然后在西口调头走到街对面 镜头对准街对面 然后从西走到东'
    assert vw.classify_route_mode(real_note) == 'east_west_roundtrip'
    assert vw.classify_route_mode('从西口进街在东口调头回来') == 'west_east_roundtrip'
    assert vw.classify_route_mode('从东向西一路走完') == 'east_to_west'
    assert vw.classify_route_mode('从西到东单程拍摄') == 'west_to_east'
    assert vw.classify_route_mode('沿街漫步实拍') == 'chronological'

    p1 = vw.annotate_route_position('east_west_roundtrip', 0.0)
    assert p1['segment'] == 'east_to_west_south' and p1['facing'] == 'south' and p1['approxX'] == 125.0
    p2 = vw.annotate_route_position('east_west_roundtrip', 0.5)
    assert p2['segment'] == 'west_turnaround' and p2['facing'] == 'west_intersection' and p2['eastToWest'] == 1.0 and p2['approxX'] == -125.0
    p3 = vw.annotate_route_position('east_west_roundtrip', 1.0)
    assert p3['segment'] == 'west_to_east_north' and p3['facing'] == 'north' and p3['approxX'] == 125.0

    c1 = vw.annotate_route_position('chronological', 0.1)
    c2 = vw.annotate_route_position('chronological', 0.5)
    c3 = vw.annotate_route_position('chronological', 0.9)
    assert (c1['segment'], c2['segment'], c3['segment']) == ('front_segment', 'middle_segment', 'end_segment')
    print('PASS route mode classification & coordinate annotation')


def test_process_queue_and_staging():
    with TemporaryDirectory() as tmp:
        root = Path(tmp)
        videos_dir = root / 'videos'
        queue_dir = videos_dir / 'queue'
        restore_dir = root / 'restore'
        queue_dir.mkdir(parents=True)
        restore_dir.mkdir(parents=True)
        lock_file = root / 'video_worker.lock'

        upload_id = 'a' * 32
        bin_path = videos_dir / (upload_id + '.bin')
        bin_path.write_bytes(b'\x00\x00\x00\x18ftypisom' + b'0' * 1024)
        video_sha = hashlib.sha256(bin_path.read_bytes()).hexdigest()

        note = '从东口右侧进入街道 镜头对着街对面 然后在西口调头走到街对面 镜头对准街对面 然后从西走到东'
        job = {
            'uploadId': upload_id,
            'site': 'xuedao',
            'fileName': 'IMG_1001.MOV',
            'sha256': video_sha,
            'note': note,
            'device': 'iPhone',
            'year': 2026,
            'approvedForRestore': True,
        }
        qfile = queue_dir / (upload_id + '.json')
        qfile.write_text(json.dumps(job, ensure_ascii=False), encoding='utf-8')

        extract_calls = []

        def fake_extractor(bpath, j, img):
            extract_calls.append((bpath, j['uploadId'], img))
            # Build 20 frames across the 3 east_west_roundtrip segments
            route_mode = vw.classify_route_mode(j.get('note', ''))
            frames = []
            jpgs = {}
            segments = {}
            duration = 220.0
            for i in range(20):
                t_sec = round((i + 0.5) * (duration / 20.0), 1)
                pos = vw.annotate_route_position(route_mode, t_sec / duration)
                seg = pos['segment']
                segments[seg] = segments.get(seg, 0) + 1
                jpg = make_fake_jpeg(i + 1, size=320 + i)
                fname = 'dense-%d.jpg' % i
                jpgs[fname] = jpg
                frames.append({
                    'index': i,
                    'file': fname,
                    'timeSec': t_sec,
                    'sharpness': 100.0 + (i % 7) * 25.0,
                    'luma': 128.0,
                    'sha256': hashlib.sha256(jpg).hexdigest(),
                    'bytes': len(jpg),
                    'segment': seg,
                    'facing': pos['facing'],
                    'eastToWest': pos['eastToWest'],
                    'approxX': pos['approxX'],
                })
            manifest = {
                'version': 1,
                'uploadId': j['uploadId'],
                'videoSha256': j['sha256'],
                'routeMode': route_mode,
                'width': 1280,
                'height': 720,
                'durationSec': duration,
                'sampleFps': 1.0,
                'totalSampled': 220,
                'frameCount': len(frames),
                'segments': segments,
                'frames': frames,
            }
            return build_tar_bytes(manifest, jpgs)

        res = vw.process_queue(
            videos_dir=str(videos_dir),
            restore_dir=str(restore_dir),
            lock_path=str(lock_file),
            image='reworld-render:92',
            extractor=fake_extractor,
        )
        assert res == {'processed': 1, 'failed': 0, 'staged': 12}, res
        assert not qfile.exists(), 'queue file must be deleted'
        assert not (videos_dir / 'index.json').exists(), 'worker must never write videos/index.json'
        dense_dir = videos_dir / (upload_id + '-dense')
        assert (dense_dir / 'manifest.json').exists()
        assert not (dense_dir / 'status.json').exists()
        assert (os.stat(str(dense_dir)).st_mode & 0o777) == 0o700
        assert (os.stat(str(dense_dir / 'dense-0.jpg')).st_mode & 0o777) == 0o600
        manifest_loaded = json.loads((dense_dir / 'manifest.json').read_text(encoding='utf-8'))
        assert manifest_loaded['frameCount'] == 20
        assert manifest_loaded['routeMode'] == 'east_west_roundtrip'

        # Check Stage 2 video_evidence.json & evidence/*.jpg (Contract 1B: {updated, videos: [{uploadId, ..., selected}]})
        ev_path = restore_dir / 'video_evidence.json'
        assert ev_path.exists()
        ev_doc = json.loads(ev_path.read_text(encoding='utf-8'))
        assert isinstance(ev_doc, dict) and isinstance(ev_doc.get('updated'), int)
        assert isinstance(ev_doc.get('videos'), list) and len(ev_doc['videos']) == 1
        vid_entry = ev_doc['videos'][0]
        assert vid_entry['uploadId'] == upload_id and vid_entry['routeMode'] == 'east_west_roundtrip'
        assert vid_entry['frameCount'] == 20
        ev_rows = vid_entry['selected']
        assert len(ev_rows) == 12
        seg_tally = {}
        for row in ev_rows:
            assert row['page'] == 'first-party-video://xuedao/' + upload_id
            assert row['image'].startswith(row['page'] + '#t=')
            assert row['view'] in ('街道', '近景', '反向')
            assert row['title'] and row['date'] == '2026' and row['location'] and row['facts']
            assert 'index' in row and 'eastToWest' in row
            assert (restore_dir / 'evidence' / (row['sha256'] + '.jpg')).exists()
            seg_tally[row['segment']] = seg_tally.get(row['segment'], 0) + 1
        assert seg_tally == {'east_to_west_south': 5, 'west_turnaround': 2, 'west_to_east_north': 5}, seg_tally

        # Re-queue same video without reextract -> must NOT re-run extractor, must dedup upsert video_evidence.json
        qfile.write_text(json.dumps(job, ensure_ascii=False), encoding='utf-8')
        res2 = vw.process_queue(
            videos_dir=str(videos_dir),
            restore_dir=str(restore_dir),
            lock_path=str(lock_file),
            image='reworld-render:92',
            extractor=fake_extractor,
        )
        assert len(extract_calls) == 1, 'should reuse existing manifest when sha matches'
        assert res2['staged'] == 12
        ev_doc2 = json.loads(ev_path.read_text(encoding='utf-8'))
        assert len(ev_doc2['videos']) == 1 and len(ev_doc2['videos'][0]['selected']) == 12, 'video_evidence.json must deduplicate by uploadId'

        # Failure cases & queue drain safety (must never leave *.json in queue!)
        fail_id = 'b' * 32
        (videos_dir / (fail_id + '.bin')).write_bytes(b'0000ftypisom1234')
        (queue_dir / (fail_id + '.json')).write_text(json.dumps({'uploadId': fail_id, 'sha256': '1' * 64}), encoding='utf-8')
        (queue_dir / 'invalid-stem.json').write_text('{}', encoding='utf-8')
        (queue_dir / (('c' * 32) + '.json')).write_text('{corrupt json', encoding='utf-8')

        def failing_extractor(bpath, j, img):
            raise RuntimeError('corrupt video stream')

        res_fail = vw.process_queue(
            videos_dir=str(videos_dir),
            restore_dir=str(restore_dir),
            lock_path=str(lock_file),
            extractor=failing_extractor,
        )
        assert list(queue_dir.glob('*.json')) == [], 'queue must be completely drained even on errors'
        assert res_fail['failed'] == 3
        st_path = videos_dir / (fail_id + '-dense') / 'status.json'
        assert st_path.exists()
        st = json.loads(st_path.read_text(encoding='utf-8'))
        assert st['state'] == 'failed' and 'corrupt video stream' in st['reason']

        # Missing .bin cleanup (withdrawn video)
        bin_path.unlink()
        qfile.write_text(json.dumps(job, ensure_ascii=False), encoding='utf-8')
        vw.process_queue(
            videos_dir=str(videos_dir),
            restore_dir=str(restore_dir),
            lock_path=str(lock_file),
            extractor=fake_extractor,
        )
        assert not qfile.exists()
        assert not dense_dir.exists(), 'dense dir must be cleaned when .bin is missing'
        ev_doc_after = json.loads(ev_path.read_text(encoding='utf-8'))
        assert ev_doc_after['videos'] == [], 'video_evidence entry must be removed when video is withdrawn'

        # Verify container command uses Debian /usr/bin/python3 (with numpy/PIL) and avoids UID 0
        cmd_bin = videos_dir / 'sample.bin'
        cmd_bin.write_bytes(b'test')
        cmd = vw.build_docker_command(cmd_bin, {'uploadId': upload_id, 'sha256': video_sha, 'note': ''}, 'reworld-render:92')
        assert '/usr/bin/python3' in cmd
        user_flag = cmd[cmd.index('--user') + 1]
        assert not user_flag.startswith('0:'), user_flag

    print('PASS process_queue extraction, Stage 2 balanced 12-frame staging, error drain & cleanup')


if __name__ == '__main__':
    test_laplacian_and_sharp_selection()
    test_route_classification()
    test_process_queue_and_staging()
    print('ALL VIDEO WORKER TESTS PASSED')
