"""Deterministic, bounded GLB compiler. Coordinates are metres, Y up, north -Z."""
import json, math, random, re, struct

KINDS=['building','gate','tree','water','road','ground','solar','box','column','roof','lamp','bench','wall']
FIELDS=['id','kind','color','x','z','base','width','depth','height','yaw','floors']

def validate(items):
    if not isinstance(items,list) or len(items)>80:
        raise ValueError('count')
    seen=set()
    for o in items:
        if set(o)!=set(FIELDS) or o['kind'] not in KINDS or not re.fullmatch('[a-zA-Z0-9_-]{1,40}',o['id']) or o['id'] in seen:
            raise ValueError('object')
        seen.add(o['id'])
        if not re.fullmatch('#[0-9a-fA-F]{6}',o['color']):
            raise ValueError('color')
        for k in FIELDS[3:]:
            low,high={'width':(.01,3000),'depth':(.01,3000),'height':(.01,500),'base':(-100,500),'yaw':(-360,360),'floors':(1,30)}.get(k,(-3000,3000))
            if type(o[k]) not in (int,float) or not low<=o[k]<=high:
                raise ValueError(k)
        if type(o['floors'])!=int:
            raise ValueError('floors')

def compile_glb(items):
    validate(items)
    binary=bytearray()
    views,accessors,meshes,nodes,materials=[],[],[],[],[]
    palette={}
    def vector(rows):
        idx=len(views)
        views.append(dict(buffer=0,byteOffset=len(binary),byteLength=len(rows)*12))
        if len(binary)+len(rows)*12>11000000:
            raise ValueError('mesh budget')
        binary.extend(b''.join(struct.pack('<3f',*row) for row in rows))
        accessors.append(dict(bufferView=idx,componentType=5126,count=len(rows),type='VEC3',min=list(map(min,zip(*rows))),max=list(map(max,zip(*rows)))))
        return idx
    for obj in items:
        w,d,h,c,n,k=[obj[a] for a in ['width','depth','height','color','floors','kind']]
        groups={}
        def face(points,color):
            pos,norm=groups.setdefault(color,([],[]))
            if len(pos)>120000:
                raise ValueError('detail budget')
            a,b,e=points[:3]
            u=[b[i]-a[i] for i in range(3)]
            v=[e[i]-a[i] for i in range(3)]
            t=[u[i-2]*v[i-1]-u[i-1]*v[i-2] for i in range(3)]
            mag=math.sqrt(sum(q*q for q in t))
            if mag<1e-12:return
            normal=tuple(q/mag for q in t)
            for i in range(1,len(points)-1):
                pos.extend([a,points[i],points[i+1]])
                norm.extend([normal]*3)
        def box(x,y,z,a,b,f,color,tilt=0):
            co,si=math.cos(tilt),math.sin(tilt)
            pts=[(x+i*a/2,y+(j*b*co-l*f*si)/2,z+(j*b*si+l*f*co)/2) for j in (-1,1) for i,l in [(-1,-1),(-1,1),(1,1),(1,-1)]]
            for ids in [(3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)]:
                face([pts[i] for i in ids],color)
        def round_part(x,y,z,a,b,f,color,ball=False):
            rings=[]
            for i in range(7 if ball else 2):
                t=math.pi*(i/6-.5)
                r=math.cos(t) if ball else 1
                rings.append([(x+a*r*math.cos(j*math.pi/6)/2,y+b*(math.sin(t)/2 if ball else i-.5),z+f*r*math.sin(j*math.pi/6)/2) for j in range(12)])
            for a1,b1 in zip(rings,rings[1:]):
                for j in range(12):
                    pts=[a1[j-1],b1[j-1],b1[j],a1[j]]
                    if ball and b1 is rings[-1]:pts=pts[2:]+pts[:2]
                    face(pts,color)
            if not ball:
                face(rings[0],color);face(rings[-1][::-1],color)
        stone='#e2dac6';iron='#37454a';glass='#426375'
        if k=='building':
            box(0,h*.48,0,w,h*.96,d,c)
            box(0,h*.965,0,w*1.025,h*.03,d*1.025,stone)
            box(0,h*.99,0,w*.97,h*.02,d*.97,iron)
            floor=h*.95/n
            for side in (-1,1):
                for axis in (0,1):
                    length,other=(w,d) if axis==0 else (d,w)
                    def facade(x,y,a,b,depth,color):
                        z=side*other/2
                        if axis:box(z,y,x,depth,b,a,color)
                        else:box(x,y,z,a,b,depth,color)
                    bays=max(1,min(12,int(length/3.5)))
                    step=length/bays
                    for i in range(n):
                        facade(0,i*floor+.05*floor,length*1.008,.08*floor,.14,stone)
                        for j in range(bays):
                            x=(j+.5)*step-length/2
                            door=not i and j==bays//2 and not axis
                            y=(i+(.39 if door else .54))*floor
                            height=(.78 if door else .54)*floor
                            facade(x,y,.68*step,height,.08,iron)
                            facade(x,y,.61*step,height*.91,.11,glass)
                            facade(x,y,.025*step,height,.14,stone)
                            facade(x,y+height*.5,.73*step,.047*floor,.85 if door else .23,stone)
        elif k=='gate':
            for x in [-.43*w,.43*w]:
                box(x,.43*h,0,.13*w,.86*h,d,c)
                for y in [.07,.79]:box(x,y*h,0,.15*w,.13*h,1.06*d,stone)
            box(0,.88*h,0,w,.17*h,d,c)
            box(0,.977*h,0,w*1.04,.046*h,d*1.12,iron)
            for sign in [-1,1]:box(0,.88*h,sign*.501*d,.43*w,.12*h,.05,'#693624')
        elif k=='tree':
            rng=random.Random(obj['id'])
            round_part(0,h*.31,0,w*.064,h*.62,d*.064,'#624732')
            for i in range(11):
                angle=i*2.4
                mult=rng.uniform(.73,1.18)
                leaf='#'+''.join('%02x'%min(255,int(int(c[j:j+2],16)*mult)) for j in (1,3,5))
                round_part(w*.24*math.cos(angle),h*(.52+.026*i),d*.24*math.sin(angle),w*.53,h*.44,d*.53,leaf,True)
        elif k=='column':round_part(0,h/2,0,w,h,d,c)
        elif k=='roof':
            slope=math.atan2(h,d*.5)
            for sign in [-1,1]:box(0,.5*h,sign*.25*d,w,.08,math.hypot(d*.5,h),c,-sign*slope)
        elif k=='solar':
            for sign in [-1,1]:box(sign*w*.38,h*.35,0,.09,h*.7,.1,iron)
            box(0,h*.7,0,w,.08,d,stone,.15)
            for i in range(12):
                box((i-5.5)*w/12,h*.7+.05,0,w*.08,.04,d*.98,c,.15)
        elif k=='bench':
            for sign in [-1,1]:box(sign*.39*w,.26*h,0,.08,h*.52,d*.8,iron)
            for i in range(5):box(0,.54*h,(i-2)*d/5,w,.08,d*.18,c)
            box(0,.79*h,-.45*d,w,.42*h,.07,c)
        elif k=='lamp':
            round_part(0,h*.42,0,w*.15,h*.84,d*.15,iron)
            round_part(0,h*.91,0,w,h*.18,d,c,True)
        else:
            box(0,h/2,0,w,h,d,c)
            if k=='road':
                for i in range(min(40,int(d/5))):box(0,h+.008,2.5+5*i-d/2,.1,.015,2.4,'#f1e7cd')
        primitives=[]
        for color,(pos,norm) in groups.items():
            smooth=color==glass or k in ['water','solar']
            key=(color,smooth)
            if key not in palette:
                palette[key]=len(materials)
                rgba=[(int(color[j:j+2],16)/255.)**2.2 for j in (1,3,5)]+[1.]
                materials.append(dict(name=color,pbrMetallicRoughness=dict(baseColorFactor=rgba,roughnessFactor=.23 if smooth else .78,metallicFactor=.17 if smooth else 0)))
            primitives.append(dict(attributes=dict(POSITION=vector(pos),NORMAL=vector(norm)),material=palette[key]))
        angle=math.radians(obj['yaw'])/2
        nodes.append(dict(name=obj['id'],mesh=len(meshes),translation=[obj['x'],obj['base'],obj['z']],rotation=[0,math.sin(angle),0,math.cos(angle)]))
        meshes.append(dict(primitives=primitives))
    doc=dict(asset=dict(version='2.0',generator='ReWorld'),scene=0,scenes=[dict(nodes=list(range(len(nodes))))],nodes=nodes,materials=materials,meshes=meshes,accessors=accessors,bufferViews=views,buffers=[dict(byteLength=len(binary))])
    raw=json.dumps(doc,separators=(',',':')).encode()
    raw+=b' '*(-len(raw)%4)
    return struct.pack('<4sIIII',b'glTF',2,28+len(raw)+len(binary),len(raw),0x4e4f534a)+raw+struct.pack('<II',len(binary),0x004e4942)+binary
