"""Smart Grid Center. The origin is on the office wing's north-east corner."""
def smart_grid():
    x,y=xy(855,768)
    wall='943f32'
    trim='c1bcaf'
    frame='39464b'
    glass='3c6275'
    def part(a,b,h,w,d,t,c):
        box(x+a,y+b,h,w,d,t,c)
    def window(a,b,h,s):
        part(a,b,h,1.22,.14,2.42,frame)
        for delta in [-.285,.285]:
            part(a+delta,b+.08*s,h+.09,.51,.05,2.24,glass)
        part(a,b+.13*s,h+1.59,1.2,.06,.07,frame)
    def parapet(a,w,d,h):
        for s in [-1,1]:
            for z,r,v,c in [(h,.2,.38,wall),(h+.38,.29,.08,trim)]:
                part(a,-14+s*(d-r)/2,z,w,r,v,c)
                part(a+s*(w-r)/2,-14,z,r,d-2*r,v,c)
    clear(x-49,y-14,119,53)
    part(-27,-14,.73,54,28,21.3,wall)
    part(-27,-14,22.03,54.35,28.35,.23,frame)
    part(-27,-14,22.26,53.6,27.6,.1,'858581')
    parapet(-27,54,28,22.26)
    for s in [-1,1]:
        b=-14+s*14
        for j in range(7):
            a=-3.7-7.7*j
            part(a,b,.78,4.46,.1,19.95,trim)
            for floor in range(5):
                h=1.1+floor*4.1
                for side in [-1,1]:
                    window(a+side*1.06,b+.1*s,h+.34,s)
                if not floor:continue
                part(a,b+.7*s,h,4.8,1.49,.15,'b3aaa0')
                for offset in [-1.34,1.34]:
                    part(a+offset,b+.68*s,h+.15,1.02,.56,.85,'d2cfc1')
                    for k in range(6):
                        part(a+offset,b+.98*s,h+.27+k*.093,.77,.035,.04,'6c736e')
                for k in range(6):
                    part(a,b+1.4*s,h+.21+k*.18,4.61,.05,.045,frame)
                for k in [-2.26,0,2.26]:
                    part(a+k,b+1.4*s,h+.14,.052,.05,.99,frame)
        for a in [-.8,-15.2,-38.3,-53.3]:
            part(a,b+.09*s,.73,.13,.22,21.54,'b3ac9d')
    # Projecting east stair frame and paired windows on the brick end wall.
    part(.14,-17,.73,1,6.7,21.85,'78818a')
    for b in [-14,-20]:
        part(1.2,b,.73,3.2,.53,22.25,trim)
    part(1.2,-17,22.55,3.2,6.5,.48,trim)
    for i in range(5):
        h=1.2+i*4.1
        part(.72,-17,h,.2,5.52,3.45,glass)
        for side in [-1,1]:
            part(1.42,-17+side*2.68,h,1.36,.11,3.45,glass)
            part(2.11,-17+side*2.68,h,.14,.18,3.45,frame)
        for j in [-1,0,1]:part(.84,-17+1.37*j,h,.092,.076,3.45,frame)
        part(1.43,-17,h+3.44,1.9,6,.28,trim)
        for b in [-6.4,-8.2]:
            part(.06,b,h,.15,1.77,3.75,trim)
            part(.15,b,h+.58,.1,1.2,2.44,frame)
            part(.23,b,h+.69,.06,1,2.2,glass)
            for k in range(6):part(.31,b,h+.15+k*.1,.1,1.43,.05,'a09889')
    for b in [-18.4,-17,-15.6]:
        part(.94,b,1.23,.26,.14,3.41,frame)
        part(1.12,b,1.82,.14,.06,1.05,gold)
    part(2.4,-17,4.54,4.8,7.7,.22,frame)
    part(1.905,-17,.73,2.13,5.48,.51,trim)
    for k in range(3):part(3.21+k*.48,-17,.73,.48,5.48,.17*(3-k),trim)
    for a in [-11,-39]:
        part(a,-12,22.36,7,5,1.1,'9c9c93')
        for j in range(5):part(a-2.5+1.25*j,-12,23.46,.9,4,.09,'69787a')
        for s in [-1,1]:
            for i in range(6):part(a,-12+s*2.52,22.54+.13*i,6.65,.09,.066,frame)
    for b in [-5,-11,-17,-23]:
        for i in range(2):
            h=13+i*4.1
            part(-54,b,h,.18,3.68,2.57,frame)
            for s in [-1,1]:part(-54.1,b+s*.88,h+.12,.08,1.66,2.33,glass)
            part(-54.08,b,h-.11,.43,3.91,.13,trim)
    flush('SmartGridOffice')
    part(-78,-14,.73,48,27,10.8,wall)
    part(-78,-14,11.53,48.5,27.5,.22,frame)
    parapet(-78,48,27,11.75)
    for i in range(6):
        a=-58-8*i
        part(a,-14,11.75,3,21,.25,'829aa0')
        for b in [-.5,-27.5]:
            part(a,b,1.15,6,.21,9.05,trim)
            for h in [2.1,6.65]:
                part(a,b,h,5.6,.32,3,glass)
                for j in range(-2,3):part(a+j,b,h,.09,.39,3,frame)
                part(a,b,h+1.9,5.6,.39,.095,frame)
    for i in range(4):
        b=-4.5-i*6.35
        part(-102,b,1,.22,5.6,8.52,frame)
        for z in [.85,5.18,9.52]:part(-102.1,b,z,.42,5.86,.16,trim)
        for k in range(13):part(-102.14,b,1.15+k*.62,.1,5.3,.55,'929997')
    flush('SmartGridLab')
    part(-49,-14,.46,117,48,.27,'cabda9')
    for s in [-1,1]:
        part(-49,-14+s*23.86,.72,117,.28,.105,'a69c8d')
        for b in [-6,-22]:part(-49+s*58.36,b,.72,.28,11,.105,'a69c8d')
    for a in [-93,-62,-31,-6]:
        part(a,5,.73,12,1.63,.29,'95816e')
        part(a,5,1.02,11.8,1.45,.78,'667835')
    for b in [-5,-24]:
        part(6,b,.73,1.4,7,.33,'95816e')
        part(6,b,1.06,1.28,6.85,.72,'667835')
    for a in [-8,-49,-90]:
        drum(x+a,y+7,.73,.21,.17,.25,frame)
        drum(x+a,y+7,.73,.11,.07,5.2,frame)
        part(a,7.55,5.88,.14,1.2,.12,frame)
        part(a,8.17,5.76,.47,.74,.13,'ffefcf')
    for i in range(9):
        part(19.5,-6+i*1.15,.82,10,.55,.025,'eee7d4')
        part(-4+i*1.15,30,.82,.55,10,.025,'eee7d4')
    flush('SmartGridPlaza')
smart_grid()
