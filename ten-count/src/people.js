// Everyone in the building who is not boxing: your coach, his coach and the referee. Made by art/people.py.
import * as THREE from 'three';
import {Fighter,build,Spring,V,Q,qe,sm,basis,clamp} from './fighter.js';import {Walk,legs,write} from './walk.js';import {Motion,clear} from './motion.js';
import bin from './people.bin';import data from './people.json';
import cS from './cast/p_coach_skin.webp';import cSn from './cast/p_coach_skin_n.webp';import cC from './cast/p_coach_cloth.webp';import cCn from './cast/p_coach_cloth_n.webp';import cH from './cast/p_coach_hair.webp';import cE from './cast/p_coach_eye.webp';
import hS from './cast/p_rival_skin.webp';import hSn from './cast/p_rival_skin_n.webp';import hC from './cast/p_rival_cloth.webp';import hCn from './cast/p_rival_cloth_n.webp';import hE from './cast/p_rival_eye.webp';
import rS from './cast/p_ref_skin.webp';import rSn from './cast/p_ref_skin_n.webp';import rC from './cast/p_ref_cloth.webp';import rCn from './cast/p_ref_cloth_n.webp';import rH from './cast/p_ref_hair.webp';import rE from './cast/p_ref_eye.webp';import teeth from './cast/p_teeth.webp';
const ART={coach:{skin:cS,skinN:cSn,cloth:cC,clothN:cCn,hair:cH,eye:cE},rival:{skin:hS,skinN:hSn,cloth:hC,clothN:hCn,eye:hE},ref:{skin:rS,skinN:rSn,cloth:rC,clothN:rCn,hair:rH,eye:rE}};
const Y=V(0,1,0),R=Math.PI/180;
/* Where the hands go. Each hand: palm position from the middle of the chest [out to the side, up, forward], the way the fingers point, the way the back of the hand faces,
   and the shape of the fingers. Mirrored for the right hand. */
const SIDE=[[.245,-.47,.05],[.02,-1,.16],[1,.1,.25],'loose'];
export const POSE={
  rest:[SIDE,SIDE],
  hips:[[[.235,-.30,.06],[-.75,-.45,.45],[.55,.1,.9],'loose'],[[.235,-.30,.06],[-.75,-.45,.45],[.55,.1,.9],'loose']],
  point:[SIDE,[[.10,.00,.46],[-.12,.10,1],[.55,.75,0],'point']],
  tell:[[[.16,-.14,.34],[-.35,.30,1],[.85,.25,-.3],'open'],[[.17,-.11,.36],[-.30,.35,1],[.9,.2,-.3],'open']],                 // open hands, explaining
  tell2:[SIDE,[[.13,-.03,.38],[-.25,.75,.7],[.75,-.1,-.6],'two']],
  guard:[[[.085,.13,.25],[-.10,1,.15],[.35,0,1],'fist'],[[.085,.13,.25],[-.10,1,.15],[.35,0,1],'fist']],                       // hands up, like this
  clap:[[[.035,-.05,.36],[-.20,.75,.6],[1,.1,.1],'open'],[[.035,-.05,.36],[-.20,.75,.6],[1,.1,.1],'open']],
  cup:[[[.10,.20,.20],[-.55,.80,.25],[.75,.1,.65],'open'],SIDE],                                                               // one hand by the mouth, to shout
  come:[[[.31,-.15,.36],[.10,.45,.90],[.45,-.75,.4],'soft'],[[.33,-.12,.34],[.14,.50,.85],[.45,-.72,.4],'soft']],                   // palms up, come on in
  come2:[[[.17,-.09,.27],[-.30,.85,.25],[.45,-.15,.9],'soft'],[[.18,-.06,.26],[-.30,.88,.20],[.45,-.15,.9],'soft']],
  watch:[[[.165,-.235,.27],[-.30,.22,1],[.75,.62,0],'loose'],[[.175,-.265,.24],[-.34,.12,1],[.75,.62,0],'loose']],                     // the referee at work: hands low in front, ready to step in
  front:[[[.035,-.435,.165],[-.62,-.72,.16],[.25,.15,.95],'loose'],[[.005,-.425,.215],[-.66,-.68,.16],[.25,.15,.95],'loose']],       // one hand over the other
  apart:[[[.56,.05,.20],[1,.12,.25],[.1,1,-.1],'open'],[[.56,.05,.20],[1,.12,.25],[.1,1,-.1],'open']],                       // keep them away from each other
  between:[SIDE,[[.05,.02,.50],[-.05,.06,1],[1,.15,0],'flat']],                                                               // the hand that holds the fight back
  chop:[SIDE,[[.13,.36,.24],[0,1,-.10],[1,0,.1],'flat']],                                                                      // and lifts out of the way
  stop:[[[.17,.12,.44],[0,.95,.30],[.1,-.30,.95],'flat'],[[.17,.12,.44],[0,.95,.30],[.1,-.30,.95],'flat']],
  cross:[[[-.10,.10,.36],[-.85,.40,.25],[.2,.3,.9],'flat'],[[-.06,.03,.41],[-.85,.35,.25],[.2,.3,.9],'flat']],                 // waving it off
  uncross:[[[.48,.12,.25],[.85,.45,.2],[-.1,.4,.9],'flat'],[[.48,.10,.25],[.85,.45,.2],[-.1,.4,.9],'flat']],
  up:[SIDE,[[.20,.62,.10],[.05,1,.05],[.9,0,.3],'flat']],
};
// poses that are not a fixed sign but simply how people move: which recordings to play
const MOVES={rest:'idle',hip:'hip',talk:'talk',argue:'argue'};
const CURL={loose:[[14,22,16],[18,26,18],[22,30,20],[26,32,22],[6,10,12]],soft:[[9,16,11],[12,19,13],[15,22,14],[18,24,15],[0,6,8]],open:[[2,6,5],[3,7,5],[5,9,6],[8,10,8],[-12,0,0]],flat:[[0,2,2],[0,2,2],[0,2,2],[0,3,2],[4,6,4]],fist:[[70,92,60],[72,94,60],[72,94,60],[72,92,58],[22,30,40]],
  point:[[2,4,3],[68,88,55],[70,90,55],[70,88,55],[20,28,36]],two:[[2,5,4],[6,10,6],[60,82,50],[66,84,50],[18,26,30]],grip:[[46,52,26],[48,54,28],[48,54,28],[46,52,26],[26,22,18]]};
const un=(()=>{let b;return()=>b??=bin.slice().buffer;})();
function geoOf(who,part,names){const q=data.people[who].geo[part],b=un(),g=new THREE.BufferGeometry(),A=(k,T)=>new T(b,k[0],k[1]),at=(n,a,w,z)=>g.setAttribute(n,new THREE.BufferAttribute(a,w,z));
  const p=Float32Array.from(A(q.p,Int16Array),v=>v/32767*1.2);for(let i=1;i<p.length;i+=3)p[i]+=1;at('position',p,3);at('normal',A(q.n,Int16Array),3,true);at('uv',A(q.uv,Uint16Array),2,true);at('skinIndex',A(q.j,Uint8Array),4);at('skinWeight',A(q.w,Uint8Array),4,true);if(q.c)at('color',A(q.c,Uint8Array),3,true);
  g.setIndex(new THREE.BufferAttribute(A(q.i,Uint16Array),1));
  if(q.m){g.morphTargetsRelative=true;g.morphAttributes.position=names.filter(n=>q.m[n]).map(n=>{const d=new Float32Array(p.length),ix=A(q.m[n][0],Uint16Array),v=A(q.m[n][1],Int16Array);for(let i=0;i<ix.length;i++)for(let k=0;k<3;k++)d[ix[i]*3+k]=v[i*3+k]/400000;const a=new THREE.BufferAttribute(d,3);a.name=n;return a;});}
  return g;}
const FACE=['A','E','O','up','down','blink','grit'];
export class Person extends Fighter{
  constructor(ctx,who,{lift=1,shadow=false,shape}={}){const P=data.people[who],fit=build(data.names,P.heads.map(h=>[h[0],h[1]+.833,h[2]]),P.heads[data.names.indexOf('eye.L')][1]+.833+.115,shape);super({names:data.names,parents:data.parents,heads:fit.heads.map(h=>[h[0],h[1]-.833,h[2]])});this.who=who;this.walk=new Walk();this.hnd=[0,1].map(()=>new Spring(3,1.9,.86));this.hq=[Q(),Q()];this.curl=[0,1].map(()=>Array.from({length:5},()=>[10,15,10]));this.nod=new Spring(3,2,.6);this.mood={up:0,down:0,grit:0};this.blink=1;this.seed=Math.random()*50;this.pose='rest';this.grip=[0,0];this.mo=new Motion();this.aw=[1,1];this.look_=new Spring(2,1.5,.92);
    // how each hand lies in the model: which way the fingers run, which way its back faces, and the hinge of every finger joint
    this.hand0=[0,1].map(k=>{const s=k?'.R':'.L',h=n=>this.H[this.ix[n+s]],w=h('wrist'),d=h('finger3-1').clone().sub(w).normalize(),n=d.clone().cross(h('finger2-1').clone().sub(h('finger5-1'))).normalize();if(n.y<0)n.negate();
      const pal=n.clone().negate(),tip=j=>V(P.tips[`finger${j}-3${s}`][0],P.tips[`finger${j}-3${s}`][1]+.833,P.tips[`finger${j}-3${s}`][2]);
      const ax=[2,3,4,5,1].map(j=>{const a=h(`finger${j}-1`),b=h(`finger${j}-2`).clone().sub(a).normalize();return b.clone().cross(j===1?h('finger3-1').clone().sub(a).normalize().multiplyScalar(.7).add(pal):pal).normalize();});
      const dir=j=>h(`finger${j}-2`).clone().sub(h(`finger${j}-1`)).normalize(),md=dir(3),tog=[2,3,4,5,1].map(j=>{if(j===1||j===3)return Q();const q=Q().setFromUnitVectors(dir(j),md);return Q().slerp(q,.62);});
      return{inv:basis(d,n).invert(),len:w.distanceTo(h('finger3-1'))*.85,ax,tog};});
    // looks
    const L=ctx.loader,T=(u,srgb)=>{const t=L(u,srgb);return t;},A=ART[who],mk=(o)=>{const m=new THREE.MeshStandardMaterial(o);m.envMapIntensity=lift;return m;};
    const skin=mk({map:T(A.skin,true),normalMap:T(A.skinN),roughness:.60,color:'#e6edfb'});skin.normalScale.set(.9,.9);skin.onBeforeCompile=s=>{s.fragmentShader=s.fragmentShader.replace('#include <lights_physical_pars_fragment>',ctx.SKINL.replace('vec3(.34,.13,.07)','vec3(.24,.13,.095)'));};skin.customProgramCacheKey=()=>'pskin';
    const mats={skin,cloth:mk({map:T(A.cloth,true),normalMap:T(A.clothN),vertexColors:true,roughness:.86,side:THREE.DoubleSide}),eye:mk({map:T(A.eye,true),roughness:.12,alphaTest:.5}),teeth:mk({map:ctx.teeth??=T(teeth,true),roughness:.35,color:'#e8e0d4'})};
    if(A.hair)mats.hair=mk({map:T(A.hair,true),roughness:.62,alphaTest:.55,side:THREE.DoubleSide});
    if(mats.hair){const m=mats.wisps=mats.hair.clone();m.envMapIntensity=lift;m.alphaTest=.03;m.transparent=true;m.depthWrite=false;}      // the same hair once more, see-through, for soft edges
    const own=Object.fromEntries(Object.entries(mats).map(([k,m])=>[k,m.color.clone()]));this.light=(l,dim=1)=>{for(const k in mats){mats[k].envMapIntensity=l??lift;mats[k].color.copy(own[k]).multiplyScalar(dim);}};      // under the ring lights he needs less help than out in the dark corner
    const skel=new THREE.Skeleton(this.bones,this.H.map(h=>new THREE.Matrix4().makeTranslation(-h.x,-h.y,-h.z)));this.face=[];
    const geos={};for(const n in mats){if(n!=='wisps'){geos[n]=geoOf(who,n,FACE);if(n==='skin'||n==='cloth')fit.skin(geos[n].attributes.position.array,geos[n]);}const o=new THREE.SkinnedMesh(n==='wisps'?geos.hair:geos[n],mats[n]);o.frustumCulled=false;o.castShadow=shadow&&!['eye','teeth','wisps'].includes(n);o.receiveShadow=shadow;if(o.geometry.morphAttributes.position){o.updateMorphTargets();this.face.push(o);}o.bind(skel,new THREE.Matrix4());this.root.add(o);}
    ctx.world.add(this.root);}
  place(x,z,face=0){this.walk.place(x,z,face);this.fresh=true;}
  go(pts,sp){this.walk.go(pts,sp);}
  get moving(){return this.walk.moving;}
  /* look: point his eyes rest on. body: point his chest turns to (default look). pose, lean (degrees forward), rope: [left,right] points to hold on to, or null per hand.
     talk 0-1 how open, shape 0-1 round to wide. mood: {up,down,grit} face */
  update(dt,{look,body,pose='rest',lean=0,bend=0,rope,talk=0,shape=.5,mood={},side=false,quick=1,over=null,reach=1,small=1}){
    const s=this.s,t=this.t+=dt,ts=t+this.seed,W=this.walk,k1=r=>this.fresh?1:1-Math.exp(-r*dt),b0=body||look;W.update(dt,Math.atan2(b0.x-W.pos.x,b0.z-W.pos.z),{s,side});const g=W.body,wk=g.w,still=1-wk;
    const qr=Q().setFromAxisAngle(Y,W.face),iq=qr.clone().invert(),M=p=>p.clone().sub(W.pos).applyQuaternion(iq).divideScalar(s),D=v=>v.clone().applyQuaternion(iq);
    this.root.position.copy(W.pos);this.root.rotation.y=W.face;this.root.scale.setScalar(s);
    const busy=this.busy=(this.busy||0)+((talk>.02?1:0)-(this.busy||0))*(1-Math.exp(-3*dt)),tk=this.tk=(this.tk||0)+(talk-(this.tk||0))*(1-Math.exp(-26*dt)),shp=this.shp=(this.shp??.5)+(shape-(this.shp??.5))*(1-Math.exp(-16*dt));
    const ln=this.ln=(this.ln||0)+(lean-(this.ln||0))*k1(3.2),bd=this.bd=(this.bd||0)+(bend-(this.bd||0))*k1(3.2);
    // ---- hips and chest: a recorded person, standing, talking or walking. calm: how much of it a man with his hand on a rope has room for
    const kind=MOVES[pose]||'idle',cm=(rope&&(rope[0]||rope[1]))||reach<.75?.55:1,calm=this.calm_=(this.calm_??cm)+(cm-(this.calm_??cm))*k1(2.5),m=this.mo.update(dt,kind),still_=still*calm,leg=this.limb[0].M1+this.limb[0].M2,br=Math.sin(ts*1.55),H0=this.H[0],I=Q();
    this.P[0].set(m.pel.x*.75*leg*still_+g.sway,H0.y-.014+clamp(m.pel.y,-.07,0)*leg*still_+g.bob-.012*wk-bd*.10,H0.z-.004+m.pel.z*.6*leg*still_-ln*.0042);
    const pq=I.clone().slerp(m.hip,.85*still_).multiply(qe(g.yaw,1+ln*.25+g.pitch+g.lean*.3,g.roll));this.set('root',pq);const nod=this.nod.to([0,0,0],dt);
    const qs=this.spine(pq,pq.clone().invert().multiply(I.clone().slerp(m.chest,still_)).multiply(qe(g.cy,ln*1.05+g.cp+g.lean+br*.5,g.cr)));
    // ---- head: eyes get there first, the head follows, and it moves with the words
    const n1=this.pos('neck01').clone(),ld=M(look).sub(n1.clone().add(V(0,.17,.05))),ly=clamp(Math.atan2(ld.x,ld.z)/R,-68,68),lp=clamp(-Math.atan2(ld.y,Math.hypot(ld.x,ld.z))/R,-32,32);
    const lk=this.look_;if(this.fresh){lk.x.set([ly,lp]);lk.v.fill(0);}const[hy,hp]=lk.to([ly,lp],dt);
    const em=this.em=(this.em||0)+((talk>.55?1:0)-(this.em||0))*(1-Math.exp(-9*dt));
    const qh=qe(hy*.88,hp*.85+nod[1]+em*2.5*busy,0).multiply(Q().slerp(m.nod,.85));
    ['neck01','neck02','neck03','head'].forEach((n,i)=>{this.pos(n);this.G[this.ix[n]].slerpQuaternions(qs,qh,[.3,.55,.8,1][i]);});this.pos('jaw');this.set('jaw',qh);
    if((this.blink-=dt)<-.14)this.blink=(Math.random()<.15?.25:1.5+Math.random()*3.5);const lid=this.blink<0?Math.sin(-this.blink/.14*Math.PI):0;
    if((this.dart=(this.dart||0)-dt)<0){this.dart=.5+Math.random()*1.8;this.dx=(Math.random()-.5)*5;this.dy=(Math.random()-.5)*3;}
    const eq=qe(clamp(ly-hy*.88+this.dx,-22,22),clamp(lp-hp*.85-1+this.dy,-14,14));for(const e of['.L','.R']){this.pos('eye'+e);this.set('eye'+e,qh.clone().multiply(eq));for(const o of['orbicularis03','orbicularis04']){this.pos(o+e);this.set(o+e,qh);}}
    for(const k in this.mood)this.mood[k]+=((mood[k]||0)-this.mood[k])*k1(5);
    const O=tk*clamp(1-shp*2,0,1),E=tk*clamp(shp*2-1,0,1),F={A:clamp(tk-O*.45-E*.45,0,1)*.72,E:E*1.05,O:O*1.1,up:clamp(this.mood.up+em*.30*busy,0,.7),down:this.mood.down,blink:lid,grit:this.mood.grit};
    for(const o of this.face)for(const n in o.morphTargetDictionary)o.morphTargetInfluences[o.morphTargetDictionary[n]]=F[n]||0;
    const hc=V(0,.052,.03).applyQuaternion(qh).add(this.P[this.ix.head]),out=p=>p.multiplyScalar(s).applyQuaternion(qr).add(W.pos);this.headW=out(hc.clone().add(V(0,-.06,.09).applyQuaternion(qh)));this.eyeW=out(hc.clone().add(V(0,.01,.09).applyQuaternion(qh)));
    // ---- arms
    const P=POSE[pose]||POSE.rest,chest=this.P[this.ix.spine01].clone().add(V(0,(this.H[this.ix['upperarm01.L']].y-this.H[this.ix.spine01].y)*.9,.02)),qc=qe(hy*.15*still,0),free=!!MOVES[pose],mid=this.P[0];
    const sm_=this.sm_=(this.sm_??small)+(small-(this.sm_??small))*k1(2.2);
    for(let k=0;k<2;k++){const sg=k?-1:1,e=k?'.R':'.L',L=this.limb[k],h0=this.hand0[k],c=P[k],hold=rope&&rope[k],mir=v=>V(v[0]*sg,v[1],v[2]),atSide=c===SIDE;
      this.pos('clavicle'+e);const high=clamp((c[0][1]-.05)*1.6,0,1)*(hold?0:1);this.cl??=[0,0];this.cl[k]+=(high-this.cl[k])*k1(5);this.set('clavicle'+e,qs.clone().multiply(qe(-sg*3,0,sg*(2+br*.5+this.cl[k]*16))));this.pos('shoulder01'+e);this.set('shoulder01'+e,this.G[this.ix['clavicle'+e]]);const SH=this.pos('upperarm01'+e).clone();
      let p,fd,up,sh=c[3];
      if(hold){const pad=hold.p;p=M(pad||hold);fd=pad?D(hold.f):V(sg*-.25,-.35,.9);up=pad?D(hold.n):V(sg*.15,.95,.35);sh=pad?'flat':'grip';}      // a rope, or a pad held up at hold.p with the fingers along f and the back of the hand to n
      else if(free){p=V(...this.hnd[k].x);fd=mir(c[1]);up=mir(c[2]);}
      else{const dr=pose==='watch'?1:.35;p=mir(c[0]).add(V(.022*Math.sin(ts*.83+k*2.1)+.012*Math.sin(ts*1.97+k),.026*Math.sin(ts*.67+k*1.3)+.010*Math.sin(ts*2.3+k*3),.024*Math.sin(ts*.91+k*2.7)).multiplyScalar(dr)).applyQuaternion(atSide?pq:qs.clone().slerp(qc,.5)).add(chest);if(!atSide)p.add(V(Math.sin(ts*(1.7+k*.4))*.020*busy,Math.sin(ts*(2.3+k*.7)+k)*.018*busy+em*-.03,Math.sin(ts*1.9+k*2)*.022*busy+em*.03));
        fd=mir(c[1]);up=mir(c[2]);}
      // where the recorded arm is, on this man's own shoulder and with his own arm length
      const fr_=free&&!hold,sr=this.hnd[k],was=(this.was??=[V(),V()])[k],wv=(this.wv??=[V(),V()])[k];if(!fr_&&this.aw[k]>0){sr.x.set([was.x,was.y,was.z]);sr.v.set([wv.x,wv.y,wv.z]);}      // from a recording to a sign: on from wherever the hand is, at the speed it has
      const at=this.aw[k]=!fr_?0:this.fresh?1:Math.min(1,this.aw[k]+dt*quick/.7),aw=at*at*at*(at*(6*at-15)+10),AL=L.L1+L.L2,a=sm_>.99?m.arm[k]:{w:V(-sg*.20,k?-.60:-.56,.50).lerp(m.arm[k].w,sm_),e:V(sg*.17,-.45,-.06).lerp(m.arm[k].e,sm_),f:V(-sg*.42,.16,1).normalize().lerp(m.arm[k].f,sm_),b:V(sg*.8,.5,.1).normalize().lerp(m.arm[k].b,sm_)},wa=g.arm[k],rc=this.rc=(this.rc??reach)+(reach-(this.rc??reach))*k1(1.5),mw=a.w.clone().multiply(V(rc,a.w.y>0?rc:1,rc)).lerp(wa.w,wk),me=a.e.clone().lerp(wa.e,wk),line=mw.clone().multiplyScalar(.5).sub(me).normalize(),mf=a.f.clone().lerp(line,wk).normalize(),mb=a.b.clone().lerp(V(sg,.1,.25),wk).normalize();
      const cur=V(0,0,0);{const w_=mw.multiplyScalar(AL*.985).add(SH),q=w_.addScaledVector(mf,h0.len);if(q.y<chest.y)clear(q,mid,this.who==='coach'?.265:.25,.19);if(over){const wq=out(q.clone()),d=wq.sub(over.p).dot(over.n),y=(over.y/s);const ov=this.ov??=[0,0],o_=Math.max(0,y-q.y)*sm(over.d-.20,over.d-.04,d);ov[k]+=(o_-ov[k])*k1(7);q.y+=ov[k];}      // hands go over the rope, not through it
        cur.copy(q);if(free&&!hold)sh=q.y>chest.y-.40&&wk<.5?(sm_<.9?'soft':'open'):'loose';}
      if(this.fresh){const q=fr_?cur:p;sr.x.set([q.x,q.y,q.z]);sr.v.fill(0);}const x=sr.to([p.x,p.y,p.z],dt,(hold?2.6:1.9)*quick,.86),hand=V(x[0],x[1],x[2]).lerp(cur,aw);if(!this.fresh&&dt>0)wv.copy(hand).sub(was).divideScalar(dt).clampLength(0,3);was.copy(hand);
      // the wrist: bends about 50 degrees, no more
      const want=basis(fd.normalize(),up.normalize()).slerp(basis(mf,mb),aw);if(this.fresh)this.hq[k].copy(want);else this.hq[k].slerp(want,1-Math.exp(-(hold?9:6.5+9*aw)*quick*dt));const q=this.hq[k],hd=V(0,1,0).applyQuaternion(q),hn=V(1,0,0).applyQuaternion(q);
      const pole=(this.pl??=[V(),V()])[k];{const n=V(sg*.50,-.8,-.75).normalize().lerp(me.addScaledVector(V(sg*.3,-.3,-.9),.05).normalize(),aw);if(this.fresh)pole.copy(n);else pole.lerp(n,1-Math.exp(-14*dt)).normalize();}let gd=hd.clone(),Wp,I;for(let i=0;i<6;i++){Wp=hand.clone().addScaledVector(gd,-h0.len);I=this.limbs(k,SH,Wp,pole);const an=I.f.angleTo(hd);gd=an<1e-3?hd.clone():I.f.clone().lerp(hd,Math.min(1,.85/an)).normalize();}
      const qu=basis(I.u,I.n).multiply(L.ru),qf=basis(I.f,I.n).multiply(L.rf),bq=this.G[this.ix['clavicle'+e]],swing=Q().setFromUnitVectors(L.ud.clone().applyQuaternion(bq),I.u).multiply(bq),qh_=basis(gd,hn).multiply(h0.inv);
      // the two bones of the forearm roll with the hand
      const rel=qf.clone().invert().multiply(qh_),ax=this.fa0??=[0,1].map(j=>this.H[this.ix['wrist'+(j?'.R':'.L')]].clone().sub(this.H[this.ix['lowerarm01'+(j?'.R':'.L')]]).normalize()),d=V(rel.x,rel.y,rel.z).dot(ax[k]);let tw=2*Math.atan2(d,rel.w);tw=Math.atan2(Math.sin(tw),Math.cos(tw));const roll=u=>qf.clone().multiply(Q().setFromAxisAngle(ax[k],tw*u));
      this.set('upperarm01'+e,swing.clone().slerp(qu,.45));this.pos('upperarm02'+e);this.set('upperarm02'+e,qu);this.pos('lowerarm01'+e);this.set('lowerarm01'+e,roll(.22));this.pos('lowerarm02'+e);this.set('lowerarm02'+e,roll(.68));this.pos('wrist'+e);this.set('wrist'+e,qh_);
      const cu=CURL[sh];for(let j=0;j<5;j++)for(let i=0;i<3;i++){const c_=this.curl[k][j];c_[i]+=(cu[j][i]-c_[i])*k1(8);const n=`finger${j===4?1:j+2}-${i+1}${e}`,pa=this.par[this.ix[n]];this.G[this.ix[n]].copy(this.G[pa]);if(!i)this.G[this.ix[n]].multiply(h0.tog[j]);this.G[this.ix[n]].multiply(Q().setFromAxisAngle(h0.ax[j],c_[i]*R));}
      (this.palm??=[V(),V()])[k].copy(out(Wp.clone().addScaledVector(gd,h0.len)));(this.palmQ??=[Q(),Q()])[k].copy(qr).multiply(basis(gd,hn));}
    // ---- legs
    legs(this,W,pq,M,1);
    write(this);this.fresh=false;}
}
