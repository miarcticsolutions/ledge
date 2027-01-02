// Recorded people. Short takes of real men standing, talking, arguing and boxing, and one average stride (art/motion.py, from mocap.cs.cmu.edu).
import {V,Q,clamp} from './fighter.js';import bin from './motion.bin';import data from './motion.json';
const W=data.w,A=(()=>{const b=bin.slice().buffer;return new Int16Array(b);})(),K=1/16384,N=data.walk.n;
// one value of the average stride. ph: 0 is the left heel touching down, 1 the next time it does
export const stride=(a,ph)=>{const x=((ph%1)+1)%1*N,i=x|0,u=x-i,g=k=>a[(k+N)%N],p0=g(i-1),p1=g(i),p2=g(i+1),p3=g(i+2);return p1+.5*u*(p2-p0+u*(2*p0-5*p1+4*p2-p3+u*(3*(p1-p2)+p3-p0)));};
export const GAIT=data.walk;
const QS=[3,7,11];
class Take{constructor(kind,not,free){const L=data.clips[kind];let i;do i=Math.random()*L.length|0;while(L.length>1&&L[i]===not);this.c=L[i];this.flip=free&&Math.random()<.5;this.len=(this.c[1]-1)/30;this.t=this.len>9?Math.random()*(this.len-7):0;this.r=new Float32Array(W);}
  read(dt){this.t+=dt;const x=clamp(this.t*30,0,this.c[1]-1.001),i=x|0,u=x-i,a=(this.c[0]+i)*W,o=this.r;for(let k=0;k<W;k++)o[k]=(A[a+k]+(A[a+W+k]-A[a+k])*u)*K;
    if(this.flip){o[0]*=-1;for(const q of QS){o[q+1]*=-1;o[q+2]*=-1;}for(let k=0;k<12;k++){const l=o[15+k],m=k%3?1:-1;o[15+k]=o[27+k]*m;o[27+k]=l*m;}}return o;}}
// Plays takes one after the other, each melting into the next. Left and right are swapped half the time, so nothing looks repeated.
export class Motion{
  constructor(free=true){this.free=free;this.a=this.b=null;this.u=1;this.kind='';this.held=0;this.o={pel:V(),hip:Q(),chest:Q(),nod:Q(),arm:[0,1].map(()=>({w:V(),e:V(),f:V(),b:V()}))};}
  update(dt,kind,{fade=.65,rate=1}={}){this.held+=dt;
    if(!this.a){this.a=new Take(kind,null,this.free);this.kind=kind;}
    else if(this.u>=1&&((kind!==this.kind&&this.held>.35)||this.a.t>this.a.len-fade*rate)){this.b=this.a;this.a=new Take(kind,this.b.c,this.free);this.kind=kind;this.u=0;this.held=0;}
    const p=this.a.read(dt*rate);let r=p;if(this.u<1){this.u=Math.min(1,this.u+dt/fade);const e=this.u*this.u*this.u*(this.u*(6*this.u-15)+10),q=this.b.read(dt*rate);r=this.m??=new Float32Array(W);for(let k=0;k<W;k++)r[k]=q[k]+(p[k]-q[k])*e;for(const a of QS){let d=0;for(let k=0;k<4;k++)d+=p[a+k]*q[a+k];if(d<0)for(let k=0;k<4;k++)r[a+k]=-q[a+k]+(p[a+k]+q[a+k])*e;}}
    const o=this.o;o.pel.set(r[0],r[1],r[2]);o.hip.set(r[3],r[4],r[5],r[6]).normalize();o.chest.set(r[7],r[8],r[9],r[10]).normalize();o.nod.set(r[11],r[12],r[13],r[14]).normalize();
    for(let k=0;k<2;k++){const a=o.arm[k],i=15+k*12;a.w.set(r[i],r[i+1],r[i+2]);a.e.set(r[i+3],r[i+4],r[i+5]);a.f.set(r[i+6],r[i+7],r[i+8]);a.b.set(r[i+9],r[i+10],r[i+11]);}return o;}}
// keeps a hand or a glove outside the body. c: middle of the trunk at that height, a and b: half its width and depth
export function clear(p,c,a,b){const B=.14,x=p.x-c.x,z=p.z-c.z+B,r=Math.hypot(x/a,z/(b+B));if(r<1.12&&r>1e-4){const t=(r<.9?1:1+(r-.9)*.545)/r;if(t>1){p.x=c.x+x*t;p.z=c.z-B+z*t;}}return p;}
