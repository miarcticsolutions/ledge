import pickle,json,numpy as np,sys
sys.path.insert(0,'/home/claude/src/w'); from cast_data import CAST
G=pickle.load(open('/home/claude/src/w/geo.pkl','rb')); C=pickle.load(open('/home/claude/src/w/cast.pkl','rb')); M=json.load(open('fighter.json'))
y=lambda a:np.stack([a[...,0],a[...,2],-a[...,1]],-1); buf=b''; meta={}
e0=y(G['bones']['eye.L']['head'])
for c in CAST:
    if c.get('base'): continue
    r=C[c['id']]; m={'geo':{},'heads':[y(r['heads'][n]).round(5).tolist() for n in M['names']],'off':(y(r['heads']['eye.L'])-e0).round(4).tolist()}; m['off'][0]=0
    for k,(p,n) in r['geo'].items():
        d=y(p)-y(G['geo'][k]['p']); assert np.abs(d).max()<.5,(k,np.abs(d).max())
        q=(d/.5*32767).round().astype('<i2'); m['geo'][k]=[len(buf)]; buf+=q.tobytes()
        if k in('head','body'): nn=y(n); nn/=np.maximum(np.linalg.norm(nn,axis=1,keepdims=True),1e-6); m['geo'][k].append(len(buf)); buf+=(nn*32767).astype('<i2').tobytes()
        while len(buf)%4: buf+=b'\0'
    meta[c['id']]=m
open('cast.bin','wb').write(buf); json.dump(meta,open('cast.json','w'),separators=(',',':')); print(len(buf)/1e6,'MB')
o=[f"import {c['id']}_{k} from './cast/{c['id']}_{k}.webp';" for c in CAST for k in('head','body','trunks','glove','boot')]
o.append('export const SKINS={'+','.join(f"{c['id']}:{{"+','.join(f"{k}:{c['id']}_{k}" for k in('head','body','trunks','glove','boot'))+'}' for c in CAST)+'};')
open('cast_tex.js','w').write('\n'.join(o))
