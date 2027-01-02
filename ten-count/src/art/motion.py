"""Real people, recorded: turns takes from the CMU motion-capture database into motion.bin and motion.json.
   python art/motion.py <folder of github.com/una-dinosauria/cmu-mocap>
   The data is free for research and commercial use. It was obtained from mocap.cs.cmu.edu; the database was created with funding from NSF EIA-0196217."""
import sys,os,json,numpy as np;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from bvh import read;from scipy.ndimage import gaussian_filter1d as G
D=sys.argv[1]+'/data/';HERE=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))+'/'
# kind: take, from, to (seconds)
CLIPS=dict(
  idle=[('77_02',.2,7.6),('40_10',.3,5.6),('40_11',.3,4.9),('18_08',2.5,9.3),('40_10',38.8,42.9)],                     # standing about, listening
  hip=[('40_10',12.5,18.4),('40_10',22,27.3),('40_11',17,24.5)],                                                       # a hand on the hip, waiting
  talk=[('19_08',1.2,16.4),('18_08',9.6,16.6)],                                                                        # explaining something
  argue=[('18_10',.6,14.4),('19_10',.2,13.2),('18_11',.7,15.4),('19_11',.2,15.2),('80_48',.6,8.6)],                    # having words
  box=[('17_10',3.2,5.9),('17_10',8.6,12.4),('17_10',14.3,16.9),('17_10',20.1,22.4),('13_17',34,36.8),('13_17',5.9,7.8)])   # boxers between punches
t=lambda M:np.swapaxes(M,-1,-2)
def ry(a):c,s,z,u=np.cos(a),np.sin(a),np.zeros_like(a),np.ones_like(a);return np.stack([c,z,s,z,u,z,-s,z,c],-1).reshape(len(a),3,3)
def yaw(M):return np.unwrap(np.arctan2(M[:,0,2],M[:,2,2]))
def quat(M):
    from scipy.spatial.transform import Rotation as Ro;q=Ro.from_matrix(M).as_quat()
    for i in range(1,len(q)):
        if q[i]@q[i-1]<0:q[i]*=-1
    return q
def euler(M):return np.degrees(np.stack([np.arctan2(M[:,0,2],M[:,2,2]),np.arcsin(np.clip(-M[:,1,2],-1,1)),np.arctan2(M[:,1,0],M[:,1,1])],-1))     # yaw, pitch, roll
def rows(P,R,H,fps=30):
    """one row per frame, seen from the way he faces: pelvis 3, pelvis turn 4, chest 4, head 4, then per arm: wrist from shoulder 3, elbow off the line 3, fingers 3, back of the hand 3. Lengths are in legs and arms"""
    I=t(H);v=lambda a:np.einsum('nij,nj->ni',I,a);leg=np.median(np.linalg.norm(P['LeftUpLeg']-P['LeftLeg'],axis=1)+np.linalg.norm(P['LeftLeg']-P['LeftFoot'],axis=1))
    mid=G((P['LeftFoot']+P['RightFoot'])/2,.22*fps,axis=0);pel=v(P['Hips']-mid)/leg;pel[:,1]=(P['Hips'][:,1]-np.percentile(P['Hips'][:,1],95))/leg
    o=[pel,quat(I@R['Hips']),quat(I@R['Spine1']),quat(I@R['Head'])]
    for s,x in(('Left',1),('Right',-1)):
        A,E,W=P[s+'Arm'],P[s+'ForeArm'],P[s+'Hand'];L=np.median(np.linalg.norm(E-A,axis=1)+np.linalg.norm(W-E,axis=1));d=(W-A);n=d/np.linalg.norm(d,axis=1,keepdims=True);e=E-A;e=e-n*(e*n).sum(1,keepdims=True)
        o+=[v(d)/L,v(e)/L,v(R[s+'Hand']@np.array([x,0,0.])),v(R[s+'Hand']@np.array([0,1.,0]))]
    return np.concatenate(o,1)
def tidy(X,kind):
    from scipy.spatial.transform import Rotation as Ro
    X[:,2]-=X[:,2].mean();sl=G(X[:,11:15],26,axis=0,mode='nearest');hd=Ro.from_quat(sl).inv()*Ro.from_quat(X[:,11:15])      # of the head only the nods and shakes: where he looks is up to the game
    q=hd.as_quat();X[:,11:15]=q*np.where(q[:,3:]<0,-1,1)
    for a in(3,7):
        R_=Ro.from_quat(X[:,a:a+4]);m=R_.mean()
        if kind=='box':R_=m.inv()*R_                                       # boxers: only how they move about their own guard
        elif a==7:R_=R_*Ro.from_euler('x',-(m.as_matrix()[1,2]*-57.3-6)*.7,degrees=True)*Ro.identity()             # nobody slouches much
        q=R_.as_quat()
        for i in range(1,len(q)):
            if q[i]@q[i-1]<0:q[i]*=-1
        X[:,a:a+4]=q if q[0,3]>0 else -q
    if kind=='box':X[:,:2]-=X[:,:2].mean(0);X[:,15:]-=X[:,15:].mean(0)
    return X
load={}
def take(c):
    if c not in load:load[c]=read(f'{D}{int(c.split("_")[0]):03d}/{c}.bvh')
    return load[c]
out=[];idx={};n0=0
for kind,L in CLIPS.items():
    idx[kind]=[]
    for c,a,b in L:
        P,_,_,R=take(c);a,b=int(a*30),int(b*30);P={k:x[a:b] for k,x in P.items()};R={k:x[a:b] for k,x in R.items()};y=yaw(R['Hips']);H=ry(G(y,36 if kind!='box' else 60,mode='nearest'));X=tidy(rows(P,R,H),kind);X=G(X,.7,axis=0,mode='nearest')
        out.append(X);idx[kind].append([n0,len(X)]);n0+=len(X);e=[euler(t(H)@R[k]).mean(0).round(1).tolist() for k in('Hips','Spine1','Head')];print(kind,c,len(X)/30,'mean turn of hips, chest, head',e,'weight shift',(np.ptp(X[:,0])*.87).round(3),'wrists',X[:,15:18].mean(0).round(2),X[:,27:30].mean(0).round(2))
X=np.concatenate(out);assert np.abs(X).max()<2;open(HERE+'motion.bin','wb').write((X*16384).round().astype(np.int16).tobytes())
# ---- walking: one average stride. 0 is the left heel touching down
N=32;cyc=[];sp=[]
for c in('07_01','07_02','08_02','35_01','16_15'):
    P,_,_,R=take(c);h=P['Hips'];d=h[-1]-h[0];a=np.full(len(h),np.arctan2(d[0],d[2]));H=ry(a);V=lambda x:np.einsum('nij,nj->ni',t(H),x);leg=.5*(np.median(np.linalg.norm(P['LeftUpLeg']-P['LeftLeg'],axis=1)+np.linalg.norm(P['LeftLeg']-P['LeftFoot'],axis=1))+np.median(np.linalg.norm(P['RightUpLeg']-P['RightLeg'],axis=1)+np.linalg.norm(P['RightLeg']-P['RightFoot'],axis=1)))
    X=rows(P,R,H);X[:,0]=G(V(h)[:,0],1)/leg;E=[euler(t(H)@R[k]) for k in('Hips','Spine1','Head')]
    ft=[]
    for s in('Left','Right'):
        an,to,en=P[s+'Foot'],P[s+'ToeBase'],P[s+'ToeBase_end'];q=V(to-an);pit=np.degrees(np.arctan2(-q[:,1],q[:,2]));pit=pit-np.median(pit[to[:,1]<np.percentile(to[:,1],45)]);ft.append(np.stack([pit,(to[:,1]-np.percentile(to[:,1],8))/leg,V(to)[:,2]/leg],1))
    z=[V(P[s+'Foot']-h)[:,2] for s in('Left','Right')];zl=G(z[0],1.5);hs=[i for i in range(2,len(zl)-2) if zl[i]>zl[i-1] and zl[i]>=zl[i+1] and zl[i]>.2]
    F=np.concatenate([X[:,:3],*E,X[:,15:21],X[:,27:33],*ft],1)
    for i,j in zip(hs,hs[1:]):
        if not 24<j-i<42:continue
        x=np.linspace(i,j,N+1)[:-1];C=np.stack([np.interp(x,np.arange(len(F)),F[:,k]) for k in range(F.shape[1])],1);lin=F[j]-F[i];C[:,0]-=lin[0]*np.arange(N)/N;C[:,0]-=C[:,0].mean();st=lin[26]
        for k in(26,29):C[:,k]=C[:,k]/st
        cyc.append(C);sp.append(np.linalg.norm(h[j]-h[i])/(j-i)*30);
    print(c,'strides',len(hs)-1)
C=np.mean(cyc,0);r=np.roll;h=N//2;S=lambda k,g:(C[:,k]+g*r(C[:,k],h))/2           # left and right averaged, so nobody limps
mid=dict(x=S(0,-1),y=S(1,1),hip=[S(3,-1),S(4,1),S(5,-1)],chest=[S(6,-1),S(7,1),S(8,-1)],head=[S(9,-1),S(10,1),S(11,-1)]);mid['y']=mid['y']-mid['y'].mean()
arm=[(C[:,12+k]+(-1 if k%3==0 else 1)*r(C[:,18+k],h))/2 for k in range(6)];pit=(C[:,24]+r(C[:,27],h))/2;lift=(C[:,25]+r(C[:,28],h))/2
def prog(z):       # where the foot is along its swing, 0 to 1
    z=z-np.arange(N)/N;return z
zl=C[:,26]-C[0,26];zr=C[:,29]-C[h,29];zr=r(zr,h);zr[:h]=zr[:h];zr=np.where(np.arange(N)<h,zr,zr+1) if zr[h]<zr[h-1]-.3 else zr;print('foot travel L',zl.round(2));print('foot travel R',zr.round(2))
walk=dict(n=N,speed=float(np.mean(sp)),**{k:np.round(v,4).tolist() for k,v in mid.items()},arm=np.round(arm,4).tolist(),pitch=pit.round(2).tolist(),lift=np.maximum(0,lift).round(4).tolist(),go=zl.round(4).tolist())
print('strides used',len(cyc),'speed',np.mean(sp).round(2));
for k in('x','y','pitch','lift'):print(k,np.round(walk[k],3).tolist())
for k in('hip','chest','head','arm'):print(k,[ [round(min(q),2),round(max(q),2)] for q in walk[k]])
json.dump(dict(w=X.shape[1],clips=idx,walk=walk),open(HERE+'motion.json','w'),separators=(',',':'));print('motion.bin',X.shape,os.path.getsize(HERE+'motion.bin'))
