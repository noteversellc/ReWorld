"""GLB 2.0 survey of the triangle groups from the ReWorld district exporter."""
import json,math,struct,sys
from pathlib import Path

def survey(path):
    b=Path(path).read_bytes()
    end=20+struct.unpack_from('<I',b,12)[0]
    doc=json.loads(b[20:end])
    summary={}
    groups={}
    for n in doc['nodes']:
        if 'mesh' not in n:continue
        name=n['name']
        mesh=doc['meshes'][n['mesh']]
        p=mesh['primitives'][0]
        a=doc['accessors'][p['attributes']['POSITION']]
        view=doc['bufferViews'][a['bufferView']]
        start=end+8+view.get('byteOffset',0)+a.get('byteOffset',0)
        assert a['componentType']==5126 and 'indices' not in p and view.get('byteStride',12)==12
        pts=[tuple(round(v,3) for v in q) for q in struct.iter_unpack('<3f',b[start:start+12*a['count']])]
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
    return dict(triangles=summary,boxes=groups)
if __name__=='__main__':print(json.dumps(survey(sys.argv[1])))
