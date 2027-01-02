// How a person gets from one place to another: a route on the floor, feet that stay where they are planted, heel first, toes last.
// Shared by the boxer, the cornermen and the referee. Nobody glides: the body is carried by the steps.
import {V,Q,qe,sm,basis,clamp} from './fighter.js';
const R=Math.PI/180,wrap=a=>Math.atan2(Math.sin(a),Math.cos(a)),PUSH=.62;      // share of each cycle a foot spends on the floor
const keys=(x,k)=>{for(let i=1;i<k.length;i++)if(x<=k[i][0]){const u=sm(k[i-1][0],k[i][0],x);return k[i-1][1]+(k[i][1]-k[i-1][1])*u;}return k[k.length-1][1];};
// foot pitch through one cycle, degrees: lands on the heel, rolls flat, heel peels off, toes clear the floor
const ROLL=[[0,-17],[.10,0],[.36,0],[.60,44],[.72,34],[.88,-6],[1,-17]];
export class Walk{
  constructor(){this.pos=V();this.vel=V();this.face=0;this.turn=0;this.path=[];this.speed=1.1;this.phi=0;this.w=0;this.on=false;this.fresh=true;this.stand=[[.105,.02,8],[-.105,-.02,-8]];
    this.feet=[0,1].map(()=>({p:V(),a:V(),t:1,yaw:0,ya:0,lift:0,pitch:0,p0:0,in:false}));}
  place(x,z,face){this.pos.set(x,0,z);this.face=face;this.vel.set(0,0,0);this.path=[];this.turn=0;this.w=0;this.on=false;this.fresh=true;}
  go(pts,speed=1.15){this.path=pts.map(p=>V(p[0],0,p[1]));this.speed=speed;}
  get moving(){return this.path.length>0||this.vel.length()>.08;}
  left(){let d=0,a=this.pos;for(const b of this.path){d+=a.distanceTo(b);a=b;}return d;}
  // look: the way he wants to face when he is not walking that way. side: keep facing it while he moves (a referee never turns his back)
  update(dt,look,{s=1,side=false}={}){
    const last=this.path.length===1;let want=V();
    if(this.path.length){const d=this.path[0].clone().sub(this.pos),L=d.length();if(L<(last?.04:.30))this.path.shift();else want=d.setLength(Math.min(this.speed,last?.16+L*1.9:9));}
    const a=want.sub(this.vel),mx=(this.path.length?1.9:2.8)*dt;if(a.length()>mx)a.setLength(mx);this.vel.add(a);this.pos.addScaledVector(this.vel,dt);
    const sp=this.vel.length(),dir=sp>.02?this.vel.clone().divideScalar(sp):V(Math.sin(this.face),0,Math.cos(this.face));
    const aim=side||sp<.22?look:Math.atan2(dir.x,dir.z),dy=wrap(aim-this.face);
    if(this.fresh)this.face=look;else{const to=Math.abs(dy)>.20||sp>.22||this.turning?clamp(dy*3.6,-2.9,2.9):0;this.turning=Math.abs(dy)>.05&&(this.turning||Math.abs(dy)>.20);this.turn+=(to-this.turn)*(1-Math.exp(-7*dt));this.face+=this.turn*dt;}
    const cs=Math.cos(this.face),sn=Math.sin(this.face),at=(x,z)=>V(this.pos.x+(x*cs+z*sn)*s,0,this.pos.z+(z*cs-x*sn)*s),F=this.feet;
    const home=this.stand.map(q=>at(q[0],q[1]));
    if(this.fresh){F.forEach((f,k)=>{f.p.copy(home[k]);f.yaw=this.face+this.stand[k][2]/57.3;f.t=1;f.in=false;f.lift=f.pitch=0;});this.fresh=false;}
    const walking=sp>.24&&(this.path.length>0||sp>.4);this.w+=((walking?1:0)-this.w)*(1-Math.exp(-(walking?5:6.5)*dt));
    const stride=clamp(.46+.66*sp,.62,1.55)*s*(side?.82:1),fwd=dir.x*sn+dir.z*cs;       // fwd: 1 when he walks the way he faces, 0 sideways, -1 backwards
    if(walking&&!this.on){this.on=true;const k=dir.dot(F[0].p.clone().sub(this.pos))<dir.dot(F[1].p.clone().sub(this.pos))?0:1;this.phi=PUSH+.13-k*.5+1;F.forEach(f=>f.in=false);}
    if(!walking&&this.on){this.on=false;F.forEach((f,k)=>{if(f.in){f.t=.45;f.a.copy(f.p);f.ya=f.yaw;f.in=false;}});}
    if(this.on){const rate=sp/stride;this.phi+=rate*dt;
      F.forEach((f,k)=>{const p=(this.phi+k*.5)%1;f.ph=p;let peel=0;
        if(p>=PUSH){if(!f.in){f.in=true;f.a.copy(f.p);f.ya=f.yaw;f.t=1;f.p0=p;}const u=(p-f.p0)/(1-f.p0),e=sm(0,1,u),x=this.stand[k][0]*(side?.95:.62);
            const to=at(x,0).addScaledVector(this.vel,(1-p)/rate).addScaledVector(dir,stride*PUSH*.5);f.p.lerpVectors(f.a,to,e);f.yaw=f.ya+wrap(this.face+this.stand[k][2]*.8/57.3-f.ya)*e;f.lift=Math.sin(Math.PI*Math.pow(u,.8))*.042*s;}
        else{f.in=false;f.lift=0;peel=side?0:clamp((this.pos.clone().sub(f.p).dot(dir)/s-.20)/.15,0,1)*46*Math.max(0,fwd);}        // however the step began, the heel comes up once the body has moved on past the foot
        f.pitch+=((r=>peel>0?Math.max(peel,r):r)(keys(p,ROLL)*(side?.30:1)*Math.max(.25,fwd)*clamp(sp/1.0,.35,1.1))-f.pitch)*(1-Math.exp(-30*dt));});}
    else F.forEach((f,k)=>{const o=F[1-k],yaw=this.face+this.stand[k][2]/57.3,off=f.p.distanceTo(home[k]),yd=wrap(yaw-f.yaw);
        if(f.t>=1&&o.t>=1&&(off>.055*s||Math.abs(yd)>.30)&&(off>=o.p.distanceTo(home[1-k])-.01||Math.abs(yd)>.30)){f.t=0;f.a.copy(f.p);f.ya=f.yaw;}
        if(f.t<1){f.t=Math.min(1,f.t+dt/.36);const e=sm(0,1,f.t);f.p.lerpVectors(f.a,home[k],e);f.yaw=f.ya+wrap(yaw-f.ya)*e;f.lift=Math.sin(f.t*Math.PI)*.030*s;}else f.lift=0;
        f.pitch+=(Math.sin(f.t*Math.PI)*12-f.pitch)*(1-Math.exp(-18*dt));});
    const T=Math.PI*2*this.phi,w=this.w;
    this.body={bob:-.016*Math.cos(2*(T-.38))*w,sway:.020*Math.cos(T-1.95)*w,yaw:-7*Math.cos(T)*w*Math.max(.2,fwd),roll:2.2*Math.sin(T-.2)*w,swing:Math.cos(T)*w*clamp(sp/1.15,0,1.2)*(side?.35:1),lean:(1.5+2*sp)*w*fwd,w,sp};
  }
}
// stands the legs on the feet that the walk has planted.
export function legs(B,W,pq,M){
  for(let k=0;k<2;k++){const e=k?'.R':'.L',f=W.feet[k],L=B.limb[k],ya=(f.yaw-W.face)/R,fq=qe(ya,f.pitch),ball=M(f.p);ball.y=L.toe+f.lift/B.s+(f.pitch<0?Math.sin(-f.pitch*R)*.165:0);
    const an=ball.clone().add(V(0,0,.085).applyQuaternion(qe(ya))).sub(L.ball.clone().applyQuaternion(fq)),HP=B.pos('upperleg01'+e).clone(),d=an.clone().sub(HP);let D=d.length();const mx=(L.M1+L.M2)*.9975;B.slip=Math.max(0,D-mx);if(D>mx){d.setLength(mx);an.copy(HP).add(d);D=mx;}d.normalize();
    const a=(L.M1*L.M1-L.M2*L.M2+D*D)/(2*D),h=Math.sqrt(Math.max(0,L.M1*L.M1-a*a)),pl=V(k?-.08:.08,0,1).applyQuaternion(qe(ya*.7));pl.addScaledVector(d,-pl.dot(d)).normalize();
    const K=HP.clone().addScaledVector(d,a).addScaledVector(pl,h),n=d.clone().cross(pl).multiplyScalar(-1),qt=basis(K.clone().sub(HP),n).multiply(L.rt),qk=basis(an.clone().sub(K),n).multiply(L.rs);
    B.set('upperleg01'+e,pq.clone().slerp(qt,.88));B.pos('upperleg02'+e);B.set('upperleg02'+e,qt);B.pos('lowerleg01'+e);B.set('lowerleg01'+e,qk);B.pos('lowerleg02'+e);B.set('lowerleg02'+e,qk);B.pos('foot'+e);B.set('foot'+e,fq);B.pos('toe1-1'+e);B.set('toe1-1'+e,f.pitch>0?qe(ya):fq);}}
export function write(B){const inv=Q();for(let i=0;i<B.bones.length;i++){const p=B.par[i],q=B.bones[i].quaternion;if(p<0){q.copy(B.G[i]);B.bones[i].position.copy(B.P[i]);}else q.copy(inv.copy(B.G[p]).invert().multiply(B.G[i]));}}
