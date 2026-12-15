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
        mesh(v,[tuple(range(m)),tuple(reversed(range(m,m*2)))]+[(i,(i+1)%m,(i+1)%m+m,i+m) for i in range(m)],c)
    slab(0,2,-.16,132,48,.16,'bdb5a8')
    turn(0,-4,.001,10,10,.094,ash)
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
        for i in range(11):
            t=.86*i/10
            u=s*(16+44*sin(t));v=44*(cos(t)-1)
            for offset in (-1.4,1.4):
                px=u+s*offset*sin(t);py=v+offset*cos(t)
                for h,r,k,d in [(0,.56,.56,.29),(.29,.5,.4,.23),(.52,.37,.31,5.53),(6.05,.38,.49,.25)]:
                    turn(px,py,h,r,k,d)
                slab(px,py,6.3,1.06,1.06,.18,cream,-s*t)
            for h,w,d,c in [(6.48,3.99,.53,levels[2]),(7.01,4.57,.24,cream),(7.25,4.29,.22,ash)]:
                slab(u,v,h,4.07,w,d,c,-s*t)
        slab(53*s,-15,.02,7.6,6.6,6.6,levels[2])
        slab(53*s,-15,6.62,8.3,7.4,.52,cream)
        for i in range(-2,3):
            slab(53*s+i*1.29,-18.35,1.06,1.16,.13,3.27,'365062')
        for j in range(14):
            slab(s*(9.7+j*.42),-.85,.12,.054,.055,1.61,metal)
        for h in [.21,1.62]:slab(s*12.42,-.85,h,5.55,.052,.074,metal)
        # Stone guardian silhouettes. Small features are approximations.
        a=s*8.22
        for h,w,d in [(.125,1.91,.19),(.315,1.67,.8),(1.115,1.86,.14)]:
            slab(a,-4.48,h,w,w,d)
        for h,r,k,d in [(1.25,.66,.46,.62),(1.87,.46,.62,.53),(2.4,.62,.39,.45)]:
            turn(a,-4.48,h,r,k,d)
        for j in (-1,1):
            turn(a+j*.3,-4.94,1.25,.17,.14,.73)
            turn(a+j*.38,-4.49,2.7,.15,.09,.25)
        turn(a,-4.98,2.17,.32,.23,.3)
        for i in range(12):
            t=tau*i/12
            turn(a+.53*cos(t),-4.48+.53*sin(t),2.37,.14,.11,.32,levels[i%5])
    slab(0,0,15.42,7.2,5.86,.69)
    slab(0,0,16.1,10.34,4.88,2.84,ash)
    slab(0,0,18.27,10.4,5.86,.69)
    for u in [-2.3,0,2.3]:slab(u,0,15.28,.12,5.86,.14,levels[1])
    for b in [-2.91,-1.44,0,1.44,2.91]:slab(0,b,15.28,4.6,.10,.14,levels[1])
    for h,w,d,v in [(.13,7.63,2.25,.2),(.33,7.18,1.95,.21),(.54,6.75,1.42,1.76),(2.30,6.87,1.51,.13)]:
        slab(0,1.3,h,w,d,v)
    flush('SouthGate')
south_gate()
