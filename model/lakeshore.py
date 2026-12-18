"""Siyuan Lake. North inlet follows the school plan west of Pao Library."""
from mathutils import Vector


def shore(t):
    r=1+.074*sin(t*3+1)+.048*sin(t*5)+.035*cos(t*7)
    return 85*cos(t)*r,50*sin(t)*r-46*max(0,-sin(t))**4

def make_lake():
    inlet=[(-48,43),(-51,47),(-54,55),(-55,66),(-56,76),(-55,85),(-56,98),(-54,110),(-49,121),(-39,134),(-25,146),(-7,156),(11,161),(25,166),(25,170),(10,169),(-9,166),(-30,161),(-48,151),(-61,139),(-70,125),(-75,113),(-77,97),(-75,81),(-76,74),(-74,66),(-71,57),(-69,48),(-68,42),(-69,37),(-71,34)]
    edge=[shore(i*tau/180) for i in range(61)]+inlet+[shore(i*tau/180) for i in range(72,180)]
    basin=hydrology.Polygon(edge)
    assert basin.is_valid
    hydrology.surface(basin,'SiyuanWater',.08,mesh,flush,bpy,grid)
    def normal(a,b):
        v=Vector(b)-Vector(a)
        return Vector((v.y,-v.x)).normalized()
    path=[]
    miters=[]
    for i,p in enumerate(edge):
        n=normal(p,edge[(i+1)%len(edge)])
        m=normal(edge[i-1],p)
        width=2.44 if -79<p[0]<-40 and p[1]>36 else 4.2
        miters.append((n+m)/(1+n.dot(m)))
        path.append(tuple(Vector(p)+(n+m)*width/(1+n.dot(m))))
    outer=[(-3200,-2100),(3200,-2100),(3200,2400),(-3200,2400)]
    terrain=hydrology.Polygon(outer,[path])
    assert terrain.is_valid,hydrology.is_valid_reason(terrain)
    for tri in hydrology.triangles(terrain):
        mesh([(*q,.48) for q in tri],[(0,1,2)],'839455')
    for i,a in enumerate(edge):
        j=(i+1)%len(edge)
        b,u,v=edge[j],path[i],path[j]
        if a==(25,166):continue  # Open throat beneath the north road bridge.
        mesh([(*p,.55) for p in (a,u,v,b)],[(0,1,2,3)],'bcae9b')
        mesh([(*a,.56),(*b,.56),(*b,-1),(*a,-1)],[(0,1,2,3)],'897967')
        mesh([(*u,.47),(*v,.47),(*v,.55),(*u,.55)],[(0,1,2,3)],'9b917f')
        def course(f,g,w,z,h,c):
            def ring(k):
                return [(*(Vector(a).lerp(Vector(b),r)+miters[i].lerp(miters[j],r)*d),k)
                        for r,d in [(f,w),(g,w),(g,-w),(f,-w)]]
            solid(ring(z),ring(z+h),c)
        course(0,1,.215,.542,.081,'877f74')
        count=ceil(dist(a,b)/1.25)
        for q in range(count):
            f,g=(q+.006)/count,(q+.994)/count
            for k in range(3):
                course(f,g,.16,k*.19,.182,['797367','89837a','968d79','948975'][(i+k*3+q)%4])
            course(f,g,.24,.55,.107,'b2a79a')
    clear(-63,74,29,83)
    def height(u):return .63+1.22*sin(pi*u)
    def span(i,y,w,h,d,c):
        def section(u):
            return [(-71.5+20*u,y+v,height(u)+h+k) for v,k in
                    [(-w/2,0),(w/2,0),(w/2,d),(-w/2,d)]]
        solid(section(i/26),section((i+1)/26),c)
    for i in range(26):
        span(i,49,2.9,-.28,.28,'aca494')
        for s in [-1,1]:
            for h in [.28,.61,.96]:
                span(i,49+s*1.38,.085,h,.065,'a59d8d')
    for i in range(27):
        for s in [-1,1]:
            box(-71.5+20*i/26,49+s*1.38,height(i/26)-.04,.092,.098,1.06,'827b6f')
    for x in [-66,-57]:
        for y in [47.94,50.06]:
            drum(x,y,-.15,.22,.19,height((x+71.5)/20)-.09,'938776')
    flush('Lakeside')
make_lake()
