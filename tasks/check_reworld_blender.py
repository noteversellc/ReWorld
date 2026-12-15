from pathlib import Path
import os,sys,hashlib,json,struct
import bpy

out=Path('output/v61').resolve()
def load(name):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    assert 'FINISHED' in bpy.ops.import_scene.gltf(filepath=str(out/(name+'.glb')))
    meshes=[obj for obj in bpy.context.scene.objects if obj.type=='MESH']
    assert len(meshes)==2
    assert {o.name for o in meshes}=={'siyuan.arch','siyuan.plaque'}
    assert len([o for o in bpy.context.scene.objects if o.name=='SiyuanBridge'])==1
    result={}
    for obj in meshes:
        coords=sorted(tuple(round(c,5) for c in obj.matrix_world@v.co) for v in obj.data.vertices)
        result[obj.name]=dict(width=round(obj.dimensions.x,2),points=len(coords),digest=hashlib.sha256(repr(coords).encode()).hexdigest())
    return result
original=load('original')
edited=load('edited')
merged=load('merged')
assert original['siyuan.arch']['digest']!=edited['siyuan.arch']['digest']
assert original['siyuan.plaque']==edited['siyuan.plaque']
assert merged['siyuan.arch']==edited['siyuan.arch']
assert merged['siyuan.plaque']['width']==3.15 and original['siyuan.plaque']['width']==3.73
assert 'FINISHED' in bpy.ops.wm.save_as_mainfile(filepath=str(out/'Siyuan-v3.blend'),compress=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
assert 'FINISHED' in bpy.ops.import_scene.gltf(filepath=str(out/'xuhui.glb'))
assert bpy.data.objects.get('XuhuiStudy')
(out/'blender.json').write_text(json.dumps(dict(original=original,edited=edited,merged=merged),indent=2))
print('PASS Blender reimport and vertex identity checks',flush=True)
if sys.platform=='darwin' and Path(sys.executable).name.startswith('python'):os._exit(0)
