"""Siyuan Lake. North inlet follows the school plan west of Pao Library."""
from mathutils import Vector
from mathutils.geometry import tessellate_polygon

def shore(t):
    r=1+.074*sin(t*3+1)+.048*sin(t*5)+.035*cos(t*7)
    return 85*cos(t)*r,50*sin(t)*r

def make_lake():
    inlet=[(-48,43),(-51,47),(-54,55),(-55,66),(-56,76),(-55,85),(-51,97),(-47,106),(-46,112),(-50,112),(-56,109),(-62,103),(-69,93),(-75,81),(-76,74),(-74,66),(-71,57),(-69,48),(-68,42),(-69,37),(-71,34)]
    edge=[shore(i*tau/180) for i in range(61)]+inlet+[shore(i*tau/180) for i in range(72,180)]
    def normal(a,b):
        v=Vector(b)-Vector(a)
        return Vector((v.y,-v.x)).normalized()
    path=[]
    for i,p in enumerate(edge):
        n=normal(p,edge[(i+1)%len(edge)])
        m=normal(edge[i-1],p)
        width=2.44 if -79<p[0]<-40 and p[1]>36 else 4.2
        path.append(tuple(Vector(p)+(n+m)*width/(1+n.dot(m))))
    outer=[(-3200,-2100),(3200,-2100),(3200,2400),(-3200,2400)]
    loops=[[Vector((x,y,.48)) for x,y in ring] for ring in [outer,path[::-1]]]
    triangles=tessellate_polygon(loops)
    assert len(triangles)==len(edge)+4
    mesh([tuple(p) for loop in loops for p in loop],triangles,'839455')
    for i,a in enumerate(edge):
        j=(i+1)%len(edge)
        b,u,v=edge[j],path[i],path[j]
        mesh([(*p,.55) for p in (a,u,v,b)],[(0,1,2,3)],'bcae9b')
        mesh([(*a,.56),(*b,.56),(*b,-1),(*a,-1)],[(0,1,2,3)],'897967')
        t=atan2(b[1]-a[1],b[0]-a[0])
        count=ceil(dist(a,b)/1.25)
        for q in range(count):
            f=(q+.5)/count
            px=a[0]*(1-f)+b[0]*f
            py=a[1]*(1-f)+b[1]*f
            for k in range(3):
                box(px,py,k*.19,dist(a,b)/count-.012,.32,.182,['797367','89837a','968d79','948975'][(i+k*3+q)%4],t)
            box(px,py,.55,dist(a,b)/count-.012,.48,.107,'b2a79a',t)
    clear(-63,74,29,83)
    # Slightly cambered footbridge with open rails.
    def height(u):return .57+1.22*sin(pi*u)
    for i in range(26):
        q=(i+.5)/26
        x=-71.5+20*q
        z=height(q)
        box(x,49,z-.26,.776,2.9,.28,'aca494')
        for s in [-1,1]:
            box(x,49+s*1.38,z+.04,.078,.073,.97,'827b6f')
            for h in [.28,.61,.96]:
                box(x,49+s*1.38,z+h,.79,.075,.06,'a59d8d')
    for x in [-66,-57]:
        for y in [47.94,50.06]:drum(x,y,0,.22,.19,1.38,'938776')
    flush('Lakeside')
make_lake()
