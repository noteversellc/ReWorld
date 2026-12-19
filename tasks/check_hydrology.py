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
# Sample both abutments and the clear channel of the northern footbridge.
for x in (-71.5,-51.5):
    assert not lake.contains(geo.Point(x,-49))
assert lake.contains(geo.LineString([(-68,-49),(-53,-49)]))
bank=read(parts['Lakeside']['attributes']['POSITION'])
deck=bank[np.isclose(bank[:,1],.554)]
approach=deck[(deck[:,0]>-75)&(deck[:,0]<-45)]
assert len(deck)>1000 and approach[:,2].min()>-52
for x in (-71.5,-51.5):
    assert np.hypot(approach[:,0]-x,approach[:,2]+49).min()<2.1
assert not geo.contains_xy(lake,deck[:,0],deck[:,2]).any()
assert bank[(abs(bank[:,0]+61.5)<.05)&(abs(bank[:,2]+49)<1.5),1].max()>1.8
print('PASS timber loop on dry bank and north footbridge')
island=geo.Point(53,22)
assert lake.geom_type=='Polygon' and len(lake.interiors)==1
assert lake.disjoint(island.buffer(8.23))
assert lake.contains(island.buffer(11).exterior)
angles=np.linspace(.27,1.79,120)
assert not geo.contains_xy(lake,53+9.3*np.cos(angles),22-9.3*np.sin(angles)).any()
assert lake.contains(geo.Point(65,22))  # open water under the timber pier
print('PASS Yanyun island, planting arc, surrounding channel and pier')
trees=np.array(json.loads(Path('public/trees.json').read_text()))
for area in (lake,rivers):
    assert not geo.contains_xy(area,trees[:,0],trees[:,1]).any()
roads=read(parts['WaterwaysRoads']['attributes']['POSITION'])
x,z=plan(795,290).coords[0]
assert connected.contains(geo.LineString([(x,z-5),(x,z+5)]))
for offset,width,height in [(-10,6,.795),(0,4,1.705),(10,6,.795)]:
    assert connected.contains(geo.Point(x,z+offset))==(offset==0)
    for side in (-1,1):
        corner=[x+side*(width/2+.14),height,z+offset]
        assert np.any(np.all(np.abs(roads-corner)<.002,axis=1)),corner
for offset,h in [(14.5,.695),(10,.795),(-10,.795),(-20,.60)]:
    assert np.any(np.all(np.abs(roads-[x+3,h,z+offset])<.002,axis=1))
assert not ((abs(trees[:,0]-x)<5)&(abs(trees[:,1]-z)<12)).any()
print('PASS Jiaohui span, flared deck, abutments and planting')
for u,v in [(891.5,305),(891.5,446),(891.5,554),(900,748),(905.5,841)]:
    x,z=plan(u,v).coords[0]
    assert connected.contains(geo.Point(x,z))
    assert np.any((abs(roads[:,0]-x)<1)&(abs(roads[:,2]-z)<6)&(roads[:,1]>2)),(u,v)
# Check the underside, including long triangles left by an unsplit flat road.
x,z=plan(905.5,841).coords[0]
faces=roads[read(parts['WaterwaysRoads']['indices']).reshape(-1,3)]
faces=faces[faces[:,:,1].max(1)>=.60]  # Exclude the submerged terrain slab.
for offset in (-7,0,7):
    point=geo.Point(x+offset,z)
    assert connected.contains(point)
    near=faces[(faces[:,:,0].min(1)<=point.x)&(faces[:,:,0].max(1)>=point.x)&
               (faces[:,:,2].min(1)<=z)&(faces[:,:,2].max(1)>=z)]
    deck=near[geo.covers(geo.polygons(near[:,:,[0,2]]),point)]
    assert len(deck) and deck[:,:,1].min()>1.5
for u in (888,923):
    assert not connected.contains(plan(u,841))
assert connected.contains(plan(874,856))
assert not ((abs(trees[:,0]-x)<26)&(abs(trees[:,1]-z)<8)).any()
print('PASS south fork, deck clearance, dry ends and planting')
print('PASS river connectivity, ponds, shore distances, planting and bridge elevations')
