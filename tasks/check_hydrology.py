"""Read back Blender's GLB, including water below the roads, independently of the renderer."""
import json
import struct
from pathlib import Path

import numpy as np
import shapely as geo

raw=Path('model/campus.glb').read_bytes()
n=struct.unpack_from('<I',raw,12)[0]
doc=json.loads(raw[20:20+n])
parts={m['name']:m['primitives'][0] for m in doc['meshes']}

def read(index):
    a=doc['accessors'][index]
    v=doc['bufferViews'][a['bufferView']]
    width={'SCALAR':1,'VEC2':2,'VEC3':3}[a['type']]
    offset=28+n+v.get('byteOffset',0)+a.get('byteOffset',0)
    dtype={5123:'<u2',5125:'<u4',5126:'<f4'}[a['componentType']]
    return np.frombuffer(raw,dtype,count=a['count']*width,offset=offset).reshape(-1,width)

def surface(name,y):
    p=parts[name]
    pos=read(p['attributes']['POSITION'])
    assert np.allclose(pos[:,1],y)
    uv=read(p['attributes']['TEXCOORD_0'])[:,0]
    assert np.isfinite(uv).all() and uv.min()<.01 and uv.max()>9.9
    tris=geo.polygons(pos[:,[0,2]][read(p['indices']).reshape(-1,3)])
    area=geo.union_all(tris)
    assert area.is_valid and abs(area.area-geo.area(tris).sum())<.05
    print(name,len(tris),round(area.area,1),'square model units')
    return area

lake=surface('SiyuanWater',.08)
rivers=surface('CampusRivers',.60)
connected=max(rivers.geoms,key=lambda g:g.area)
def plan(u,v):
    return geo.Point((u-274)*1.5,(v-690)*1.5)
for u,v in [(176,290),(1140,280),(1350,566),(300,568),(878,365),(926,696),(1150,780),(235,867),(1132,613)]:
    assert connected.contains(plan(u,v)),(u,v)
for u,v in [(560,420),(638,480),(682,533),(720,372),(814,364),(379,881)]:
    assert rivers.contains(plan(u,v)),(u,v)
for u,v in [(673,478),(1132,554),(849,367),(751,357)]:
    assert not rivers.contains(plan(u,v)),(u,v)
assert lake.contains(geo.Point(0,82)) and lake.contains(geo.Point(-66,-96))
assert lake.intersects(connected)
trees=np.array(json.loads(Path('public/trees.json').read_text()))
for area in (lake,rivers):
    assert not geo.contains_xy(area,trees[:,0],trees[:,1]).any()
roads=read(parts['WaterwaysRoads']['attributes']['POSITION'])
for v in [305,446,554,748]:
    x,z=plan(900 if v==748 else 891.5,v).coords[0]
    assert connected.contains(geo.Point(x,z))
    assert roads[(abs(roads[:,0]-x)<1)&(abs(roads[:,2]-z)<6),1].max()>2
print('PASS river connectivity, ponds, shore distances, planting and bridge elevations')
