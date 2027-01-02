"""Reads MakeHuman's public-domain (CC0) data: the base body, its shape sliders, its skeleton, and clothes, hair and shoes fitted to it.
MH: a clone of github.com/makehumancommunity/makehuman      WARD: the npm package ara3d-data (the same CC0 wardrobe, packed)"""
import json,gzip,struct,os,numpy as np
MH=os.environ['MH']+'/makehuman/data/';WARD=os.environ['WARD']+'/assets/'
def load_obj(p):
    v=[];vt=[];f=[];ft=[];fg=[];g=''
    for l in open(p):
        s=l.split()
        if not s:continue
        if s[0]=='v':v.append([float(x) for x in s[1:4]])
        elif s[0]=='vt':vt.append([float(x) for x in s[1:3]])
        elif s[0]=='g':g=s[1]
        elif s[0]=='f':q=[c.split('/') for c in s[1:]];f.append([int(c[0])-1 for c in q]);ft.append([int(c[1])-1 for c in q]);fg.append(g)
    return np.array(v),np.array(vt),np.array(f),np.array(ft),np.array(fg)
V0,VT,F0,FT0,FG=load_obj(MH+'3dobjs/base.obj')
_t={}
def target(v,name,w):
    if not w:return
    if name not in _t:
        a=np.array([[float(x) for x in l.split()] for l in open(MH+'targets/'+name+'.target') if l.strip() and l[0]!='#']);_t[name]=a
    a=_t[name]
    if a.ndim==2:v[a[:,0].astype(int)]+=a[:,1:4]*w
def human(race,age='old',old=1.,muscle=.5,weight=.5,height=0.,extra=()):
    """old: how far from young (0) to old (1). muscle and weight 0-1, .5 is average. height -1 to 1"""
    v=V0.copy();A=[('young',1-old),('old',old)]
    mu=dict(minmuscle=max(0,1-2*muscle),averagemuscle=1-abs(2*muscle-1),maxmuscle=max(0,2*muscle-1));wt=dict(minweight=max(0,1-2*weight),averageweight=1-abs(2*weight-1),maxweight=max(0,2*weight-1))
    for a,aw in A:
        for r,w in race.items():target(v,f'macrodetails/{r}-male-{a}',w*aw)
        for m,mw in mu.items():
            for g,gw in wt.items():
                k=aw*mw*gw
                if k:
                    target(v,f'macrodetails/universal-male-{a}-{m}-{g}',k)
                    if height:target(v,f'macrodetails/height/male-{a}-{m}-{g}-{"max" if height>0 else "min"}height',k*abs(height))
    for n,w in extra:target(v,n,w)
    return v
SK=json.load(open(MH+'rigs/default.mhskel'));_W=json.load(open(MH+'rigs/default_weights.mhw'))['weights']
def bones(v):
    J={k:v[i].mean(0) for k,i in SK['joints'].items()};return {k:(J[b['head']],J[b['tail']],b['parent']) for k,b in SK['bones'].items()}
def weights(keep):
    """collapse MakeHuman's 163 bones to the ones in keep"""
    up={}
    for b in SK['bones']:
        q=b
        if q.startswith('toe'):q='toe1-1'+q[-2:]
        while q not in keep:q=SK['bones'][q]['parent'] or 'root'
        up[b]=keep.index(q)
    W=np.zeros((len(V0),len(keep)))
    for b,l in _W.items():
        a=np.array(l);np.add.at(W,(a[:,0].astype(int),up[b]),a[:,1])
    s=W.sum(1,keepdims=True);W[s[:,0]==0,0]=1;return W/np.maximum(W.sum(1,keepdims=True),1e-9)
def pack(name):
    b=gzip.open(WARD+'proxies/'+name+'.pack').read();n=struct.unpack('<I',b[4:8])[0];J=json.loads(b[8:8+n]);o=8+n
    T=dict(Uint32Array='<u4',Float32Array='<f4',Uint8Array='u1',Uint16Array='<u2');best=None
    for q in (o,(o+3)//4*4,(o+7)//8*8):                      # the arrays start on the next boundary
        try:
            A={a['name']:np.frombuffer(b,T[a['type']],a['length'],q+a['offset']) for a in J['arrays']}
            if A['refs'].max()<len(V0) and set(np.unique(A['faceSizes']))<={3,4}:best=A;break
        except ValueError:pass
    return J['meta'],best
def fit(name,v):
    m,A=pack(name);r=A['refs'].reshape(-1,3).astype(int);w=A['weights'].reshape(-1,3);o=A['offsets'].reshape(-1,3)
    s=np.array([abs(v[a][i]-v[b][i])/d for i,(a,b,d) in enumerate(m['scale'])]);p=(v[r]*w[...,None]).sum(1)+o*s
    tight=len(A['faceVerts'])==A['faceSizes'].sum();fv=[];fu=[];k=0;uv=A['uvs'].reshape(-1,2)
    for n in A['faceSizes'].tolist():
        a=A['faceVerts'][k:k+4];u=A['faceUVs'][k:k+4];k+=n if tight else 4
        fv.append([a[0],a[1],a[2]]);fu.append([u[0],u[1],u[2]])
        if n==4:fv.append([a[0],a[2],a[3]]);fu.append([u[0],u[2],u[3]])
    return dict(p=p,r=r,w=w,f=np.array(fv),fu=np.array(fu),uv=uv,hide=A['deleteVerts'].astype(int),mat=m.get('material'))
def normals(p,f):
    n=np.zeros_like(p);c=np.cross(p[f[:,1]]-p[f[:,0]],p[f[:,2]]-p[f[:,0]])
    for k in range(3):np.add.at(n,f[:,k],c)
    return n/np.maximum(np.linalg.norm(n,axis=1,keepdims=True),1e-12)
def split(p,n,f,uv,fu,W):
    """one vertex per position and texture corner"""
    key=f.reshape(-1).astype(np.int64)*10**7+fu.reshape(-1);u,ix,inv=np.unique(key,return_index=True,return_inverse=True);a=f.reshape(-1)[ix];b=fu.reshape(-1)[ix]
    return dict(p=p[a],n=n[a],uv=uv[b],i=inv.reshape(-1,3),W=W[a])
def subdivide(p,f,fu,uv,W,lock=None):
    """Loop subdivision, once: rounds off a coarse mesh. Texture corners and weights go along."""
    e=np.sort(np.concatenate([f[:,[0,1]],f[:,[1,2]],f[:,[2,0]]]),1);u,inv,cnt=np.unique(e,axis=0,return_inverse=True,return_counts=True);inv=inv.reshape(-1);n=len(p);m=len(f)
    opp=np.concatenate([f[:,2],f[:,0],f[:,1]]);S=np.zeros((len(u),3));np.add.at(S,inv,p[opp]);inner=cnt==2
    mid=(p[u[:,0]]+p[u[:,1]])/2;q=np.where(inner[:,None],mid*.75+S*.125,mid)
    deg=np.zeros(n);nb=np.zeros((n,3));np.add.at(deg,u.reshape(-1),1);np.add.at(nb,u[:,0],p[u[:,1]]);np.add.at(nb,u[:,1],p[u[:,0]])
    edge=~inner;bn=np.zeros((n,3));bd=np.zeros(n);np.add.at(bn,u[edge,0],p[u[edge,1]]);np.add.at(bn,u[edge,1],p[u[edge,0]]);np.add.at(bd,u[edge].reshape(-1),1)
    b=np.where(deg>3,3/(8*np.maximum(deg,1)),3/16);r=p*(1-b*deg)[:,None]+nb*b[:,None];r=np.where((bd==2)[:,None],p*.75+bn*.125,np.where((bd>0)[:,None],p,r));r[deg==0]=p[deg==0]
    ab,bc,ca=n+inv[:m],n+inv[m:2*m],n+inv[2*m:]
    nf=np.concatenate([np.stack(x,1) for x in((f[:,0],ab,ca),(f[:,1],bc,ab),(f[:,2],ca,bc),(ab,bc,ca))])
    eu=np.sort(np.concatenate([fu[:,[0,1]],fu[:,[1,2]],fu[:,[2,0]]]),1);uu,iu=np.unique(eu,axis=0,return_inverse=True);iu=iu.reshape(-1);k=len(uv);a_,b_,c_=k+iu[:m],k+iu[m:2*m],k+iu[2*m:]
    nfu=np.concatenate([np.stack(x,1) for x in((fu[:,0],a_,c_),(fu[:,1],b_,a_),(fu[:,2],c_,b_),(a_,b_,c_))])
    return np.concatenate([r,q]),nf,nfu,np.concatenate([uv,(uv[uu[:,0]]+uv[uu[:,1]])/2]),np.concatenate([W,(W[u[:,0]]+W[u[:,1]])/2])
