"""Offline contract checks, with deployment files isolated in a temporary directory."""
import hashlib
import json
from pathlib import Path
import shutil
import struct
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

from survey import survey

HERE=Path(__file__).resolve().parent
ROOT=HERE.parents[2]
BASE=ROOT/'studio/xuedao.glb'
ASSET='bc4f03e0fc930bd926380413bcf3af8f999b7898160b3a9999565ba79e7d8f9a'

def setUpModule():
    global workspace,pipeline,tick
    workspace=tempfile.TemporaryDirectory()
    deploy=Path(workspace.name)/'restore'
    deploy.mkdir()
    for name in ('pipeline.py','tick.py'):
        shutil.copyfile(str(HERE/name),str(deploy/name))
    (deploy/'target.json').write_text(json.dumps(dict(asset=ASSET)),encoding='utf-8')
    shutil.copyfile(str(BASE),str(deploy/'base.glb'))
    sys.path[:0]=[str(deploy),str(HERE.parent)]
    import pipeline,tick

def tearDownModule():
    workspace.cleanup()

def roof_tops():
    data=BASE.read_bytes()
    end=20+struct.unpack_from('<I',data,12)[0]
    doc=json.loads(data[20:end].decode('utf-8'))
    roof=next(n for n in doc['nodes'] if n.get('name')=='roof')
    p=doc['meshes'][roof['mesh']]['primitives'][0]
    a=doc['accessors'][p['attributes']['POSITION']]
    view=doc['bufferViews'][a['bufferView']]
    start=end+8+view.get('byteOffset',0)+a.get('byteOffset',0)
    for i in range(0,a['count'],3):
        yield [struct.unpack_from('<3f',data,start+12*(i+j)) for j in range(3)]

class Restore(unittest.TestCase):
    def setUp(self):
        temp=tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root=Path(temp.name)
        (self.root/'evidence').mkdir()

    def manifest(self):
        rows=[]
        for i in range(12):
            key=hashlib.sha256(str(i).encode()).hexdigest()
            (self.root/'evidence'/(key+'.jpg')).write_bytes(b'fixture')
            rows.append(dict(page='first-party-video://xuedao/'+'a'*32,sha256=key,
                             segment=['east_to_west_south','west_intersection','west_to_east_north'][i//4]))
        pipeline.save(self.root/'video_evidence.json',dict(videos=[dict(selected=rows+[
            rows[0],dict(rows[0],sha256='b'*64),dict(rows[0],sha256='../outside'),None])]))
        return pipeline.video_refs(self.root)

    def test_roofs(self):
        rows=survey(BASE)['street_footprints']
        self.assertEqual([r['x'] for r in rows],sorted((r['x'] for r in rows),reverse=True))
        for side,count in [('south',13),('north',9)]:
            self.assertEqual([r['id'] for r in rows if r['side']==side],
                             ['XD-%s%02d'%(side[0].upper(),i+1) for i in range(count)])
        for r in rows:
            x,z=r['x'],r['z']
            def inside(t):
                return (all(abs(a[1]-r['height']-.16)<.001 for a in t)
                        and all((b[0]-a[0])*(z-a[2]) < (b[2]-a[2])*(x-a[0]) for a,b in zip(t,t[1:]+t[:1]))
                        and all(round(sum(a[j] for a in t)/3,2)==q for j,q in [(0,x),(2,z)]))
            self.assertTrue(any(inside(t) for t in roof_tops()),r)

    def test_selection(self):
        self.assertEqual(pipeline.video_refs(self.root),[])
        (self.root/'video_evidence.json').write_text('{',encoding='utf-8')
        self.assertEqual(pipeline.video_refs(self.root),[])
        video=self.manifest()
        self.assertEqual(len(video),12)
        self.assertEqual(len(set(r['segment'] for r in video[:3])),3)
        public=[dict(page='https://example.org',sha256='%064x'%i) for i in range(10)]
        self.assertEqual(pipeline.photos(public),public[:5])
        self.assertEqual(pipeline.photos(public+video[:6]),video[:6]+public[:2])
        self.assertEqual(pipeline.photos(public+video+video),video[:8])

    def test_ground_cannot_pass(self):
        video=self.manifest()
        result=dict(passed=True,improved=True,pairs=[dict(view='全景',sha256=video[0]['sha256'],landmarks='路口')])
        with patch.object(pipeline,'private_call',return_value=result):
            review=pipeline.audit(self.root,self.root,video,dict(assumptions=''))
        self.assertFalse(review['passed'])
        self.assertTrue(review['improved'])
        self.assertEqual(review['pairs'],[])

    def test_fresh_walk(self):
        video=self.manifest()
        seed=self.root/'v003'
        seed.mkdir()
        pipeline.save(seed/'evidence.json',[])
        pipeline.save(self.root/'references.json',[])
        report=dict(review=dict(missing='全景',next='核对',improved=False),
                    geometry=dict(sha256='old'),ready=False,references=[])
        pipeline.save(seed/'report.json',report)
        state=self.root/'state.json'
        pipeline.save(state,dict(best='v003',number=6,after=0,stalled=2))
        with patch.object(tick,'HERE',self.root),patch.object(tick,'status'), \
                patch.object(tick,'discover',side_effect=AssertionError('search')), \
                patch.object(tick,'iteration',return_value=report) as build:
            tick.tick()
            self.assertEqual(build.call_args[0][2],video)
            self.assertEqual(pipeline.load(state)['builds'],3)
            report.update(references=video[:8],video_shas=[r['sha256'] for r in video])
            pipeline.save(self.root/'v006/report.json',report)
            pipeline.save(state,dict(pipeline.load(state),after=0))
            tick.tick()
            self.assertEqual(build.call_count,1)
            self.assertTrue((self.root/'v007/gap.json').exists())
            pipeline.save(state,dict(pipeline.load(state),after=0))
            tick.tick()
            self.assertEqual(build.call_count,1)
            pipeline.save(state,dict(pipeline.load(state),after=0))
            with patch.object(tick,'discover',return_value=dict(sources=[])) as search:
                tick.tick()
                search.assert_called_once()
            self.assertEqual(build.call_count,1)

    def test_blender(self):
        rows=survey(BASE)['street_footprints']
        calls=['assert shopfront(-34,-13.017,-27,-8.407)',
               'assert courtyard_wall(-25,-10,-19,-6.07)',
               'assert not shopfront(-1,-.655,1,.655)']
        calls+=['raise_near(%s,%s,%s,%s)'%(r['x'],r['z'],r['height'],r['height']+1) for r in rows]
        shutil.copyfile(str(BASE),str(self.root/'input.glb'))
        (self.root/'edit.py').write_text('\n'.join(calls),encoding='utf-8')
        (self.root/'views.json').write_text('[]',encoding='utf-8')
        job=(HERE/'blender_job.py').read_text(encoding='utf-8').replace('/tmp/',str(self.root)+'/')
        # macOS bpy calls PyGILState_Ensure after Python teardown (see check_reworld_blender.py).
        if sys.platform=='darwin':job+='\nos._exit(0)'
        proc=subprocess.run([str(ROOT/'.venv/bin/python'),'-B','-c',job],
                            stdout=subprocess.PIPE,stderr=subprocess.PIPE,timeout=180)
        self.assertEqual(proc.returncode,0,(proc.stdout+proc.stderr).decode(errors='replace')[-1800:])
        blob=(self.root/'model.glb').read_bytes()
        stats=pipeline.validate_glb(blob)
        for part in (b'shopGlass',b'shopPosts',b'shopPanel',b'shopAwning',b'gatePiers',b'courtyardWall',b'wallCap'):
            self.assertIn(part,blob[:20+struct.unpack_from('<I',blob,12)[0]])
        print('Blender: %d roofs, %s'%(len(rows),stats))

if __name__=='__main__':
    unittest.main(verbosity=2)
