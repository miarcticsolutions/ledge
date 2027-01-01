from t2 import *; import pickle
from scipy.spatial import cKDTree
o,B=hires(2); n=len(o.data.vertices); c=np.empty(n*3); o.data.vertices.foreach_get('co',c); c=c.reshape(-1,3); X,Y,Zz=c.T  # blender: x, y(back+), z up ; metres
nav=.264; wz=nav-.045; cz=.012; hem=-.205
M=88  # verts around half (front centre -> side -> back centre)
def slice_r(z,cx,cy,sel,angs):
    s=sel&(np.abs(Zz-z)<.018); a=np.arctan2(X[s]-cx,-(Y[s]-cy)); r=np.hypot(X[s]-cx,Y[s]-cy); out=[]
    for t in angs:
        d=np.abs((a-t+np.pi)%(2*np.pi)-np.pi); q=r[d<.16]; out.append(q.max() if len(q) else np.nan)
    out=np.array(out); i=np.arange(len(out)); ok=~np.isnan(out); return np.interp(i,i[ok],out[ok])
trunkv=np.abs(X)<.24
V=[];F=[];UV=[]
ang=np.linspace(0,2*np.pi,2*M,endpoint=False)      # 0 front, + toward +x
from scipy.ndimage import gaussian_filter1d as g1
rows=22; zs=np.linspace(wz,cz,rows); cy=float(Y[(np.abs(Zz-.15)<.02)&trunkv].mean())
RT=g1(np.array([g1(slice_r(z,0,cy,trunkv,ang),5,mode='wrap') for z in zs]),3.5,axis=0,mode='nearest')
for j,z in enumerate(zs):
    r=RT[j]; t=j/(rows-1); ease=.006+.030*max(0,(t-.28)/.72)**.8
    rng=np.random.default_rng(3); pl=sum(np.cos(k*ang+rng.uniform(0,6))*a for k,a in((17,.5),(23,.45),(31,.35)))
    r=r+ease+.003*pl*np.clip((t-.2)/.4,0,1)*(.6+.4*np.sin(ang*3+1))
    for a,q in zip(ang,r): V.append((np.sin(a)*q,cy-np.cos(a)*q,z))
top=rows*2*M
def vid(j,i): return j*2*M+i%(2*M)
for j in range(rows-1):
    for i in range(2*M): F.append((vid(j,i),vid(j+1,i),vid(j+1,i+1),vid(j,i+1)))
# crotch bridge
K=14; last=(rows-1)*2*M; fr=np.array(V[last]); bk=np.array(V[last+M]); br=[]
for k in range(1,K):
    t=k/K; p=fr*(1-t)+bk*t; p[2]-=.05*np.sin(np.pi*t); br.append(len(V)); V.append(tuple(p))
legs=[]
LR=26
for s in(1,-1):
    loop=([last+(i if s>0 else (2*M-i)%(2*M)) for i in range(M+1)])+br[::-1]    # front->side->back->bridge
    legsel=(X*s>0)&(Zz<.05); prev=loop; ids=[loop]
    P0=np.array([V[i] for i in loop])
    zl=[cz-.02+(hem-cz+.02)*j/LR for j in range(LR+1)]; st=np.arctan2(-s*.75,.66); LL=len(loop); uu=np.linspace(0,2*np.pi,LL,endpoint=False)*(1 if s>0 else -1)
    CX=g1([X[legsel&(np.abs(Zz-z)<.02)].mean() for z in zl],4,mode='nearest'); CY=g1([Y[legsel&(np.abs(Zz-z)<.02)].mean() for z in zl],4,mode='nearest')
    RL=g1(np.array([g1(slice_r(z,CX[k],CY[k],legsel,(st+uu+np.pi)%(2*np.pi)-np.pi),5,mode='wrap') for k,z in enumerate(zl)]),4,axis=0,mode='nearest')
    for j in range(1,LR+1):
        t=j/LR; z=cz-.02+(hem-cz+.02)*t; ls=legsel&(np.abs(Zz-z)<.02); lx=CX[j]; ly=CY[j]
        a=np.arctan2((P0[:,0]-lx)*1,-(P0[:,1]-ly)); 
        a2=np.unwrap(a); L=len(loop); u=np.linspace(0,2*np.pi,L,endpoint=False)*(1 if s>0 else -1)
        # even angles starting at the inner front
        st=np.arctan2(-s*.75,.66); tgt=st+u; r=RL[j]+.024+.034*t+.003*(np.cos(u*7+s)+.8*np.cos(u*11+2))
        ring=np.c_[lx+np.sin(tgt)*r,ly-np.cos(tgt)*r,np.full(L,z)]
        w=min(1,t*2.6); w=w*w*(3-2*w); base=P0+np.c_[np.zeros(L),np.zeros(L),(z-P0[:,2])]; Pn=base*(1-w)+ring*w
        q=len(V); V+= [tuple(p) for p in Pn]; ids.append(list(range(q,q+L)))
    for A,C in zip(ids[:-1],ids[1:]):
        L=len(A)
        for i in range(L):
            f=(A[i],C[i],C[(i+1)%L],A[(i+1)%L]); F.append(f if s>0 else f[::-1])
    legs.append(ids)
V=np.array(V); t=mesh('tr',V,F); t.data.validate()
bpy.context.view_layer.objects.active=t; bpy.ops.object.select_all(action='DESELECT'); t.select_set(True)
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.normals_make_consistent(inside=False); bpy.ops.object.mode_set(mode='OBJECT')
co=None; nn=np.empty(len(V)*3); t.data.update(); t.data.vertices.foreach_get('normal',nn); nn=nn.reshape(-1,3); z=V[:,2]; band=.062
th=np.arctan2(V[:,0],-(V[:,1]-cy)); dn=np.clip((wz-band-z)/.10,0,1)
def ridge(ph,p=1.7): return ((np.cos(ph)+1)/2)**p-.35
w1=np.sin(z*17+V[:,0]*9)*.9+np.sin(z*31+1.3)*.35
f1=ridge(th*13+w1)*.0085*np.clip(dn*1.2,0,1)
f2=ridge(th*21-w1*1.6+1.1,2.2)*.005*np.clip(1.25-dn*.5,0,1)*np.clip((wz-band-z)/.02,0,1)   # gathers under the elastic
cx=np.abs(V[:,0]); diag=(z-cz)-(cx-.02)*.62; fr=np.exp(-((cx-.09)/.075)**2)*np.exp(-((z-cz-.02)/.07)**2)
f3=ridge(diag*150+np.sin(cx*40)*.8,2)*.0065*fr                                                    # tension lines from the crotch
R=V+nn*(f1*(1-.6*fr)+f2+f3)[:,None]
R[:,2]+=np.where(z<hem+.012,.004*np.sin(th*9),0)
FF=[tuple(p.vertices) for p in t.data.polygons]
pickle.dump(dict(V0=V,V=R,F=FF,rows=rows,M=M,K=K,LR=LR,legs=legs,wz=wz,band=band,hem=hem),open('trunks.pkl','wb'))
t.modifiers.clear(); t.data.vertices.foreach_set('co',R.ravel()); t.data.update(); s=t.modifiers.new('s','SUBSURF'); s.levels=s.render_levels=1
t.data.materials.append(material('tr',(.75,.73,.70),.33,Sheen_Weight=.4))
light((1.6,-1.6,1.9),(0,0,0),110,.6);light((-2,-.6,1.2),(0,0,0),70,.7,(.7,.85,1));light((1,2,1.2),(0,0,0),90,.7)
shot('/tmp/a.png',(0,-1.6,.25),(0,0,.02),50,(560,560)); shot('/tmp/b.png',(1.2,-1.,.3),(0,0,.02),50,(560,560)); shot('/tmp/c.png',(-.6,1.5,.3),(0,0,.02),50,(560,560))
from PIL import Image
q=Image.new('RGB',(1680,560));[q.paste(Image.open(f'/tmp/{c}.png').convert('RGB'),(i*560,0)) for i,c in enumerate('abc')];q.save('/tmp/s.png')
