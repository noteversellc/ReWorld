"""Street furniture in model metres. Local X is the direction of travel."""
from mathutils import Vector

def rod(a,b,r,c,n=7):
    start,end=Vector(a),Vector(b)
    axis=(end-start).normalized()
    u=axis.orthogonal().normalized()*r
    v=axis.cross(u)
    mesh([tuple(p+cos(tau*i/n)*u+sin(tau*i/n)*v) for p in (start,end) for i in range(n)],
         [tuple(range(n-1,-1,-1)),tuple(range(n,n*2))]+[(i,(i+1)%n,n+(i+1)%n,n+i) for i in range(n)],c)

def bicycle(x,y,z,t,color):
    def p(u,v,h):return x+u*cos(t)-v*sin(t),y+u*sin(t)+v*cos(t),z+h
    for a in [-.53,.53]:
        for i in range(20):
            b=i*tau/20
            c=(i+1)*tau/20
            rod(p(a+.327*cos(b),0,.36+.327*sin(b)),p(a+.327*cos(c),0,.36+.327*sin(c)),.026,'24262a',5)
            if i%2==0:rod(p(a,0,.36),p(a+.31*cos(b),0,.36+.31*sin(b)),.005,'96998c',3)
    for a,b in [((-.53,.36),(-.09,.33)),((-.53,.36),(-.21,.8)),((-.09,.33),(-.24,.92)),
                ((-.09,.33),(.36,.78)),((.53,.36),(.33,1.02)),((-.21,.79),(.35,.81))]:
        rod(p(a[0],0,a[1]),p(b[0],0,b[1]),.024,color)
    rod(p(.33,-.27,1.02),p(.33,.27,1.02),.024,'323438')
    box(*p(-.24,0,.92),.26,.155,.055,'241e19',t)

def sedan(x,y,z,t,paint):
    def p(u,v,h):return x+u*cos(t)-v*sin(t),y+u*sin(t)+v*cos(t),z+h
    def panel(points,c):
        mesh([p(*a) for a in points],[(0,1,2,3),(3,2,1,0)],c)
    tires='202126'
    window='30424b'
    # Cross sections from rear deck through windscreen and hood.
    profile=[(-2.25,.76,.76,.84,.71),(-2.07,.89,.9,1.02,.81),(-1.62,.94,.96,1.05,.87),
             (-.93,.94,.98,1.52,.71),(-.52,.94,.98,1.59,.68),(.35,.94,.96,1.58,.68),
             (1.16,.94,.91,1.02,.86),(1.87,.91,.83,.92,.82),(2.18,.78,.7,.75,.69)]
    for i,(a,b) in enumerate(zip(profile,profile[1:])):
        ax,aw,al,ah,at=a
        bx,bw,bl,bh,bt=b
        panel([(ax,-at,ah),(bx,-bt,bh),(bx,bt,bh),(ax,at,ah)],window if i in [2,5] else paint)
        for s in [-1,1]:
            panel([(ax,s*aw,al),(bx,s*bw,bl),(bx,s*bt,bh),(ax,s*at,ah)],window if i in range(2,6) else paint)
            panel([(ax,s*aw,al),(bx,s*bw,bl),(bx,s*bw,.31),(ax,s*aw,.31)],paint)
            rod(p(ax,s*aw,al),p(bx,s*bw,bl),.025,'a8afaf')
            rod(p(ax,s*at,ah),p(bx,s*bt,bh),.047,paint)
            if i in (3,5):rod(p(ax,s*aw,al),p(ax,s*at,ah),.06,paint)
    for s in [-1,1]:
        for u in (-1.39,1.37):
            rod(p(u,s*.74,.37),p(u,s*.958,.37),.366,tires,20)
            rod(p(u,s*.958,.37),p(u,s*.976,.37),.225,'b0b2b1',16)
            rod(p(u,s*.976,.37),p(u,s*.984,.37),.138,'505454',12)
        box(*p(.81,s*.99,.97),.2,.24,.126,paint,t)
        for u in [-1.01,-.12]:box(*p(u,s*.947,.841),.18,.035,.046,'adaca7',t)
        box(*p(2.18,s*.55,.6),.1,.4,.133,'fff4d5',t)
        box(*p(-2.23,s*.55,.61),.1,.41,.154,'a72b23',t)
    for u,h in [(-2.24,.53),(2.17,.44)]:
        box(*p(u,0,.29),.096,1.5,h,paint,t)
        box(*p(u,0,.44),.12,.48,.15,'284884',t)

def streetscape():
    rng=random.Random(776)
    for i in range(24):
        bicycle(815+i*.83+rng.uniform(-.08,.08),-120.4+rng.uniform(-.26,.26),.74,1.2+rng.uniform(-.21,.25),
            rng.choice(['969da4','444b4a','60787d','c7a142','3a6f8c']))
    for i in range(7):
        bicycle(-26+i*.9,101.4,.51,-1.15+rng.uniform(-.3,.3),'696d72')
    flush('BicycleRacks')
    bicycle(799,238,.79,0,'688d94')
    flush('MainLibraryBike')
    for i,paint in enumerate(['a3a8a8','38424a','dadbd8','5f2830','c5cdcf']):
        sedan(878.9,-121-i*5.3,.735,pi/2,paint)
    for i,paint in enumerate(['454a55','cececc','a4a8ae']):
        sedan(18+i*6.33,58.6,.71,0,paint)
    for i in range(7):
        sedan(695+i*7,211,.49,pi,rng.choice(['dcdddc','344152','908e88']))
    flush('ParkedCars')
    for x,y in [(844,-108),(882,-168),(838,-104),(772,-105),(-30,107),(34,107)]:
        for r,h,z in [(.18,.46,.55),(.091,6.84,1),(.07,1.37,7.84)]:drum(x,y,z,r,r*.82,h,'838889')
        rod((x,y,9.18),(x+1.5,y,10.04),.066,'a4a69c')
        box(x+1.74,y,10,.94,.31,.128,'71716e')
        box(x+1.77,y,9.958,.78,.26,.05,'f1efdf')
    for x,y in [(882,-111),(875,-106),(835,-106)]:
        drum(x,y,.6,.053,.042,2.94,'9b9c98')
        rod((x,y,3.35),(x,y+.1,3.35),.48,'c6ced0',28)
        rod((x,y+.1,3.35),(x,y+.126,3.35),.441,'235d8c',28)
        rod((x-.28,y+.147,3.35),(x+.24,y+.147,3.35),.042,'f4f2e6')
        for dz in [-.155,.155]:rod((x-.28,y+.147,3.35),(x-.09,y+.147,3.35+dz),.039,'f4f2e6')
    for a,b in [(811,54),(852,28)]:
        box(a,-105,.56,b,1.72,.31,'aba993')
        box(a,-105,.87,b-.12,1.6,.67,'61703a')
    for x in [852,868,883]:
        for j in range(4):
            y=-111-j*.5
            box(x,y,.53,.11,.11,1.46,'6e6c69')
            box(x,y,1.74,.12,.12,.12,'dfdabe')
    for j in range(22,71):
        box(880.86,-126-j*.89,.6,.29,.877,.207,'a6a6a0')
    for j in range(126):
        box(880-j*.88,-104.03,.64,.868,.26,.163,'a5a29b')
    for j in range(10):
        box(872-j*2,-114.1,.51,1.86,.35,.26,'776655')
    for i in range(17):box(876,-119-i*2.35,.745,.09,1.05,.012,'ebe2c1')
    for k in [-1,1]:
        box(k*13,101.3,.62,2.5,7.7,.98,'9e9583')
        for i in range(6):box(k*13,98.25+i*1.11,1.6,2.19,1.04,.1,'55654a')
        for i in range(11):
            box(k*8,98+i*.53,2.61-.175*i,.065,.065,.89,'867d65')
        rod((k*8,98,3.5),(k*8,103.3,1.75),.055,'918c7c')
    box(0,110,.485,32,14,.056,'b6ae9b')
    flush('StreetDetail')
streetscape()
