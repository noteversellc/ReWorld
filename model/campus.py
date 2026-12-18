"""Run from project root with Blender 4.2 Python. X east, Y north, Z up."""
import bpy, random, os
import hydrology
from math import *
from functools import lru_cache
bpy.ops.wm.read_factory_settings(use_empty=True)
os.makedirs('public',exist_ok=True)
random.seed(800)
R=random.uniform
pick=random.choice
mat=bpy.data.materials.new('Mineral')
mat.use_nodes=True
nodes=mat.node_tree.nodes
attr=nodes.new("ShaderNodeVertexColor")
attr.layer_name='Tint'
mat.node_tree.links.new(attr.outputs[0],nodes.get('Principled BSDF').inputs[0])
V,F,C=[],[],[]
sites=[(R(-285,1725),R(-302,821)) for _ in range(15900)]
grid={}
for x,y in sites:grid.setdefault((int(x//20),int(y//20)),set()).add((x,y))
def clear(x,y,w,d,t=0):
    u,v=w/2+2.8,d/2+2.8
    a,b=cos(t),sin(t)
    dx,dy=abs(a)*u+abs(b)*v,abs(b)*u+abs(a)*v
    for i in range(int((x-dx)//20),int((x+dx)//20)+1):
        for j in range(int((y-dy)//20),int((y+dy)//20)+1):
            g=grid.get((i,j))
            if g:g.difference_update([(p,q) for p,q in g if abs((p-x)*a+(q-y)*b)<u and abs((p-x)*b-(q-y)*a)<v])
clear(0,0,214,164)
for x in [-175.5,291]:clear(x,-(76.5 if x<0 else 117),115,160)
for x,y,w,d in [(561,276,90,55),(441,405,100,70),(1285,159,265,177)]:clear(x,y,w,d)

@lru_cache(None)
def rgb(c):
    return tuple((int(c[i:i+2],16)/255)**2.2 for i in (0,2,4))+(1,)
def mesh(v,f,c):
    n=len(V)
    V.extend(v)
    F.extend(tuple(n+i for i in face) for face in f)
    C.extend([rgb(c)]*len(v))
def flush(name):
    m=bpy.data.meshes.new(name)
    m.from_pydata(V,[],F)
    a=m.color_attributes.new(name='Tint',type='BYTE_COLOR',domain='POINT')
    a.data.foreach_set('color',[i for col in C for i in col])
    m.materials.append(mat)
    o=bpy.data.objects.new(name,m)
    bpy.context.collection.objects.link(o)
    V.clear();F.clear();C.clear()
def box(x,y,z,w,d,h,c,t=0):
    if z<1.5 and w<3000 and (w>2 or d>2):clear(x,y,w,d,t)
    mesh([(x+a*cos(t)-b*sin(t),y+a*sin(t)+b*cos(t),z+k) for k in (0,h) for a,b in ((-w/2,-d/2),(w/2,-d/2),(w/2,d/2),(-w/2,d/2))],
         [(3,2,1,0),(4,5,6,7)]+[(i,(i+1)%4,(i+1)%4+4,i+4) for i in range(4)],c)
def drum(x,y,z,r,s,h,c,n=12):
    if z<1.5 and r>2:clear(x,y,r*2,r*2)
    mesh([(x+a*cos(i*tau/n),y+a*sin(i*tau/n),b) for a,b in [(r,z),(s,z+h)] for i in range(n)],
         [tuple(range(n-1,-1,-1)),tuple(range(n,n*2))]+[(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)],c)
def solid(bottom,top,c):
    """Join two matching rings, wound counterclockwise as seen from the top."""
    n=len(bottom)
    mesh(bottom+top,[tuple(reversed(range(n))),tuple(range(n,2*n))]+
         [(i,(i+1)%n,n+(i+1)%n,n+i) for i in range(n)],c)
stone='e5d2b0'; brick='a54d36'; dark='384749'; gold='e7a852'
exec(compile(open('model/lakeshore.py').read(),'model/lakeshore.py','exec'))
def block(x,y,z,w,d,n,c=brick,fine=True):
    h=n*3.6
    box(x,y,z,w,d,h,c)
    for j in range(n):
        k=z+j*3.6
        for s in [-1,1]:
            box(x,y+s*d/2,k+.82,w-1,.16,2.1,dark)
            box(x+s*w/2,y,k+.82,.16,d-1,2.1,dark)
            if not fine:
                # Steel reveals break the glazing into separate window bays.
                for a in range(2,int(w)-1,3):
                    box(x-w/2+a,y+s*(d/2+.095),k+.82,.19,.22,2.16,c)
                box(x,y+s*(d/2+.105),k+2.34,w-.88,.097,.071,'b3ada2')
            if fine:
                for a in range(1,int(w/1.5)):
                    box(x-w/2+a*1.5,y+s*(d/2+.1),k+.8,.11,.14,2.2,'bcbaa5')
                    if random.random()<.18:box(x-w/2+a*1.5-.74,y+s*(d/2+.09),k+.88,1.29,.04,1.97,pick(['97795e','cf985c','637475']))
        box(x,y,k+3.05,w+.56,d+.56,.19,stone)
    for s in [-1,1]:
        for a in range(0,int(w),4 if fine else 7): box(x-w/2+a+.28,y+s*(d/2+.17),z,.55,.54,h,c)
        for a in range(0,int(d),4): box(x+s*(w/2+.15),y-d/2+a+.28,z,.5,.55,h,c)
    box(x,y,z+h,w+.9,d+.9,.34,stone)
    box(x,y,z+h+.34,w-.6,d-.6,.13,'777973')
    if not fine:
        for side in [-1,1]:
            box(x,y+side*(d*.5-.2),z+h+.45,w,.22,.45,'b9b4a3')
            box(x+side*(w*.5-.2),y,z+h+.45,.22,d,.45,'b9b4a3')
        if d>14:
            box(x-w*.28,y,z+h+.44,5.1,4.9,2.78,c)
            box(x-w*.28,y,z+h+3.22,5.52,5.29,.23,stone)
            box(x-w*.28,y-2.49,z+h+.47,1.07,.16,2.16,dark)
            box(x,y-d*.5-1.28,z+3.13,7,2.69,.18,'54626a')
            for side in [-1,1]:
                box(x+side*2.88,y-d*.5-2.35,z,.26,.26,3.15,stone)
            box(x,y-d*.5-.2,z,4.65,.35,2.95,dark)
            for k in range(-2,3):box(x+1.08*k,y-d*.5-.42,z,.08,.069,2.94,'c3bfb4')
            box(x,y-d*.5-2,.48,8,4,.17,'b8ad97')
    for i in range(3):box(x+R(-w*.32,w*.32),y+R(-2,2),z+h+.5,2,1.5,.75,'c2baa6')
exec(compile(open('model/library.py').read(),'model/library.py','exec'))
exec(compile(open('model/districts.py').read(),'model/districts.py','exec'))
exec(compile(open('model/street.py').read(),'model/street.py','exec'))
# Athletics
for a,c in [(1,'bd6445'),(.78,'6c944e')]:
    box(0,146,.6+1-a,86,62*a,.08,c)
    for s in [-1,1]:drum(43*s,146,.6+1-a,31*a,31*a,.08,c,64)
for j in range(6):
    r=25+j
    for s in [-1,1]:
        box(0,146+r*s,.71,86,.1,.02,stone)
        for i in range(40):
            t=(i+.5)*pi/40
            box(s*(43+r*sin(t)),146+r*cos(t),.71,r*pi/40,.1,.02,stone,-s*t)
for s in [-1,1]:
    box(0,146+22*s,.92,84,.18,.02,stone)
    box(42*s,146,.92,.18,44,.02,stone)
box(0,146,.92,.18,44,.02,stone)
track=V.copy()
for u,v in [(157,741),(468,768)]:
    x,y=xy(u,v)
    V[:]=[(x-b+146,y+a,h) for a,b,h in track]
    if u==157:F0=F.copy();C0=C.copy()
    else:F.extend(F0);C.extend(C0)
    flush('Track'+str(u))
# Pavilion and timber pier
x,y=53,-22
# Bearers span from the octagonal apron to a masonry landing on the east path.
for i in range(65):
    colour=pick(['916039','9b6338','a6764d'])
    if 5<=i<62:box(x+6+i*.5,y,1.2,.487,4,.218,colour)
for side in [-1,1]:
    lip=[(x+8.23,y),(x+8.25,y),(x+8.25,y+side*2),(x+8.23-2*tan(pi/8),y+side*2)]
    if side<0:lip.reverse()
    solid([(*p,1.2) for p in lip],[(*p,1.418) for p in lip],'92613f')
for side in [-1,1]:
    box(x+22.25,y+side*1.65,.87,29,.38,.34,'603924')
    for u in [9,12,15,18,24,30,36]:
        drum(x+u,y+side*1.65,-.18,.21,.18,1.08,'65442e')
box(x+37.42,y,.44,1.32,4.24,.982,'a69c8f')
for i in range(5):
    box(x+38.32+i*.48,y,.44,.48,4.24,.82-.16*i,'b6ab9a')
for i in range(16):
    for s in [-1,1]:box(x+7+i*2,y+s*1.8,1,.21,.21,1.6,'86432b')
for s in [-1,1]:
    for h in [1.67,2.44]:box(x+22,y+s*1.8,h,30,.14,.13,brick)
    for k in range(60):box(x+7+k*.5,y+s*1.8,1.66,.06,.06,.8,'713b25')

for i in range(8):
    t=i*pi/4
    drum(x+5*cos(t),y+5*sin(t),1.4,.32,.32,4.46,'912d1c')
exec(compile(open('model/eaves.py').read(),'model/eaves.py','exec'))
for i in range(8):
    t=i*pi/4
    for h,r in [(1.4,.56),(1.63,.4),(5.45,.48),(5.68,.66)]:
        drum(x+5*cos(t),y+5*sin(t),h,r,r,.23,stone if h<2 else gold,8)
    if i not in (0,7):
        a=t+pi/8
        for h in [1.85,2.55,5.4]:
            box(x+4.62*cos(a),y+4.62*sin(a),h,.23,3.88,.17,'a14e28',a)
        for j in range(-5,6):
            box(x+4.62*cos(a)-j*.29*sin(a),y+4.62*sin(a)+j*.29*cos(a),1.94,.07,.07,.66,'834020',a)
flush('Pavilion')
for i in range(96):
    a,b=shore(i*tau/96)
    x,y=a*1.12,b*1.14
    if -85<x<-42 and y>28:continue
    if (abs(x)<18 and y>0) or (x>45 and abs(y+22)<3):continue
    drum(x,y,.45,.225,.185,.27,'777269')
    drum(x,y,.5,.13,.08,3,'464132')
    drum(x,y,3.5,.29,.29,.66,'ffe1a2')
    drum(x,y,4.16,.46,.08,.32,dark)
for i in range(33):
    a=i*tau/33
    u,v=shore(a)
    x,y=u*1.063,v*1.077
    if -85<x<-42 and y>28:continue
    if (y>0 and abs(x)<53) or (x>0 and abs(y+22)<4):continue
    p,q=shore(a+.01)
    t=atan2(q-v,p-u)
    for j in range(5):box(x-j*.12*sin(t),y+j*.12*cos(t),1,2.6,.105,.07,'9d643e',t)
    for j in [-1,1]:
        a,b=x+j*cos(t),y+j*sin(t)
        box(a-.19*sin(t),b+.19*cos(t),.45,.13,.88,.59,dark,t)
        box(a-.56*sin(t),b+.56*cos(t),.97,.085,.09,.53,dark,t)
    for j in range(3):box(x-.56*sin(t),y+.56*cos(t),1.12+j*.14,2.6,.1,.12,'a06945',t)
flush('Lights')
with open('public/trees.json','w') as out:
    json.dump([[round(x,1),round(-y,1)] for g in grid.values() for x,y in sorted(g)],out)
# Lake-facing reading room, local coordinates
wood='955432'
box(0,0,-.2,18,12,.2,'c49768')
for i in range(36):box(i*.5-8.75,0,0,.486,12,.015,pick(['bd895c','c99365','bc8759']))
box(0,0,5,18,12,.2,'eadcc5')
for h in [-6,6]:
    for a,w in [(-3.9,10.2),(6.4,5.2)]:
        if h==6:box(a,h,0,w,.2,5,stone)
        else:
            for k in [.74,3.9]:box(a,h,k,w,.18,.12,dark)
            box(a,h,0,w,.23,.75,wood)
    for a in [1.2,3.8]:box(a,h,0,.13,.22,5,dark)
    box(2.5,h,3.3,2.6,.2,1.7,stone)

for s in [-1,1]:
    box(9*s,0,0,.2,12,5,stone)
    for j in range(5):
        b=j*2.15-4.3
        box(8.55*s,b,0,.7,2.1,3.6,wood)
        for k in range(6):
            box(8.1*s,b,.58*k,.32,2.1,.07,'643a24')
            for l in range(17):
                box(8.07*s,b-1+l*.118,.58*k+.07,.28,.105,R(.31,.48),pick(['953f32',dark,'c69146','456467','784e32',stone]))
for i in range(-6,7):
    if i not in (1,2):box(i*1.5,-6,0,.12,.2,5,dark)
for x in [-5,0,5]:
    for y in [-3,1]:
        box(x,y,.8,3.7,1.45,.11,wood)
        for i in [-1,1]:
            for s in [-1,1]:
                box(x+i*1.65,y+s*.55,0,.1,.1,.8,dark)
                a,b=x+i*.95,y+s*1.12
                box(a,b,.43,.57,.54,.09,wood)
                for d in [-1,1]:box(a+d*.24,b+s*.24,.47,.053,.058,.55,wood)
                for d in range(-4,5):
                    box(a+d*.059,b+s*(.27-.0027*d*d),.724,.061,.048,.28-.002*d*d,wood,-s*d*.086)
                box(a,b,.514,.55,.49,.034,'6b4930')
                for u in [-1,1]:
                    for v in [-1,1]:box(a+u*.22,b+v*.2,0,.05,.05,.46,dark)
                box(a,y+s*.38,.91,.46,.31,.04,'fff2ca')
                for k in range(11):
                    for m in [-1,1]:box(a+m*.109,y+s*.38+.021*k-.105,.951,.154 if k<10 else .104,.003,.001,'9c8a71')
                box(a+.31,y+s*.38,.913,.018,.22,.016,dark,.22)
            drum(x+i*.9,y,.91,.035,.035,.51,'ad9254',24)
            for rad,ht,z1 in [(.167,.028,.913),(.135,.028,.941),(.078,.038,.969),(.056,.028,1.34)]:
                drum(x+i*.9,y,z1,rad,rad*.86,ht,'ad9254',24)
            drum(x+i*.9,y,1.42,.27,.145,.22,'256454',36)
            drum(x+i*.9,y,1.407,.27,.27,.014,'ceaa69',36)
            drum(x+i*.9,y,1.64,.146,.09,.029,'235d46',36)
            drum(x+i*.9,y,1.669,.054,.046,.042,'ad9254',20)
        drum(x,y,4,.025,.025,1,dark)
        drum(x,y,3.7,.55,.2,.32,'e5cfa9',36)
        drum(x,y,3.685,.535,.535,.023,'ffffe8',36)
V[:]=[(x-12.5,y+70.4,.74+height*.819) for x,y,height in V]
flush('ReadingRoom')
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath('model/Minhang.blend'),compress=True)
result=bpy.ops.export_scene.gltf(filepath=os.path.abspath('model/campus.glb'),export_format='GLB',export_yup=True)

# Avoid embedded bpy teardown crashes on Intel macOS after a synchronous export.
if __name__=="__main__" and bpy.app.background and os.path.basename(__import__("sys").executable).startswith("python"):
    import sys
    sys.stdout.flush()
    os._exit(0 if 'FINISHED' in result else 1)
