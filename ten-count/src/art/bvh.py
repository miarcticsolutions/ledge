"""Reads a BVH take from the CMU motion-capture database (mocap.cs.cmu.edu, free for any use) and turns it into joint positions in metres, y up."""
import numpy as np
def read(path,fps=30):
    L=open(path).read().split('\n');names=[];par=[];off=[];ch=[];st=[];i=0;end=False
    while not L[i].startswith('MOTION'):
        s=L[i].split();i+=1
        if not s:continue
        if s[0] in('ROOT','JOINT'):names.append(s[1]);par.append(st[-1] if st else -1);st.append(len(names)-1);ch.append([])
        elif s[0]=='End':names.append(names[st[-1]]+'_end');par.append(st[-1]);st.append(len(names)-1);ch.append([])
        elif s[0]=='OFFSET':off.append([float(x) for x in s[1:4]])
        elif s[0]=='CHANNELS':ch[st[-1]]=s[2:]
        elif s[0]=='}':st.pop()
    ft=float(L[i+2].split()[2]);M=np.array([l.split() for l in L[i+3:] if l.strip()],float)[1:];M=M[::max(1,round(1/ft/fps))];n=len(M);P=np.zeros((n,len(names),3));R=np.zeros((n,len(names),3,3));o=0
    def rot(a,d):
        c,s=np.cos(np.radians(d)),np.sin(np.radians(d));z,u=np.zeros(n),np.ones(n);return np.stack({'X':[u,z,z,z,c,-s,z,s,c],'Y':[c,z,s,z,u,z,-s,z,c],'Z':[c,-s,z,s,c,z,z,z,u]}[a],-1).reshape(n,3,3)
    for j in range(len(names)):
        r=np.broadcast_to(np.eye(3),(n,3,3));t=np.array(off[j])[None].repeat(n,0)
        for c in ch[j]:
            v=M[:,o];o+=1
            if 'position' in c:t[:,'XYZ'.index(c[0])]=v
            else:r=r@rot(c[0],v)
        p=par[j];P[:,j]=t if p<0 else P[:,p]+np.einsum('nij,nj->ni',R[:,p],t);R[:,j]=r if p<0 else R[:,p]@r
    return {k:P[:,i]*.056444 for i,k in enumerate(names)},names,par,{k:R[:,i] for i,k in enumerate(names)}      # CMU units are inches over .45
