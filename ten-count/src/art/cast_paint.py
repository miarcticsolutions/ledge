import numpy as np, pickle, sys
from PIL import Image, ImageDraw, ImageFont
from scipy.ndimage import map_coordinates, gaussian_filter, zoom
from mh import TX
G=pickle.load(open('geo.pkl','rb')); rng=np.random.default_rng(5)
ss=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
def L(n):
    from scipy.ndimage import distance_transform_edt as edt
    z=np.load(f'bk_{n}.npz'); d={k:z[k].astype(np.float32) for k in z.files}; miss=(np.abs(d['p'])>1.2).any(-1)
    i=edt(miss,return_distances=False,return_indices=True)
    for k in d: d[k]=d[k][i[0],i[1]]
    return d
def src(n): return np.asarray(Image.open(TX+n+'.jpg').convert('RGB'),np.float32)/255
def samp(im,u,v,o=1): H,W=im.shape[:2]; return np.stack([map_coordinates(im[...,c],[(1-v)*H-.5,u*W-.5],order=o,mode='nearest') for c in range(im.shape[2])],-1)
def lin(c):
    c=np.maximum(c,0); return np.where(c<=.04045,c/12.92,((c+.055)/1.055)**2.4)
def srgb(c): c=np.clip(c,0,1); return np.where(c<=.0031308,c*12.92,1.055*c**(1/2.4)-.055)
def noise(n,s,seed): r=np.random.default_rng(seed).normal(size=(n,n)); g=gaussian_filter(r,s,mode='wrap'); return (g/g.std()).astype(np.float32)
def save(n,a,q=90): Image.fromarray((np.clip(a,0,1)*255+.5).astype(np.uint8)).save(n,quality=q,subsampling=0 if q>88 else 2)
def grid(n): y,x=np.mgrid[0:n,0:n]; return (x+.5)/n,1-(y+.5)/n
eye=G['bones']['eye.L']['head']; jaw=G['bones']['jaw']['head']; print('eye',eye,'jaw',jaw,G['bones']['jaw']['tail'])
A=src('skin_young_caucasian_male'); C=src('skin_middleage_caucasian_male_bare'); Bk=src('skin_young_caucasian_male_bare')
TONE=np.array([.80,.665,.56])                       # sun-tanned
def skin(im,ao,p,n,seed):
    l=lin(im); m=l.mean(-1,keepdims=True); l=l*TONE*np.array([1.,1,1])
    N=ao.shape[0]; mot=noise(N,N/160,seed)*.6+noise(N,N/45,seed+1)*.5+noise(N,1.1,seed+2)*.35
    l*=1+mot[...,None]*np.array([.030,.045,.05]); 
    cav=np.clip(ao[...,:1],0,1); red=np.array([.55,1.05,1.15]); l*=cav**(red*.75)
    return l
def rough(ao,p,seed,N): return np.clip(.43+.05*noise(N,N/90,seed)+.035*noise(N,1.3,seed+1)+.18*(1-ao[...,0]),.2,.9)
def head(cfg):
    global TONE; TONE=np.array(cfg['tone'])
    d=L('head'); N=d['p'].shape[0]; HX,HY,HS=G['uvhead']; u,v=grid(N); u0=u/(HS*1.83)+HX; v0=v/HS+HY
    c=samp(src(cfg['skin'][0]),u0,v0,3); b=samp(src(cfg['skin'][1]),u0,v0,3); mixw=cfg['skin'][2]
    p=d['p']; ok=np.abs(p).sum(-1)<5.5; ao=d['ao']; l=skin(c*mixw+b*(1-mixw),ao,p,None,11); dark=l[ok].mean()<.11; st=cfg['style']; bd=cfg['beard']
    x=np.abs(p[...,0]); yf=-(p[...,1]-eye[1]); z=p[...,2]-eye[2]      # yf forward, z up from the eyes
    # flush on nose, cheeks, ears
    fl=np.exp(-((x-.045)/.022)**2-((z+.038)/.022)**2)*(yf>0)*.5+np.exp(-(x/.018)**2-((z+.035)/.015)**2)*(yf>.0)*.55+(x>.072)*(np.abs(z+.02)<.045)*.5
    l*=1-gaussian_filter(fl.astype(np.float32),N/300)[...,None]*np.array([.04,.24,.24])*(.35 if dark else 1)
    # buzz cut from the difference between the shaved and bare source skins
    jit=noise(N,N/700,77)*.0016
    front=.054+.30*np.maximum(0,x-.034)-3.2*np.maximum(0,x-.052)*(yf<.03)      # rounded hairline that drops at the temples
    line=np.where(yf>-.012,np.maximum(front,.0),.0); line=np.where(yf<-.012,np.clip(.012-(-.012-yf)*.95,-.062,1),line)
    low=np.where(yf>-.012,.013,.062)                                            # faded sides, crisp front
    hair=np.clip((z+jit-line)/low,0,1)**.8; hair*=~((x>.0735)&(z<.020)&(z>-.06)&(yf>-.055)); hair=gaussian_filter(hair.astype(np.float32),N/900)
    if st=='receding': hair*=ss(.060,.075,z+.25*np.maximum(0,.02-x))*(yf>-.03)+(yf<=-.03)
    if st=='fade': hair*=np.clip(.25+.9*ss(.030,.062,z),0,1)
    if st=='mohawk': hair*=.22+.78*(1-ss(.024,.034,x+jit))
    if st=='bald': hair*=.16 if dark else .22
    dots=noise(N,.62,21)*.75+noise(N,1.1,22)*.5; k=np.clip(hair*(.80+.17*dots),0,.97)
    hc=np.array(cfg['hair']); l=l*(1-k[...,None])+hc*k[...,None]
    # beard shadow
    jx=ss(-.030,-.052,z)*ss(-.055,-.012,yf)*(1-ss(.0,.004,z+.118)*0)*ss(-.135,-.115,z); lip=np.exp(-(x/.027)**4-((z+.074)/.0105)**2); must=np.exp(-(x/.026)**4-((z+.0605)/.007)**2)*(yf>.02)
    cheek=1-ss(.0,.012,z+.052-(x-.03)*.55)*(x>.022); be=np.clip(np.maximum(jx*cheek,must*.9),0,1)*(1-np.clip(lip*1.6,0,1)); be=gaussian_filter(be.astype(np.float32),N/220)
    chin_=(1-ss(.022,.034,x+noise(N,N/300,5)*.001))*ss(-.045,-.062,z)
    if bd=='none': be*=.07
    if bd=='goatee': be=be*.14+np.clip(np.maximum(must*.9,chin_*jx)*(1-np.clip(lip*1.6,0,1)),0,1)*.86
    if bd=='moustache': be=be*.10+np.clip(must*(1-np.clip(lip*1.6,0,1)),0,1)*.9
    gain={'full':(.95,.10),'goatee':(.85,.12),'moustache':(.85,.12)}.get(bd,(.75,.24)); base_={'full':.95,'goatee':.90,'moustache':.90}.get(bd,.30)
    be=np.clip(be,0,1)
    if bd=='full': be=np.clip(gaussian_filter(be.astype(np.float32),N/95)*1.25+noise(N,N/420,6)*.05*(be>.02),0,1)*(1-np.clip(lip*1.6,0,1))
    k=np.clip(base_+gain[1]*1.3*(noise(N,.62,31)*.8+noise(N,1.1,32)*.5),0,1)*be*gain[0]/.75; k=np.clip(k,0,.96); l=l*(1-(be*.12)[...,None]-(k*.80)[...,None])+hc*.8*(k*.80)[...,None]+np.array([.05,.055,.062])*(be*.05)[...,None]*(0 if dark else 1)
    # eyebrows: individual hairs laid along the brow ridge, positioned in 3D
    from scipy.spatial import cKDTree
    fr=np.argwhere(ok&(yf>.0)&(np.abs(z-.024)<.022)&(x<.075)); q=p[fr[:,0],fr[:,1]]; 
    lay=Image.new('L',(N*2,N*2)); dr=ImageDraw.Draw(lay)
    for s in(1,-1):
        t=cKDTree(np.c_[q[:,0]*s,q[:,2]-eye[2]]); keep=q[:,0]*s>0
        t=cKDTree(np.c_[q[keep,0]*s,q[keep,2]-eye[2]]); fk=fr[keep]
        for _ in range(620):
            a_=rng.random(); bx=.0125+.048*a_; bz=.0185+.0085*np.sin(min(1,a_*1.22)*np.pi*.62)-.010*max(0,a_-.72)*2.2; wd=.0042*(1-.92*a_**1.8)*min(1,.45+a_*4); bz+=rng.normal()*wd*.55
            an=np.radians(62*(1-a_)**1.6+ -8*a_+rng.normal()*13); Ln=.0065*(.75+rng.random()*.5)*(1-.45*a_**3)
            pts=[];
            for g in np.linspace(0,1,5): an2=an-g*.35; pts.append((bx+np.cos(an2)*Ln*g,bz+np.sin(an2)*Ln*g))
            _,i=t.query(pts); px=[(float(fk[j,1]*2+1),float(fk[j,0]*2+1)) for j in i]
            if max(abs(px[0][0]-px[-1][0]),abs(px[0][1]-px[-1][1]))<N*.12: dr.line(px,fill=int(150+rng.random()*90),width=2 if rng.random()<.5 else 3)
    br=np.asarray(lay.resize((N,N),Image.LANCZOS),np.float32)/255; br=np.clip(gaussian_filter(br,.6)*1.05,0,1); l=l*(1-br[...,None]*.9)+np.minimum(hc*1.1,l.mean((0,1))*.45)*br[...,None]*.9
    under=gaussian_filter(br,N/260); l*=1-.25*np.clip(under,0,1)[...,None]
    # dark lash line and slightly tired lids
    e=np.hypot((x-eye[0])/.0165,(z-.001)/.0068); lid=np.exp(-((e-1.0)/.16)**2)*(yf>.0)*ss(-.004,.002,z); l*=1-np.clip(lid,0,1)[...,None]*.62
    # old scar through the brow, lip tone
    sc=(1. if cfg.get('scar') else 0.)*np.exp(-((p[...,0]-.045-(z-.024)*.35)/.0008)**2)*(np.abs(z-.026)<.011)*(yf>0); l=l*(1-.45*sc[...,None])+np.array([.50,.31,.24])*.45*sc[...,None]
    li=np.exp(-(x/.024)**4-((z+.0735)/.0075)**2)*(yf>.02); l*=1-li[...,None]*np.array([.05,.30,.26])*(.55 if dark else 1)
    r=rough(ao,p,41,N); tz=np.exp(-(x/.02)**2)*(yf>.0)*.10+.05*ss(.02,.05,z)*(yf>0); r=np.clip(r-tz+hair*.28+be*.10-li*.08,.2,.95)
    return srgb(l),d['n'],r,ao
def body(cfg):
    global TONE; TONE=np.array(cfg['tone']); d=L('body'); N=d['p'].shape[0]; u,v=grid(N); m=cfg['skin'][2]; im=samp(src(cfg['skin'][0])*m+src(cfg['skin'][1])*(1-m),u,v,1); return srgb(skin(im,d['ao'],d['p'],None,51))
def text(s,size,font='/usr/share/fonts/truetype/dejavu/DejaVuSansCondensed-Bold.ttf'):
    f=ImageFont.truetype(font,size); b=f.getbbox(s); im=Image.new('L',(b[2]-b[0]+8,b[3]-b[1]+8)); ImageDraw.Draw(im).text((4-b[0],4-b[1]),s,font=f,fill=255); return np.asarray(im,np.float32)/255
def trunks(cfg):
    d=L('trunks'); p=d['p']; N=p.shape[0]; x,y,z=p[...,0],p[...,1],p[...,2]; cy=-.055; th=np.arctan2(x,-(y-cy)); wz=.219; band=z>wz-.063
    c=np.tile(np.array(cfg['trunks'][0],np.float32),(N,N,1)); red=np.array(cfg['trunks'][1]); gold=np.array(cfg['trunks'][2]); gold=gold if np.abs(gold-red).sum()>.05 else np.array(cfg['trunks'][0])*.0+np.clip(red*.35+.02,0,1)
    sd=np.abs(np.abs(th)-np.pi/2+0*z); stripe=(sd<.20)&~band; c[stripe]=red; c[(np.abs(sd-.215)<.022)&~band]=gold
    c[(z<-.178)]=red; c[(np.abs(z+.176)<.004)]=gold; c[band]=red*.9; c[np.abs(z-(wz-.063))<.004]=gold; c[z>wz-.006]=gold
    T=text(cfg['name'],160); H,W=T.shape; h=.036; w=h*W/H; s=th*.165; tu=(s/w+.5)*W; tv=(.5-(z-(wz-.034))/h)*H; m=map_coordinates(T,[tv,tu],order=1,cval=0)*band*(np.abs(th)<1.4); c=c*(1-m[...,None])+(np.array([.03,.03,.03]) if red.mean()>.3 else np.array([.85,.80,.70]))*m[...,None]
    # embroidered name on the leg
    c*=np.clip(d['ao'][...,:1],0,1)**.8; el=band*(np.sin(z*2*np.pi/.0045)*.5+.5); c*=1-.15*el[...,None]
    r=np.clip(.36+.10*band+.03*noise(N,2,5),.15,1); return srgb(c),d['n'],r,d['ao']

from cast_data import CAST
def tint(path,col,white=(.72,.70,.66)):
    a=lin(np.asarray(Image.open(path).convert('RGB'),np.float32)/255); sat=np.clip((a[...,0]-a[...,1])/np.maximum(a[...,0],.02)*1.25-.15,0,1)[...,None]; lum=(a[...,0]/.40)[...,None]; return srgb(a*(1-sat)+np.array(col)*lum*sat)
def put(n,a,size,q): Image.fromarray((np.clip(a,0,1)*255+.5).astype(np.uint8)).resize((size,size),Image.LANCZOS).save('/home/claude/game/cast/'+n+'.webp',quality=q,method=5)
if __name__=='__main__':
    import os; os.makedirs('/home/claude/game/cast',exist_ok=True); w=sys.argv[1:]
    for c in CAST:
        if w and c['id'] not in w: continue
        i=c['id']; rng=np.random.default_rng(5); put(i+'_head',head(c)[0],1536,86); put(i+'_body',body(c),1280,84); put(i+'_trunks',trunks(c)[0],1024,82); put(i+'_glove',tint('tx_glove_c.jpg',c['glove']),768,84); put(i+'_boot',tint('tx_boot_c.jpg',c['boot']),512,82); print(i,flush=True)
    for n in('head','body','trunks','boot','glove'):
        for k,q in(('n',90),('r',80)): Image.open(f'tx_{n}_{k}.jpg').save(f'/home/claude/game/cast/s_{n}_{k}.webp',quality=q,method=5)
    Image.open('tx_glove2_c.jpg').save('/home/claude/game/cast/s_glove2_c.webp',quality=86); Image.open('tx_eye_c.jpg').save('/home/claude/game/cast/s_eye_c.webp',quality=90)
