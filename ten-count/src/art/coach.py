"""Cornermen's clothes: a loose tracksuit, a flat cap and a beanie, grown around the fighter's own body so they fit his skeleton.
Run from ten-count/src:  python art/coach.py      (numpy, scipy, scikit-image, fast-simplification)
Writes coach.bin / coach.json. Every vertex carries four distances in metres (side stripe, zip, nearest hem, seam) so the page can draw crisp trim at any range."""
import json,numpy as np
from scipy.ndimage import distance_transform_edt as edt,gaussian_filter as gf,binary_fill_holes,map_coordinates
from scipy.spatial import cKDTree
from skimage.measure import marching_cubes
import fast_simplification
rig=json.load(open('fighter.json'));B=open('fighter.bin','rb').read()
def arr(n,k,t,w): o,c=rig['geo'][n][k];return np.frombuffer(B,t,c,o).reshape(-1,w)
body,head=arr('body','p',np.float32,3),arr('head','p',np.float32,3)
J={n:np.array(h)+[0,.833,0] for n,h in zip(rig['names'],rig['heads'])}
H=.008;lo=np.array([-.64,.0,-.26]);hi=np.array([.64,1.86,.36]);N=np.ceil((hi-lo)/H).astype(int)
ax=[lo[i]+H*(np.arange(N[i])+.5) for i in range(3)];X,Y,Z=np.meshgrid(*ax,indexing='ij');P=np.stack([X,Y,Z],-1).astype(np.float32)
def samples(n):
    v=arr(n,'p',np.float32,3);t=v[arr(n,'i',np.uint16,3)];r=np.random.default_rng(1);a=np.linalg.norm(np.cross(t[:,1]-t[:,0],t[:,2]-t[:,0]),axis=1)
    i=r.choice(len(t),300000,p=a/a.sum());u=r.random((300000,2));f=u.sum(1)>1;u[f]=1-u[f];q=t[i];return q[:,0]+(q[:,1]-q[:,0])*u[:,:1]+(q[:,2]-q[:,0])*u[:,1:]
def cap(a,b,ra,rb):                                   # rounded cone between two joints
    d=b-a;h=np.clip(((P-a)@d)/(d@d),0,1);return np.linalg.norm(P-(a+h[...,None]*d),axis=-1)-(ra+(rb-ra)*h)
smin=lambda a,b,k:(lambda h:b+(a-b)*h-k*h*(1-h))(np.clip(.5+.5*(b-a)/k,0,1))
def solid(pts):
    o=np.zeros(N,bool);i=((pts-lo)/H).astype(int);o[tuple(i.T)]=1
    o=edt(~o)<1.8;return o
def signed(o): return (edt(~o)-edt(o))*H
# ---- what is underneath: real torso and arms, plain cones for the legs
sh=solid(samples('body'))|solid(samples('head'))
for a,b,r in(('root','spine02',.115),('spine02','neck01',.085),('neck01','head',.05)): sh|=cap(J[a],J[b],r,r)<0
for s in('.L','.R'):
    for a,b,r in(('upperarm01','lowerarm01',.04),('lowerarm01','wrist',.03),('shoulder01','upperarm01',.05)): sh|=cap(J[a+s],J[b+s],r,r)<0
sh=binary_fill_holes(sh);d=signed(sh);body_d=d.copy()
fold=lambda s,seed:(lambda g:g/g.std())(gf(np.random.default_rng(seed).normal(size=tuple(N)),s))
# ---- jacket: hangs off the chest and shoulders instead of clinging to the muscle
pel=J['root'];j=gf(d,2.2)-.014
j=smin(j,np.sqrt((X/1.28)**2+((Z-.030)/.92)**2)-.140+np.abs(np.clip(Y-1.26,0,1))*.35+np.clip(.95-Y,0,1)*2,.05)
for s in('.L','.R'): j=smin(j,np.minimum(cap(J['upperarm01'+s],J['lowerarm01'+s],.066,.057),cap(J['lowerarm01'+s],J['wrist'+s],.057,.043)),.03)
hip=.905;j=np.maximum(j,-(Y-hip)+.0)                        # hem below the waist
# ---- trousers: straight, a little wide over the shoe
t=np.sqrt((X/1.18)**2+((Z-.022)/.93)**2+((Y-.925)/1.25)**2)-.142
for s,sg in(('.L',1),('.R',-1)):
    hp,kn,an=J['upperleg02'+s]+[sg*.004,.0,-.012],J['lowerleg01'+s],J['foot'+s]+[0,-.0,-.004]
    t=smin(t,np.minimum(cap(hp,kn,.098,.074),cap(kn,an,.074,.066)),.055)
# ---- cloth: creases gather at the elbow, the knee and just above the hems
def near(p,r): return np.exp(-((P-p)**2).sum(-1)/r**2)
wj=.25+sum(near(J[n+s],.09)*1.0+near(J['wrist'+s],.10)*.9 for s in('.L','.R') for n in('lowerarm01','upperarm01'))+np.exp(-((Y-.95)/.05)**2)*.9
wt=.22+sum(near(J['lowerleg01'+s],.11)+near(J['foot'+s]+[0,.06,0],.11)*1.3 for s in('.L','.R'))
def crease(f,w,seed):
    n=fold((3.2,1.25,3.2),seed)*.6+fold((2.0,1.0,2.0),seed+5)*.4;return f-np.clip(np.abs(n)-.35,-.35,1.4)*.0042*np.clip(w,0,1.35)
j=crease(gf(j,.8),wj,3);t=crease(gf(t,.8),wt,9)
def surf(f,level=0):
    v,i,_,_=marching_cubes(f,level);g=np.stack(np.gradient(f),-1);n=np.stack([map_coordinates(g[...,k],v.T,order=1) for k in range(3)],-1);n/=np.linalg.norm(n,axis=1,keepdims=True)+1e-9
    v=lo+(v+.5)*H;a=v[i];c=np.cross(a[:,1]-a[:,0],a[:,2]-a[:,0])
    if (c*n[i[:,0]]).sum()<0:i=i[:,::-1]
    return v,i,n
def cut(v,i,keep):                                    # open edge: slide the border vertices onto the cut so the hem is straight
    k=keep(v);f=i[(k[i]>0).any(1)];u=np.unique(f);m=-np.ones(len(v),int);m[u]=np.arange(len(u));w=v[u].copy();kk=k[u];return w,m[f],kk,u
def finish(v,i,n,target):
    vs,fs=fast_simplification.simplify(v.astype(np.float32),i.astype(np.int32),target_reduction=max(0,1-target/len(i)),agg=3);_,q=cKDTree(v).query(vs);return vs,fs,n[q]
wr={s:(J['wrist'+s]-J['lowerarm01'+s]) for s in('.L','.R')}
def arm(v,s): a=J['lowerarm01'+s];d_=wr[s];L=np.linalg.norm(d_);return (v-a)@d_/L,L,np.linalg.norm((v-a)-((v-a)@d_/L)[:,None]*d_/L,axis=1)
def neck(v): return 1.548+.022*np.clip(-(v[:,2]-.02)/.06,-1,1)-v[:,1]
def jk(v):
    k=np.minimum(neck(v),v[:,1]-hip-.010)
    for s in('.L','.R'):
        a,L,r=arm(v,s);k=np.minimum(k,np.where((a>L*.5)&(r<.15),L-.012-a,1))
    return k
def leg(v):
    k=np.ones(len(v))
    for s in('.L','.R'): k=np.minimum(k,v[:,1]-.098)
    return np.minimum(k,1.0-v[:,1])
out={};blob=b''
bw=cKDTree(body);bj=arr('body','j',np.uint8,4);bwt=arr('body','w',np.float32,4);nb=len(rig['names'])
def weights(v):
    d_,q=bw.query(v,12);w=1/(d_+.012)**2;W=np.zeros((len(v),nb));
    for a in range(12):
        for b in range(4): np.add.at(W,(np.arange(len(v)),bj[q[:,a],b]),bwt[q[:,a],b]*w[:,a])
    return W/W.sum(1,keepdims=True)
def legw(v):                                          # the body has no thighs under the shorts, so the trousers are weighted from the joints
    W=np.zeros((len(v),nb));I={n:k for k,n in enumerate(rig['names'])};ss=lambda a,b,x:(lambda t_:t_*t_*(3-2*t_))(np.clip((x-a)/(b-a),0,1))
    side=ss(-.022,.022,v[:,0]);hipw=ss(.975,.855,v[:,1]+.30*(np.abs(v[:,0])-.10)*-1);kn=J['lowerleg01.L'][1];k=ss(kn+.055,kn-.055,v[:,1])
    for s,w in(('.L',side),('.R',1-side)): W[:,I['upperleg02'+s]]=w*hipw*(1-k);W[:,I['lowerleg01'+s]]=w*hipw*k
    W[:,0]=1-hipw;return W
def put(name,v,n,i,A,W=None):
    global blob;g={}
    def add(k,a): 
        global blob;blob+=b'\0'*(-len(blob)%4);g[k]=[len(blob),a.size];blob+=a.tobytes()
    add('p',v.astype(np.float32));add('n',np.clip(n*32767,-32767,32767).astype(np.int16));add('i',i.astype(np.uint16));add('a',A.astype(np.float32))
    if W is not None:
        q=np.argsort(-W,1)[:,:4];w=np.take_along_axis(W,q,1);w/=w.sum(1,keepdims=True);add('j',q.astype(np.uint8));add('w',w.astype(np.float32))
    out[name]=g;print(name,len(v),len(i))
# jacket
v,i,n=surf(j);v,i,k,u=cut(v,i,jk);n=n[u];v,i,n=finish(v,i,n,9500)
k=jk(v);e=k<0;                                         # straighten the cuffs, hem and collar
for s in('.L','.R'):
    a,L,r=arm(v,s);m=e&(a>L*.5)&(r<.15);v[m]-=((a[m]-(L-.012))[:,None])*wr[s]/L
m=e&(v[:,1]<hip+.02);v[m,1]=hip+.010;m=e&(neck(v)<0)&(v[:,1]>1.45);v[m,1]+=neck(v)[m]
def stripe_arm(v):                                    # distance from the line along the outside of the sleeve
    o=np.full(len(v),.5)
    for s,sg in(('.L',1),('.R',-1)):
        A_,C,D_=J['shoulder01'+s],J['lowerarm01'+s],J['wrist'+s]
        for p,q in((A_,C),(C,D_)):
            d_=q-p;L=np.linalg.norm(d_);d_=d_/L;h=(v-p)@d_;up=np.cross(d_,[0,0,1.]);up*=np.sign(up[1]);r=(v-p)-h[:,None]*d_;ok=(h>-.05)&(h<L+.03)&(np.linalg.norm(r,axis=1)<.15)&(r@up>-.0);o=np.where(ok&(np.abs(r[:,2])<np.abs(o)),r[:,2],np.where(np.abs(o)>=.5,np.copysign(.5,r[:,2]),o))
    return o
put('jacket',v,n,i,np.stack([stripe_arm(v),np.where((n[:,2]>.0)&(np.abs(v[:,0])<.08),v[:,0],np.copysign(.5,v[:,0])),np.maximum(jk(v),0),v[:,1]-1.5],1),weights(v))
# trousers
v,i,n=surf(t);v,i,k,u=cut(v,i,leg);n=n[u];v,i,n=finish(v,i,n,5200);m=v[:,1]<.098;v[m,1]=.098
lz=(v[:,2]-np.interp(v[:,1],[J['foot.L'][1],J['lowerleg01.L'][1],J['upperleg02.L'][1]],[J['foot.L'][2],J['lowerleg01.L'][2],J['upperleg02.L'][2]-.012]));out_=np.where(np.sign(v[:,0])*n[:,0]>.15,lz,np.copysign(.5,lz))
put('trousers',v,n,i,np.stack([out_,np.full(len(v),.5),np.maximum(v[:,1]-.098,0),np.full(len(v),.5)],1),legw(v))
# ---- hats, modelled straight on the skull (head bone only). y and z of the brow line, tilted back
def hat(name,line,slope,off,target,lumps,front=0):
    f=gf(body_d,1.4)-off-front*np.clip((Z-.06)/.12,0,1)*np.clip((Y-1.70)/.05,0,1)
    f=crease(f,np.ones(tuple(N))*lumps,31) if lumps else f
    v,i,n=surf(f);kf=lambda v:np.where(np.abs(v[:,0])<.14,v[:,1]-(line+slope*(v[:,2]-.19)),-1)
    v,i,k,u=cut(v,i,kf);n=n[u];v,i,n=finish(v,i,n,target);k=kf(v);v[k<0,1]-=k[k<0]
    put(name,v,n,i,np.stack([np.full(len(v),.5),np.full(len(v),.5),np.maximum(k,0),v[:,0]],1));return v[k<.001]
rim=hat('cap',1.702,.27,.0095,2600,.12,.006)
# the cap's peak grows out of the front of the rim
rim=rim[rim[:,2]>.10];an=np.arctan2(rim[:,0],rim[:,2]-.075);o=np.argsort(an);a_=np.linspace(-1.12,1.12,29);R=np.interp(a_,an[o],np.hypot(rim[o,0],rim[o,2]-.075))-.004;q=[]
for r in np.linspace(0,1,9):
    for a,R0 in zip(a_,R):
        w=1-np.abs(a/1.12)**3.2;x=R0*np.sin(a);z=.075+R0*np.cos(a)+r*.064*w;q.append([x*(1+.05*r*w),1.702+.27*(.075+R0*np.cos(a)-.19)+.006-r*w*.016-1.5*x*x*r*w,z])
q=np.array(q);f=[]
for y in range(8):
    for x in range(28): a=y*29+x;f+=[[a,a+29,a+1],[a+1,a+29,a+30]]
f=np.array(f);top=q.copy();bot=q-[0,.0042,0];nn=np.zeros_like(q)
c=np.cross(q[f[:,1]]-q[f[:,0]],q[f[:,2]]-q[f[:,0]]);[np.add.at(nn,f[:,k],c) for k in range(3)];nn/=np.linalg.norm(nn,axis=1,keepdims=True)+1e-9
if nn[:,1].mean()<0:nn=-nn;f=f[:,::-1]
put('peak',np.concatenate([top,bot]),np.concatenate([nn,-nn]),np.concatenate([f,f[:,::-1]+len(q)]),np.tile([.5,.5,.09,.5],(len(q)*2,1)))
hat('beanie',1.694,.25,.0085,2400,.10)
open('coach.bin','wb').write(blob);json.dump(out,open('coach.json','w'),separators=(',',':'));print(len(blob)/1e3,'kB')
