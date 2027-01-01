import numpy as np, json, os, re
D='/home/claude/src/mh/makehuman/data/'; TX='/home/claude/src/pm/package/assets/textures/'
def load_obj(p):
    v=[];vt=[];f=[];ft=[];fg=[];g=''
    for l in open(p):
        s=l.split()
        if not s: continue
        if s[0]=='v': v.append([float(x) for x in s[1:4]])
        elif s[0]=='vt': vt.append([float(x) for x in s[1:3]])
        elif s[0]=='g': g=s[1]
        elif s[0]=='f':
            q=[c.split('/') for c in s[1:]]
            f.append([int(c[0])-1 for c in q]); ft.append([int(c[1])-1 if len(c)>1 and c[1] else 0 for c in q]); fg.append(g)
    return np.array(v),np.array(vt),f,ft,fg
def target(v,name,w):
    if not w: return
    p=D+'targets/'+name+'.target'
    a=np.array([[float(x) for x in l.split()] for l in open(p) if l.strip() and l[0]!='#'])
    if a.ndim<2: print('empty',name); return
    v[a[:,0].astype(int)]+=a[:,1:4]*w
def human(muscle=1.,weight=0.5,extra=(),race='caucasian',height=0.):
    """muscle 0.5..1, weight 0..0.5"""
    v,vt,f,ft,fg=load_obj(D+'3dobjs/base.obj'); v=v.copy()
    target(v,f'macrodetails/{race}-male-young',1)
    m1=(muscle-.5)*2; w1=1-weight*2
    for mn,mw in(('averagemuscle',1-m1),('maxmuscle',m1)):
        for wn,ww in(('minweight',w1),('averageweight',1-w1)):
            target(v,f'macrodetails/universal-male-young-{mn}-{wn}',mw*ww)
            target(v,f'macrodetails/proportions/male-young-{mn}-{wn}-idealproportions',mw*ww*.8)
            if height: target(v,f'macrodetails/height/male-young-{mn}-{wn}-maxheight',mw*ww*height)
    for n,w in extra: target(v,n,w)
    return v,vt,f,ft,fg
def skeleton(v):
    d=json.load(open(D+'rigs/default.mhskel')); J={k:v[i].mean(0) for k,i in d['joints'].items()}
    B={k:dict(head=J[b['head']],tail=J[b['tail']],parent=b['parent']) for k,b in d['bones'].items()}
    W=json.load(open(D+'rigs/default_weights.mhw'))['weights']
    return B,W
KEEP=None
def simplify(B,W):
    """Collapse the 163 bones to the ones the fighter animates."""
    keep=['root','spine05','spine04','spine03','spine02','spine01','neck01','neck02','neck03','head','jaw','eye.L','eye.R']
    for s in '.L','.R': keep+=[b+s for b in('clavicle','shoulder01','upperarm01','upperarm02','lowerarm01','lowerarm02','wrist','upperleg01','upperleg02','lowerleg01','lowerleg02','foot','toe1-1','orbicularis03','orbicularis04')]
    def up(b):
        if b.startswith('toe'): return 'toe1-1'+b[-2:]
        while b not in keep: b=B[b]['parent'] or 'root'
        return b
    W2={}
    for b,l in W.items():
        t=W2.setdefault(up(b),{})
        for i,w in l: t[i]=t.get(i,0)+w
    B2={}
    for k in keep:
        p=B[k]['parent']; B2[k]=dict(B[k],parent=up(p) if p else None)
    return B2,W2
YZ=lambda a:np.stack([a[...,0],-a[...,2],a[...,1]],-1)*.1   # MakeHuman dm,y-up -> Blender m,z-up
BOX=[('head/head-square',.35),('chin/chin-width-incr',.45),('chin/chin-prominent-incr',.25),('neck/neck-scale-horiz-incr',.55),('neck/neck-scale-depth-incr',.4),
     ('nose/nose-scale-horiz-incr',.35),('nose/nose-hump-incr',.35),('nose/nose-width2-incr',.4),('torso/torso-vshape-incr',.45),('torso/torso-muscle-pectoral-incr',.25),('torso/torso-muscle-dorsi-incr',.5),
     ('stomach/stomach-tone-incr',1.),('head/head-fat-decr',.25),
     *[(f'armslegs/{s}-{p}',w) for s in 'lr' for p,w in(('upperarm-shoulder-muscle-incr',.5),('upperarm-muscle-incr',.35),('lowerarm-muscle-incr',.5),('lowerleg-muscle-incr',.3),('upperarm-fat-decr',.4),('upperleg-fat-decr',.4))]]
