import * as THREE from 'three';import {Motion,clear} from './motion.js';
export const V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z), Q=()=>new THREE.Quaternion(), D2R=Math.PI/180, clamp=THREE.MathUtils.clamp;
const X=V(1,0,0),Y=V(0,1,0),Zx=V(0,0,1);
export const qe=(yaw,pitch=0,roll=0)=>Q().setFromEuler(new THREE.Euler(pitch*D2R,yaw*D2R,roll*D2R,'YXZ'));
// second-order spring: gives every joint weight and follow-through
export class Spring{constructor(n,f=4,z=.8){this.x=new Float32Array(n);this.v=new Float32Array(n);this.f=f;this.z=z;}
  to(t,dt,f=this.f,z=this.z){const w=f*6.283,n=Math.max(1,Math.ceil(dt/.006)),h=dt/n;for(let k=0;k<n;k++)for(let i=0;i<this.x.length;i++){this.v[i]+=(w*w*(t[i]-this.x[i])-2*z*w*this.v[i])*h;this.x[i]+=this.v[i]*h;}return this.x;}
  kick(d){for(let i=0;i<d.length;i++)this.v[i]+=d[i];}}
export function basis(d,n){const y=d.clone().normalize(),x=n.clone().addScaledVector(y,-n.dot(y)).normalize(),z=x.clone().cross(y);return Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x,y,z));}

// Body language of each punch. Yaw is in degrees: negative brings his left side forward, positive his right.
//  hip/spine yaw, forward lean, side bend, pelvis x/y/z shift, rear heel lift
// bend: elbow angle at contact (180 is straight). He steps to whatever range gives that angle, so an arm is never crammed or over-stretched.
// ctrl: how far the path bows away from a straight line. elbow: where the elbow points. up: where the back of the hand faces at contact
// carry: how much the turning chest swings the fist sideways before the arm unfolds
// turn: when in the punch the fist turns over. lunge: how far he travels in with it. follow: where the fist carries on after contact. back: seconds to bring it home
export const PUNCH={
  jab:     {arm:0,tell:{hip:4,sp:5,lean:2,side:1,p:[0,-.018,-.02],heel:18},hit:{hip:-8,sp:-20,lean:3,side:2,p:[.005,-.025,.04],heel:38},bend:160,ctrl:[.012,-.012,0],elbow:[.5,-1,0],up:[.3,1,0],turn:.45,ease:1.5,carry:.2,time:.16,hand:[.088,-.075,.150],follow:[0,0,.015],lunge:.07,back:.24,pow:.8},
  cross:   {arm:1,tell:{hip:-8,sp:-9,lean:2,side:2,p:[-.03,-.03,-.03],heel:10},hit:{hip:44,sp:30,lean:6,side:-5,p:[.03,-.045,.04],heel:58},bend:157,ctrl:[-.012,-.016,0],elbow:[-.5,-1,0],up:[-.3,1,0],turn:.45,ease:1.35,carry:.2,time:.19,hand:[-.080,-.080,.125],follow:[0,-.01,.02],lunge:.08,back:.30,pow:1.15},
  hook:    {arm:0,tell:{hip:24,sp:24,lean:6,side:-7,p:[.04,-.055,.0],heel:15},hit:{hip:-2,sp:-8,lean:4,side:3,p:[-.015,-.03,.05],heel:42},bend:96,ctrl:[.085,.0,.0],elbow:[1,.10,-.35],up:[.1,1,.1],turn:.0,ease:1.35,carry:.4,time:.22,hand:[.165,-.085,.135],follow:[-.11,-.005,-.015],lunge:.07,back:.34,pow:1.25},
  uppercut:{arm:1,tell:{hip:-10,sp:-14,lean:9,side:9,p:[-.035,-.10,.0],heel:12},hit:{hip:38,sp:24,lean:-1,side:-4,p:[.02,-.02,.06],heel:60},bend:80,ctrl:[-.01,-.17,.035],elbow:[-.25,-1,-.15],up:[-.08,-.45,.9],turn:.0,ease:1.35,carry:.25,time:.22,hand:[-.125,-.315,.15],follow:[.01,.085,-.02],lunge:.07,back:.34,pow:1.3}
};
// how he ends up on the canvas: flat on his back, head rolled to one side, one leg long and one knee fallen outward
export const LIE={pel:.070,pitch:-88.5,spine:-1,head:-15,headYaw:38,headRoll:-4,foot:[[.17,.072,.985],[-.31,.070,.80]],splay:[-34,58],knee:[[.35,1,0],[-1,.10,0]]};
export const sm=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
// eased keyframes: [time,value] pairs
const keys=(x,k)=>{for(let i=1;i<k.length;i++)if(x<=k[i][0]){const u=sm(k[i-1][0],k[i][0],x);return k[i-1][1]+(k[i][1]-k[i-1][1])*u;}return k[k.length-1][1];};

const WRIST=5;       // degrees a laced and taped cuff lets the wrist tilt; more than this and the forearm comes through it
const ORIGIN=V(),GLOVE=.098,LEAN=.21;   // how far his face sits ahead of his hips in stance
const TALL=0.8779;   // leg length of the fighter the stance was tuned on
/* Proportions. The sculpted bodies came out 64 cm across the shoulders on a 1.75 m man; a muscular boxer is about 50. This brings the shoulder joints in to "joint" of
   his height, takes the bulk off the shoulder and upper arm, tapers the back with it, and gives the waist a little back. Works on the resting body, so every pose follows. */
export const BUILD={joint:.211,drop:.010,bulk:.24,arm:.09,waist:.07};
export function build(names,heads,tall,B=BUILD){                   // heads: joints at the height of the skin
  const armBone=names.map(n=>/^(upperarm|lowerarm|wrist|finger|metacarpal)/.test(n)?1:/^shoulder01/.test(n)?.6:0),at=n=>heads[names.indexOf(n)],A=at('upperarm01.L'),E=at('lowerarm01.L'),hip=at('spine05')[1],xs=A[0],dx=Math.max(0,xs-B.joint*tall/2),dy=B.drop,ax=V(E[0]-A[0],E[1]-A[1],E[2]-A[2]),L=ax.length(),q=V();ax.divideScalar(L);
  return{heads:heads.map((h,k)=>armBone[k]?[h[0]-Math.sign(h[0])*dx*armBone[k],h[1]-dy*armBone[k],h[2]]:h),
    skin(p,g){const sk=g.attributes.skinIndex,sw=g.attributes.skinWeight;
      for(let i=0,v=0;i<p.length;i+=3,v++){let w=0;for(let k=0;k<4;k++)w+=armBone[sk.getComponent(v,k)]*sw.getComponent(v,k);const sg=Math.sign(p[i])||1;let x=Math.abs(p[i]),y=p[i+1],z=p[i+2];
        // the shoulder and arm get slimmer around their own bone
        if(w>.01){q.set(x-A[0],y-A[1],z-A[2]);const t=q.dot(ax);q.addScaledVector(ax,-t);const c=w*sm(-.10,-.02,t)*(B.arm+(B.bulk-B.arm)*(1-sm(L*.15,L*.62,t)))*(1-sm(L*.80,L*1.05,t));x-=q.x*c;y-=q.y*c;z-=q.z*c;if(t<.02)y-=(y-A[1])*.20*w*(y>A[1]?1:0);}
        // ribs and back taper in with the joints, the waist fills out
        const up=sm(A[1]-.24,A[1]-.04,y),in_=Math.max(w,up*sm(.045,xs,x)),mid=sm(hip-.02,hip+.07,y)*(1-sm(A[1]-.30,A[1]-.16,y))*(1-w);
        x=x*(1+B.waist*mid)-dx*in_;y-=dy*Math.max(w,sm(.07,xs,x)*up);p[i]=sg*x;p[i+1]=y;p[i+2]=z;}}};}
export class Fighter{
  constructor(rig){
    this.names=rig.names;this.par=rig.parents;this.ix=Object.fromEntries(rig.names.map((n,i)=>[n,i]));
    this.bones=rig.names.map(n=>{const b=new THREE.Bone();b.name=n;return b;});this.bones.forEach((b,i)=>{const p=this.par[i];if(p>=0)this.bones[p].add(b);});
    this.root=new THREE.Group();this.root.add(this.bones[0]);this.G=this.names.map(Q);this.style={slip:.5,pace:1};this.puff=[0,0];this.setHeads(rig.heads);
    this.s=1;this.hip=new Spring(7,2.6,.85);this.sp=new Spring(3,3,.8);this.hd=new Spring(3,3.2,.42);this.hp=new Spring(3,3,.6);
    this.hand=[0,1].map(()=>new Spring(3,4.2,.82));this.ret=[null,null];this.adv=0;this.hv=V();this.tilt=[1,1];this.up=[V(.8,-.1,.58),V(-.8,-.1,.58)];this.gl=[0,1].map(()=>({q:Q(),pos:V(),fwd:V(0,1,0)}));this.dodge=new Spring(3,2.4,.95);
    this.home=V();this.yaw=0;this.feet=[0,1].map(()=>({p:V(),from:V(),to:V(),t:1,yaw:0,lift:0}));this.goal=V();this.goalT=0;this.dg=[0,0,0];this.dgT=1;this.ev={t:9,d:0,to:[0,0,0]};
    this.t=0;this.act=null;this.blink=1;this.wince=0;this.fall=0;this.fallV=0;this.win=0;this.fresh=true;this.heel=[14,24];this.guard=[V(),V()];this.look=V();
  }
  // joint positions differ from man to man
  setHeads(heads){
    this.reachOf={};
    this.H=heads.map(h=>V(h[0],h[1]+.833,h[2]));this.P=this.H.map(h=>h.clone());this.bones.forEach((b,i)=>{const p=this.par[i];b.position.copy(this.H[i]);if(p>=0)b.position.sub(this.H[p]);});
    const H=n=>this.H[this.ix[n]];
    this.limb=[0,1].map(k=>{const s=k?'.R':'.L',a=H('upperarm01'+s),e=H('lowerarm01'+s),w=H('wrist'+s),h=H('upperleg01'+s),kn=H('lowerleg01'+s),f=H('foot'+s),t=H('toe1-1'+s);
      const an=e.clone().sub(a).cross(w.clone().sub(e)).normalize(),ln=V(1,0,0);
      return{s,L1:a.distanceTo(e),L2:e.distanceTo(w),ru:basis(e.clone().sub(a),an).invert(),rf:basis(w.clone().sub(e),an).invert(),ud:e.clone().sub(a).normalize(),
        M1:h.distanceTo(kn),M2:kn.distanceTo(f),rt:basis(kn.clone().sub(h),ln).invert(),rs:basis(f.clone().sub(kn),ln).invert(),ball:t.clone().sub(f),toe:t.y};});
    this.tall=this.limb[0].M1+this.limb[0].M2;this.legs0??=null;
  }
  // where the punching shoulder will be at contact, and how far from it the fist should land
  range(name){return this.reachOf[name]??=(()=>{const A=PUNCH[name],b=A.hit,L=this.limb[A.arm],sg=A.arm?-1:1,e=A.arm?'.R':'.L',f=L.L2+GLOVE;
    this.P[0].set(b.p[0],.872+(this.tall-TALL)+b.p[1],.01+b.p[2]);const pq=qe(-34+b.hip,2);this.set('root',pq);const qs=this.spine(pq,qe(b.sp-2,16+b.lean,b.side));
    this.pos('clavicle'+e);this.set('clavicle'+e,qs.clone().multiply(qe(-sg*22,0,sg*17)));this.pos('shoulder01'+e);this.set('shoulder01'+e,this.G[this.ix['clavicle'+e]]);
    return{SH:this.pos('upperarm01'+e).clone(),D:Math.sqrt(L.L1*L.L1+f*f-2*L.L1*f*Math.cos(A.bend*D2R))};})();}
  spine(pq,sd){const qs=pq.clone().multiply(sd);[['spine05',.12],['spine04',.32],['spine03',.55],['spine02',.78],['spine01',1]].forEach(([n,w])=>{this.pos(n);this.G[this.ix[n]].slerpQuaternions(pq,qs,w);});return qs;}
  strike(name){this.act={name,...PUNCH[name],phase:'tell',t:0};}
  // gets his head out of the way: weight drops over one hip, the knees bend, or he rocks back off his front foot
  evade(kind,side){this.ev={t:0,...({slip:{d:.34,to:[.155*side,-.075,.01]},duck:{d:.40,to:[.05*side,-.30,.03]},pull:{d:.34,to:[.02*side,-.02,-.20]}}[kind])};}
  impact(dir,power,zone){ // dir in model space, unit
    const p=.35+power, y=zone==='body'?.25:1;
    this.hd.kick([dir.x*620*p*y,-dir.z*-0-(dir.y*560+(-dir.z)*360)*p*y,-dir.x*300*p*y]);     // yaw, pitch, roll (deg/s)
    this.hp.kick([dir.x*1.0*p*y,dir.y*.55*p*y,dir.z*1.25*p*y]); this.sp.kick([dir.x*170*p,dir.z*(zone==='body'?-200:150)*p,-dir.x*90*p]);
    this.hip.kick([0,0,0,dir.x*.35*p,-.25*p,dir.z*.5*p,0]); this.wince=Math.min(1,.45+power); if(power>.45&&zone!=='body')this.goal.z-=.10*power;
  }
  limbs(k,S,W,pole){const L=this.limb[k],d=W.clone().sub(S);let D=d.length();const mx=(L.L1+L.L2)*.992,mn=.12;if(D>mx||D<mn){d.setLength(clamp(D,mn,mx));W.copy(S).add(d);D=d.length();}
    d.divideScalar(D);const a=(L.L1*L.L1-L.L2*L.L2+D*D)/(2*D),h=Math.sqrt(Math.max(0,L.L1*L.L1-a*a));const p=pole.clone().addScaledVector(d,-pole.dot(d)).normalize(),E=S.clone().addScaledVector(d,a).addScaledVector(p,h),n=p.clone().cross(d);
    return {E,n,u:E.clone().sub(S).normalize(),f:W.clone().sub(E).normalize()};}
  set(n,q){this.G[this.ix[n]].copy(q);}
  pos(n){const i=this.ix[n],p=this.par[i];if(p<0)return this.P[i];return this.P[i].copy(this.H[i]).sub(this.H[p]).applyQuaternion(this.G[p]).add(this.P[p]);}
  // o: {eye player's head (world), dist, guard, state, target, fightin, dt}
  update(dt,o){
    this.t+=dt;const t=this.t,s=this.s,ko=o.ko,A=this.act;this.fallV+=((ko?1:0)-0)*dt; if(!ko){this.fall=Math.max(0,this.fall-dt*1.2);}else this.fall=Math.min(1,this.fall+dt/1.55);
    this.win+=((o.win?1:0)-this.win)*(1-Math.exp(-4*dt));
    // ---- footwork: pick a spot, then let the feet chase it one at a time
    if((this.goalT-=dt)<0&&!ko){this.goalT=.7+Math.random()*1.5;this.goal.set((Math.random()-.5)*(o.fight?.26:.10),0,(Math.random()-.5)*.09);}
    const at=o.spot||ORIGIN,want=V(this.goal.x+.075*s,0,-o.dist-LEAN*s+this.goal.z).applyAxisAngle(Y,-(o.ang||0)).add(at);   // dist is face to face
    // he steps to the range that suits the punch: long for straights, close for hooks and uppercuts
    const go=A&&!ko&&o.aim&&(A.phase!=='recover'||A.t<.12);if(go){const r=this.range(A.name),y=(o.aim.y-.05)/s-r.SH.y,x=r.SH.x+(A.name==='hook'?-.05:0),need=(r.SH.z+Math.sqrt(Math.max(.04,r.D*r.D-x*x-y*y)))*s+.15;
      this.adv=clamp(Math.hypot(o.aim.x-want.x,o.aim.z-want.z)-need,-.26,.55)-(A.phase==='tell'?A.lunge:0);}else this.adv*=Math.exp(-5*dt);
    if(this.adv){const d=V((o.aim||o.eye).x-want.x,0,(o.aim||o.eye).z-want.z).normalize();want.addScaledVector(d,this.adv);}
    if(this.fresh){this.home.copy(want);}
    if(this.fresh)this.hv.set(0,0,0);if(!ko){const w=2/(go?(A.phase==='tell'?.15:.065):o.amble?.62:.30),x=w*dt,k=1/(1+x+.48*x*x+.235*x*x*x);       // eases in and out: a body has weight, it cannot start at full speed
      for(const a of['x','z']){const d=this.home[a]-want[a],q=(this.hv[a]+w*d)*dt;this.hv[a]=(this.hv[a]-w*q)*k;this.home[a]=want[a]+(d+q)*k;}}
    // walking in, or standing about in his corner: the walk carries him, upright, gloves low
    const W_=o.walk,wk=W_&&W_.body,u_=this.upr=this.fresh?(W_?1:0):(this.upr||0)+((W_?1:0)-(this.upr||0))*(1-Math.exp(-(W_?3.2:4.2)*dt));if(W_){this.home.copy(W_.pos);this.hv.copy(W_.vel);this.adv=0;}
    const to=o.eye.clone().sub(this.home);let yw=Math.atan2(to.x,to.z);yw=clamp(yw,-.9,.9);this.yaw=W_?W_.face:this.yaw+(yw-this.yaw)*(this.fresh?1:1-Math.exp(-5*dt));
    this.root.position.copy(this.home);this.root.rotation.y=this.yaw;this.root.scale.setScalar(s);
    const iq=Q().setFromAxisAngle(Y,-this.yaw),M=p=>p.clone().sub(this.home).applyQuaternion(iq).divideScalar(s);   // world to model space
    // ---- slips and weaves
    if((this.dgT-=dt)<0){const r=Math.random()<.25+.75*this.style.slip?Math.random()*(1-.26*this.style.slip):.99;this.dgT=(.5+Math.random()*1.3)*(1.25-.6*this.style.slip);this.dg=!o.fight||A||ko?[0,0,0]:r<.30?[.09,-.035,0]:r<.60?[-.09,-.035,0]:r<.74?[0,-.13,.02]:[(Math.random()-.5)*.05,-.01,0];if(r>=.6&&r<.74)this.dgT=.42;}
    this.ev.t+=dt;const ev=this.ev.t<this.ev.d&&!A&&!ko,out=this.ev.t<this.ev.d+.30,dg=this.dodge.to(ev?this.ev.to:A?[0,0,0]:this.dg,dt,ev?4.6:out?2.8:2.4,ev?.9:.95);
    // ---- recorded people: how he stands and talks in his corner, and how a boxer never quite keeps still behind his guard
    const IQ=Q(),leg=this.tall,on=(this.say_=(this.say_||0)*Math.exp(-dt*3.2)+((o.talk||0)>.1?dt*10:0))>.6,idle=this.iw=this.fresh?(wk?1:0):(this.iw||0)+((wk?u_*(1-wk.w):0)-(this.iw||0))*(1-Math.exp(-5*dt)),nf=this.nf=(this.nf??1)+((Math.hypot(o.eye.x-this.home.x,o.eye.z-this.home.z)<1.6?.5:1)-(this.nf??1))*(1-Math.exp(-2*dt)),m=wk||idle>.004?(this.mo??=new Motion()).update(dt,on&&!o.touch?'argue':'idle'):null,bx=(this.bx??=new Motion()).update(dt,'box',{fade:.4,rate:.9+.25*this.style.pace});
    this.bw=this.fresh?0:(this.bw||0)+((o.fight&&!o.calm&&!A&&!ko&&!wk?1:0)-(this.bw||0))*(1-Math.exp(-(A?9:3)*dt));const bw=this.bw*(1-this.fall);
    // ---- body targets
    const go_=A&&A.phase==='strike',mix=(a,z,u)=>{const l=(x,y)=>x+(y-x)*u;return{hip:l(a.hip,z.hip),sp:l(a.sp,z.sp),lean:l(a.lean,z.lean),side:l(a.side,z.side),p:a.p.map((v,i)=>l(v,z.p[i])),heel:l(a.heel,z.heel)};};
    const ph=A?(A.phase==='tell'?A.tell:go_?mix(A.tell,A.hit,sm(-.05,.62,A.t/A.time)):A.t<.05?A.hit:null):null,pt=go_?mix(A.tell,A.hit,sm(.08,.85,A.t/A.time)):ph,bs=pt||{sp:0,lean:0,side:0},b=ph||{hip:0,sp:0,lean:0,side:0,p:[0,0,0],heel:0},f=A&&A.phase==='strike'?1.7/A.time:A&&A.phase==='tell'?3.0:A?2.9:ev?6.5:out?4:2.5;
    const bn=o.fight||o.idle?1:.4,bp=(this.beat=(this.beat||0)+dt*11.2*this.style.pace),br=Math.sin(t*(o.tired?4.2:2.6)),tired=o.tired||0;
    const h=this.hip.to([-34*(1-u_)+b.hip,2,0,b.p[0]+dg[0]*.55,b.p[1]+dg[1]*.75-tired*.02+u_*(this.H[0].y-.016-.872-(this.tall-TALL)),b.p[2]+dg[2]*.6,b.heel],dt,wk?6:f,.85);
    const sp=this.sp.to([(bs.sp-2)*(1-u_),16*(1-u_)+2*u_+bs.lean+tired*4+dg[1]*-60+Math.min(0,dg[2])*120,bs.side-dg[0]*150],dt,f,.8);
    const bob=Math.sin(bp)*.007*bn*(1-u_)*(wk?1-wk.w:1)+(wk?wk.bob-.012*u_*wk.w:0)+(m?-.010*idle+clamp(m.pel.y,-.07,0)*leg*idle:0)+bx.pel.y*leg*.5*bw,sway=Math.sin(bp*.5)*.008*bn*(1-u_)+(wk?wk.sway:0)+(m?m.pel.x*leg*.75*idle:0)+bx.pel.x*leg*.5*bw;
    const hx=this.hp.x;let pel=V(h[3]+sway+hx[0]*.5,.872+(this.tall-TALL)+h[4]+bob,h[5]+.01+hx[2]*.4+(m?m.pel.z*leg*.6*idle*nf:0)+bx.pel.z*leg*.5*bw),pq=qe(h[0]+Math.sin(bp*.5)*2*bn*(1-u_),h[1],0).multiply(IQ.clone().slerp(bx.hip,.5*bw));
    if(m)pq.multiply(IQ.clone().slerp(m.hip,.85*idle*nf));if(wk)pq.multiply(qe(wk.yaw,wk.pitch,wk.roll));
    // ---- knockdown: legs go, he drops onto the canvas on his back
    const F=this.fall,down=sm(.30,.84,F),fx=down,lie=sm(.60,.88,F);
    if(F>0){const k0=sm(0,.18,F),base=pel.clone();
      pel.set(THREE.MathUtils.lerp(base.x,.02,down),keys(F,[[0,base.y],[.28,base.y-.20],[.64,.150],[.71,.172],[.80,LIE.pel],[1,LIE.pel]]),keys(F,[[0,base.z],[.28,base.z-.06],[.64,-.40],[.84,-.47],[1,-.47]]));
      pq=Q().slerpQuaternions(pq,qe(-7,0,0),down).multiply(qe(0,keys(F,[[0,0],[.28,6],[.64,-42],[.84,LIE.pitch],[1,LIE.pitch]]),3*lie));}
        this.P[0].copy(pel);this.set('root',pq);
    const sd=qe(sp[0]*(1-lie),F>0?keys(F,[[0,sp[1]],[.28,sp[1]+12],[.62,30],[.80,LIE.spine-3],[.88,LIE.spine],[1,LIE.spine]])+br*.7:sp[1]+br*.7,sp[2]*(1-down)).multiply(IQ.clone().slerp(bx.chest,.5*bw));if(m)sd.premultiply(IQ.clone().slerp(m.hip,.85*idle*nf).invert().multiply(IQ.clone().slerp(m.chest,idle*nf)));if(wk)sd.multiply(qe(wk.cy-wk.yaw,wk.cp-wk.pitch+wk.lean,wk.cr-wk.roll));const qs=this.spine(pq,sd);
    // ---- head: eyes on the player, chin down, snaps when hit
    const hd=this.hd.to([0,0,0],dt),hp=this.hp.to([0,0,0],dt),n1=this.pos('neck01').clone(),em=M(o.eye),ld=em.clone().sub(n1.clone().add(V(0,.17,.05))),ly=clamp(Math.atan2(ld.x,ld.z)/D2R,-35,35),lp=clamp(-Math.atan2(ld.y,Math.hypot(ld.x,ld.z))/D2R,-25,25);
    let qh=qe(ly*.8+clamp(hd[0],-62,62)+(A&&A.phase==='strike'?0:0),lp*.6+7+clamp(hd[1],-46,34),clamp(hd[2],-28,28)+sp[2]*.35);if(m)qh.multiply(IQ.clone().slerp(m.nod,.85*idle));if(bw>.01)qh.multiply(IQ.clone().slerp(bx.nod,.6*bw));
    if(F>0)qh=qh.clone().slerp(qs.clone().multiply(qe(LIE.headYaw*sm(.45,.95,F),keys(F,[[0,0],[.25,20],[.66,24],[.80,LIE.head-5],[.87,LIE.head+6],[.95,LIE.head],[1,LIE.head]]),LIE.headRoll*lie)),sm(.05,.3,F));
    ['neck01','neck02','neck03','head'].forEach((n,i)=>{this.pos(n);this.G[this.ix[n]].slerpQuaternions(qs,qh,[.3,.55,.8,1][i]);});
    this.wince=Math.max(0,this.wince-dt*2.2);if((this.blink-=dt)<-.13)this.blink=1.4+Math.random()*3;
    const lid=Math.max(this.blink<0?1:0,this.wince>.25?1:this.wince*3,F>.25?.97:F*3.4,.0+tired*.16),jaw=Math.max(this.wince*13,Math.sin(Math.min(1,F*1.3)*3.14)*12+lie*3.5,(o.tired?2+br*1.5:0),A&&A.phase==='strike'?3:0,(o.talk||0)*11);
    this.pos('jaw');this.set('jaw',qh.clone().multiply(qe(0,jaw)));
    const eq=qe(clamp(ly*.2,-8,8),clamp(lp*.4-7,-12,10));for(const e of['.L','.R']){const pf=this.puff[e==='.R'?1:0],lid0=lid,lid_=Math.max(lid0,pf);this.pos('eye'+e);this.set('eye'+e,qh.clone().multiply(eq));this.pos('orbicularis03'+e);this.set('orbicularis03'+e,qh.clone().multiply(qe(0,lid_*31-2)));this.pos('orbicularis04'+e);this.set('orbicularis04'+e,qh.clone().multiply(qe(0,-Math.max(lid,pf*1.5)*9)));}
    const hc=V(0,.052,.03).applyQuaternion(qh).add(this.P[this.ix.head]);this.headM=hc;                                      // centre of the skull
    // ---- arms
    const hg=[V(.090,-.074,.170),V(-.078,-.090,.138)],lg=[V(.155,-.355,.235),V(-.145,-.345,.175)];
    for(let k=0;k<2;k++){const sg=k?-1:1,e=k?'.R':'.L',mine=A&&A.arm===k,open=o.guard==='low'||(o.guard==='left'&&k===1)||(o.guard==='right'&&k===0)||(mine&&A.phase==='recover'&&A.t>.26&&A.last);
      this.pos('clavicle'+e);const reach=mine&&(A.phase==='strike'||(A.phase==='recover'&&A.t<.06))?1:0,cl=this.cl??=[0,0];cl[k]+=(reach-cl[k])*(1-Math.exp(-22*dt));
      this.set('clavicle'+e,qs.clone().multiply(qe(-sg*(18*cl[k]+4),0,sg*(14*cl[k]+3+br*.6)*(1-F))));this.pos('shoulder01'+e);this.set('shoulder01'+e,this.G[this.ix['clavicle'+e]]);
      const SH=this.pos('upperarm01'+e).clone();
      // where the glove wants to be, and how the fist is turned
      const op=this.op??=[0,0],oq=this.oq??=[0,0];if(this.fresh||mine)op[k]=oq[k]=open?1:0;else{oq[k]+=((open?1:0)-oq[k])*(1-Math.exp(-24*dt));op[k]+=(oq[k]-op[k])*(1-Math.exp(-24*dt));}      // dropping or lifting a hand starts gently
      const fl=qe(ly*.6);let g=hg[k].clone().lerp(lg[k],op[k]).add(V(Math.sin(bp*.5+k*1.7)*.008,Math.sin(bp+k)*.007+br*.004,Math.sin(bp*.5+k)*.006)).applyQuaternion(fl).add(hc),pole=V(sg*.42,-1,-.12).applyQuaternion(pq.clone().slerp(Q(),.5)),fw=V(-sg*.10,.93,.36).lerp(V(-sg*.12,.42,.9),op[k]),up=V(sg*.80,-.10,.58).lerp(V(sg*.75,.55,-.3),op[k]),fr=mine&&A.phase==='recover'?5.6:k?4.0:4.6;
      const AL=this.limb[k].L1+this.limb[k].L2;if(bw>.01&&!open){const d=bx.arm[k].w.clone().multiplyScalar(AL*.5*bw);g.add(d.multiplyScalar(1/(1+d.length()*9)));}
      if(!open&&!mine&&o.brace)g.z+=.03;
      if(u_>.01&&!mine){const sw=wk?wk.sw[k]:0,low=V(sg*.215,-.515+.03*Math.abs(sw),.150+.13*sw).add(hc),tg=this.tg??=[0,0];tg[k]+=((on&&m?1:0)-tg[k])*(1-Math.exp(-3.5*dt));      // gloves low while he walks, and talking with his hands when he talks
        if(m){const a=m.arm[k],w=a.w.clone().multiplyScalar(AL).add(SH),e=w.clone().lerp(SH,.5).addScaledVector(a.e,AL),f=w.clone().sub(e).normalize();low.add(V(a.w.x*.15,(a.w.y+.95)*.12,a.w.z*.15).multiplyScalar(idle*(1-tg[k])));w.addScaledVector(f,GLOVE);if(w.y<hc.y-.16)clear(w,pel,.30,.25);low.lerp(w,tg[k]*idle);pole.lerp(a.e.clone().addScaledVector(V(sg*.35,-.5,-.6),.08).normalize(),tg[k]*idle);}
        g.lerp(low,u_);fw.lerp(V(-sg*.20,-.15,1),u_);up.lerp(V(sg*.85,.45,0),u_);fr=3+2.5*tg[k];}
      if(o.touch){const q=M(o.touch);q.x+=sg*.062;g.copy(q);fw=V(-sg*.10,.18,1);up=V(sg*.25,1,0);fr=2.4;}
      if(mine&&A.phase==='tell'){g=V(...A.hand).applyQuaternion(fl).add(hc);fr=3.4;const r=sm(.15,.8,A.t/.45);
        if(A.name==='uppercut'){fw=V(0,.45,.9);up.lerp(V(-.2,-.75,.6),r);pole=V(-.35,-1,-.5);}if(A.name==='hook'){pole.lerp(V(1,-.25,-.35),r);fw=V(-.45,.6,.65);up.lerp(V(.55,.8,.1),r);}}
      if(this.win>.02){g.lerp(V(sg*.34,.62+Math.sin(t*6+k)*.03,.05).add(hc),this.win);pole.lerp(V(sg,-.3,.3),this.win);}
      const sr=this.hand[k];if(this.fresh){sr.x.set([g.x,g.y,g.z]);sr.v.fill(0);}
      let glove;
      if(mine&&A.phase==='strike'){
        // hips, then shoulders, then the fist. It starts from a place fixed to his chest, so the turning body carries it before the arm unfolds
        const T=M(o.target),lag=.025,u=clamp((A.t-lag)/(A.time-lag),0,1),e2=Math.pow(u,A.ease),over=clamp((A.t-A.time)/.07,0,1),iqs=qs.clone().invert();
        if(!A.c0){A.c0=(this.sh&&!this.fresh?this.gl[k].pos.clone().sub(this.sh[k]).applyQuaternion(this.qs.clone().invert()):V(...sr.x).sub(SH).applyQuaternion(iqs));A.q0=qs.clone();A.up0=this.up[k].clone();A.pole0=(this.pole??=[pole.clone(),pole.clone()])[k].clone();}
        const c0=A.c0.clone().applyQuaternion(A.q0.clone().slerp(qs,A.carry)).add(SH);glove=c0.lerp(T,e2).addScaledVector(V(...A.ctrl).applyQuaternion(fl),4*e2*(1-e2)).addScaledVector(V(...A.follow).applyQuaternion(fl),over);
        const tv=sm(A.turn,1,u),pv=sm(0,.5,u);pole=A.pole0.clone().normalize().lerp(V(...A.elbow).normalize(),pv);up=A.up0.clone().lerp(V(...A.up),tv);fw=null;
        this.ret[k]={t:0,d:A.back,pole:pole.clone(),live:true};}
      else{if(F>0){
          // arms drop, trail the body on the way down, then flop onto the canvas: one thrown out, one by his side
          const limp=sm(0,.30,F),rest=k?V(-.27,0,.40):V(.47,0,-.13);rest.add(SH);rest.y=.088;
          const trail=V(sg*.30,-.30+.34*sm(.3,.6,F),.30).add(SH);
          g.lerp(trail,limp).lerp(rest,sm(.66,.90,F));g.y=Math.max(.088,g.y);fr=F>.66?4.6:3.0;
          pole.lerp(V(sg,-.5,-.3),limp).lerp(k?V(-1,-.05,-.1):V(.15,-.05,1),lie);const al=g.clone().sub(SH).normalize();fw.normalize().lerp(al,limp);up.lerp(k?V(-.8,.5,.2):V(.1,-1,.25),lie);}
        const x=sr.to([g.x,g.y,g.z],dt,fr,F>.66?.95:.8);if(F>0&&x[1]<.082){x[1]=.082;sr.v[1]*=-.25;}glove=V(x[0],x[1],x[2]);
        // bringing it back: along the line it went out on, elbow dropping under the fist, not through empty space
        const r=this.ret[k];if(r&&F===0){if(r.live){r.live=false;r.c=this.gl[k].pos.clone().sub(this.sh[k]).applyQuaternion(this.qs.clone().invert());}r.t+=dt;r.g??=g.clone();g=r.g.lerp(g,1-Math.exp(-12*dt)).clone();const q=sm(0,1,r.t/r.d);
          if(q>=1)this.ret[k]=null;else{glove=r.c.clone().applyQuaternion(qs).add(SH).lerp(g,q);pole.lerp(r.pole,1-sm(0,.7,r.t/r.d));fw=null;}
          for(let i=0;i<3;i++){const nx=glove.getComponent(i);sr.v[i]=clamp((nx-sr.x[i])/Math.max(dt,.004),-4,4)*.6;sr.x[i]=nx;}}}
      // and ahead of the shoulder, or a folded arm has nowhere to go when he turns
      if(!(mine&&A.phase==='strike')&&F<.3){const d=glove.clone().sub(SH),low=clamp(-d.y/.2,0,1),n=.175+.045*low,z=d.z-n;glove.z+=(Math.sqrt(z*z+.0016)-z)*.5*(1-F/.3);}
      // keep gloves out of his own face
      {const d=glove.clone().sub(hc);const r=.178*sm(-.12,0,d.z);if(F<.3&&d.length()<r){d.setLength(r);glove.copy(hc).add(d);}}
      // the glove follows the forearm; the wrist can only tilt so far
      const off=GLOVE,L=this.limb[k],lim=WRIST*D2R,fw_=this.fw??=[V(0,1,.3),V(0,1,.3)],aw=fw?1:0;if(fw){if(this.tilt[k]<.02||this.fresh)fw_[k].copy(fw).normalize();else fw_[k].lerp(fw.normalize(),1-Math.exp(-12*dt)).normalize();}this.tilt[k]=this.fresh?aw:this.tilt[k]+(aw-this.tilt[k])*(1-Math.exp(-(aw?9:28)*dt));
      const hand=f=>{if(this.tilt[k]<.01)return f.clone();const w=fw_[k].clone(),a=f.angleTo(w);return a<1e-4?f.clone():f.clone().lerp(w,Math.min(.38,lim/a)*this.tilt[k]).normalize();};
      {const q=(this.pole??=[V(),V()])[k],n=pole.clone().normalize();if(this.fresh||!q.lengthSq())q.copy(n);else q.lerp(n,1-Math.exp(-(mine&&A.phase==='strike'?34:14)*dt)).normalize();pole=q.clone();}      // the elbow swings round, it never flips
      let gd=(glove.clone().sub(SH)).clone().normalize(),W=glove.clone().addScaledVector(gd,-off),I=this.limbs(k,SH,W,pole);
      for(let i=0;i<7;i++){gd=hand(I.f);W=glove.clone().addScaledVector(gd,-off);I=this.limbs(k,SH,W,pole);}   // settle the wrist so the glove lands exactly where aimed
      const qu=basis(I.u,I.n).multiply(L.ru),qf=basis(I.f,I.n).multiply(L.rf);
      const base=this.G[this.ix['clavicle'+e]],swing=Q().setFromUnitVectors(L.ud.clone().applyQuaternion(base),I.u).multiply(base);
      this.set('upperarm01'+e,swing.clone().slerp(qu,.45));this.pos('upperarm02'+e);this.set('upperarm02'+e,qu);this.pos('lowerarm01'+e);this.set('lowerarm01'+e,qf);this.pos('lowerarm02'+e);this.set('lowerarm02'+e,qf);this.pos('wrist'+e);this.set('wrist'+e,qf);
      // the forearm rolls at a human speed, from wherever it was to where the punch wants the knuckles
      const gf=hand(I.f),U_=this.up[k];up.normalize();const tu=up.clone().addScaledVector(gf,-up.dot(gf)),sure=Math.min(1,tu.length()*2.2);tu.normalize();
      if(this.fresh)U_.copy(tu);else{U_.addScaledVector(gf,-U_.dot(gf)).normalize();const an=Math.atan2(U_.clone().cross(tu).dot(gf),U_.dot(tu)),st=clamp(an*(1-Math.exp(-(mine&&A.phase==='strike'?34:12)*dt))*sure,-26*dt,26*dt);U_.applyAxisAngle(gf,st);}
      const gx=gf.clone().cross(U_).normalize(),gu=gx.clone().cross(gf),G=this.gl[k];G.q.setFromRotationMatrix(new THREE.Matrix4().makeBasis(gx,gu,gf.clone().negate()));
      G.pos.copy(W).addScaledVector(gf,off);(this.sh??=[V(),V()])[k].copy(SH);
    }
    (this.qs??=Q()).copy(qs);
    // ---- legs
    const base=[V(.15,0,.255),V(-.14,0,-.235)],yaws=[-16,-58],qr=Q().setFromAxisAngle(Y,this.yaw);
    for(let k=0;k<2;k++){const e=k?'.R':'.L',ft=this.feet[k],L=this.limb[k],piv=k&&A&&A.phase==='strike'&&A.arm===1?34:0,want=base[k].clone();
      const ww=want.multiplyScalar(s).applyQuaternion(qr).add(this.home);
      if(this.fresh){ft.p.copy(ww);ft.t=1;}
      const wf=W_&&W_.feet[k];if(wf){ft.p.copy(wf.p);ft.t=1;ft.yaw=(wf.yaw-W_.face)*57.3;}this.wb??=[0,0];this.wb[k]=wf?(this.fresh?1:this.wb[k]+(1-this.wb[k])*(1-Math.exp(-6*dt))):ft.t<1?this.wb[k]*(1-ft.t):this.wb[k];
      const other=this.feet[1-k];if(!wf&&ft.t>=1&&!ko&&other.t>=.75&&ft.p.distanceTo(ww)>(A&&A.phase==='strike'&&k===0?.03:.055)){ft.t=0;ft.from.copy(ft.p);}
      if(ft.t<1){ft.t=Math.min(1,ft.t+dt/(A&&A.phase==='strike'?.13:.17));const u=ft.t;ft.p.lerpVectors(ft.from,ww,u*u*(3-2*u));ft.lift=Math.sin(u*3.14)*.032;}else ft.lift=0;if(wf)ft.lift=wf.lift/s+Math.max(0,Math.sin(-wf.pitch/57.3))*.165;
      if(!wf){ft.yaw+=(yaws[k]+piv-ft.yaw)*(1-Math.exp(-14*dt));if(this.fresh)ft.yaw=yaws[k];}
      const hl=wf?wf.pitch:(this.heel[k]+(k?h[6]*.75:0)+Math.sin(bp+k)*4*bn)*(1-this.wb[k]),bq=qe(ft.yaw),fq=qe(ft.yaw,hl),ball=M(ft.p);ball.y=.049+ft.lift;ball.add(V(0,0,.085*this.wb[k]).applyQuaternion(bq));
      const an=ball.clone().sub(L.ball.clone().applyQuaternion(fq));if(F>0){const u=sm(k?.26:.34,k?.86:.80,F),q=LIE.foot[k],r=V(q[0],q[1],pel.z+q[2]*(L.M1+L.M2));an.lerp(r,u);an.y+=Math.sin(u*3.14)*(k?.07:.10);fq.slerp(qe(0,0,LIE.splay[k]).multiply(qe(0,-74)),u);bq.slerp(fq,u);}const HP=this.pos('upperleg01'+e).clone();const d=an.clone().sub(HP);let Dn=d.length(),mx=(L.M1+L.M2)*.996;if(Dn>mx){d.setLength(mx);an.copy(HP).add(d);Dn=mx;}d.normalize();
      const a=(L.M1*L.M1-L.M2*L.M2+Dn*Dn)/(2*Dn),hh=Math.sqrt(Math.max(0,L.M1*L.M1-a*a)),pl=V(k?-.12:.10,0,1).applyQuaternion(qe(ft.yaw*.8));if(F>0)pl.lerp(V(0,1,.4),sm(.2,.5,F)).lerp(V(...LIE.knee[k]),sm(.62,.92,F));pl.addScaledVector(d,-pl.dot(d)).normalize();
      const K=HP.clone().addScaledVector(d,a).addScaledVector(pl,hh),n=d.clone().cross(pl).multiplyScalar(-1);
      const qt=basis(K.clone().sub(HP),n).multiply(L.rt),qk=basis(an.clone().sub(K),n).multiply(L.rs);
      this.set('upperleg01'+e,pq.clone().slerp(qt,.88));this.pos('upperleg02'+e);this.set('upperleg02'+e,qt);this.pos('lowerleg01'+e);this.set('lowerleg01'+e,qk);this.pos('lowerleg02'+e);this.set('lowerleg02'+e,qk);this.pos('foot'+e);this.set('foot'+e,fq);this.pos('toe1-1'+e);this.set('toe1-1'+e,hl>0?bq:fq);
    }
    // the head also gives a little on impact
    // ---- write bones
    const inv=Q();for(let i=0;i<this.bones.length;i++){const p=this.par[i],q=this.bones[i].quaternion;if(p<0){q.copy(this.G[i]);this.bones[i].position.copy(this.P[i]);}else q.copy(inv.copy(this.G[p]).invert().multiply(this.G[i]));}
    // skeleton follows limb targets exactly for the hips joint swing, so gloves stay on the wrists
    this.fresh=false;
    const W=p=>p.clone().multiplyScalar(s).applyQuaternion(qr).add(this.home);
    this.out={head:W(hc),body:W(V(0,-.02,.03).applyQuaternion(this.G[this.ix.spine03]).add(this.P[this.ix.spine02]).add(V(0,.03,0))),glove:this.gl.map(g=>W(g.pos)),yaw:this.yaw,qh};
  }
}
