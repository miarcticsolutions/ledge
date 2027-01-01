# Builds the boxing glove: shape, texture layout and baked detail. Runs on its own:
#   pip install numpy scipy pillow scikit-image xatlas fast-simplification ; python art/glove2.py   (from ten-count/src, about a minute)
# Writes glove.bin, glove.json and cast/glove_{c,n,r}.webp. Every boxer shares them; the leather is tinted in main.js (GLOVE).
# Metres. +y punch direction, +z back of the hand, +x thumb side. Origin = knuckle centre of the fist inside.
import numpy as np, json, sys
from skimage.measure import marching_cubes
from scipy.ndimage import distance_transform_edt
from multiprocessing import Pool
import xatlas, fast_simplification
from PIL import Image
RES=int(sys.argv[1]) if len(sys.argv)>1 else 2048
G=lambda v,s:np.exp(-(v/s)**2)
def sm(a,b,x): t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
def smin(a,b,k): h=np.clip(.5+.5*(b-a)/k,0,1); return b*(1-h)+a*h-k*h*(1-h)
def ell(p,c,r): r=np.array(r); q=(p-np.array(c)); k0=np.linalg.norm(q/r,axis=-1); k1=np.linalg.norm(q/(r*r),axis=-1)+1e-9; return k0*(k0-1)/k1
def cap(p,a,b,ra,rb,sx=1):
    a=np.array(a);b=np.array(b);t=np.clip(((p-a)@(b-a))/((b-a)@(b-a)),0,1); q=p-a-t[...,None]*(b-a); return np.linalg.norm(q,axis=-1)-(ra+(rb-ra)*t)
def rbox(p,c,h,r): q=np.abs(p-np.array(c))-(np.array(h)-r); return np.linalg.norm(np.maximum(q,0),axis=-1)+np.minimum(q.max(-1),0)-r
# smooth value noise
rng=np.random.default_rng(4); LAT=rng.random((48,48,48)).astype(np.float32)
def noise(p,f,o=0):
    q=p*f+17.3+o*7.7; i=np.floor(q).astype(int); t=q-i; t=t*t*(3-2*t); r=0
    for a in(0,1):
        for b in(0,1):
            for c in(0,1): r=r+LAT[(i[...,0]+a)%48,(i[...,1]+b)%48,(i[...,2]+c)%48]*(t[...,0] if a else 1-t[...,0])*(t[...,1] if b else 1-t[...,1])*(t[...,2] if c else 1-t[...,2])
    return r*2-1
def fbm(p,f,n=3): return sum(noise(p,f*2**i,i)/2**i for i in range(n))/1.75
def voro(p,f):                                            # distance to the nearest cell wall: leather pebbles
    q=p*f; i=np.floor(q).astype(int); d1=np.full(len(p),9.);d2=d1.copy()
    for a in(-1,0,1):
        for b in(-1,0,1):
            for c in(-1,0,1):
                j=i+[a,b,c]; k=np.stack([LAT[(j[:,0]+s)%48,(j[:,1]*3+s)%48,(j[:,2]*5+j[:,0]//48+s)%48] for s in(3,19,31)],-1); d=np.linalg.norm(j+k-q,axis=1); d2=np.where(d<d1,d1,np.minimum(d2,d)); d1=np.minimum(d1,d)
    return d2-d1
TH=((.030,-.098,-.006),(.073,-.050,-.014),(.0725,.010,-.020))                                 # thumb: root, knuckle, tip
def thumb(p):
    a=cap(p,TH[0],TH[1],.0215,.0245); return smin(a,cap(p,TH[1],TH[2],.0245,.0205),.012)
def fist(p):
    w=p+np.stack([.0015*noise(p,22,1),.0015*noise(p,22,2),.0015*noise(p,22,3)],-1)        # nothing hand made is perfectly even
    k=np.clip((-w[...,1]-.02)/.085,0,1); w=w*np.stack([1+.20*k*k,np.ones_like(k),1+.10*k*k],-1)   # narrows towards the wrist, straight sides before that
    d=rbox(w,(-.004,-.036,.008),(.0580,.082,.0385),.036)                                  # the padded block: flat back, flat sides
    d=smin(d,ell(w,(-.005,-.030,.014),(.060,.080,.0375)),.020)                             # gently domed, never flat
    d=smin(d,cap(w,(-.032,.022,-.006),(.024,.024,-.006),.0455,.0445),.014)                 # striking face, rolled over the knuckles
    d=smin(d,cap(w,(-.036,-.002,-.031),(.022,.000,-.031),.0225,.0215),.006)                # fingers tucked under, with a fold behind them
    d=smin(d,ell(w,(-.008,-.074,-.016),(.044,.036,.029)),.012)                            # heel of the palm
    return np.maximum(d,-ell(w,(-.008,-.037,-.064),(.040,.017,.027)))
def cuff(p):
    t=np.clip((-p[...,1]-.105)/.10,0,1); r=.0405+.0045*t*t; return np.hypot(p[...,0]+.002,(p[...,2]-.001)*1.06)-r
def s_side(p): return p[...,2]+.017+.10*np.maximum(0,p[...,1]+.02)**1.3*1.2                # where the back panel meets the palm, low on the side
def s_thumb(p): return p[...,2]-np.interp(p[...,1],[-.098,-.050,.010],[-.006,-.014,-.020])   # seam round the edge of the thumb
def body(p):
    c=np.maximum(cuff(p),p[...,1]+.085); d=smin(fist(p),c,.020)
    s=s_side(p); on=sm(-.120,-.095,p[...,1]); d=d+.0013*G(s,.006)*on                       # drawn in a little at the seams
    d=d+.0024*G(p[...,1]+.117,.006)
    t=thumb(p); return smin(d,t+.0007*G(s_thumb(p),.004),.0028)                             # thumb stands clear of the fist
def sdf(p):
    d=np.maximum(body(p),-(p[...,1]+.2095)); d=smin(d,np.hypot(np.hypot(p[...,0]+.002,(p[...,2]-.001)*1.06)-.0437,p[...,1]+.2075)-.0034,.0015)   # thin bound edge
    return np.maximum(d,-cap(p,(-.002,-.30,.001),(-.002,-.186,.001),.0415,.0385))
ang=lambda p:np.arctan2(p[:,0]+.002,p[:,2]-.001)
T0,T1=-.166,-.130                                                                           # taped part of the wrist
def detail(p,nor):
    """height in metres, colour (linear-ish sRGB), leather mask, roughness"""
    x,y,z=p.T; a=ang(p); N=len(p); h=np.zeros(N); s=s_side(p); leather=np.ones(N)
    fst=fist(p); th=thumb(p); onth=sm(.003,-.001,th-fst); seamz=np.maximum(sm(-.118,-.112,y),0)
    # one narrow seam with a single row of stitches, hidden where the thumb lies over it; the thumb has its own
    seamz=seamz*(1-onth); st=np.zeros(N)
    for q_,zone,side in((s,seamz,1),(s_thumb(p),onth*sm(.066,.078,x),1)):
        along=np.where(np.abs(nor[:,0])>.6,y,x); h+=(.00045*G(q_,.0011)-.0006*G(q_-.0017,.0008)-.0003*G(q_+.0017,.0008))*zone
        o=.0046*side; q=G(q_-o,.0005)*zone; c=(along/.0040)%1; dash=sm(.10,.24,c)*sm(.90,.76,c); h+=-.00025*G(q_-o,.0010)*zone+.00030*q*dash; st=np.maximum(st,q*dash)
    gut=(G(s-.0017,.0011)+.5*G(s+.0017,.0011))*seamz; along=np.where(np.abs(nor[:,0])>.6,y,x)
    # wrist seam
    w=y+.117; h+=.0009*G(w,.0016)-.0008*(G(w-.0034,.0010)+G(w+.0034,.0010)); q=G(w-.0064,.0007); c=(a*.045/.0036)%1; dash=sm(.10,.22,c)*sm(.90,.78,c); h+=.0004*q*dash-.0003*G(w-.0064,.0011); st=np.maximum(st,q*dash)
    # puckers running out of the seams
    pk=noise(np.stack([along*1.0,along*0,along*0],-1),150,5); pl=noise(np.stack([a*.045,a*0,a*0],-1),170,6)
    h+=.00055*pk*np.exp(-np.abs(s)/.011)*sm(.004,.009,np.abs(s))*seamz+.0010*pl*np.exp(-np.maximum(0,y+.117)/.014)*sm(.004,.010,y+.117)
    # folds where the glove bends: across the back above the wrist, at the base of the thumb, across the tucked fingers
    wob=.010*noise(p,26,7)
    fo=0
    for yy,am,wd in((-.094,1.,.0030),(-.079,.85,.0026),(-.062,.5,.0024)): fo=fo+am*G(y-yy+wob-6*(x+.004)**2,wd)*sm(-.35,.45,noise(p*[1,.4,1],40,yy*100))
    h-=.0017*fo*sm(.0,.016,z)
    fp=0
    for yy,am in((-.046,1.),(-.058,.7),(-.072,.6)): fp=fp+am*G(y-yy+.6*wob,.0024)
    h-=.0012*fp*sm(-.014,-.024,z)*(1-onth); ft=sum(G(y+.045-i*.011+.5*wob+.25*(x-.06),.0019) for i in range(3)); h-=.0010*ft*onth
    # old punches have broken the surface into fine creases over the knuckles
    cr=np.minimum(np.abs(fbm(p+.003*noise(p,60,9)[:,None],190,3)),np.abs(fbm(p+.003*noise(p,80,8)[:,None]+.5,150,2))+.02); use=np.clip(G(np.linalg.norm((p-[-.006,.052,.018])/[.055,.040,.040],axis=1),1.0)*1.25,0,1); wr=sm(.07,.0,cr)
    h-=.000075*wr*(.25+use)*leather
    # grain
    gr=voro(p,760); h+=.000075*sm(.0,.35,gr)*leather*(1-.45*use); h+=.00030*fbm(p,38,2)*leather
    # shade of the leather: darker in the folds and seams, rubbed on the knuckles
    sh=np.full(N,1.)*(1+.07*fbm(p,30,3)); sh*=1-.34*np.clip(gut+(G(w-.0034,.0012)+G(w+.0034,.0012)),0,1); sh*=1-.16*np.clip(fo*sm(0,.016,z)+fp*sm(-.014,-.024,z),0,1); sh*=1-.07*wr*(.2+use); sh*=1-.05*sm(.12,0,gr)
    ro=.37+.07*fbm(p,45,3)+.13*use*np.clip(.5+fbm(p,90,2),0,1)+.05*wr
    scuff=use*sm(.22,.62,fbm(p*[1.,.35,1.],110,3)+.10); ro+=.20*scuff; sh*=1+.10*scuff
    col=np.repeat(sh[:,None],3,1)*.80; mask=leather*1.
    def put(m,c,r,k=0):
        nonlocal col,ro,mask; m=np.clip(m,0,1); col=col*(1-m[:,None])+np.asarray(c)*m[:,None]; ro=ro*(1-m)+r*m; mask=mask*(1-m)+k*m
    put(np.clip(st*.9,0,1),(.72,.70,.66),.8,.75)
    # laces up the palm side of the wrist
    lz=sm(-.012,-.022,z)*(1-onth); ly0,ly1=-.112,-.072; X=x+.006; inl=sm(ly0-.003,ly0,y)*sm(ly1+.003,ly1,y)
    gap=G(X,.0030)*inl*lz; h-=.0022*gap; put(gap*.9,(.05,.045,.045),.9)
    lace=np.zeros(N); pit=.0115
    for i in range(4):
        yc=ly0+.003+i*pit
        for sg in(1,-1):
            dd=np.abs((y-yc)-(pit*(.5+sg*X/.030)))*.93; l=sm(.0017,.0011,dd)*sm(.0165,.0155,np.abs(X))*lz; tp=np.sqrt(np.clip(1-(dd/.0019)**2,0,1)); up=(.0021 if (i%2)==(sg>0) else .0016); h=np.maximum(h,np.where(l>.3,up*tp-.0002,h)); lace=np.maximum(lace,l)
            ey=np.hypot(np.abs(X)-.0165,y-yc-(pit if sg>0 else 0)); e=G(ey-.0023,.0008)*lz*inl; h+=.0006*e; put(e*.9*(1-lace),(.55,.50,.42),.35)
    put(lace,np.stack([.84+.08*np.sin((y*1.0+x*.4)*3600)]*3,-1)*[1,.985,.94],.85)
    # tape round the wrist: turns that overlap, each with an edge, stretch lines and the odd wrinkle
    tp=sm(T1+.0008,T1-.0008,y+.0010*np.sin(a*2+.6)+.0006*noise(p,90,11))*sm(T0-.0008,T0+.0008,y+.0008*np.sin(a*3)); 
    turn=(a/(2*np.pi)+.5); v=(y+.0030*np.sin(a+1)+.0016*noise(np.stack([a*.045,y*2,a*0],-1),34,12)-T0)/.0215+turn; fr=v-np.floor(v); edge=sm(0,.05,fr); h+=tp*(.0019+.0007*(1-fr)*edge)
    ws=sm(.45,.9,noise(np.stack([a*1.3,y*25,np.floor(v)*3.1],-1),3.2,13)); wk=ws*G(((a*.045*.35+y)/.0021)%1-.5,.20); h+=tp*(.00040*wk+.00007*np.sin(y*5200)+.00007*np.sin(a*.045*5200)+.00018*noise(np.stack([a*.045,y*6,a*0],-1),55,14))
    tc=.84+.035*fbm(p,40,3)-.16*G(fr,.045)-.05*wk; grime=sm(.1,.8,fbm(p,26,3)+.15*G(y-T1,.012)); put(tp,np.stack([tc*(1-.10*grime),tc*(.985-.13*grime),tc*(.955-.18*grime)],-1),.88)
    # bound edge and padded lining
    bind=sm(-.2035,-.2045,y); put(bind,(.060,.058,.060),.6); h+=-.0006*G(y+.2042,.0009)+(.00035*G(y+.180,.0009)-.0004*G(y+.1775,.0008))*(y<-.17)
    r_=np.hypot(x+.002,z-.001); inner=(y<-.140)&(r_<.0425)&((((x+.002)*nor[:,0]+(z-.001)*nor[:,2])/np.maximum(r_,1e-4)<.25))&(y>-.2075); put(inner*1.,np.stack([.085+.02*noise(p,300,3)]*3,-1),.95); h=np.where(inner,.0003*noise(p,300,4),h)
    return h,np.clip(col,0,1),mask,np.clip(ro,.12,1)
def nrm(f,p,e):
    k=np.array([[1,-1,-1],[-1,-1,1],[-1,1,-1],[1,1,1]],float); g=sum(k[i]*f(p+k[i]*e)[:,None] for i in range(4)); return g/(np.linalg.norm(g,axis=1,keepdims=True)+1e-12)
def build():
    st=.00165; ax=[np.arange(a,b,st) for a,b in((-.085,.115),(-.225,.092),(-.075,.078))]; P=np.stack(np.meshgrid(*ax,indexing='ij'),-1); d=sdf(P.reshape(-1,3)).reshape(P.shape[:3])
    v,f,_,_=marching_cubes(d.astype(np.float32),0,spacing=(st,)*3); v=v+[a[0] for a in ax]
    v,f=fast_simplification.simplify(v.astype(np.float32),f.astype(np.int32),target_count=7600,agg=4)
    fn=np.cross(v[f[:,1]]-v[f[:,0]],v[f[:,2]]-v[f[:,0]]); c=v[f].mean(1); 
    if (fn*nrm(sdf,c,.0008)).sum()<0: f=f[:,::-1]
    at=xatlas.Atlas(); at.add_mesh(v.astype(np.float32),f.astype(np.uint32)); co=xatlas.ChartOptions(); co.max_iterations=4; co.normal_deviation_weight=1.3; po=xatlas.PackOptions(); po.resolution=1024; po.padding=5; po.bruteForce=True; at.generate(co,po)
    vm,fi,uv=at[0]; return v[vm],fi.astype(int),uv
def shade(q):
    q=q.copy()
    for _ in range(2): n=nrm(sdf,q,.0006); q-=n*sdf(q)[:,None]
    n=nrm(sdf,q,.0011); u=np.cross(n,np.where(np.abs(n[:,:1])<.8,[[1.,0,0]],[[0,1.,0]])); u/=np.linalg.norm(u,axis=1,keepdims=True); w=np.cross(n,u); e=.00013
    h0,col,mk,ro=detail(q,n); hu=detail(q+u*e,n)[0]-detail(q-u*e,n)[0]; hw=detail(q+w*e,n)[0]-detail(q-w*e,n)[0]
    lim=lambda g:1.5*np.tanh(g/1.5); dn=n-u*lim(hu/(2*e))[:,None]-w*lim(hw/(2*e))[:,None]; dn/=np.linalg.norm(dn,axis=1,keepdims=True)
    ao=np.ones(len(q))
    for k,l in enumerate((.002,.005,.010,.018,.030)): ao-=np.clip(l-sdf(q+n*l),0,1)/l*[.14,.17,.17,.15,.12][k]
    ao=np.clip(ao,.12,1)*(1-np.clip(-h0/.004,0,.45))
    return col,np.stack([dn[:,0],dn[:,2],-dn[:,1]],-1)*.5+.5,np.stack([ao,ro,mk],-1)
def bake(v,f,uv):
    R=RES; pos=np.zeros((R,R,3)); hit=np.zeros((R,R),bool); T=uv*R-.5
    for t in f:
        a,b,c=T[t]; x0,y0=np.maximum(np.floor(np.minimum(np.minimum(a,b),c)).astype(int)-1,0); x1,y1=np.minimum(np.ceil(np.maximum(np.maximum(a,b),c)).astype(int)+2,R)
        X,Y=np.meshgrid(np.arange(x0,x1),np.arange(y0,y1)); D=(b[0]-a[0])*(c[1]-a[1])-(c[0]-a[0])*(b[1]-a[1])
        if abs(D)<1e-9: continue
        w1=((X-a[0])*(c[1]-a[1])-(c[0]-a[0])*(Y-a[1]))/D; w2=((b[0]-a[0])*(Y-a[1])-(X-a[0])*(b[1]-a[1]))/D; w0=1-w1-w2; e=-.02; m=(w0>=e)&(w1>=e)&(w2>=e)
        pos[Y[m],X[m]]=w0[m,None]*v[t[0]]+w1[m,None]*v[t[1]]+w2[m,None]*v[t[2]]; hit[Y[m],X[m]]=True
    p=pos[hit]; print('texels',len(p))
    with Pool() as pool: R_=pool.map(shade,np.array_split(p,64),chunksize=1)               # every core at once
    C=[np.concatenate([r[k] for r in R_]) for k in range(3)]
    near=distance_transform_edt(~hit,return_distances=False,return_indices=True)
    for k,nme in enumerate('cnr'):
        im=np.zeros((R,R,3)); im[hit]=C[k]; im=im[near[0],near[1]]; Image.fromarray((im*255+.5).astype(np.uint8)).resize((RES if k==1 else RES//2,)*2,Image.LANCZOS).save(f'cast/glove_{nme}.webp',quality=[86,88,84][k],method=6)
if __name__=='__main__':
    v,f,uv=build(); n=nrm(sdf,v.astype(float),.0015); g=np.stack([v[:,0],v[:,2],-v[:,1]],1); gn=np.stack([n[:,0],n[:,2],-n[:,1]],1)
    b=b'';o={}
    for k,a in(('p',g.astype('<f4')),('n',np.c_[(gn*32767).astype('<i2')]),('uv',np.c_[uv[:,0],1-uv[:,1]].astype('<f4')),('i',f.astype('<u2'))):
        while len(b)%4:b+=b'\0'
        o[k]=[len(b),int(a.size)]; b+=a.tobytes()
    open('glove.bin','wb').write(b); json.dump(o,open('glove.json','w')); print(len(v),'verts',len(f),'tris',g.min(0),g.max(0)); bake(v.astype(float),f,uv)
