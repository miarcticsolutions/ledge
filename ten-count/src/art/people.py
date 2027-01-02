"""The two cornermen and the referee: whole people with faces, fingers, clothes and mouth shapes, from MakeHuman's public-domain (CC0) data.
Run from ten-count/src:   MH=<makehuman clone> WARD=<ara3d-data package> python art/people.py        (numpy, scipy, pillow; webp)
Writes people.bin, people.json and cast/p_*.webp. They share the fighters' bone names, plus three bones for every finger."""
import json,sys,os;sys.path.insert(0,os.path.dirname(__file__));from mhlib import *
from PIL import Image,ImageDraw;from scipy.ndimage import gaussian_filter as gf,distance_transform_edt as edt
from scipy.spatial import cKDTree;from scipy.sparse import coo_matrix;from scipy.sparse.csgraph import connected_components
rig=json.load(open('fighter.json'));FING=[f'finger{a}-{b}{s}' for s in('.L','.R') for a in range(1,6) for b in(1,2,3)];KEEP=rig['names']+FING
W0=weights(KEEP);TEX=WARD+'textures/';tri=lambda a:np.concatenate([a[:,[0,1,2]],a[:,[0,2,3]]])
eyes=lambda n,w:[(f'eyes/{s}-{n}',w) for s in('l-eye','r-eye')];both=lambda d,n,w:[(f'{d}/{s}-{n}',w) for s in('l','r')]
# ---- who they are. Colours are linear-ish multipliers over grey cloth
CAST=dict(
 coach=dict(body=dict(race=dict(caucasian=1),old=.80,muscle=.50,weight=.80,height=-.10,extra=[('head/head-round',.45),('head/head-fat-incr',.35),('nose/nose-volume-incr',.9),('nose/nose-scale-horiz-incr',.4),('nose/nose-hump-incr',.5),('neck/neck-double-incr',.5),*both('ears','ear-scale-incr',.5),*eyes('bag-incr',.5),('mouth/mouth-scale-horiz-incr',.25),('chin/chin-width-incr',.3),('forehead/forehead-scale-vert-incr',.3)]),
  skin='old_caucasian_male',tone=(1.0,.945,.915),hair='hair_short04',hairc=(.56,.55,.53),beard=dict(c=(.40,.375,.35),tash=.95,chin=0.,jaw=.20),eye='blue',brow=.45,
  wear='outfit_male_casualsuit03',tint=[(.10,.16,.36),(.085,.088,.10)],flat=[.0,.22],shoe=(.07,.07,.08),towel=(.93,.92,.88)),
 rival=dict(body=dict(race=dict(african=1),old=.72,muscle=.62,weight=.50,height=-.05,extra=[('head/head-rectangular',.5),('head/head-scale-vert-incr',.3),*both('cheek','cheek-bones-incr',.5),('nose/nose-width2-incr',.4),('chin/chin-prominent-incr',.3),*eyes('bag-incr',.4),('forehead/forehead-scale-vert-incr',.5)]),
  skin='old_african_male',tone=(1.18,1.26,1.22),hair=None,hairc=(.5,.5,.5),beard=dict(c=(.46,.45,.44),tash=.85,chin=.95,jaw=.5),eye='brown',
  wear='outfit_male_casualsuit05',tint=[(.10,.105,.12),(.085,.085,.095),(.52,.05,.06)],flat=[.35,.22,.0],shoe=(.55,.55,.56)),
 ref=dict(body=dict(race=dict(caucasian=.55,asian=.25,african=.20),old=.52,muscle=.62,weight=.56,height=.05,extra=[('head/head-oval',.4),('chin/chin-width-incr',.35),('nose/nose-scale-vert-incr',.3),('head/head-scale-depth-incr',.2),*eyes('scale-incr',.25),('mouth/mouth-angles-up',.3)]),
  skin='middleage_caucasian_male',tone=(.82,.745,.69),hair='hair_culturalibre_hair_02',hairc=(.15,.135,.125),beard=dict(c=(.10,.085,.075),tash=.16,chin=.16,jaw=.16),eye='brown',brow=.62,
  wear='outfit_male_casualsuit01',tint=[(.60,.74,.92),(.06,.06,.068)],flat=[.55,.20],shoe=(.045,.045,.05),bow=(.05,.05,.055)),
)
# ---- expressions, as MakeHuman's own face poses turned into plain vertex offsets
def units():
    J=json.load(open(MH+'poseunits/face-poseunits.json'))['framemapping'];names=[];ch=[]
    for l in open(MH+'poseunits/face-poseunits.bvh'):
        s=l.split()
        if not s:continue
        if s[0] in('ROOT','JOINT'):names.append(s[1]);
        elif s[0]=='CHANNELS':ch.append([c[0] for c in s[2:]])
        elif s[0]=='Frame':break
    M=[];on=False
    for l in open(MH+'poseunits/face-poseunits.bvh'):
        if on:M.append([float(x) for x in l.split()])
        on=on or l.startswith('Frame Time')
    M=np.array([m for m in M if m]);R={};o=0;C=np.array([[1,0,0],[0,0,1],[0,-1,0.]])
    for n,c in zip(names,ch):
        a=M[:,o+len(c)-3:o+len(c)];o+=len(c);R[n]=(c[-3:],np.radians(a))
    def rot(ax,t):
        c,s=np.cos(t),np.sin(t);return np.array({'X':[[1,0,0],[0,c,-s],[0,s,c]],'Y':[[c,0,s],[0,1,0],[-s,0,c]],'Z':[[c,-s,0],[s,c,0],[0,0,1]]}[ax])
    def get(b,u):
        if b not in R:return np.eye(3)
        ax,a=R[b];t=a[J.index(u)];return C@rot(ax[0],t[0])@rot(ax[1],t[1])@rot(ax[2],t[2])@C.T
    return get
U=units();LR=lambda n,w:{'Left'+n:w,'Right'+n:w};MP=lambda n,w:{'MouthLeft'+n:w,'MouthRight'+n:w}
SHAPE=dict(A={'JawDrop':.85,'lowerLipDown':.25},E={'JawDrop':.34,'lowerLipDown':.45,'UpperLipUp':.35,**MP('PullSide',.75)},O={'JawDrop':.50,'LipsKiss':.95},
 up={**LR('OuterBrowUp',.8),**LR('InnerBrowUp',.8)},down={**LR('BrowDown',1.),'NoseWrinkler':.35},blink={**LR('UpperLidClosed',1.),**LR('LowerLidUp',.35)},grit={**MP('PullSide',.6),'UpperLipUp':.5,'lowerLipDown':.5,'NoseWrinkler':.5})
ALL=[];depth=lambda b:0 if not SK['bones'][b]['parent'] else 1+depth(SK['bones'][b]['parent']);ALL=sorted(SK['bones'],key=depth);WA=np.zeros((len(V0),len(ALL)))
for b,l in json.load(open(MH+'rigs/default_weights.mhw'))['weights'].items():
    a=np.array(l);WA[a[:,0].astype(int),ALL.index(b)]+=a[:,1]
WA/=np.maximum(WA.sum(1,keepdims=True),1e-9)
def slerp1(R,w):
    a=np.arccos(np.clip((np.trace(R)-1)/2,-1,1))
    if a<1e-5:return np.eye(3)
    k=np.array([R[2,1]-R[1,2],R[0,2]-R[2,0],R[1,0]-R[0,1]])/(2*np.sin(a));K=np.array([[0,-k[2],k[1]],[k[2],0,-k[0]],[-k[1],k[0],0]]);t=a*w;return np.eye(3)+np.sin(t)*K+(1-np.cos(t))*K@K
def shape(v,mix):
    B=bones(v);G={};P={}
    for b in ALL:
        r=np.eye(3)
        for u,w in mix.items():r=slerp1(U(b,u),w)@r
        h,_,p=B[b];G[b]=(G[p]@r) if p else r;P[b]=(G[p]@(h-B[p][0])+P[p]) if p else h
    return lambda q,w:sum(w[:,[k]]*((q-B[b][0])@G[b].T+P[b]) for k,b in enumerate(ALL) if w[:,k].any())-q
def islands(f,n):
    a=f.reshape(-1);b=f[:,[1,2,0]].reshape(-1);return connected_components(coo_matrix((np.ones(len(a)),(a,b)),(n,n)),False)[1]
def raster(uv,f,val,n):
    """paint per-corner values over the texture"""
    o=np.zeros((n,n,val.shape[-1]),np.float32);hit=np.zeros((n,n),bool);P=np.stack([uv[:,0]*n,(1-uv[:,1])*n],1)
    for t,w in zip(P[f],val):
        lo=np.maximum(np.floor(t.min(0)-1).astype(int),0);hi=np.minimum(np.ceil(t.max(0)+1).astype(int),n);X,Y=np.meshgrid(np.arange(lo[0],hi[0])+.5,np.arange(lo[1],hi[1])+.5)
        d=(t[1,1]-t[2,1])*(t[0,0]-t[2,0])+(t[2,0]-t[1,0])*(t[0,1]-t[2,1])
        if abs(d)<1e-9 or X.size==0:continue
        a=((t[1,1]-t[2,1])*(X-t[2,0])+(t[2,0]-t[1,0])*(Y-t[2,1]))/d;b=((t[2,1]-t[0,1])*(X-t[2,0])+(t[0,0]-t[2,0])*(Y-t[2,1]))/d;c=1-a-b;m=(a>-.02)&(b>-.02)&(c>-.02)
        o[lo[1]:hi[1],lo[0]:hi[0]][m]=(a[...,None]*w[0]+b[...,None]*w[1]+c[...,None]*w[2])[m];hit[lo[1]:hi[1],lo[0]:hi[0]]|=m
    i=edt(~hit,return_distances=False,return_indices=True);return o[i[0],i[1]],hit
ss=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
def img(n,size=None,mode='RGB'):
    i=Image.open(TEX+n).convert(mode);return np.asarray(i.resize((size,size),Image.LANCZOS) if size else i).astype(np.float32)/255
def save(a,name,q=82):Image.fromarray((np.clip(a,0,1)*255+.5).astype(np.uint8)).save(f'cast/{name}.webp',quality=q,method=6)
def bump(h,k):                                        # height to normal map
    gy,gx=np.gradient(h);n=np.stack([-gx*k,gy*k,np.ones_like(h)],-1);return n/np.linalg.norm(n,axis=-1,keepdims=True)*.5+.5
def hair_points(x):                                   # where there really is hair, and not the see-through part of its sheets
    a=img(x['mat']['diffuse'].replace('.png','_dye.png'),1024,'RGBA')[...,3];r=np.random.default_rng(1);f,fu=[tri(q) if q.shape[1]>3 else q for q in(x['f'],x['fu'])];n=60000;k=r.integers(len(f),size=n);w=r.dirichlet((1,1,1),n)
    p=(x['p'][f[k]]*w[...,None]).sum(1);u=(x['uv'][fu[k]]*w[...,None]).sum(1);iy=np.clip(((1-u[:,1])*1024).astype(int),0,1023);ix=np.clip((u[:,0]*1024).astype(int),0,1023);return p[a[iy,ix]>.5]
def face_paint(who,c,v,B):
    N=1536;t=img('skin_'+c['skin']+'.jpg',N);f=tri(F0[FG=='body']);fu=tri(FT0[FG=='body']);hd=W0[:,[KEEP.index(k) for k in('head','jaw')]].sum(1)>.3;m=hd[f].all(1)
    pos,hit=raster(VT,fu[m],v[f[m]],N);ey=(B['eye.L'][0]+B['eye.R'][0])/2;q=v[(np.abs(v[:,0])<.08)&(np.arange(len(v))<13380)];j=B['jaw'][1];chin=j[1]
    te=fit('teeth_teeth_base',v)['p'];my=te[:,1].mean();x=np.abs(pos[...,0]);mo=(ey[1]-my)/(ey[1]-chin);e=(ey[1]-pos[...,1])/(ey[1]-chin);z=pos[...,2]-ey[2];r=np.random.default_rng(5);b=c['beard']
    hair=lambda s:np.clip(.5+1.15*gf(r.normal(size=(N,N)),s)*np.sqrt(np.prod(s))*3.2,0,1)
    st=hair((.55,2.0))*.5+hair((2.0,.6))*.5;L=t@[.3,.6,.1]
    fr=lambda a,b2,w:ss(a-w,a+w,e)*(1-ss(b2-w,b2+w,e));ww=.5*gf(r.normal(size=(N,N)),9)*30*.02
    tash=fr(mo-.158+.26*np.clip(x-.03,0,.4)+.02*ww,mo-.040+.10*np.clip(x-.12,0,.3)+.02*ww,.022)*(1-ss(.25,.37,x+.05*ww))*b['tash'];tash=np.clip(tash*1.55-(1-st)*.75*(b['tash']>.5),0,1);ch=ss(mo+.085,mo+.13,e)*(1-ss(.20,.34,x))*(z>-.9)*b['chin']+fr(mo-.10,mo+.22,.03)*ss(.25,.30,x)*(1-ss(.34,.41,x))*b['chin']*.9
    jaw=ss(.42,.72,e+.30*(x/.7)-.16+ww*.1)*(1-ss(1.22,1.5,e))*ss(-1.55,-1.25,z)*ss(.20,.36,x+np.clip(e-.72,0,1)*1.6)*b['jaw']
    lips=np.exp(-((e-mo-.01)/.045)**4)*(1-ss(.22,.28,x));k=np.clip(np.maximum(np.maximum(tash,ch),jaw)*(1-lips*.95),0,1)*hit;k=np.clip(k*(1.0+.35*st)-.10+.10*st,0,1)*(k>.01)*(.55+.45*st)
    hc=np.array(b['c'])*(.72+.5*st[...,None]);tone=np.array(c['tone']);red=ss(.28,.42,t[...,0]-t[...,1])*(t[...,0]>.55);o=t*tone*(1-.72*red[...,None]);o=o*(1-k[...,None]*.93)+hc*k[...,None]*.93
    if not c['hair'] and who=='rival':                                   # cropped grey hair left round the sides
        s=(L<.20)*hit*(e<.1);s=gf(s.astype(np.float32),2);o=o*(1-.45*s[...,None])+np.array([.30,.30,.30])*(.5+.8*st[...,None])*.45*s[...,None]
    if c['hair']:                                                          # short hairs thin out into the forehead and temples, so the hair does not sit on him like a cap
        d=np.full((N,N),9.);d[hit]=cKDTree(hair_points(fit(c['hair'],v))).query(pos[hit])[0];fine=hair((1.6,.5)) ;s=np.clip((1-ss(.015,.17,d+.05*(fine-.5)))*1.25-.55*(1-fine)*ss(.0,.09,d),0,1)*hit;g=.28 if c['hairc'][0]>.4 else .88;o=o*(1-g*s[...,None])+np.array(c['hairc'])*(.55+.45*fine[...,None])*(1.15 if g<.8 else 1)*g*s[...,None]
    if c.get('brow'):
        y=-e*(ey[1]-chin);arc=.155+.075*np.clip(x-.10,0,.28)/.28-.16*np.clip(x-.38,0,.3);th=.040-.045*np.clip(x-.30,0,.4);s=(1-ss(.5,1.25,np.abs(y-arc)/np.maximum(th,.01)))*ss(.10,.17,x)*(1-ss(.50,.60,x))*(z>-.8)*hit;s=np.clip(s*1.5-.6*(1-st),0,1)*c['brow'];o=o*(1-s[...,None])+np.array(c['hairc'])*(.6+.5*st[...,None])*s[...,None]
    save(o,f'p_{who}_skin',84);h=gf(L,.8)-gf(L,9);h=h*.9+k*(st-.5)*.10;save(bump(h,5.0),f'p_{who}_skin_n',76);return ey,chin
def cloth(who,c,v,B):
    o=fit(c['wear'],v);p,f,fu,uv,mat=o['p'],o['f'],o['fu'],o['uv'],o['mat'];g=islands(f,len(p));N=1024;w=(W0[o['r']]*o['w'][...,None]).sum(1)
    hip=B['root'][0][1];cls=np.zeros(len(p),int)
    for k in np.unique(g):
        m=g==k;lo=p[m][:,1].min();cls[m]=1 if lo<hip-3 else (2 if who=='rival' and p[m][:,0].max()<1.75 and p[m][:,1].min()<3 else 0)
    fc=cls[f[:,0]]
    if who=='ref':                                                       # one piece of mesh, but shirt and trousers are separate pieces of the pattern
        gu=islands(fu,len(uv));cy=p[f].mean(1)[:,1];leg=w[:,[KEEP.index(k) for k in KEEP if 'leg0' in k or 'foot' in k or k=='root']].sum(1)[f].mean(1)
        for k in np.unique(gu[fu[:,0]]):m=gu[fu[:,0]]==k;fc[m]=leg[m].mean()>.35
    d=img(mat['diffuse'].replace('.jpg','_dye.jpg'),N,'L');out=np.ones((N,N),np.float32)*.8;im=Image.new('L',(N,N),0);D=ImageDraw.Draw(im)
    for t,k in zip(fu,fc):D.polygon([(uv[a][0]*N,(1-uv[a][1])*N) for a in t],fill=int(k)+1,outline=int(k)+1)
    cm=np.asarray(im)
    for k in np.unique(fc):
        m=cm==k+1;mu=np.median(d[m]);out[m]=.80*(1+(d[m]/mu-1)*c['flat'][k])
    out=np.where(cm==0,.8,out);i=edt(cm==0,return_distances=False,return_indices=True);out=out[i[0],i[1]]
    weave=np.random.default_rng(2).normal(size=(N,N));out*=1+.05*gf(weave,.6);nm=img(mat['normal'],N);nm=nm[i[0],i[1]] if who!='x' else nm
    out[-24:,:24]=.8;nm[-24:,:24]=(.5,.5,1);save(np.repeat(out[...,None],3,2),f'p_{who}_cloth',78);save(nm,f'p_{who}_cloth_n',80)
    P=[split(p,normals(p,f),f,uv,fu,w)];tv=np.zeros(len(P[0]['p']),int);tv[P[0]['i'].reshape(-1)]=np.repeat(fc,3)
    # a corner shared by shirt and trousers would bleed colour: give the trousers their own copy
    q=P[0];col=np.array(c['tint'],float);mixd=np.array([fc[(q['i']==0).any(1)]]) if 0 else None;ii=q['i'].copy();n0=len(q['p']);key=ii*8+fc[:,None];u_,ix,inv=np.unique(key.reshape(-1),return_index=True,return_inverse=True);a=ii.reshape(-1)[ix];P[0]=dict(p=q['p'][a],n=q['n'][a],uv=q['uv'][a],W=q['W'][a],i=inv.reshape(-1,3),c=col[u_%8])
    def plain(x,ids,color):
        gg=islands(x['f'],len(x['p']));m=np.isin(gg,ids) if ids is not None else np.ones(len(gg),bool);F=x['f'][m[x['f'][:,0]]];un,iv=np.unique(F,return_inverse=True);pp=x['p'][un];F=iv.reshape(-1,3);return dict(p=pp,n=normals(pp,F),uv=np.tile([.01,.01],(len(pp),1)),W=(W0[x['r'][un]]*x['w'][un][...,None]).sum(1),i=F,c=np.tile(np.array(color,float),(len(pp),1)))
    sh=fit('shoes_shoes02' if who!='ref' else 'shoes_shoes04',v);P.append(plain(sh,None,c['shoe']));hide=[o['hide'],sh['hide']]
    if c.get('bow'):
        s=fit('outfit_toigo_suit_with_dinner_jacket',v);P+=[plain(s,[11,12],c['tint'][0]),plain(s,[8,9,10],c['bow'])];P[-2]['p']-=P[-2]['n']*.02;hide.append(s['hide'])
    if c.get('towel'):P.append(towel(p,w,c['towel']))
    n=0;I=[]
    for q in P:I.append(q['i']+n);n+=len(q['p'])
    return dict(i=np.concatenate(I),**{k:np.concatenate([q[k] for q in P]) for k in('p','n','uv','W','c')}),np.concatenate(hide)
def towel(p,w,color):
    """draped over his left shoulder, front and back"""
    rows=[];ws=[];nu,nl=15,60;r=np.random.default_rng(3);xs=np.linspace(.72,1.62,nu);J=None
    from scipy.interpolate import griddata
    for a,x in enumerate(xs):
        m=(np.abs(p[:,0]-x)<.16);q=p[m];ang=np.arctan2(q[:,1]-5.1,q[:,2]-.25);rad=np.hypot(q[:,1]-5.1,q[:,2]-.25);line=[]
        # outline of the body at this x: front going up, over the shoulder, and down the back
        pts=[(y,'f') for y in np.linspace(2.6,5.4,26)]
        for y,_ in pts:
            k=q[np.abs(q[:,1]-y)<.28];line.append((x,y,(k[:,2].max() if len(k) else line[-1][2] if line else 1.)+.085))
        top=q[np.abs(q[:,2])<1.5]
        for t in np.linspace(.10,.90,12):
            th=np.pi*t;y0,z0=5.4,.25;k=q[(q[:,1]>5.0)];an=np.arctan2(k[:,1]-y0,k[:,2]-z0);s=np.abs(an-th)<.35;R=np.hypot(k[:,1]-y0,k[:,2]-z0)[s].max() if s.any() else .6;line.append((x,y0+np.sin(th)*(R+.085),z0+np.cos(th)*(R+.085)))
        for y in np.linspace(5.3,3.3,20):
            k=q[np.abs(q[:,1]-y)<.28];line.append((x,y,(k[:,2].min() if len(k) else line[-1][2])-.085))
        L=np.array(line);s=np.r_[0,np.cumsum(np.linalg.norm(np.diff(L,axis=0),axis=1))];T=np.linspace(0,s[-1],nl);rows.append(np.stack([np.interp(T,s,L[:,k]) for k in range(3)],1))
    G=np.array(rows);G=np.stack([gf(G[...,k],(1.2,1.6),mode='nearest') for k in range(3)],-1)
    u=np.linspace(0,1,nu)[:,None];t=np.linspace(0,1,nl)[None];fold=.05*np.sin(u*17+2.2*t)*np.clip(np.abs(t-.5)*3-.2,0,1)+.02*np.sin(u*31)
    f=np.array([[a*nl+b,(a+1)*nl+b,a*nl+b+1] for a in range(nu-1) for b in range(nl-1)]+[[a*nl+b+1,(a+1)*nl+b,(a+1)*nl+b+1] for a in range(nu-1) for b in range(nl-1)]);P0=G.reshape(-1,3);n=normals(P0,f)
    if (n[nl*7+8]@[0,0,1])<0:f=f[:,::-1];n=-n
    P0=P0+n*(fold+.03).reshape(-1,1);n=normals(P0,f);back=P0-n*.05;k=len(P0);F=np.concatenate([f,f[:,::-1]+k]);pp=np.concatenate([P0,back]);from scipy.spatial import cKDTree
    d,ix=cKDTree(p).query(pp,8);wt=1/(d+.05)**2;W=(w[ix]*wt[...,None]).sum(1);W/=W.sum(1,keepdims=True);W[:,[j for j,nm in enumerate(KEEP) if 'arm' in nm]]*=.25;W/=W.sum(1,keepdims=True)
    st=((np.tile(np.linspace(0,1,nl),nu*2)*100)%100);c=np.tile(np.array(color,float),(len(pp),1));e=np.minimum(st,100-st);c[(e>5)&(e<9)]=(.10,.20,.50)
    return dict(p=pp,n=np.concatenate([n,-n]),uv=np.tile([.01,.01],(len(pp),1)),W=W,i=F,c=c)
blob=b'';out=dict(names=KEEP,parents=[],people={})
par={n:i for i,n in enumerate(KEEP)}
for n in KEEP:
    if n in rig['names']:out['parents'].append(rig['parents'][rig['names'].index(n)]);continue
    a,b=n.split('-');s=b[-2:];k=int(b[0]);out['parents'].append(par['wrist'+s] if k==1 else par[f'{a}-{k-1}{s}'])
def add(a):
    global blob;blob+=b'\0'*(-len(blob)%4);o=[len(blob),int(a.size)];blob+=np.ascontiguousarray(a).tobytes();return o
def put(q,lift,W,morph=None,col=None,uv=True):
    P_=(q['p']*.1)+[0,lift-1,0];assert np.abs(P_).max()<1.2;g={'p':add((P_/1.2*32767).round().astype('<i2')),'n':add(np.clip(q['n']*32767,-32767,32767).astype('<i2')),'i':add(q['i'].astype('<u2')),'uv':add((np.clip(q['uv'],0,1)*65535).round().astype('<u2'))};assert len(q['p'])<65536
    k=np.argsort(-W,1)[:,:4];w=np.take_along_axis(W,k,1);w/=w.sum(1,keepdims=True);g['j']=add(k.astype('u1'));w=np.round(w*255);w[:,0]+=255-w.sum(1);g['w']=add(w.astype('u1'))
    if col is not None:g['c']=add(np.clip(col*255,0,255).astype('u1'))
    if morph:
        g['m']={}
        for n,d in morph.items():
            d=d*.1;ix=np.where(np.abs(d).max(1)>5e-5)[0];g['m'][n]=[add(ix.astype('<u2')),add(np.clip(d[ix]*400000,-32767,32767).astype('<i2'))]
    print('   ',len(q['p']),'points',len(q['i']),'triangles');return g
for who,c in CAST.items():
    v=human(**c['body']);B=bones(v);print(who);face_paint(who,c,v,B);cl,hide=cloth(who,c,v,B);h=np.zeros(len(V0),bool);h[hide]=1;f=F0[FG=='body'];nm=lambda *q:W0[:,[i for i,b in enumerate(KEEP) if any(a in b for a in q)]].sum(1);sl=(np.abs(v[:,0])>1.0)&(nm('head','jaw','neck','eye','orbic')<.3)&(nm('wrist','finger','lowerarm02')<.3)&(nm('leg','foot','toe')<.3);h|=sl;k=~h[f].all(1);f,fu=tri(f[k]),tri(FT0[FG=='body'][k])
    lift=-cl['p'][:,1].min()*.1;r={};S={n:shape(v,m) for n,m in SHAPE.items()}
    s=split(v,normals(v,tri(F0[FG=='body'])),f,VT,fu,np.concatenate([W0,WA],1));nk=len(KEEP);r['skin']=put(s,lift,s['W'][:,:nk],{n:d(s['p'],s['W'][:,nk:]) for n,d in S.items()})
    e=fit('eyes_high-poly',v);we=(W0[e['r']]*e['w'][...,None]).sum(1);s=split(e['p'],normals(e['p'],e['f']),e['f'],e['uv'],e['fu'],we);r['eye']=put(s,lift,s['W'])
    t=fit('teeth_teeth_base',v);wt=np.concatenate([(W0[t['r']]*t['w'][...,None]).sum(1),(WA[t['r']]*t['w'][...,None]).sum(1)],1);s=split(t['p'],normals(t['p'],t['f']),t['f'],t['uv'],t['fu'],wt);r['teeth']=put(s,lift,s['W'][:,:nk],{n:S[n](s['p'],s['W'][:,nk:]) for n in('A','E','O')})
    r['cloth']=put(cl,lift,cl['W'],col=cl['c'])
    if c['hair']:
        x=fit(c['hair'],v);wh=(W0[x['r']]*x['w'][...,None]).sum(1);s=split(x['p'],normals(x['p'],x['f']),x['f'],x['uv'],x['fu'],wh);r['hair']=put(s,lift,s['W'])
        im=img(x['mat']['diffuse'].replace('.png','_dye.png'),1024,'RGBA');g=im[...,:3]@[.3,.6,.1];mu=np.median(g[im[...,3]>.6]);im[...,:3]=np.array(c['hairc'])*(.35+.65*np.clip(g/mu,0,2.2))[...,None];a=im[...,3];i=edt(a<.3,return_distances=False,return_indices=True);im[...,:3]=im[i[0],i[1]][...,:3];save(im,f'p_{who}_hair',80)
    save(img(f'eyes_{c["eye"]}.png',512,'RGBA'),f'p_{who}_eye',86)
    H={}
    for n in KEEP:H[n]=B[n][0]*.1+[0,lift-.833,0]
    tip={n:(B[n][1]*.1+[0,lift-.833,0]).round(5).tolist() for n in FING if '-3' in n};out['people'][who]=dict(geo=r,heads=[H[n].round(5).tolist() for n in KEEP],tips=tip,tall=round(float((v[F0[FG=='body']].reshape(-1,3)[:,1].max())*.1+lift),3))
i=Image.open(TEX+'teeth_teeth_base.png').convert('RGB').resize((512,512),Image.LANCZOS);i.save('cast/p_teeth.webp',quality=80,method=6)
open('people.bin','wb').write(blob);json.dump(out,open('people.json','w'),separators=(',',':'));print(round(len(blob)/1e6,2),'MB',{k:p['tall'] for k,p in out['people'].items()})
