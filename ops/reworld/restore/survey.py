"""GLB 2.0 survey of the triangle groups from the ReWorld district exporter."""
import json,struct,sys
from pathlib import Path

def street_footprints(points):
    # GLB Y-up becomes Blender Z-up. Negative XZ winding faces up.
    components=[]
    for i in range(0,len(points),3):
        triangle=points[i:i+3]
        a,b,c=triangle
        if not a[1]==b[1]==c[1]:continue
        if (b[0]-a[0])*(c[2]-a[2]) >= (c[0]-a[0])*(b[2]-a[2]):continue
        group=[triangle]
        for other in components[:]:
            if any(len(set(triangle).intersection(t))>=2 for t in other):
                group.extend(other)
                components.remove(other)
        components.append(group)

    rows=[]
    for group in components:
        xs,ys,zs=zip(*(v for t in group for v in t))
        cx,cz=(min(xs)+max(xs))/2,(min(zs)+max(zs))/2
        offset=.549*cx-.836*cz
        if abs(offset)>45:continue
        # Prefer the nearest longitude to preserve the ledger's east-west order.
        centers=[(sum(v[0] for v in t)/3,sum(v[2] for v in t)/3) for t in group]
        x,z=min(centers,key=lambda p:(round(abs(p[0]-cx),3),-p[0]))
        rows.append(dict(side='south' if offset<0 else 'north',x=round(x,2),z=round(z,2),
                         min_x=round(min(xs),2),min_z=round(min(zs),2),
                         max_x=round(max(xs),2),max_z=round(max(zs),2),
                         height=round(max(ys)-.16,2),east_to_west=round((125-x)/250,3)))
    rows.sort(key=lambda r:-r['x'])
    counts={'south':0,'north':0}
    for row in rows:
        side=row['side']
        counts[side]+=1
        row['id']='XD-%s%02d'%(side[0].upper(),counts[side])
    return rows

def survey(path):
    b=Path(path).read_bytes()
    end=20+struct.unpack_from('<I',b,12)[0]
    doc=json.loads(b[20:end])
    summary={}
    groups={}
    footprints=[]
    for n in doc['nodes']:
        if 'mesh' not in n:continue
        name=n['name']
        mesh=doc['meshes'][n['mesh']]
        p=mesh['primitives'][0]
        a=doc['accessors'][p['attributes']['POSITION']]
        view=doc['bufferViews'][a['bufferView']]
        start=end+8+view.get('byteOffset',0)+a.get('byteOffset',0)
        assert a['componentType']==5126 and 'indices' not in p and view.get('byteStride',12)==12
        raw=list(struct.iter_unpack('<3f',b[start:start+12*a['count']]))
        if name=='roof':footprints=street_footprints(raw)
        pts=[tuple(round(v,3) for v in q) for q in raw]
        summary[name]=len(pts)//3
        if name not in ('path','road','facade','stone'):continue
        chunks=[]
        for j in range(0,len(pts),3):
            t=pts[j:j+3]
            if len(set(p[1] for p in t))!=1:continue
            if (t[1][0]-t[0][0])*(t[2][2]-t[0][2])-(t[2][0]-t[0][0])*(t[1][2]-t[0][2])>=0:continue
            comp=set(t)
            rest=[]
            for c in chunks:
                if len(c&comp)>=2:comp.update(c)
                else:rest.append(c)
            chunks=rest+[comp]
        rows=[]
        for c in chunks:
            x,y,z=zip(*c)
            rows.append([min(x),min(z),max(x),max(z),max(y)])
        groups[name]=sorted(rows,key=lambda r:(r[0]+r[2])**2+(r[1]+r[3])**2)
    return dict(triangles=summary,boxes=groups,street_footprints=footprints)
if __name__=='__main__':print(json.dumps(survey(sys.argv[1])))
