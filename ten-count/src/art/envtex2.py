import sys; sys.path.insert(0,'/home/claude/src/w'); from exr import *; from PIL import Image; from scipy.ndimage import gaussian_filter
W='/home/claude/src/w/'
def aces(x): x=x*.6*1.0; return np.clip(x*(2.51*x+.03)/(x*(2.43*x+.59)+.14),0,1)
def s8(x): return (np.where(x<=.0031308,x*12.92,1.055*np.maximum(x,1e-9)**(1/2.4)-.055)*255+.5).clip(0,255).astype(np.uint8)
def env(p):
    a=load(p); a=np.asarray([np.asarray(Image.fromarray(a[...,c]).resize((512,256),Image.BOX)) for c in range(3)]).transpose(1,2,0); a=np.minimum(a,60); a=np.roll(a,-0,1); H,Wd,_=a.shape
    a=np.roll(a,shift=-Wd//4,axis=1)[::-1]; q=np.ones((H,Wd,4),np.float16); q[...,:3]=a; open('env.bin','wb').write(q.tobytes()); print('env mean',a.mean((0,1)))
def bg(p,ex,out='arena.jpg'):
    a=load(p); H,Wd,_=a.shape; a=a[:int(H*140/180)].copy(); k=Wd/6144
    g=np.minimum(a,14); sm=np.asarray([np.asarray(Image.fromarray(g[...,c]).resize((Wd//4,a.shape[0]//4),Image.BOX)) for c in range(3)]).transpose(1,2,0)
    bl=sum(w*np.stack([gaussian_filter(sm[...,c],s*k,mode=('nearest','wrap')) for c in range(3)],-1) for s,w in((3,.10),(11,.05),(42,.030)))
    bl=np.asarray([np.asarray(Image.fromarray(bl[...,c].astype(np.float32)).resize((Wd,a.shape[0]),Image.BICUBIC)) for c in range(3)]).transpose(1,2,0)
    y=np.linspace(0,1,a.shape[0])[:,None,None]; haze=np.exp(-((y-.52)/.10)**2)*np.array([.010,.012,.020])
    a=(a+bl)*ex+haze; im=Image.fromarray(s8(aces(a)));
    im=im.resize((3072,int(3072*im.height/im.width)),Image.LANCZOS)
    im.save(out,quality=90); print(im.size)
def floor(p,ex):
    # sharp canvas artwork x smooth baked light
    L=load(p); N=L.shape[0]; C=Image.open('/tmp/canvas4.png'); lin=lambda c:np.where(c<=.04045,c/12.92,((c+.055)/1.055)**2.4)
    al=lin(np.asarray(C.resize((N,N),Image.BOX),np.float32)/255); w=(al.mean(-1)>.25).astype(np.float32); q=L/np.maximum(al,.02)
    lt=np.stack([gaussian_filter(q[...,c]*w,5)/np.maximum(gaussian_filter(w,5),1e-3) for c in range(3)],-1); e=gaussian_filter(w,5)<.08; lt[e]=np.minimum(q,q[w>0].mean())[e]
    A=lin(np.asarray(C,np.float32)/255); M=A.shape[0]; lt=np.stack([np.asarray(Image.fromarray(lt[...,c].astype(np.float32)).resize((M,M),Image.BICUBIC)) for c in range(3)],-1)
    Image.fromarray(s8(aces(A*lt*ex))).save('floor.jpg',quality=86)
if __name__=='__main__': bg(W+'em_bg.exr',float(sys.argv[1]))
