import pickle,json,numpy as np,sys
sys.path.insert(0,'/home/claude/src/w')
G=pickle.load(open('/home/claude/src/w/geo.pkl','rb')); nm=G['names']; B=G['bones']; y=lambda a:np.stack([a[...,0],a[...,2],-a[...,1]],-1)
order=[];rest=[]
def add(n):
    if n in order: return
    if B[n]['parent']: add(B[n]['parent'])
    order.append(n)
for n in nm: add(n)
buf=b'';meta={'names':order,'parents':[order.index(B[n]['parent']) if B[n]['parent'] else -1 for n in order],'heads':[y(B[n]['head']).round(5).tolist() for n in order],'knuckle':y(G['knuckle']['L']).tolist(),'geo':{}}
def put(a):
    global buf
    while len(buf)%4: buf+=b'\0'
    o=len(buf); buf+=a.tobytes(); return [o,int(a.size)]
def pk(name,g,mirror=False):
    p=y(g['p']).astype(np.float32); n=y(g['n']); t=g['tri'].copy()
    if name!='glove': p[:,1]+=.833
    if mirror: p[:,0]*=-1; n[:,0]*=-1; t=t[:,::-1]
    m={'p':put(p),'n':put((n/np.maximum(np.linalg.norm(n,axis=1,keepdims=True),1e-6)*32767).astype(np.int16)),'uv':put(g['uv'].astype(np.float32)),'i':put(t.astype(np.uint16))}
    if 'w' in g:
        w=g['w'][:,[nm.index(k) for k in order]].copy()
        if mirror:
            sw=[order.index(k[:-1]+('R' if k[-1]=='L' else 'L')) if k[-2:] in('.L','.R') else i for i,k in enumerate(order)]; w=w[:,sw]
        j=np.argsort(-w,1)[:,:4]; q=np.take_along_axis(w,j,1); q/=q.sum(1,keepdims=True); m['j']=put(j.astype(np.uint8)); m['w']=put(q.astype(np.float32))
    meta['geo'][name if not mirror else name+'R']=m
for k in('head','body','trunks','boot','eye','glove'): pk(k,G['geo'][k])
pk('boot',G['geo']['boot'],True)
open('fighter.bin','wb').write(buf); json.dump(meta,open('fighter.json','w')); print(len(buf))
from PIL import Image
a=np.asarray(Image.open('/home/claude/src/w/tx_glove_c.jpg'),np.float32)/255; l=a.max(-1); red=(a[...,0]-a[...,1]).clip(0,1)[...,None]
b=np.dstack([a[...,0]*.10,a[...,0]*.24,a[...,0]*.80]); s=np.clip(red*2.2,0,1); Image.fromarray(((a*(1-s)+b*s)*255).clip(0,255).astype('uint8')).save('/home/claude/src/w/tx_glove2_c.jpg',quality=90)
