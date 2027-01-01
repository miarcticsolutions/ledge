from sculpt import *; from pv import *; import pickle,json; from cast_data import CAST; from scipy.spatial import cKDTree
import math
G=pickle.load(open('geo.pkl','rb')); y=lambda a:np.stack([a[...,0],a[...,2],-a[...,1]],-1)
def macro(c):
    v,vt,f,ft,fg=load_obj(D+'3dobjs/base.obj'); v=v.copy()
    for r,w in c['race'].items(): target(v,f'macrodetails/{r}-male-young',w)
    m1=(c['muscle']-.5)*2; W=c['weight']; wt=dict(minweight=max(0,1-W*2),averageweight=1-abs(W*2-1),maxweight=max(0,W*2-1))
    for mn,mw in(('averagemuscle',1-m1),('maxmuscle',m1)):
        for wn,ww in wt.items():
            if ww<=0: continue
            target(v,f'macrodetails/universal-male-young-{mn}-{wn}',mw*ww); target(v,f'macrodetails/proportions/male-young-{mn}-{wn}-idealproportions',mw*ww*.8)
            target(v,f'macrodetails/height/male-young-{mn}-{wn}-{"maxheight" if c["height"]>0 else "minheight"}',mw*ww*abs(c['height'])*.30)
    k=.45+.55*min(1,c['defn']+.1)
    body=[(n,w*k) for n,w in BX if n.split('/')[0] in('torso','stomach','armslegs','neck')]
    for n,w in body+[(n,w*1.0) for n,w in c['face']]:
        try: target(v,n,w)
        except FileNotFoundError: print('missing',n)
    return v,f,ft,fg
def surf(v,f,fg,defn):
    reset(); B,_=skeleton(v); F=[q for q,g in zip(f,fg) if g=='body']; o=mesh('b',YZ(v),F); m=o.modifiers.new('s','SUBSURF'); m.levels=m.render_levels=1; bpy.context.view_layer.objects.active=o; bpy.ops.object.modifier_apply(modifier='s')
    me=o.data; n=len(me.vertices); c=np.empty(n*3); me.vertices.foreach_get('co',c); c=c.reshape(-1,3); nn=np.empty(n*3); me.vertices.foreach_get('normal',nn); nn=nn.reshape(-1,3)
    P=np.stack([c[:,0],c[:,2],-c[:,1]],-1)*10; N=np.stack([nn[:,0],nn[:,2],-nn[:,1]],-1); c=c+nn*(disp(P,N,B)*defn)[:,None]*.1
    nb=13380; nb=max(max(q) for q in F)+1; a=mesh('a',c[:nb],F); vn=np.empty(nb*3); a.data.vertices.foreach_get('normal',vn); return c[:nb],vn.reshape(-1,3)
def mhclo(path,v):
    rows=[];sc={};on=False
    for l in open(path):
        s=l.split()
        if not s: continue
        if s[0] in('x_scale','y_scale','z_scale'): sc[s[0][0]]=(int(s[1]),int(s[2]),float(s[3]))
        elif s[0]=='verts': on=True
        elif on and s[0][0].isdigit(): rows.append([float(x) for x in s])
        elif on: break
    S=np.array([abs(v[sc[c][0],i]-v[sc[c][1],i])/sc[c][2] for i,c in enumerate('xyz')])
    return np.array([v[int(r[0])] if len(r)==1 else sum(v[int(r[k])]*r[3+k] for k in range(3))+np.array(r[6:9])*S for r in rows])
v0,vt,f,ft,fg=boxer(); b0,n0=surf(v0,f,fg,1.); t=cKDTree(b0); E0=YZ(mhclo(D+'eyes/high-poly/high-poly.mhclo',v0)); te=cKDTree(E0)
ix={k:t.query(G['geo'][k]['p']) for k in('head','body')}; print({k:q[0].max() for k,q in ix.items()})
near={k:t.query(G['geo'][k]['p'],k=14) for k in('trunks','boot')}; ie=te.query(G['geo']['eye']['p']); print('eye',ie[0].max())
skip=np.array(G['names']); 
out={}
for c in CAST:
    if c.get('base'): continue
    v,_,_,_=macro(c); b,n=surf(v,f,fg,c['defn']); dl=b-b0; r={}
    for k in('head','body'): r[k]=(b[ix[k][1]],n[ix[k][1]])
    for k in('trunks','boot'):
        d,i=near[k]; w=np.exp(-(d/(d[:,:1]+(.03 if k=='trunks' else .012)))**2*2); w/=w.sum(1,keepdims=True); g=G['geo'][k]; r[k]=(g['p']+(dl[i]*w[...,None]).sum(1),g['n'])
    # keep the cloth outside the body
    tb=cKDTree(b); P=r['trunks'][0].copy()
    for _ in range(4):
        q,i=tb.query(P,k=6); w=1/(q+1e-3); w/=w.sum(1,keepdims=True); nb_=(n[i]*w[...,None]).sum(1); nb_/=np.linalg.norm(nb_,axis=1,keepdims=True); sd=((P-(b[i]*w[...,None]).sum(1))*nb_).sum(1); P+=nb_*np.clip(.009-sd,0,.02)[:,None]
    r['trunks']=(P,r['trunks'][1])
    r['eye']=(YZ(mhclo(D+'eyes/high-poly/high-poly.mhclo',v))[ie[1]],G['geo']['eye']['n'])
    B,_=skeleton(v); floor=r['boot'][0][:,2].min(); base=G['geo']['boot']['p'][:,2].min(); sh=base-floor
    r={k:(p+[0,0,sh],q) for k,(p,q) in r.items()}; H={k:YZ(B[k]['head'])+[0,0,sh] for k in G['names']}
    out[c['id']]=dict(geo=r,heads=H); print(c['id'],'head top',round(r['head'][0][:,2].max()-base,3),'eye',round(H['eye.L'][2]-base,3))
print('base',G['geo']['head']['p'][:,2].max()-base); pickle.dump(out,open('cast.pkl','wb'))
