"""Runs only in a disposable, networkless Blender container."""
import numpy as np
if "bool" not in vars(np): np.bool=np.bool_
import ast,bpy,json,math,os,random,sys
from mathutils import Vector
from pathlib import Path
from math import sin,cos,pi,atan2,hypot
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath='/tmp/input.glb')
scene=bpy.context.scene
def linear(c):
    return tuple((int(c[i:i+2],16)/255)**2.2 for i in (1,3,5))+(1.,)
def shade(name,c):
    mat=bpy.data.materials.get(name) or bpy.data.materials.new(name)
    mat.diffuse_color=linear(c)
    if mat.use_nodes:
        for node in mat.node_tree.nodes:
            if node.type=='BSDF_PRINCIPLED':
                node.inputs['Base Color'].default_value=linear(c)
    return mat

def tint(name,color):
    if not bpy.data.materials.get(name):raise ValueError('unknown material')
    shade(name,color)
pieces={}
def solid(part,color,points,faces):
    verts,polys=pieces.setdefault((part,color),([],[]))
    if len(verts)>60000 or len(pieces)>120:raise ValueError('budget')
    polys.extend([tuple(len(verts)+p for p in face) for face in faces])
    verts.extend([(x,-z,y) for x,y,z in points])
def box(part,x,z,y,w,d,h,color,angle=0):
    if not all(math.isfinite(v) for v in [x,z,y,w,d,h,angle]) or min(w,d,h)<=0 or max(w,d,h)>420:raise ValueError('size')
    u,v=cos(angle),sin(angle)
    solid(part,color,[(x+i*w*u/2-j*d*v/2,y+k*h/2,z+i*w*v/2+j*d*u/2) for k in (-1,1) for i,j in [(-1,-1),(-1,1),(1,1),(1,-1)]],[(3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)])
def strip(part,x1,z1,x2,z2,y,d,h,color):
    box(part,(x1+x2)/2,(z1+z2)/2,y,hypot(x2-x1,z2-z1),d,h,color,atan2(z2-z1,x2-x1))
def tree(x,z,height=7,radius=2.4):
    box('trunks',x,z,height*.29,.25,.25,height*.58,'#62513e')
    rng=random.Random(str((x,z)))
    for k in range(9):
        a=k*2.4;r=radius*rng.uniform(.37,.65)
        cx=x+.48*radius*cos(a);cz=z+.48*radius*sin(a);cy=height*(.5+k*.043)
        pts=[]
        for j in range(5):
            for i in range(7):
                phi=pi*(j/4-.5);theta=i*2*pi/7
                q=r*rng.uniform(.83,1.15)
                pts.append((cx+q*cos(phi)*cos(theta),cy+q*sin(phi),cz+q*cos(phi)*sin(theta)))
        solid('canopy',rng.choice(['#536b3b','#627d41','#405e36','#74864d']),pts,[(j*7+i,j*7+i+7,(j+1)*7+(i+1)%7,j*7+(i+1)%7) for j in range(4) for i in range(7)])
def edges():
    for name in ['stone','facade']:
        obj=bpy.data.objects[name]
        for f in obj.data.polygons:
            if abs(f.normal.z)>.1:continue
            vs=[obj.matrix_world@obj.data.vertices[i].co for i in f.vertices]
            top=[p for p in vs if p.z>max(v.z for v in vs)-.001]
            if len(top)!=2:continue
            a,b=top
            if (a-b).length<2.2:continue
            yield (a.x,-a.y,b.x,-b.y,a.z,f.normal.x,-f.normal.y)
def facade(spacing=3.5,trim='#dfdacf',frame='#465453',depth=.12):
    """Follow true mesh edges; only add detail to faces adjacent to the street."""
    for x1,z1,x2,z2,h,nx,nz in edges():
        x=(x1+x2)/2;z=(z1+z2)/2
        if abs(.549*x-.836*z)>55 or abs(x)>146 or abs(z)>146:continue
        length=hypot(x2-x1,z2-z1);a=atan2(z2-z1,x2-x1)
        n=max(1,round(length/spacing));floors=max(1,round(h/3.5))
        if h>18:floors=min(floors,12)
        for y in (h+.04,.22):
            box('cornice',x+nx*.055,z+nz*.055,y,length,.24,.2,trim,a)
        for j in range(floors):
            y=h*(j+.53)/floors
            if length>3:
                for sign in (-1,1):
                    box('lintels',x+nx*.055,z+nz*.055,y+sign*h*.24/floors,length*.86,depth,.086,trim,a)
            for i in range(n+1):
                f=.08+.84*i/n
                box('frames',x1+(x2-x1)*f+nx*.052,z1+(z2-z1)*f+nz*.052,y,.072,depth,h*.5/floors,frame,a)
def raise_near(x,z,original,new):
    """Edit an existing footprint, roof and windows with the same vertical transform."""
    if not 1<new<100:raise ValueError('height')
    from mathutils.geometry import intersect_point_tri_2d
    obj=bpy.data.objects['roof']
    def pt(v):return Vector((v.x,-v.y))
    target=Vector((x,z))
    tris=[[pt(obj.data.vertices[i].co) for i in f.vertices] for f in obj.data.polygons if f.normal.z>.99 and abs(f.center.z-original-.16)<.03]
    def inside(v,t):return intersect_point_tri_2d(v,*t)!=0
    seed=next((t for t in tris if inside(target,t)),None)
    if seed is None:raise ValueError('roof location')
    poly=[seed]
    while True:
        old=len(poly)
        for t in tris:
            if t not in poly and any(len([v for v in t if v in q])>=2 for q in poly):poly.append(t)
        if len(poly)==old:break
    for name in ['roof','stone','facade','glass']:
        for v in bpy.data.objects[name].data.vertices:
            p=pt(v.co)
            if any(inside(p,t) or any((a-p).length<.04 for a in t) or any(inside(p+Vector(offset),t) for offset in [(.04,0),(-.04,0),(0,.04),(0,-.04)]) for t in poly):
                if v.co.z>.01 and v.co.z<=original+.18:v.co.z+=(new-original)*min(1,v.co.z/original)
        bpy.data.objects[name].data.update()
def clear_site(x,z,radius):
    from mathutils.geometry import intersect_point_tri_2d
    p=Vector((x,z))
    for name in ('roof','road','path'):
        obj=bpy.data.objects[name]
        for f in obj.data.polygons:
            if f.normal.z<.95:continue
            a,b,c=[Vector((obj.data.vertices[i].co.x,-obj.data.vertices[i].co.y)) for i in f.vertices]
            if intersect_point_tri_2d(p,a,b,c):return False
            for u,v in [(a,b),(b,c),(c,a)]:
                q=v-u
                if q.length_squared<=1e-10:continue
                t=max(0,min(1,(p-u).dot(q)/q.length_squared))
                if (p-(u+q*t)).length<radius:return False
    return True
def avenue(step=15,radius=2.1):
    placed=0
    for side in [-1,1]:
        for i in range(-8,9):
            x=i*step-side*3.35
            z=i*step*.655+side*5.12
            if placed>=18 or abs(x)>120 or not clear_site(x,z,radius+.15):continue
            tree(x,z,7+sin(i*3.4+side)*.7,radius)
            box('treepit',x,z,.042,1.26,1.26,.08,'#635950',.58)
            placed+=1
def street_detail():
    for side in [-1,1]:
        for i in range(-60,60):
            x=i*2-side*2.01
            z=.655*i*2+side*3.06
            if not clear_site(x-side*.57,z+side*.87,.32):continue
            box('curbs',x,z,.107,2.372,.24,.21,'#afa994',.58)
            box('pavement',x-side*.66,z+side*1.01,.042,2.38,2.18,.084,'#9a9488',.58)
    for x1,z1,x2,z2,h,nx,nz in edges():
        x=(x1+x2)/2;z=(z1+z2)/2
        l=hypot(x2-x1,z2-z1);a=atan2(z2-z1,x2-x1)
        if abs(.55*x-.836*z)>27 or l<6 or h<3:continue
        if (.55*x-.836*z)*(.55*nx-.836*nz)>=0:continue
        box('plinth',x+.12*nx,z+.12*nz,.35,l,.24,.57,'#756d61',a)
        box('entry',x+.15*nx,z+.15*nz,1.46,2.48,.25,2.86,'#3f4a4f',a)
        for j in [-1,1]:
            box('door',x+.3*nx+j*.55*cos(a),z+.3*nz+j*.55*sin(a),1.38,1.03,.06,2.52,'#576e70',a)
            box('handle',x+.36*nx+j*.14*cos(a),z+.36*nz+j*.14*sin(a),1.27,.035,.07,.59,'#c0beb1',a)
        box('canopy',x+.52*nx,z+.52*nz,3.0,min(l*.7,4.3),1.22,.15,'#525956',a)
        for j in [-1,1]:
            box('support',x+.38*nx+j*1.24*cos(a),z+.38*nz+j*1.24*sin(a),2.82,.05,.86,.09,'#414540',a)

def frontage(x1,z1,x2,z2,depth):
    length=hypot(x2-x1,z2-z1)
    if not 1<=length<=300:raise ValueError('frontage length')
    u,v=(x2-x1)/length,(z2-z1)/length
    nx,nz=-v,u
    if (.549*(x1+x2)-.836*(z1+z2))*(.549*nx-.836*nz)>0:
        nx,nz=-nx,-nz
    # Cover the full projection with overlapping disks, leaving 4 cm at the roof edge.
    steps=math.ceil(length/.2)
    radius=hypot(length/(2*steps),depth/2)
    for i in range(steps):
        t=(i+.5)*length/steps
        if not clear_site(x1+t*u+nx*(.04+depth/2),z1+t*v+nz*(.04+depth/2),radius):
            return length,None
    def place(part,t,y,width,d,h,color,offset):
        box(part,x1+t*u+nx*offset,z1+t*v+nz*offset,y,width,d,h,color,atan2(v,u))
    return length,place

def shopfront(x1,z1,x2,z2,bays=2,height=3.5,frame='#3d474a',panel='#5b5349',awning='#4c5855',glass='#344c53'):
    length,place=frontage(x1,z1,x2,z2,1.12 if awning else .32)
    if not place:return False
    if not 1<=bays<=length/.6 or height<2:raise ValueError('shopfront size')
    pitch=(length-.16)/bays
    for i in range(bays+1):
        place('shopPosts',.08+i*pitch,(height-.48)/2,.16,.28,height-.48,frame,.18)
        if i<bays:
            place('shopGlass',.08+(i+.5)*pitch,(height-.48)/2,pitch-.16,.08,height-.48,glass,.09)
    place('shopPanel',length/2,height-.24,length,.30,.48,panel,.19)
    if awning:place('shopAwning',length/2,height-.54,length,1.12,.12,awning,.60)
    return True

def courtyard_wall(x1,z1,x2,z2,height=2.6,gate=True,wall='#cfc8bb',trim='#69635a'):
    length,place=frontage(x1,z1,x2,z2,.52)
    if not place:return False
    if height<.5 or (gate and length<3):raise ValueError('wall size')
    spans=[(0,length)]
    if gate:
        span=(length-min(4,length*.5))/2
        spans=[(0,span-.48),(length-span+.48,length)]
        for t in (span-.24,length-span+.24):
            place('gatePiers',t,height/2+.12,.48,.52,height+.24,wall,.30)
            place('pierCaps',t,height+.31,.48,.52,.14,trim,.30)
    for start,end in spans:
        place('courtyardWall',(start+end)/2,height/2,end-start,.28,height,wall,.30)
        place('wallCap',(start+end)/2,height+.06,end-start,.38,.12,trim,.30)
    return True

def compile_edit(code):
    allowed=dict(shopfront=shopfront,courtyard_wall=courtyard_wall,avenue=avenue,street_detail=street_detail,clear_site=clear_site,tint=tint,box=box,strip=strip,tree=tree,edges=edges,facade=facade,raise_near=raise_near,pi=pi,sin=sin,cos=cos,hypot=hypot,atan2=atan2,range=range,abs=abs,min=min,max=max,len=len,round=round,int=int,enumerate=enumerate,zip=zip)
    if len(code)>24000:raise ValueError('code length')
    program=ast.parse(code)
    for n in ast.walk(program):
        if isinstance(n,(ast.Import,ast.ImportFrom,ast.Attribute,ast.ClassDef,ast.With,ast.While,ast.Try,ast.Lambda,ast.Global,ast.Nonlocal)) or (isinstance(n,ast.Name) and n.id.startswith('_')):raise ValueError('unsupported syntax')
    # Crossing road slabs share their entire top plane in the source GLB.
    for key in ('road','path'):
        road=bpy.data.objects[key].data
        adjacency={v.index:set() for v in road.vertices}
        for e in road.edges:
            i,j=e.vertices
            adjacency[i].add(j);adjacency[j].add(i)
        visited=set()
        ordinal=0
        for vi in adjacency:
            if vi in visited:continue
            stack=[vi]
            ordinal+=1
            while stack:
                i=stack.pop()
                if i in visited:continue
                visited.add(i)
                v=road.vertices[i]
                if v.co.z>.05:v.co.z+=ordinal*.00055
                stack.extend(adjacency[i]-visited)
        road.update()
    exec(compile(program,'edit','exec'),dict(allowed,__builtins__={}))
    for (part,c),(verts,polys) in pieces.items():
        mesh=bpy.data.meshes.new(part)
        mesh.from_pydata(verts,[],polys);mesh.update()
        mesh.materials.append(shade('detail'+c,c))
        scene.collection.objects.link(bpy.data.objects.new(part,mesh))
    if sum(len(o.data.polygons) for o in scene.objects if o.type=='MESH')>115000:raise ValueError('too many polygons')
    bpy.ops.export_scene.gltf(filepath='/tmp/model.glb',export_format='GLB',export_yup=True,export_cameras=False,export_lights=False,export_extras=True,export_texcoords=False)
def render():
    from mathutils import Euler
    scene.render.engine='CYCLES'
    scene.cycles.samples=8;scene.cycles.max_bounces=2
    scene.cycles.use_denoising=False
    scene.render.resolution_x=768;scene.render.resolution_y=480;scene.render.resolution_percentage=100
    scene.render.image_settings.file_format='JPEG';scene.render.image_settings.quality=90
    scene.world=bpy.data.worlds.new('Daylight');scene.world.use_nodes=True
    bg=scene.world.node_tree.nodes.get('Background')
    bg.inputs[0].default_value=(.63,.78,1,1);bg.inputs[1].default_value=1.25
    bpy.ops.object.light_add(type='SUN')
    sun=bpy.context.object;sun.data.energy=3.6;sun.data.angle=.08;sun.rotation_euler=Euler((.5,-.38,-.4))
    bpy.ops.object.camera_add()
    cam=bpy.context.object;scene.camera=cam
    for i,(eye,target,lens) in enumerate(json.loads(Path('/tmp/views.json').read_text())):
        convert=lambda a:Vector((a[0],-a[2],a[1]))
        cam.location=convert(eye);cam.data.lens=lens
        cam.rotation_euler=(convert(target)-cam.location).to_track_quat('-Z','Y').to_euler()
        scene.render.filepath='/tmp/view%d.jpg'%i
        bpy.ops.render.render(write_still=True)
if Path('/tmp/edit.py').exists():compile_edit(Path('/tmp/edit.py').read_text())
render()
