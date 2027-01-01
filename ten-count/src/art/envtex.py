import sys; sys.path.insert(0,'/home/claude/src/w'); from exr import *; from PIL import Image; from scipy.ndimage import gaussian_filter
W='/home/claude/src/w/'
def aces(x): x=x*.6*1.0; return np.clip(x*(2.51*x+.03)/(x*(2.43*x+.59)+.14),0,1)
def s8(x): return (np.where(x<=.0031308,x*12.92,1.055*np.maximum(x,1e-9)**(1/2.4)-.055)*255+.5).clip(0,255).astype(np.uint8)
def env(p):
    a=load(p); a=np.asarray([np.asarray(Image.fromarray(a[...,c]).resize((512,256),Image.BOX)) for c in range(3)]).transpose(1,2,0); a=np.minimum(a,60); a=np.roll(a,-0,1); H,Wd,_=a.shape
    a=np.roll(a,shift=-Wd//4,axis=1)[::-1]; q=np.ones((H,Wd,4),np.float16); q[...,:3]=a; open('env.bin','wb').write(q.tobytes()); print('env mean',a.mean((0,1)))
def bg(p,ex,out='arena.jpg'):
    a=load(p); H,Wd,_=a.shape; a=a[:int(H*140/180)].copy(); k=Wd/6144
    from scipy.ndimage import maximum_filter as mx, gaussian_filter1d as g1
    r0,r1=int(H*79/180),int(H*88/180); b=a[r0:r1]; m=(mx(b.max(-1),size=(15,61))>.8); mf=gaussian_filter(m.astype(np.float32),2)[...,None]; w=np.maximum(g1(m.astype(np.float32),150,axis=1,mode='wrap'),1e-3)
    bb=np.stack([g1(gaussian_filter(b[...,c]*m,(2,0)),150,axis=1,mode='wrap')/w for c in range(3)],-1); bb*=np.clip((w-.12)/.25,0,1)[...,None]; a[r0:r1]=b*(1-mf)+bb*mf      # LED ribbon becomes a clean strip of light
    f=np.stack([gaussian_filter(a[...,c],2.6,mode=('nearest','wrap')) for c in range(3)],-1); th=(np.arange(a.shape[0])/H*180)[:,None,None]; d=np.clip((th-83)/6,0,1); a=a*(1-d)+f*d   # soft focus on the near rows
    g=np.minimum(a,14); sm=np.asarray([np.asarray(Image.fromarray(g[...,c]).resize((Wd//4,a.shape[0]//4),Image.BOX)) for c in range(3)]).transpose(1,2,0)
    bl=sum(w*np.stack([gaussian_filter(sm[...,c],s*k,mode=('nearest','wrap')) for c in range(3)],-1) for s,w in((3,.10),(11,.05),(42,.030)))
    bl=np.asarray([np.asarray(Image.fromarray(bl[...,c].astype(np.float32)).resize((Wd,a.shape[0]),Image.BICUBIC)) for c in range(3)]).transpose(1,2,0)
    y=np.linspace(0,1,a.shape[0])[:,None,None]; haze=np.exp(-((y-.52)/.10)**2)*np.array([.010,.012,.020])
    a=(a+bl)*ex+haze; im=Image.fromarray(s8(aces(a)));
    if im.width>6144: im=im.resize((6144,int(6144*im.height/im.width)))
    im.save(out,quality=84); print(im.size)
def floor(p,ex):
    # sharp canvas artwork x smooth baked light
    L=load(p); N=L.shape[0]; C=Image.open('/tmp/canvas4.png'); lin=lambda c:np.where(c<=.04045,c/12.92,((c+.055)/1.055)**2.4)
    al=lin(np.asarray(C.resize((N,N),Image.BOX),np.float32)/255); w=(al.mean(-1)>.25).astype(np.float32); q=L/np.maximum(al,.02)
    lt=np.stack([gaussian_filter(q[...,c]*w,5)/np.maximum(gaussian_filter(w,5),1e-3) for c in range(3)],-1); e=gaussian_filter(w,5)<.08; lt[e]=np.minimum(q,q[w>0].mean())[e]
    A=lin(np.asarray(C,np.float32)/255); M=A.shape[0]; lt=np.stack([np.asarray(Image.fromarray(lt[...,c].astype(np.float32)).resize((M,M),Image.BICUBIC)) for c in range(3)],-1)
    Image.fromarray(s8(aces(A*lt*ex))).save('floor.jpg',quality=86)
if __name__=='__main__':
    import os
    env(W+'env_ok.exr'); floor(W+('floor_ok.exr' if os.path.exists(W+'floor_ok.exr') else 'ar_floor.exr'),float(sys.argv[2])); bg(W+('bg_ok.exr' if os.path.exists(W+'bg_ok.exr') else 'ar_bg.exr'),float(sys.argv[1]))
