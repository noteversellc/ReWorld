"""Minhang main library. Longitudinal axes from the 2019 campus plan.
Local +Y is inward from the south entrance. Dimensions estimated from photographs.
"""
def main_library():
    x,y=766.5,254
    brick,limestone,metal,glass='c3633b','eee9dd','93a3a7','345563'
    def part(u,v,h,w,d,t,c=limestone,a=0):
        box(x+u,y+v,h,w,d,t,c,a)
    def column(u,v,h,r,s,d,c,n=20):
        drum(x+u,y+v,h,r,s,d,c,n)
    def facade(mid,front,width,floors=3):
        for i in range(floors):
            z=5.25+i*4.32
            part(mid,front,z,width,.21,4.26,glass)
            part(mid,front-.1,z,width,.65,.71)
            for line in [1.11,3.42,3.97]:
                part(mid,front-.153,z+line,width,.082,.066,metal)
        n=round(width/1.53)
        for i in range(n+1):
            part(mid-width/2+width*i/n,front-.156,5.28,.105 if i%3 else .19,.174,4.32*floors,metal)
        part(mid,front-.13,5.25+4.32*floors,width+.66,.79,.73)
    part(0,23,.48,196,130,.289,'bfbbad')
    # Three interconnected reading wings on the north side.
    for u in (-65,0,65):
        part(u,54,.77,37,44,18.1,'d2c8b7')
        facade(u,31.92,36)
        facade(u,76.15,36)
        part(u,54,18.89,38.4,45.5,.56)
        for s in (-1,1):
            part(u+18.6*s,54,19.43,.31,45,.57)
            part(u,54+22.16*s,19.43,37,.26,.57)
            for f in range(4):
                part(u+s*18.51,54,1.88+4.34*f,.23,43,2.93,glass)
            for k in range(12):
                part(u+s*18.75,34.6+k*3.53,.77,.61,1.31,18.19,brick)
        for k in range(-3,4):
            if u==0 and abs(k)<3:part(u+k*5.38,31.65,11.14,1.18,1.03,8.61,brick)
            else:part(u+k*5.38,31.65,1,1.18,1.03,18.75,brick)
        part(u,70,19.45,12,6,2.5,'b0a499')
        for k in range(4):
            part(u+3*k-5,69.95,21.95,2.4,4,.16,metal)
        for s in (-1,1):
            part(u+s*11.8,52,19.47,3.9,24,.29,'899394')
            for i in range(11):part(u+s*11.8,41+i*2.2,19.78,3.69,2.05,.12,'5b7780')
        if u:part(u,27.2,4.98,7.4,11,5.3,glass)
    for s in [-1,1]:
        part(s*38.5,22.45,4.91,55,7.5,5.05,glass)
        for h in [4.8,9.94]:part(s*38.5,22.45,h,55.5,8,.43)
        for j in range(13):part(s*(12+j*4.4),18.64,5.19,.22,.22,4.76)
    # The entrance passes underneath the upper storeys.
    for mid,width in [(-62,37),(32,92)]:
        if mid<0:
            part(mid,8,5.24,width,15.45,13.1,'beb9af')
        else:
            part(0,8,10.66,23,16,7.68,'beb9af')
            part(44.75,8,5.24,66.5,15.45,13.1,'beb9af')
            part(-12.75,8,5.24,2.5,15.45,13.1,'beb9af')
        facade(mid,0,width)
        part(mid,8,18.39,width+.72,15.97,.57)
        part(mid,8,19,width-.56,14.86,.09,'928b7f')
        for j in range(round(width/4)):
            u=mid-width/2+2+4*j
            if abs(u)>13:part(u,15.82,6,2.8,.26,11.63,glass)
        for s in [-1,1]:
            for k in range(3):part(mid+s*width*.5,8,6.18+4.32*k,.23,14.88,3.28,glass)
            for j in range(7):part(mid+s*(width*.5+.14),.5+2.48*j,5.26,.28,.2,13.36)
        for j in range(int(width/7)):
            u=mid-width*.5+3.45+7*j
            if abs(u)>10:column(u,.72,.77,.43,.43,4.5,limestone)
    for start in [-78,-10,46]:
        for i in range(9):
            u=start+3.39*i
            part(u,-.58,5.21,1.82,1.42,15.2,brick)
            part(u,-1.31,5.21,.097,.07,15.18,'a64e32')
            part(u,1.19,19,1.82,3.12,1.41,brick)
    for mid,w in [(-62,37),(-12.5,4),(45,66)]:
        part(mid,9,.77,w,13.3,4.48,'ded7c9')
        for j in range(int(w/3.35)):
            u=mid-w*.5+1.68+3.35*j
            part(u,2.31,1.21,1.35,.21,3.11,glass)
            part(u,2.18,2.01,1.39,.08,.09,metal)
    # Offset cylindrical tower, vertical brick blades and recessed glass bays.
    cx,cy=-32.2,-1.5
    column(cx,cy,.77,10.05,10.05,42.24,glass,88)
    for k in range(11):
        for h,r in [(0,10.22),(.38,10.12),(1.18,10.15),(3.44,10.15)]:
            column(cx,cy,.82+k*3.81+h,r,r,.133,metal,88)
    for k in range(48):
        a=tau*k/48
        part(cx+10.085*cos(a),cy+10.085*sin(a),.8,.158,.11,42.31,metal,a)
    column(cx,cy,43.08,10.26,10.26,.22,'c9cfcb',88)
    for s in [-1,1]:
        u=cx+s*11.38
        part(u,cy,.77,6.84,16.45,39.09,brick)
        for i in range(10):
            part(u-s*1.5,cy-8.267,2.5+i*3.72,.63,.18,1.48,'293d47')
            part(u+3.426*s,cy,2.18+i*3.72,.13,1.46,2.28,glass)
        for i in range(1,4):part(u-3.42+i*1.71,cy-8.235,.84,.026,.04,39,'914830')
    # Plaza, planters and canal-side stone railing.
    for s in [-1,1]:
        for i in range(7):
            u=s*(26+i*9)
            part(u,-23.5,.78,7,3,.55,'928572')
            part(u,-23.5,1.33,6.55,2.55,.19,'506340')
        for i in range(6):
            part(s*15,-4-i*3.6,.771,2.3,3.5,.022,'bd8760')
        for i in range(5):part(s*8.75,-1-i*1.63,.777,.14,1.57,.034,'755944')
    for k in range(67):
        part(k*3-99,-43.06,.6,.31,.33,1.49,'c6beb1')
        if k!=66:
            for z in [1.18,1.88]:part(k*3-97.5,-43.06,z,2.94,.15,.15,'e0d7c2')
    for s in (-1,1):
        for j in range(3):
            part(8.4*s,-11-j*9,.77,3.85,7,.055,'ad855d')
            part(8.4*s,-11-j*9,.827,3.21,6.38,.05,'738740')
        for j in range(7):
            part(16.8*s,-3.48-j*4.17,.772,1.05,4.04,.027,'968877')
        for j in range(9):
            part(s*(24+j*7),-11.5,.775,.066,20,.024,'8f7b64')
    for i in range(13):
        part(0,-1-i*2.5,.775,11.62,.13,.024,'997f64')
    flush('MainLibrary')

    # Double-height atrium with side galleries and alternating circular light wells.
    ivory,oak,brass='f4f2ec','ad7346','ac916d'
    part(0,16,.757,23,32,.025,'d6c7b4')
    part(0,16,10.62,23,32,.04,ivory)
    part(0,24,10.66,23,16,.46,ivory)
    for side in (-1,1):
        u=side*11.42
        part(u,16,.78,.33,32,10.05,ivory)
        part(side*8.5,16,5.12,5.64,32,.55,ivory)
        part(side*5.68,16,4.82,.36,32,1.06,ivory)
        part(side*5.44,16,4.93,.08,32,.089,'ffefbb')
        part(side*5.73,16,6.94,.092,32,.067,metal)
        part(side*9.36,16,4.94,.61,32,.175,'fff2c5')
        for i in range(8):
            v=1.64+4.03*i
            for h in [.78,5.67]:
                column(side*6.86,v,h,.38,.38,4.55,'cfb997')
                column(side*6.86,v,h,.43,.43,.19,'907960')
                column(side*6.86,v,h+4.14,.38,.53,.2,'d8c8a9')
            part(side*11.05,v,1.14,.46,3.75,3.55,oak)
            part(side*10.77,v,1.42,.12,3.46,2.98,glass)
            part(side*11.11,v,6.37,.22,3.71,2.93,glass)
            for j in range(4):
                part(side*10.64,v-1.56+j,1.36,.09,.057,3.17,brass)
                part(side*5.73,v-1.47+j,5.72,.049,.045,1.24,metal)
            for h in [4.89,10.51]:
                column(side*8.38,v,h,.17,.17,.062,'fff5cf')
        for i in range(5):
            part(side*3.28,i*5.7+3,.783,.09,5.68,.004,'a59888')
        for i in range(3):
            part(side*8.25,9+i*7,1,1.35,4.12,.52,'795939')
            part(side*8.25,9+i*7,1.52,1.42,4.22,.12,'cab288')
        part(side*7.07,2,.78,8,.12,4.31,glass)
        for j in range(6):part(side*(3.16+j*1.45),1.88,.78,.084,.17,4.38,metal)
    part(0,31.6,.78,22.6,.38,10.06,'d4c4a9')
    part(0,29.6,5.04,12,4.07,.94,ivory)
    for j in range(-10,11):
        part(j*.51,30.94,.8,.493,.32,4.21,'945e3c' if j%4 else 'a76b43')
    part(0,30.61,7.73,21,.1,1.9,glass)
    for j in range(-5,6):part(j*2,30.47,7.73,.09,.12,1.92,metal)
    for s in (-1,1):
        part(7.4*s,27.8,.79,3.4,.28,3.85,glass)
        part(4.11*s,27.81,.78,.19,.24,5.12,oak)
    for i in range(7):
        for side in [-1,1]:
            part(4.9*side,4.5+i*3.62,10.55,.22,.22,.06,'fff5e1')
    for n in range(22):
        u=-4.16+n*.39


        part(-u,28.05,5.88+.204*n,.049,.052,1.06,brass)
        part(u,25.74,.785+n*.23, .398,2.78,.034,'7a5c45')
    part(4.27,26.39,5.77,1.43,3.45,.12,'a88665')
    part(0,27.61,6.99,11.55,.062,.078,metal)
    for i in range(13):part(i*.94-5.64,27.61,5.94,.048,.063,1.05,metal)
    for i in range(22):
        part(-4.16+i*.39,25.74,.785+i*.23,.398,2.78,.236,'c6b8a4')
        part(-4.16+i*.39,24.34,1+i*.23,.045,.045,1.04,brass)
        part(4.16-i*.39,29,5.77+i*.204,.403,1.83,.195,'8d745e')
    part(0,.16,5.16,23,.31,5.59,ivory)
    part(0,2,4.25,6.2,.22,.87,metal)
    for s in [-1,1]:
        part(2.37*s,2,.78,1.52,.12,3.47,glass)
        part(1.63*s,2,.78,.11,.24,3.48,metal)
    flush('LibraryAtrium')
    for s in [-1,1]:
        part(s*5.73,15.03,5.86,.024,29.94,1.046,'b0dfea')
    part(0,27.61,5.92,11.49,.019,1.06,'b0dfea')
    flush('AtriumGlass')
main_library()
