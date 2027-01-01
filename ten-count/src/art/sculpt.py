from mh import *
def subdiv(v,faces,uvc=None):
    """one Catmull-Clark step in Blender, returns object"""
G=lambda x,s:np.exp(-(x/s)**2)
def ss(a,b,x): t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
def disp(p,n,B):
    """anatomical displacement (dm) at rest-pose points p with normals n; y up, z front"""
    x,y,z=p.T; ax=np.abs(x); front=ss(.1,.6,n[:,2]); d=np.zeros(len(p))
    hip=B['upperleg01.L']['head'][1]; chest=B['spine01']['head'][1]; navel=hip+1.38; 
    sh=B['upperarm01.L']['head']
    trunk=(ax<sh[0]*.93)
    # --- rectus abdominis
    top=navel+1.66; bot=navel-1.5; m=front*ss(bot,bot+.6,y)*(1-ss(top-.12,top+.28,y))*trunk
    w=.62+.10*ss(navel,top,y)
    lin=G(ax,.075)*(1-.45*ss(navel-.1,navel-1.,y)); lat=G(ax-w-.07,.085)
    rows=[navel+.08,navel+.62,navel+1.14]; tend=sum(G(y-r-.05*ax*(1 if r>navel+.5 else 0),.062) for r in rows)*(ax<w+.05)*ss(0,.12,ax)
    belly=np.zeros_like(x); ed=rows+[top+.02]
    for a,b in zip(ed[:-1],ed[1:]): 
        c=(a+b)/2; belly+=np.clip(1-((ax-w*.52)/(w*.52))**2,0,1)*np.clip(1-((y-c)/((b-a)*.5))**2,0,1)
    d+=m*(-.052*lin-.05*lat-.045*tend+.06*belly**.7)
    # --- obliques / iliac line
    il=hip+.95+(ax-.55)*.95; d+=front*trunk*(-.05)*G(y-il,.11)*ss(.6,.8,ax)*(1-ss(1.25,1.5,ax))
    # --- serratus and ribs, side of the chest
    side=ss(.35,.75,np.abs(n[:,0]))*ss(-.35,.05,n[:,2])*trunk
    for k in range(4):
        cy=navel+.72+k*.37; t=(y-cy)+(z-.55)*.42
        d+=side*(.05*G(t,.12)-.03*G(t-.2,.07))*G(z-.62+k*.02,.42)
    # --- pectoral lower edge, sternum, clavicular split
    py=chest-.62; d+=front*trunk*(-.055)*G(ax,.09)*ss(navel+1.6,navel+2.05,y)*(1-ss(chest+.55,chest+.95,y))
    edge=navel+1.74+.26*((ax-.75)/.75)**2; d+=front*trunk*(-.05*G(y-edge,.10)+.055*G(y-edge-.32,.25))*ss(.12,.35,ax)*(1-ss(1.35,1.65,ax))
    # --- back: spine furrow, erectors, shoulder blades
    back=ss(.1,.6,-n[:,2])*trunk
    d+=back*(-.07*G(ax,.11)+.045*G(ax-.36,.22))*ss(hip+.6,hip+1.1,y)*(1-ss(chest+.6,chest+1.,y))
    d+=back*(-.05)*G(ax-1.02-(y-chest+.4)*.25,.1)*G(y-chest+.45,.55)
    # --- arms in bone space
    for s in(1,-1):
        S=np.array([s,1,1.]); A=B['upperarm01.L']['head']*S; E=B['lowerarm01.L']['head']*S; H=B['wrist.L']['head']*S
        def loc(a,b):
            ax_=(b-a); L=np.linalg.norm(ax_); ax_/=L; r=p-a; t=r@ax_/L; q=r-np.outer(r@ax_,ax_)
            f=np.array([0,0,1.])-ax_*ax_[2]; f/=np.linalg.norm(f); o=np.cross(ax_,f)*s; rad=np.hypot(q@f,q@o); ang=np.degrees(np.arctan2(q@o,q@f)); return t,rad,ang
        t,rad,ang=loc(A,E); on=(rad<.95)*(x*s>.8)*ss(-.02,.12,t)*(1-ss(.98,1.08,t)); wr=lambda a:(a+180)%360-180
        up=-90 if True else 90
        # which way is "outside/up" of the arm: use world up in the arm frame
        uvec=np.array([0,1.,0]); a_=(E-A)/np.linalg.norm(E-A); f=np.array([0,0,1.])-a_*a_[2]; f/=np.linalg.norm(f); o=np.cross(a_,f)*s; U=np.degrees(np.arctan2(uvec@o,uvec@f))
        bi=G(wr(ang-(U*-.25)),48); tri=G(wr(ang-180-U*.12),55)
        d+=on*bi*(.13*np.exp(-((t-.60)/.2)**2)); d+=on*tri*(.12*np.exp(-((t-.42)/.2)**2)-.045*np.exp(-((t-.78)/.09)**2))
        d+=on*(-.05)*(G(wr(ang-U*.62),11)+G(wr(ang+U*.72),12))*np.exp(-((t-.58)/.24)**2)
        dl=.40+.12*np.abs(wr(ang-U))/90          # deltoid insertion V
        d+=on*(-.06*G(t-dl,.035)+.06*np.exp(-((t-.16)/.15)**2)*G(wr(ang-U),80))*(np.abs(wr(ang-U))<115)
        t,rad,ang=loc(E,H); on=(rad<.8)*(x*s>1.5)*ss(-.05,.1,t)*(1-ss(.8,1.,t))
        d+=on*(.075*G(wr(ang-U*.6),48)*np.exp(-((t-.2)/.17)**2)+.05*G(wr(ang+U*.5),45)*np.exp(-((t-.22)/.16)**2)-.03*(G(wr(ang),10)+G(wr(ang-U*1.25),10))*np.exp(-((t-.35)/.25)**2))
    return d*.72
BX=[('head/head-square',.3),('head/head-rectangular',.2),('chin/chin-width-incr',.35),('chin/chin-prominent-incr',.2),('neck/neck-scale-horiz-incr',.9),('neck/neck-scale-depth-incr',.6),('neck/neck-scale-vert-decr',.35),
     ('nose/nose-scale-horiz-incr',.4),('nose/nose-hump-incr',.45),('nose/nose-width2-incr',.6),('nose/nose-volume-incr',.2),('torso/torso-vshape-incr',.35),('torso/torso-muscle-pectoral-incr',.35),('torso/torso-muscle-dorsi-incr',.9),('torso/torso-scale-depth-incr',.45),
     ('stomach/stomach-tone-incr',.6),
     *[(f'armslegs/{s}-{p}',w) for s in 'lr' for p,w in(('upperarm-shoulder-muscle-incr',1.),('upperarm-muscle-incr',.9),('upperarm-scale-depth-incr',.35),('upperarm-scale-horiz-incr',.35),('lowerarm-muscle-incr',.9),('lowerarm-scale-depth-incr',.25),('lowerleg-muscle-incr',.6),('upperleg-muscle-incr',.4))]]
def boxer(): return human(1.12,.42,BX)
