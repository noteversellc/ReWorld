"""Dongchuan Rd 600, using the gate's paving level as the height datum."""
def south_gate():
    x,y=xy(1132,889)
    levels=('d6cdbc','d2caba','d8cebe','d4cbb9','dbd3c5')
    ash,cream,joint,metal='aba292','e2dacb','8c867e','646b6a'
    def slab(a,b,h,w,d,v,c=cream,t=0):
        box(x+a,y+b,.96+h,w,d,v,c,t)
    def turn(a,b,h,r,s,v,c=cream):
        drum(x+a,y+b,.96+h,r,s,v,c,24)
    def prism(points,front,back,c):
        m=len(points)
        v=[(x+a,y+b,.96+z) for b in (front,back) for a,z in points]
        mesh(v,[tuple(range(m)),tuple(reversed(range(m,m*2)))]+[(i,i+m,(i+1)%m+m,(i+1)%m) for i in range(m)],c)
    slab(0,2,-.51,132,48,.51,'bdb5a8')
    turn(0,-4,0,10,10,.095,ash)
    turn(0,-4,.095,9.79,9.79,.035,'d4cbbb')
    for s in (-1,1):
        a=s*8.18
        slab(a,0,0,2.52,5.89,18.94,joint)
        for i in range(27):
            slab(a,0,i*.702,2.60,6,.683,levels[(i+2*s)%5])
        for b in (-2.11,2.11):
            for h,r,k,d in [(0,.65,.65,.19),(.19,.58,.52,.18),(.37,.49,.42,4.43),(4.8,.47,.50,.15),(4.95,.51,.68,.16)]:
                turn(s*6.88,b,h,r,k,d)
            for h,w,v in [(5.11,1.43,.2),(5.31,1.73,.15),(5.46,1.92,.18)]:
                slab(s*6.85,b,h,w,w,v)
            slab(s*7.03,b,5.64,2.14,2.07,.15,ash)
        for b in [-3.01,3.01]:
            for row in range(27):
                slab(a+(.4 if row%2 else -.4),b,row*.702,.021,.027,.681,joint)
        outline=[(2.38,15.4),(4.44,15.4),(6.93,15.4),(6.93,12.64),(5.64,12.64),(5.64,13.35),(3.65,14.65),(2.38,14.65)]
        prism([(s*u,z) for u,z in (outline if s<0 else outline[::-1])],-2.96,2.96,levels[1])
        for k in range(2):
            slab(s*5.23,0,15.39+.36*k,3.52,5.94,.346,levels[3])
        slab(s*5.69,0,16.11,1.37,5.8,2.85,levels[1])
        for points in [
            [(3.42,16.10),(5.1,16.10),(5.1,17.5),(4.74,17.5)],
            [(4.74,17.5),(5.1,17.5),(5.1,18.94),(3.36,18.94)]]:
            prism([(s*u,z) for u,z in (points if s>0 else points[::-1])],-2.90,2.90,levels[2])
        # Paired colonnades curve toward the forecourt.
        for h,w,d,c in [(6.48,3.99,.53,levels[2]),(7.01,4.57,.24,cream),(7.25,4.29,.22,ash)]:
            for i in range(11):
                corners=[(x+s*(16+(44+r)*sin(t)),y+(44+r)*cos(t)-44)
                         for j,r in [(i-.5,-w/2),(i+.5,-w/2),(i+.5,w/2),(i-.5,w/2)]
                         for t in [.086*j]]
                if s<0:corners.reverse()
                solid([(*p,.96+h) for p in corners],[(*p,.96+h+d) for p in corners],c)
        for i in range(11):
            t=.86*i/10
            u=s*(16+44*sin(t));v=44*(cos(t)-1)
            for offset in (-1.4,1.4):
                px=u+s*offset*sin(t);py=v+offset*cos(t)
                for h,r,k,d in [(0,.56,.56,.29),(.29,.5,.4,.23),(.52,.37,.31,5.53),(6.05,.38,.49,.25)]:
                    turn(px,py,h,r,k,d)
                slab(px,py,6.3,1.06,1.06,.18,cream,-s*t)
        slab(53*s,-15,0,7.6,6.6,6.62,levels[2])
        slab(53*s,-15,6.62,8.3,7.4,.52,cream)
        slab(53*s,-15,0,7.86,6.86,.31,ash)
        for face in [-1,1]:
            b=-15+face*3.35
            for i in range(-2,3):
                slab(53*s+i*1.29,b,1.06,1.16,.13,3.27,'365062')
            slab(53*s,b,.92,6.71,.37,.15,ash)
            slab(53*s,b+face*.074,3.51,6.52,.068,.085,metal)
            for j in [-1,0,1]:
                slab(53*s+face*3.84,-15+j*1.52,1.06,.14,1.39,3.27,'365062')
            slab(53*s+face*3.85,-15,.92,.33,4.81,.15,ash)
        for j in range(14):
            slab(s*(9.7+j*.42),-.85,0,.054,.055,1.73,metal)
        for u in [9.7,15.16]:
            slab(s*u,-.85,0,.13,.13,1.8,metal)
            slab(s*u,-.85,0,.26,.26,.15,ash)
        for h in [.21,1.62]:slab(s*12.42,-.85,h,5.55,.052,.074,metal)
        # Carved guardians. Relief and pose are inferred from the frontal silhouette.
        a=s*8.22
        for h,w,d in [(.13,1.91,.185),(.315,1.67,.8),(1.115,1.86,.14)]:
            slab(a,-4.48,h,w,w,d)
        for h in [.38,1.0]:slab(a,-4.48,h,1.74,1.74,.063,levels[3])
        def carving(u,v,h,rx,ry,rz,c=cream):
            def ring(j):
                t=pi*(j/8-.5)
                return [(x+a+s*u+rx*cos(t)*cos(i*tau/16),y-4.48+v+ry*cos(t)*sin(i*tau/16),
                         .96+h+rz*sin(t)) for i in range(16)]
            verts=[p for j in range(1,8) for p in ring(j)]
            verts.extend([(x+a+s*u,y-4.48+v,.96+h+dz) for dz in [-rz,rz]])
            faces=[]
            for i in range(16):
                k=(i+1)%16
                faces.extend([(112,k,i),(113,96+i,96+k)])
                for j in range(0,96,16):faces.append((j+i,j+k,j+k+16,j+i+16))
            mesh(verts,faces,c)
        carving(0,.14,1.84,.48,.52,.67)
        carving(0,-.13,2.16,.49,.48,.57)
        for sign in [-1,1]:
            carving(sign*.36,.18,1.56,.31,.46,.34,levels[2])
            carving(sign*.29,-.48,1.74,.17,.18,.47)
            carving(sign*.29,-.57,1.37,.22,.26,.14)
            for j in [-1,0,1]:carving(sign*.29+j*.115,-.77,1.35,.067,.093,.08)
            carving(sign*.42,-.12,2.93,.14,.12,.17)
        carving(0,-.24,2.65,.52,.49,.49)
        for j in range(14):
            t=tau*j/14
            carving(.51*cos(t),-.13,2.65+.47*sin(t),.159,.255,.158,levels[j%5])
        for sign in [-1,1]:
            carving(sign*.24,-.65,2.76,.094,.066,.075,ash)
            carving(sign*.23,-.65,2.85,.184,.097,.064)
            carving(sign*.16,-.715,2.57,.193,.119,.115)
        carving(0,-.8,2.67,.128,.089,.073,levels[1])
        carving(0,-.68,2.43,.28,.123,.05,ash)
        carving(0,-.65,2.36,.26,.152,.092)
    slab(0,0,15.42,7.2,5.86,.69)
    slab(0,0,16.1,10.34,4.88,2.84,ash)
    slab(0,0,18.27,10.4,5.86,.69)
    for u in [-2.3,0,2.3]:slab(u,0,15.28,.12,5.86,.14,levels[1])
    for b in [-2.91,-1.44,0,1.44,2.91]:slab(0,b,15.28,4.6,.10,.14,levels[1])
    for h,w,d,v in [(.13,7.63,2.25,.2),(.33,7.18,1.95,.21),(.54,6.75,1.42,1.76),(2.30,6.87,1.51,.13)]:
        slab(0,1.3,h,w,d,v)
    slab(0,2.021,.73,6.27,.049,1.36,ash)
    slab(0,2.052,.79,6.13,.035,1.24,levels[2])
    flush('SouthGate')
south_gate()
