"""Hand-authored plan coordinates relative to the centre of Siyuan Lake."""
import json
def xy(u,v):return (u-274)*1.5,(690-v)*1.5
def path(points,w,c,z=.58,dashes=False):
    for a,b in zip(points,points[1:]):
        x,y=xy(*a);u,v=xy(*b)
        d=hypot(u-x,v-y);angle=atan2(v-y,u-x)
        box((x+u)/2,(y+v)/2,z,d+.2,w,.045,c,angle)
        drum(x,y,z-.01,w/2,w/2,.05,c,16)
        if dashes:
            for j in range(5,int(d)-4,8):
                box(x+j*cos(angle),y+j*sin(angle),z+.05,3,.15,.03,'f2e5bf',angle)
def avenue(points,w=11):
    path(points,w+5,'c5baa0',.65)
    path(points,w,'555d60',.72,True)
def ring(u,v,r,w,c,z):
    x,y=xy(u,v)
    for i in range(96):
        a=tau*i/96
        box(x+cos(a)*r,y+sin(a)*r,z,r*tau/96+.2,w,.12,c,a+pi/2)
def hall(u,v,w,d,n,c='bc795b',fine=False):
    x,y=xy(u,v)
    block(x,y,.65,w,d,n,c,fine)
    path([(u-w/3,v+d/3+2),(u+w/3,v+d/3+2)],3,'cdb898')
def lodge(u,v,w,d,n,c):
    x,y=xy(u,v)
    hall(u,v,w,d,n,c)
    for s in [-1,1]:
        box(x+s*w*.32,y-d*.5,1,3.6,2.7,n*3.6,'d5c6ae')
        for i in range(n):box(x+s*w*.32,y-d*.5-1.4,1.35+i*3.6,2.6,.1,2.5,dark)
    for s in [-1,1]:
        for j in range(n):
            for i in range(5):
                a=x+(i-2)*w*.185
                b=y+s*(d*.5+.48)
                h=1.22+j*3.6
                box(a,b,h,2.56,1.04,.15,'c4b7a6')
                box(a,b+s*.47,h+.14,2.54,.09,.75,'c9bdaa')
                box(a,b+s*.47,h+1,2.56,.06,.054,'5d5d56')
                for u in [-1.2,0,1.2]:box(a+u,b+s*.47,h+.88,.043,.055,.13,'555957')
            box(x+s*w*.5,y,1+j*3.6,.43,d-.17,3.31,c)
            for k in [-4.2,4.2]:
                box(x+s*(w*.5+.24),y+k,1.75+j*3.6,.12,1.36,1.8,dark)
        for u in [-.44,.44]:drum(x+u*w,y+s*(d*.5+.34),.75,.088,.088,n*3.6,'b9b6a8',6)
        mesh([(x-w/2-1,y+s*(d/2+1),1.1+3.6*n),(x+w/2+1,y+s*(d/2+1),1.1+3.6*n),
        (x+w/2+1,y,3.5+3.6*n),(x-w/2-1,y,3.5+3.6*n)],[(0,1,2,3) if s<0 else (3,2,1,0)],'614c45')
waterways=hydrology.network(xy)
hydrology.surface(waterways,'CampusRivers',.60,mesh,flush,bpy,grid)
box(700,245,-1,4100,2800,.44,'869a62')
for tri in hydrology.triangles(waterways.buffer(1.25,quad_segs=2).difference(waterways)):
    mesh([(a,b,.62) for a,b in tri],[(0,1,2)],'b4ab89')
for poly in waterways.geoms:
    for ringline in [poly.exterior,*poly.interiors]:
        for a,b in zip(ringline.coords,ringline.coords[1:]):
            mesh([(*a,.62),(*b,.62),(*b,.47),(*a,.47)],[(0,1,2,3)],'887b67')
clear(*xy(648,506),132,150)
x,y=xy(1132,564)
clear(x,y-48,270,125)
drum(x,y+15,.62,50,50,.07,'7a914e',64)
def jiaohui():
    # SJTU Design, March 2023. The axis is approximate in this plan frame.
    cx,cy=xy(795,290)
    clear(cx,cy+4,10,42)
    # Ramp down to the Nanyang North sidewalk and the academy-side junction.
    def ramp(start,end,h1,h2):
        corners=[(cx+dx,cy+t,h) for dx,t,h in [
            (-3,start,h1),(3,start,h1),(3,end,h2),(-3,end,h2)]]
        solid([(x,y,.46) for x,y,h in corners],corners,'c7bba9')
    ramp(-14.5,-10,.695,.795)
    ramp(10,20,.795,.60)
    box(cx,cy+23,.45,27,6,.15,'bdb7ac')
    def point(t,w,h):
        return (cx+w,cy+10*t,.795+.91*(1-t*t)**2+h)
    def beam(a,b,r,colour):
        axis=(Vector(b)-Vector(a)).normalized()
        u=axis.cross(Vector((1,0,0)) if abs(axis.x)<.9 else Vector((0,1,0))).normalized()*r
        v=axis.cross(u)
        def section(q):
            return [tuple(Vector(q)+u*j+v*k) for j,k in [(-1,-1),(1,-1),(1,1),(-1,1)]]
        solid(section(a),section(b),colour)
    def profile(t,side):
        width=2+t*t
        rise=1-t*t
        return [point(t,side*w,h) for w,h in [
            (width+.06,0),(width+.06,1.13),(width+.34+.84*rise,.48+.89*rise),
            (width+.28+.46*rise,-.08),(width+.08,-.26)]]
    for i in range(40):
        a,b=i/20-1,(i+1)/20-1
        def slab(h):
            return [point(t,side*(2.14+t*t),h) for t,side in [(a,-1),(a,1),(b,1),(b,-1)]]
        solid(slab(-.28),slab(0),'bdb8ac' if i%2 else 'c1bcb0')
        for side in (-1,1):
            left,right=profile(a,side),profile(b,side)
            for k,c in enumerate(['596978','e0e5e6','bed0da','738794','526574']):
                beam(left[k],right[k],.052,c)
            for t in (a,(a+b)/2):
                q=profile(t,side)
                beam(q[0],q[1],.022,'97a9b5')
            for k,j in [(1,2),(2,3),(3,4)]:
                beam(left[k],left[j],.031,'8b9aa8')
                beam(left[k],right[j],.029,'d5dfe2')
                if i==39:beam(right[k],right[j],.031,'8b9aa8')
    for side in (-1,1):
        box(cx,cy+side*9.65,.43,6.3,.7,.09,'8a8279')
jiaohui()

def overpass(u0,u1,v,span,w=11):
    # Arch profile and rail spacing estimated. Keep adjoining junctions level.
    cx,cy=xy((u0+u1)/2,v)
    half=(u1-u0)*.75
    clear(cx,cy,2*half,w+6)
    def crown(x):
        return .765+1.52*max(0,1-(x/half)**2)**2
    def ribbon(left,right,y,width,h,d,color):
        def section(x):
            return [(cx+x,cy+y+a,crown(x)+h+b) for a,b in
                    [(-width/2,0),(width/2,0),(width/2,d),(-width/2,d)]]
        solid(section(left),section(right),color)
    n=ceil(half/1.1)
    for i in range(-n,n):
        l,r=i*half/n,(i+1)*half/n
        ribbon(l,r,0,w,-.26,.26,'555d60')
        if i%4 in (0,1):ribbon(l,r,0,.15,.008,.012,'efe5c9')
        for side in (-1,1):
            y=side*(w/2+2.25)
            ribbon(l,r,side*(w/2+1.25),2.5,-.32,.45,'c5baa0')
            if abs((l+r)/2)>span:continue
            ribbon(l,r,y,.39,.13,.17,'a09f98')
            for h in (.51,.83,1.18):ribbon(l,r,y,.085,h,.066,'596566')
            for x in (l,(r+l)/2):
                box(cx+x,cy+y,crown(x)+.30,.065,.065,.91,'586063')
            if i%2==0:
                box(cx+l,cy+y,crown(l)+.30,.21,.23,1.03,'b3b1a7')
                box(cx+l,cy+y,crown(l)+1.33,.29,.31,.08,'e0d9c9')

for v in (305,446,554):
    overpass(875,908,v,17)
overpass(883,917,748,18)
overpass(888,923,841,17)
overpass(259,310,578,23,8)
for p in [
 [(74,130),(1433,130),(1433,904),(74,904),(74,130)],
 [(75,305),(875,305)],[(908,305),(1130,305),(1204,320),(1293,375),(1352,462),(1352,790),(1336,822),(1300,841),(923,841)],[(888,841),(542,841)],
 [(76,446),(219,446),(268,460),(449,460),(449,403),(221,403),(221,134)],
 [(80,575),(215,575),(220,477),(262,457)],[(215,575),(198,657),(201,755),(228,817),(265,828),(266,903)],
 [(75,829),(220,817)],[(393,578),(382,705),(362,804),(422,839),(425,902)],
 [(394,305),(394,580),(543,579)],[(450,449),(450,657),(552,657)],
 [(226,814),(356,805)],[(539,446),(875,446)],[(908,446),(1131,446),(1212,367)],[(539,554),(875,554)],[(908,554),(1434,554)],
 [(594,305),(594,669),(633,715),(681,748),(883,748)],[(917,748),(1131,748),(1270,699),(1270,554)],
 [(702,134),(702,900)],[(770,555),(770,898)],[(868,446),(868,841)],
 [(914,445),(914,617),(940,689),(983,746)],[(1132,130),(1132,903)],
 [(540,658),(770,658)],[(702,690),(867,690)],[(595,748),(595,837)],
 [(1103,526),(1036,447)],[(1156,533),(1224,472)],[(1131,748),(1353,748)]]:
    avenue(p)
avenue([(215,578),(259,578)],8)
avenue([(310,578),(393,578)],8)
for r in [54,202]:
    ring(1132,554,r,14,'cebfa7',.69)
    ring(1132,554,r,9,'5b6568',.82)
for s in [-1,1]:
    avenue([(518+s*7,130),(518+s*7,906)],16)
    for v in range(145,906,36):
        x,y=xy(518+s*7,v)
        box(x,y,.8,2,3,7,'b7ad96')
    x,y=xy(518+s*7,518)
    box(x,y,7.8,18,1165,1.4,'626563')
    for edge in [-8.8,8.8]:box(x+edge,y,9.2,.4,1165,.72,stone)
flush('WaterwaysRoads')
# Residential courts and north-west laboratories
for u,v,cols,rows,dx,dy in [(250,162,4,3,47,27),(257,327,3,3,49,30),(612,190,2,4,43,27),(626,358,2,3,44,28),(417,474,2,3,37,27),(407,689,1,5,0,24),(637,728,2,5,41,22),(625,586,2,3,41,25)]:
    for j in range(rows):
        for i in range(cols):
            lodge(u+i*dx,v+j*dy,41 if dx!=37 else 36,13,5+j%2,pick(['b96b4b','c78358','dfa583']))
    flush('Residences'+str(v))
for u,v in [(111,417),(175,419),(246,417),(318,422),(352,422),(115,484),(172,508),(255,486),(310,488),(338,521),(280,529),(135,604),(550,324),(828,659),(814,718),(1004,810),(1250,816),(1298,598),(1303,634),(1377,420),(1090,324),(1157,368),(1214,407),(1300,708),(623,682)]:
    hall(u,v,47,22,random.randint(3,6),pick(['d6bf9c','b77455','bea992']))
    hall(u-12,v+13,11,18,3,'cbb28f')
flush('Institutes')
for u,v in [(358,664),(357,712),(325,774),(740,602),(739,682),(738,804),(820,599),(963,588),(966,819),(1196,203)]:
    for s in [-1,1]:hall(u,v+12*s,57,11,4,'c48762')
    hall(u-16,v,9,24,4,'dfcfb1')
    hall(u+15,v,9,24,3,'dfcfb1')
flush('Courtyards')
exec(compile(open('model/main_library.py').read(),'model/main_library.py','exec'))
for u,v in [(968,623),(975,652),(1008,711),(1296,446),(1270,486),(1285,529),(1195,254),(1285,313),(1381,314),(990,510),(1026,484)]:
    hall(u,v,60 if v!=314 else 114,19,5,'d5c9b6')
flush('Engineering')
exec(compile(open('model/south_gate.py').read(),'model/south_gate.py','exec'))
# West sports grounds
for u,v in [(157,741),(468,768)]:
    x,y=xy(u,v)
    for a in [-1,1]:
        for b in [-1,1]:
            box(x+a*30.1,y+b*43,.83,.065,.065,1.6,'e6d6a9')
            box(x+a*30.1+.21,y+b*43,2.1,.43,.026,.32,'bf3c25')
            for j in range(9):
                for k in range(3):
                    box(x+a*35+.73*(j-4),y+b*55-.25,22.14+.65*k,.6,.22,.54,'364045')
                    box(x+a*35+.73*(j-4),y+b*55-.38,22.22+.65*k,.51,.075,.36,'e4e1cd')
    for b in [-1,1]:
        for k in range(3):
            box(x,y+b*(42+k*.12),.96,7.6,.07,.07,stone)
        for a in [-1,1]:
            box(x+a*10.5,y+b*39.25,.932,.11,5.5,.014,stone)
        box(x,y+b*36.5,.932,21,.12,.014,stone)
        drum(x,y+b*31,.925,.22,.22,.02,stone)
        for i in range(38):box(x-3.7+i*.2,y+b*43.4,.947,.023,.025,2.34,'ebdfc2')
        for j in range(11):box(x,y+b*43.4,.95+j*.22,7.5,.02,.019,'ece6d8')
        for j in range(8):box(x,y+b*(42+j*.2),3.32,7.86,.018,.017,'d0cfba')
    for k in range(12):
        box(x-40-k*1.1,y,.58,1.13,81,.5+k*.55,'bcb8aa')
        for j in [-30,-10,10,30]:
            box(x-40-k*1.1,y+j,1.08+k*.55,.64,17,.43,'447183' if k%3 else 'ede3d6')
    for s in [-1,1]:
        for f in [-1,1]:
            drum(x+s*35,y+f*55,.6,.38,.18,22,dark)
            box(x+s*35,y+f*55,22,4,.4,2,'edf0d5')
        box(x,y+s*42,3.29,7.97,.13,.12,stone)
        for edge in (-1,1):box(x+edge*3.92,y+s*42,.92,.12,.13,2.4,stone)
        for j in [-1,1]:box(x+10*j,y+37*s,.93,.14,10,.04,stone)
        box(x,y+32*s,.93,20,.14,.04,stone)
    ring(u,v,8,.2,stone,.92)
    flush('Grandstand'+str(u))
for u,v in [(115,644),(143,644),(463,594),(488,594),(613,331),(642,331),(671,331)]:
    x,y=xy(u,v)
    box(x,y,.57,32,48,.12,'ac6949')
    box(x,y,.7,26,43,.05,'446b78')
    for s in [-1,1]:
        box(x+s*12,y,.77,.18,40,.04,stone)
        box(x,y+s*20,.77,24,.18,.04,stone)
        box(x,y+s*19,.8,.24,.24,3.35,stone)
        box(x,y+s*19,3.3,2,.1,1.3,stone)
    box(x,y,.77,24,.18,.04,stone)
    ring(u,v,3,.15,stone,.78)
flush('Courts')
# West campus entrance plaza and axial lawn
x,y=xy(266,855)
box(x,y,.59,72,108,.04,'dacbac')
for s in [-1,1]:
    box(x+s*18,y,.8,19,79,.2,'78944e')
    box(x+s*19,y-56,.62,22,3,3.9,'854938')
    for k in range(9):box(x+s*(9+k*2.5),y-56,4.52,1.8,4,.22,stone)
for i in range(3):drum(x,y,.7+i*.25,12-i,12-i,.25,stone,48)
drum(x,y,1.45,9,9,.12,'3c8a86',48)
drum(x,y,1.6,2.5,1.5,5,'88674a',12)
flush('SiyuanEntrance')
# North-west circular venue and north-east testing channel
x,y=xy(157,212)
for r,z,h,c in [(67,.6,4,'bba68e'),(58,4.6,11,'435a61'),(62,15.6,1,stone),(59,16.6,4,'839494'),(34,20.6,.5,dark)]:
    drum(x,y,z,r,r if z!=16.6 else 34,h,c,80)
for j in range(72):
    a=j*tau/72
    box(x+58*cos(a),y+58*sin(a),4.6,1,1,11,stone,a)
flush('Northwest')

exec(compile(open('model/smart_grid.py').read(),'model/smart_grid.py','exec'))
