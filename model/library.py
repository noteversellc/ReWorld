"""Stepped library silhouette, south loggia and north entrance."""
def pao_library():
    masonry='994c40'
    coping='81544a'
    sash='332e2c'
    pane='506779'
    ledge='aca598'
    def wall(a,b,z,h,bays,window=2.14):
        dx,dy=b[0]-a[0],b[1]-a[1]
        length=hypot(dx,dy)
        t=atan2(dy,dx)
        def strip(u,d,k,w,r,v,c):
            box(a[0]+u*cos(t)+d*sin(t),a[1]+u*sin(t)-d*cos(t),z+k,w,r,v,c,t)
        strip(length/2,-.23,0,length+.1,.46,h,masonry)
        strip(length/2,.04,h-.095,length+.08,.22,.095,coping)
        if not bays:return
        period=length/bays
        for j in range(bays):
            u=(j+.5)*period
            w=period-(.36 if period>2 else .16)
            bottom=(h-window)*.49
            strip(u,.025,bottom,w,.085,window,sash)
            strip(u,.078,bottom+.07,w-.13,.035,window-.14,pane)
            strip(u,.12,bottom-.075,w+.14,.32,.095,ledge)
            for edge in [-1,1]:
                strip(u+edge*(w/2+.028),.045,bottom,.068,.14,window,masonry)
            strip(u,.12,bottom+window-.64,w-.11,.072,.062,sash)
            for s in [-1,1]:
                strip(u+s*w*.201,.121,bottom,w*.018,.082,window,sash)
            if j%4==1:
                strip(u,.114,bottom+.12,w*.31,.037,window-.89,'8e9390')
    def tier(left,right,front,back,z,h,bays,cut):
        outline=[(left,front+cut),(left+cut*1.55,front),(right-cut,front),(right,front+cut*.6),(right,back),(left,back)]
        for i,count in enumerate([2,bays,1,5,bays,5]):
            if z==.7 and i==1:
                wall(outline[i],(-21.5,front),z,h,4)
                wall((-3.5,front),outline[i+1],z,h,8)
            elif z==.7 and i==4:
                wall(outline[i],(2.2,back),z,h,7)
                wall((-2.2,back),outline[i+1],z,h,9)
            else:
                wall(outline[i],outline[(i+1)%6],z,h,count,1.65 if h<3.8 else 2.14)
        for k,c in [(z-.10,'735044'),(z+h-.14,'85837b')]:
            if z==.7 and k<z:continue
            solid([(u,v,k) for u,v in outline],[(u,v,k+.10) for u,v in outline],c)
    box(0,78,.46,107,45,.24,'c7bba7')
    for i in range(4):
        tier(-46+i*2,35-i,64.4-i*.65,94,.7+i*4.36,4.36,16,5)
    tier(-33,30,64.7,94,18.14,4.1,13,4)
    tier(-25,27,70,93,22.24,4.25,11,3)
    tier(-21,25,70.8,92,26.49,3.17,11,3)
    for i in range(3):
        a=-46+i*6
        h=17.8+i*4
        box(a,78,.7,1.18,26,h-3.5,masonry)
        box(a+3,77,h-1.2,7.18,24,1.2,masonry)
        box(a+3,77,h,7.24,24,.11,ledge)
        for b in [66,84]:box(a,b,h-3.8,.44,.44,2.85,ledge)
        for j in range(18):box(a,68+j*.76,h-3.45,.05,.045,1,ledge)
        box(a,74.5,h-2.5,.085,14,.085,ledge)
    for i in range(7):drum(-13+i*6.2,66.4,22.2,.32,.32,4.34,'ae6559')
    box(5.5,66,23.95,39,1.18,1.29,masonry)
    box(5.5,67.7,26.14,40,5.8,.41,coping)
    for side in [-1,1]:
        x=-22 if side<0 else 31
        yy=66 if side<0 else 74
        w=13 if side<0 else 12
        box(x,yy+5,18,w,10,11.76 if side<0 else 9,masonry)
        if side<0:
            wall((-28.5,65.9),(-15.5,65.9),22.23,3.39,5,2.56)
            box(-22,65.54,25.58,13.38,.92,.41,'e5dac6')
            box(-22,71,29.76,13.32,10.32,.16,ledge)
        else:
            box(34,80,.7,12,26,24.7,masonry)
            for j in range(5):
                for i in range(3):box(35+i*1.78,66.95,3+j*4.23,.93,.13,1.64,pane)
                for i in range(6):box(40.05,70+i*3.7,3+j*4.23,.12,1,1.64,pane)
    box(44,84,.7,15,18,14.7,masonry)
    for i in range(3):wall((37,74.95),(51.5,74.95),1+4.67*i,4.67,4)
    for i in range(3):
        wall((51.52,75),(51.52,93),1+4.67*i,4.67,5)
        wall((51.5,93.02),(40,93.02),1+4.67*i,4.67,3)
    for i in range(5):
        wall((40,93.04),(35,93.04),1+4.67*i,4.67,2)
        for j in range(6):
            box(40.08,70+j*3.7,2.89+i*4.23,.34,1.22,.12,ledge)
    for a,b,k,w,d in [(44,84,15.4,15,18),(34,80,25.4,12,26),(31,79,27.0,12,10)]:
        box(a,b,k,w+.36,d+.36,.17,ledge)
        box(a,b,k+.17,w-.26,d-.26,.075,'807e77')
    # Rooftop lantern and mechanical screens.
    box(15,81,29.5,13,10,2.58,masonry)
    for i in range(5):
        box(-28.53,67+i*1.72,27,.13,.64,1.2,pane)
        box(-26.9+i*2.25,65.91,27.22,.68,.23,1.04,pane)
    box(40.95,72.92,14.45,1.94,4.42,.47,'807e77')
    for b in [71.1,74.65]:
        box(40.5,b,.68,1.04,.32,13.78,masonry)
    for i in range(23):
        box(41,71+i*.29,14.87+i*.18,1.34,.32,.19,'80827b')
        box(41.59,71+i*.29,15.01+i*.18,.052,.05,.88,'746d67')
    box(40.96,78,18.97,1.83,1.55,.19,'878179')
    box(40,78,19.15,.19,1.31,2.26,pane)
    def handrail(i):
        return [(41.59+u,71+i*.29,15.84+i*.18+v)
                for u,v in [(-.04,0),(-.04,.075),(.04,.075),(.04,0)]]
    solid(handrail(0),handrail(22),'746d67')
    for i in range(7):box(11+i*1.34,75.94,30,.82,.12,1.12,sash)
    for i in range(4):
        a=i*pi/2
        def corner(t,z,r):return (15+cos(t+pi/4)*r*1.31,81+sin(t+pi/4)*r,z)
        mesh([corner(a,32,7.4),corner(a+pi/2,32,7.4),corner(a+pi/2,33.85,2.3),corner(a,33.85,2.3)],[(0,1,2,3)],'994747')
    box(15,81,33.82,4.3,3.3,.1,'994747')
    for i in range(4):
        box(-13+i*4.2,84,29.6,3.6,5,1.3,'a8a69d')
        for j in range(6):box(-13+i*4.2,82+j*.78,30.89,3.3,.51,.07,'575f60')
    for s in [-1,1]:
        drum(s*4.68,97.38,2.66,.54,.54,13.57,masonry,32)
        drum(s*4.68,97.38,2.66,.61,.61,.18,coping,32)
    for i in range(-4,5):box(i*1.56,96.54,15.93,.16,3.25,.3,ledge)
    for i in range(3):box(0,95.32+i*1.28,15.94,14.86,.17,.28,ledge)
    for i in range(11):box(0,103-i*.53,.47,28,.53,.16+.175*(i+1),'c5bbab')
    box(0,96,.48,28,4,2.06,masonry)
    box(0,96,2.54,28,4,.13,ledge)
    box(0,94.4,5.1,23,.72,10.55,pane)
    for s in [-1,1]:box(6.65*s,94.4,2.65,9.7,.72,2.45,pane)
    for i in range(-6,7):
        box(i*1.84,94.84,2.64 if i else 5.1,.12,.23,13 if i else 10.54,ledge)
    for i in range(1,5):box(0,94.84,2.66+i*2.85,22,.23,.11,ledge)
    for s in [-1,1]:
        box(s*9.84,95.48,2.66,5.15,2.97,13.55,'6f4136')
        for i in range(9):
            a=s*(7.52+i*.58)
            box(a,96,2.66,.43,3.9,13.6,masonry)
            box(a,96,2.67,.48,4.02,.21,coping)
        box(7.16*s,96.7,6.29,.46,5.38,.31,sash)
        box(6.78*s,95.63,5.94,.64,2.32,.46,coping)
        for i in range(1,4):
            x=s*(.81+i*1.63)
            box(x,95.03,2.68,1.52,.15,3.33,pane)
            for dx in [-.75,.75]:box(x+dx,95.17,2.7,.065,.08,3.4,ledge)
            box(x+.51,95.22,3.61,.04,.12,1.12,gold)
    box(0,96,16.2,26.74,4.34,3.16,masonry)
    box(0,96,19.36,27.2,4.66,.27,ledge)
    box(0,96.7,6.4,14,5.33,.19,sash)
    for j in range(-6,7):box(j*1.1,96.78,6.58,.085,5.3,.08,ledge)
    for i in range(7):box(-13,49+i*.5,.07,16,.62,.095*(i+1),'a9a59b')
    # Low brick parapets flanking the original lakeside landing.
    for x,w in [(-34,20),(14,49)]:
        box(x,54.75,.45,w,.73,.78,masonry)
        box(x,54.75,1.23,w+.13,.86,.085,ledge)
    box(-13,53.9,.46,16,3.3,.272,'b3ab9e')
    for x in [-20,-6,26]:
        drum(x,52.9,.45,.24,.2,.39,'79756e')
        box(x,52.9,6.01,1.03,.15,.13,'656059')
        drum(x,52.9,.62,.105,.074,5.6,'656059')
        for i in [-1,0,1]:
            drum(x+i*.37,52.9,6,.17,.25,.83,'efe7d8')
            drum(x+i*.37,52.9,6.83,.256,.205,.065,ledge)
    for a,w in [(-16.4,10.2),(-6.1,5.2)]:
        box(a,64.32,.71,w,.36,.13,ledge)
        box(a,64.34,4.78,w,.32,.22,coping)
    flush('PaoLibrary')
    # Continuous passage from the raised north landing to the lakeside reading room.
    box(0,92,2.51,4.36,4.08,.16,'b8aba0')
    for i in range(12):
        box(0,89.75-i*.5,.71,4.4,.51,(12-i)*.163,'c8c0ad')
    box(-5,82,.7,14.5,4,.045,'c6b9a8')
    box(-10,78.2,.7,4.4,3.6,.04,'c6b9a8')
    for a,b,w,d in [(2.24,87,.1,14),(-2.24,89,.1,10),(-7.2,84,10,.1),(-2.8,80,10,.1),(-12.24,80,.1,8),(-7.76,78,.1,4)]:
        box(a,b,.72,w,d,4.25,'d6d2bf')
        box(a,b,.73,w+.035,d+.035,.29,'756048')
    for a,b in [(0,92),(0,88),(0,84),(-5,82),(-10,82),(-10,78)]:
        box(a,b,4.83,1.38,.72,.09,'fff3d8')
    flush('LibraryPassage')
pao_library()
