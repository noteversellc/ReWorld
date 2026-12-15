"""Independent campus import fixture. Local dimensions are illustrative, in metres."""
from math import pi,cos,sin
from random import Random
from pathlib import Path
import bpy

bpy.ops.wm.read_factory_settings(use_empty=True)
rng=Random(41)
palette={}
verts=[]
faces=[]
ids=[]
def solid(points,polys,c):
    if c not in palette:
        mat=bpy.data.materials.new(c)
        mat.diffuse_color=tuple((int(c[i:i+2],16)/255)**2.2 for i in (0,2,4))+(1,)
        mat.roughness=.82
        palette[c]=mat
    idx=list(palette).index(c)
    for poly in polys:
        faces.append([len(verts)+k for k in poly])
        ids.append(idx)
    verts.extend(points)

def box(x,y,z,w,d,h,c):
    solid([(x+a*w/2,y+b*d/2,z+e*h/2) for e in (-1,1) for a,b in [(-1,-1),(1,-1),(1,1),(-1,1)]],
          [(3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)],c)

stone='d9c6a6'
red='ab3c2d'
slate='405052'
box(0,0,-.9,104,80,1.8,'768558')
box(0,-19,.04,104,14,.11,'999688')
box(0,6,.06,11,55,.13,'cebd9f')
for x in [-32,32]:
    box(x,10,.04,6,46,.1,'c7b599')
    box(x,6,.13,25,1,.18,'d2c5b2')
for x in range(-47,48,3):
    box(x,-18,.11,.04,11,.02,'82776b')
def roof(x,y,z,w,d,h):
    for side in (-1,1):
        for i in range(9):
            a=i/9;b=(i+1)/9
            top=lambda t:z+h*t**1.5
            points=[(x+s*(w-3*t)/2,y+side*(1-t)*d/2,top(t)+k) for k in (0,.24) for t,s in [(a,-1),(a,1),(b,1),(b,-1)]]
            polys=[(3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)]
            solid(points,polys if side<0 else [p[::-1] for p in polys],slate if i%2 else '506062')
    box(x,y,z+h+.27,w-2,.48,.5,slate)
    for s in (-1,1):
        box(x+s*(w-2)/2,y,z+h+.58,.38,.49,.9,slate)
for s in [-1,1]:
    box(s*31,-10,1.55,38,.8,3,red)
    box(s*31,-10,3.18,38,1.1,.3,slate)
    for i in range(5):
        box(s*(15+7*i),-10.46,1.6,.45,.35,3,stone)
for x in [-9,0,9]:
    h=8 if not x else 6.15
    for side in (-1,1):
        for y in [-11,-7]:
            box(x+side*3.6,y,h/2,.82,.82,h,red)
            box(x+side*3.6,y,.48,1.2,1.2,.94,stone)
            box(x+side*3.6,y,h-1,1.75,1.32,.44,red)
    box(x,-9,h-.57,8.4,4.9,1.35,red)
    box(x,-9,h+.22,9,5.5,.24,stone)
    box(x,-11.55,h-.54,3.85,.3,1.12,'254451')
    for j in range(6):box(x+(j-2.5)*.55,-11.72,h-.54,.33,.05,.49,'d8b46d')
    roof(x,-9,h+.37,11.5,7.7,2.4 if not x else 1.65)
for x,y,w,d,h in [(0,26,36,13,13),(-39,8,15,28,10),(39,8,15,28,10)]:
    box(x,y,h/2,w,d,h,'ad654e')
    for k in range(3):
        box(x,y,h*k/3+.4,w+.6,d+.5,.45,stone)
        for j in range(-int(w/6)+1,int(w/6)):
            box(x+j*3,y-d/2-.06,h*(k+.5)/3,1.65,.28,2.2,stone)
            box(x+j*3,y-d/2-.19,h*(k+.5)/3,1.32,.15,1.92,'435364')
    roof(x,y,h,w+2,d+2,3)
for s in (-1,1):
    for x in (10,23,46):
        for y in (-30,-3,5,14,23,32):
            a=x*s+rng.uniform(-2,2)
            box(a,y,2,.55,.55,4,'674831')
            for j in range(7):
                cx,cy,cz=a+rng.uniform(-2,2),y+rng.uniform(-2,2),rng.uniform(4,8)
                rr=rng.uniform(1.7,3.15)
                points=[(cx+rr*cos(i*pi/4),cy+rr*sin(i*pi/4),cz) for i in range(8)]+[(cx,cy,cz+rr),(cx,cy,cz-rr)]
                solid(points,[(i,(i+1)%8,8) for i in range(8)]+[((i+1)%8,i,9) for i in range(8)],rng.choice(['4c683b','6c803f','879149','597347']))
mesh=bpy.data.meshes.new('XuhuiStudy')
mesh.from_pydata(verts,[],faces)
for mat in palette.values():mesh.materials.append(mat)
for face,idx in zip(mesh.polygons,ids):face.material_index=idx
obj=bpy.data.objects.new('XuhuiStudy',mesh)
bpy.context.collection.objects.link(obj)
result=bpy.ops.export_scene.gltf(filepath=str(Path(__file__).resolve().parents[1]/'studio/xuhui.glb'),export_format='GLB')
# As in campus.py, embedded bpy can crash on interpreter teardown on Intel macOS.
import sys,os
if sys.platform=='darwin' and Path(sys.executable).name.startswith('python') and 'FINISHED' in result:
    sys.stdout.flush()
    os._exit(0)
