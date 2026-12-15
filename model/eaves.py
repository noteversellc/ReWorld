"""Octagonal roofs with tiled slopes, timber soffits and raised hip ends."""
def eaves():
    for z,r,inner,rise in [(5.99,7.55,2.98,1.78),(8.66,5.19,.29,3.21)]:
        def pt(i,f,g,offset=0):
            a,b=i*pi/4,(i+1)*pi/4
            radius=r-(r-inner)*g
            h=z+g**1.64*rise+.79*(2*f-1)**4*(1-g)**3+offset
            return (x+radius*((1-f)*cos(a)+f*cos(b)),y+radius*((1-f)*sin(a)+f*sin(b)),h)
        for i in range(8):
            for k in range(16):
                a,b=k/16,(k+1)/16
                mesh([pt(i,a,0),pt(i,b,0),pt(i,b,0,-.21),pt(i,a,0,-.21)],[(0,3,2,1)],'74392a')
                mesh([pt(i,a,1),pt(i,b,1),pt(i,b,1,-.21),pt(i,a,1,-.21)],[(0,1,2,3)],'532c22')
                for j in range(8):
                    g,h=j/8,(j+1)/8
                    mesh([pt(i,a,g),pt(i,b,g),pt(i,b,h),pt(i,a,h)],[(0,1,2,3)],'45494a')
                    mesh([pt(i,a,g,-.21),pt(i,b,g,-.21),pt(i,b,h,-.21),pt(i,a,h,-.21)],[(3,2,1,0)],'532c22')
                    if k==0 or g<.76:rod(pt(i,a,g,.025),pt(i,a,h,.025),.115 if k==0 else .051,'5a5955' if k else '505355',6)
                    if k%2==0:rod(pt(i,a,g,-.24),pt(i,a,h,-.24),.064,'723928',5)
            rod(pt(i,0,.035,.08),pt(i,0,-.0,.51),.097,'3f4746')
            if z<7:
                t=i*pi/4
                drum(x+5*cos(t),y+5*sin(t),5.94,.31,.23,.73,'74392a',8)
                for j in range(4):
                    box(x+5*cos(t),y+5*sin(t),5.43+.14*j,.79+j*.32,.68+j*.24,.145,['824128','9e6740'][j%2],t)
    for z,r,h,c in [(11.81,.34,.21,'484844'),(12.02,.23,.24,'665337'),(12.26,.19,.44,'806344')]:
        drum(x,y,z,r,.033 if z>12.2 else r*.72,h,c,16)
    drum(x,y,7.48,3.12,3.12,2.04,'502b22',8)
    for i in range(8):
        a=(i+.5)*pi/4
        for j in range(-6,7):
            box(x+2.91*cos(a)-j*.17*sin(a),y+2.91*sin(a)+j*.17*cos(a),7.62,.08,.07,.72,'a9613f',a)
    for h,r,c in [(0,8.18,'625d54'),(.28,8.12,'797166'),(.59,8.08,'847a6b'),(.89,8.06,'8f8375'),(1.2,8.23,'b4aa99')]:
        drum(x,y,h,r,r,.315 if h<1.2 else .218,c,8)
    rng=random.Random(747)
    for i in range(108):
        t=rng.uniform(.34,5.95)
        r=rng.uniform(7.9,9.4)
        radius=rng.uniform(.31,.98)
        h=rng.uniform(.54,1.33)
        colour=rng.choice(['615c4c','797467','817768','625f54'])
        points=[]
        for k,(q,z) in enumerate([(1.05,-.1),(.93,.38),(.59,.82),(.23,1)]):
            for j in range(8):
                b=t+j*tau/8+rng.uniform(-.18,.18)
                d=radius*q*rng.uniform(.8,1.15)
                points.append((x+r*cos(t)+cos(b)*d+.22*z,y+r*sin(t)+sin(b)*d-.13*z,h*z+rng.uniform(-.097,.097)))
        faces=[(i*8+j,i*8+(j+1)%8,i*8+(j+1)%8+8,i*8+j+8) for i in range(3) for j in range(8)]
        mesh(points,faces+[tuple(range(24,32)),tuple(range(7,-1,-1))],colour)
eaves()
