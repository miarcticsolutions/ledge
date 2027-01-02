// The cornermen: one in your corner, one in his. They share the fighter's skeleton and wear coach.bin (art/coach.py).
import * as THREE from 'three';
import {Fighter,Spring,V,Q,qe,sm,basis,clamp} from './fighter.js';
import wearB from './coach.bin';import wear from './coach.json';
const Y=V(0,1,0);
// Poses for the two mitts, from the centre of the skull, left hand first. f: which way the forearm runs, u: back of the hand
const POSE={
  rest:[[.235,-.60,.15],[-.235,-.60,.15],[-.25,-.55,.8],[1,.1,.3]],
  talk:[[.20,-.37,.33],[-.215,-.52,.25],[-.30,.45,.85],[.75,.65,-.15]],
  talk2:[[.225,-.53,.24],[-.19,-.35,.34],[-.30,.40,.85],[.75,.65,-.15]],
  up:[[.20,-.085,.30],[-.20,-.085,.30],[-.05,1,.20],[.08,.15,-1]],                 // mitts up, for you to look at
  clap:[[.065,-.30,.33],[-.065,-.30,.33],[-.35,.75,.60],[1,.25,.0]],
  lean:[[.25,-.36,.30],[-.25,-.36,.30],[-.1,-.15,1],[.35,1,.1]],                     // forearms on the top rope
  shout:[[.185,-.14,.19],[-.23,-.40,.28],[-.12,.95,.22],[1,.05,-.25]],                 // one mitt by the mouth
};
export class Second extends Fighter{
  constructor(rig){super(rig);for(const[i,n]of rig.names.entries())if(/shoulder01|upperarm|lowerarm|wrist/.test(n)){this.H[i].x-=Math.sign(this.H[i].x)*.026;}this.bones.forEach((b,i)=>{const p=this.par[i];b.position.copy(this.H[i]);if(p>=0)b.position.sub(this.H[p]);});     // a trainer, not a heavyweight: narrower shoulders
    this.pos_=V();this.vel=V();this.face=0;this.talk=0;this.pose='rest';this.step=[0,1].map(()=>({p:V(),a:V(),b:V(),t:1,lift:0,yaw:0,ya:0,yb:0}));this.mit=[0,1].map(()=>new Spring(3,2.6,.9));this.mfw=[V(0,0,1),V(0,0,1)];this.mup=[V(1,0,0),V(-1,0,0)];this.path=[];this.nod=new Spring(3,2.2,.7);this.turnSp=0;}
  place(x,z,yaw){this.pos_.set(x,0,z);this.face=yaw;this.vel.set(0,0,0);this.path=[];this.fresh=true;}
  walk(pts,speed=1.15){this.path=pts.map(p=>V(p[0],0,p[1]));this.speed=speed;}
  get moving(){return this.path.length>0||this.vel.length()>.12;}
  // look: a point to face (world), talk: 0-1 how open the mouth is
  update(dt,{look,pose='rest',talk=0,lean=0}){
    const s=this.s,t=this.t+=dt;
    let want=V();if(this.path.length){const d=this.path[0].clone().sub(this.pos_),L=d.length(),last=this.path.length===1;if(L<(last?.05:.25))this.path.shift();else want=d.setLength(Math.min(this.speed,last?.25+L*2.2:9));}
    const a=want.sub(this.vel),mx=3.2*dt;if(a.length()>mx)a.setLength(mx);this.vel.add(a);if(!this.path.length)this.vel.multiplyScalar(Math.exp(-5*dt));this.pos_.addScaledVector(this.vel,dt);
    const sp=this.vel.length(),walkF=sm(.15,.6,sp),to=look.clone().sub(this.pos_);let yw=sp>.3?Math.atan2(this.vel.x,this.vel.z):Math.atan2(to.x,to.z);
    let dy=Math.atan2(Math.sin(yw-this.face),Math.cos(yw-this.face));const td=Math.abs(dy)>.25||sp>.3||this.turning?clamp(dy*4.5,-3.4,3.4):0;this.turning=Math.abs(dy)>.05&&(this.turning||Math.abs(dy)>.25);
    this.turnSp+=(td-this.turnSp)*(1-Math.exp(-8*dt));this.face+=this.fresh?dy:this.turnSp*dt;
    this.root.position.copy(this.pos_);this.root.rotation.y=this.face;this.root.scale.setScalar(s);
    const qr=Q().setFromAxisAngle(Y,this.face),iq=qr.clone().invert(),M=p=>p.clone().sub(this.pos_).applyQuaternion(iq).divideScalar(s);
    // ---- feet: planted until the body has left them behind, then one long step
    const base=[V(.125,0,.03),V(-.125,0,-.03)],toe=[9,-9];let sep=0;
    for(let k=0;k<2;k++){const f=this.step[k],o=this.step[1-k],home=base[k].clone().multiplyScalar(s).applyQuaternion(qr).add(this.pos_),ahead=home.clone().addScaledVector(this.vel,.27);
      if(this.fresh){f.p.copy(home);f.t=1;f.yaw=this.face;}
      let yd=Math.atan2(Math.sin(this.face-f.yaw),Math.cos(this.face-f.yaw));
      const off=f.p.distanceTo(home);if(f.t>=1&&o.t>=.92&&(off>.07+.17*walkF||Math.abs(yd)>.35)&&(off>=o.p.distanceTo(o.h||home)-.04||off>.3)){f.t=0;f.a.copy(f.p);f.ya=f.yaw;}
      f.h=home;
      if(f.t<1){f.t=Math.min(1,f.t+dt/(.40-.10*walkF));const u=f.t,e=u*u*(3-2*u);f.p.lerpVectors(f.a,ahead,e);f.yaw=f.ya+Math.atan2(Math.sin(this.face-f.ya),Math.cos(this.face-f.ya))*e;f.lift=Math.sin(u*3.14)*(.035+.045*walkF);}else f.lift=0;
      sep=Math.max(sep,M(f.p).setY(0).length());}
    const br=Math.sin(t*1.9),shift=Math.sin(t*.47)*.022*(1-walkF),H0=this.H[0];
    this.P[0].set(shift,H0.y-.022-.10*sm(.10,.5,sep)*.6-lean*.02,H0.z-.01-lean*.10);const pq=qe(Math.sin(t*.47)*3*(1-walkF),2+2*walkF+lean*5,-shift*60);this.set('root',pq);
    const nod=this.nod.to([0,0,0],dt),tk=this.tk=(this.tk||0)+(talk-(this.tk||0))*(1-Math.exp(-24*dt)),busy=this.busy=(this.busy||0)+((talk>.02?1:0)-(this.busy||0))*(1-Math.exp(-4*dt));
    const qs=this.spine(pq,qe(Math.sin(t*1.3)*3*busy,3+4*busy+3*walkF+lean*20+br*.6,0));
    // ---- head
    const n1=this.pos('neck01').clone(),ld=M(look).sub(n1.clone().add(V(0,.17,.05))),ly=clamp(Math.atan2(ld.x,ld.z)*57.3,-55,55)*(1-.7*walkF),lp=clamp(-Math.atan2(ld.y,Math.hypot(ld.x,ld.z))*57.3,-25,25)*(1-walkF);
    const hy=this.hy=(this.hy??ly)+(ly-(this.hy??ly))*(1-Math.exp(-6*dt)),hp=this.hpp=(this.hpp??lp)+(lp-(this.hpp??lp))*(1-Math.exp(-6*dt));
    const qh=qe(hy*.9+Math.sin(t*2.3)*2.5*busy,hp*.8+3+nod[1]+Math.sin(t*5.1)*2.4*busy+tk*-2.5,Math.sin(t*1.7)*3*busy);
    ['neck01','neck02','neck03','head'].forEach((n,i)=>{this.pos(n);this.G[this.ix[n]].slerpQuaternions(qs,qh,[.3,.55,.8,1][i]);});
    if((this.blink-=dt)<-.13)this.blink=1.6+Math.random()*3;const lid=this.blink<0?1:.05;
    this.pos('jaw');this.set('jaw',qh.clone().multiply(qe(0,tk*11)));
    const eq=qe(clamp((ly-hy)*.5+ly*.08,-12,12),clamp(lp*.3-4,-10,10));for(const e of['.L','.R']){this.pos('eye'+e);this.set('eye'+e,qh.clone().multiply(eq));this.pos('orbicularis03'+e);this.set('orbicularis03'+e,qh.clone().multiply(qe(0,lid*31-2)));this.pos('orbicularis04'+e);this.set('orbicularis04'+e,qh.clone().multiply(qe(0,-lid*9)));}
    const hc=V(0,.052,.03).applyQuaternion(qh).add(this.P[this.ix.head]);this.headW=hc.clone().add(V(0,-.07,.1).applyQuaternion(qh)).multiplyScalar(s).applyQuaternion(qr).add(this.pos_);
    // ---- arms and mitts
    const C=POSE[pose],anchor=this.P[this.ix.spine01].clone().add(V(0,this.H[this.ix.head].y-this.H[this.ix.spine01].y+.05,.02)),q0=qe(pq?0:0);
    for(let k=0;k<2;k++){const sg=k?-1:1,e=k?'.R':'.L',L=this.limb[k];this.pos('clavicle'+e);this.set('clavicle'+e,qs.clone().multiply(qe(-sg*3,0,sg*(2+br*.5))));this.pos('shoulder01'+e);this.set('shoulder01'+e,this.G[this.ix['clavicle'+e]]);const SH=this.pos('upperarm01'+e).clone();
      const sw=(this.step[1-k].t<1?1:-1)*walkF,g=V(...C[k]).add(anchor).add(V(0,Math.sin(t*(3.1+k*.7))*.022*busy+br*.003,Math.sin(t*(2.3+k*.5)+k*2)*.03*busy));
      if(pose==='clap'&&busy<2){const c=Math.pow(Math.max(0,Math.sin(t*9)),3);g.x+=sg*c*.07;}
      if(walkF>.01)g.lerp(V(sg*.265,-.745,.05+.14*sw).add(anchor),walkF);
      const sr=this.mit[k];if(this.fresh){sr.x.set([g.x,g.y,g.z]);sr.v.fill(0);}const x=sr.to([g.x,g.y,g.z],dt,pose==='clap'?4.5:2.3,.9),hand=V(x[0],x[1],x[2]);
      const ks=1-Math.exp(-7*dt),mir=v=>V(v[0]*sg,v[1],v[2]);this.mfw[k].lerp(walkF>.5?V(0,-1,.35):mir(C[2]).normalize(),this.fresh?1:ks).normalize();this.mup[k].lerp(walkF>.5?V(sg,.1,0):mir(C[3]).normalize(),this.fresh?1:ks).normalize();
      const pole=V(sg*.22,-.9,-.6);let gd=hand.clone().sub(SH).normalize(),W,I;const off=.085;
      for(let i=0;i<5;i++){W=hand.clone().addScaledVector(gd,-off);I=this.limbs(k,SH,W,pole);const an=I.f.angleTo(this.mfw[k]);gd=an<1e-3?I.f.clone():I.f.clone().lerp(this.mfw[k],Math.min(.5,.55/an)).normalize();}     // a wrist bends about 30 degrees
      const qu=basis(I.u,I.n).multiply(L.ru),qf=basis(I.f,I.n).multiply(L.rf),bq=this.G[this.ix['clavicle'+e]],swing=Q().setFromUnitVectors(L.ud.clone().applyQuaternion(bq),I.u).multiply(bq);
      this.set('upperarm01'+e,swing.clone().slerp(qu,.45));this.pos('upperarm02'+e);this.set('upperarm02'+e,qu);this.pos('lowerarm01'+e);this.set('lowerarm01'+e,qf);this.pos('lowerarm02'+e);this.set('lowerarm02'+e,qf);this.pos('wrist'+e);this.set('wrist'+e,qf);
      const u=this.mup[k].clone().addScaledVector(gd,-this.mup[k].dot(gd)).normalize(),xx=gd.clone().cross(u),G=this.gl[k];G.q.setFromRotationMatrix(new THREE.Matrix4().makeBasis(xx,u,gd.clone().negate()));G.pos.copy(W).addScaledVector(gd,.03);}
    // ---- legs
    for(let k=0;k<2;k++){const e=k?'.R':'.L',f=this.step[k],L=this.limb[k],ya=(f.yaw-this.face)*57.3+toe[k]*-1*-1,fl=f.lift>0?clamp(f.lift*260*(f.t<.5?1:-.7),-10,22):0,fq=qe(ya,fl),ball=M(f.p);ball.y=L.toe+f.lift;ball.z+=0;
      const an=ball.clone().add(V(0,0,.10).applyQuaternion(qe(ya))).sub(L.ball.clone().applyQuaternion(fq)),HP=this.pos('upperleg01'+e).clone(),d=an.clone().sub(HP);let D=d.length(),mx=(L.M1+L.M2)*.997;if(D>mx){d.setLength(mx);an.copy(HP).add(d);D=mx;}d.normalize();
      const aa=(L.M1*L.M1-L.M2*L.M2+D*D)/(2*D),hh=Math.sqrt(Math.max(0,L.M1*L.M1-aa*aa)),pl=V(k?-.10:.10,0,1).applyQuaternion(qe(ya*.7));pl.addScaledVector(d,-pl.dot(d)).normalize();
      const K=HP.clone().addScaledVector(d,aa).addScaledVector(pl,hh),n=d.clone().cross(pl).multiplyScalar(-1),qt=basis(K.clone().sub(HP),n).multiply(L.rt),qk=basis(an.clone().sub(K),n).multiply(L.rs);
      this.set('upperleg01'+e,pq.clone().slerp(qt,.88));this.pos('upperleg02'+e);this.set('upperleg02'+e,qt);this.pos('lowerleg01'+e);this.set('lowerleg01'+e,qk);this.pos('lowerleg02'+e);this.set('lowerleg02'+e,qk);this.pos('foot'+e);this.set('foot'+e,fq);this.pos('toe1-1'+e);this.set('toe1-1'+e,fq);}
    const inv=Q();for(let i=0;i<this.bones.length;i++){const p=this.par[i],q=this.bones[i].quaternion;if(p<0){q.copy(this.G[i]);this.bones[i].position.copy(this.P[i]);}else q.copy(inv.copy(this.G[p]).invert().multiply(this.G[i]));}
    this.fresh=false;
  }
}
/* ---- what they look like ---- */
const cloth=(dye,trim,{hat,...o}={})=>{const m=new THREE.MeshStandardMaterial({color:'#fff',roughness:.72,side:THREE.DoubleSide,...o}),u={dye:{value:new THREE.Color(dye)},trim:{value:new THREE.Color(trim)}};
  m.onBeforeCompile=s=>{Object.assign(s.uniforms,u);s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nattribute vec4 a;varying vec4 vA;varying vec3 vR;').replace('#include <begin_vertex>','#include <begin_vertex>\nvA=a;vR=position;');
    s.fragmentShader=s.fragmentShader.replace('#include <common>',`#include <common>\nuniform vec3 dye,trim;varying vec4 vA;varying vec3 vR;
      float inside(float d,float w){float f=fwidth(d)+.0004;return 1.-smoothstep(w-f,w+f,d);}`).replace('#include <map_fragment>',`float ok=step(fwidth(vA.x),4.*length(fwidth(vR))),okz=step(fwidth(vA.y),4.*length(fwidth(vR)));      // where two sides of a sleeve meet the distance jumps: no trim there
      float far=smoothstep(.0022,.0006,fwidth(vR.y)+fwidth(vR.x));
      vec3 c=dye;c=mix(c,trim,inside(abs(vA.x),.016)*ok);c=mix(c,dye*.45,inside(abs(abs(vA.x)-.0185),.0012)*ok);
      float rib=inside(vA.z,.034)*step(.0,vA.z);c=mix(c,dye*.55,rib*${hat?'.55':'1.'});
      float zip=inside(abs(vA.y),.0045)*okz;c=mix(c,vec3(.50,.50,.52)*(.75+.25*sin(vR.y*1400.)*far),zip);c=mix(c,dye*.5,inside(abs(abs(vA.y)-.0068),.0012)*okz);
      c*=1.+far*.07*sin(vR.y*1700.)*sin((vR.x+vR.z)*1700.);if(!gl_FrontFacing)c*=.35;
      diffuseColor.rgb*=c;`).replace('#include <lights_fragment_end>','#include <lights_fragment_end>\n{float nv=1.-saturate(dot(geometryNormal,geometryViewDir));reflectedLight.indirectDiffuse+=dye*.10*pow(nv,3.);}');};
  m.customProgramCacheKey=()=>'cloth'+!!hat;return m;};
// focus mitt: a thick curved pad on the palm, a cuff round the wrist
const MITT=(()=>{const P=(v,e)=>Math.sign(v)*Math.pow(Math.abs(v),e),curve=(x,y)=>x*x*1.2+Math.max(0,y)**2*1.7;
  const pad=new THREE.SphereGeometry(1,40,24);{const p=pad.attributes.position;for(let i=0;i<p.count;i++){const X=p.getX(i),Y=p.getY(i),Z=p.getZ(i),r=Math.hypot(X,Y)||1e-6,k=Math.pow(r,.42),c=X/r,s=Y/r,x=P(c,.78)*k*.100*(s<0?.92:1),y=P(s,.78)*k*.124;p.setXYZ(i,x,y,P(Z,.55)*.021+curve(x,y));}pad.computeVertexNormals();}
  const on=g=>{const p=g.attributes.position;for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i)+.004;p.setXYZ(i,x,y,.0236+curve(x,y));}g.computeVertexNormals();return g;};
  const back=new THREE.SphereGeometry(1,24,16);back.scale(.058,.082,.040);back.translate(0,-.012,-.020);
  const cuff=new THREE.CylinderGeometry(.043,.046,.10,28);cuff.translate(0,-.128,-.018);const strap=new THREE.CylinderGeometry(.0465,.048,.036,28);strap.translate(0,-.130,-.018);
  return{pad,back,cuff,strap,dot:on(new THREE.CircleGeometry(.026,32)),ringG:on(new THREE.RingGeometry(.056,.063,48,2))};})();
function mitt(mats){const g=new THREE.Group(),o=new THREE.Group();for(const k in MITT){const m=new THREE.Mesh(MITT[k],mats[k]);m.castShadow=!/dot|ring/.test(k);m.receiveShadow=true;o.add(m);}
  o.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(V(-1,0,0),V(0,0,-1),V(0,-1,0)));o.position.set(0,-.016,-.085);g.add(o);return g;}        // the mitt runs along the hand and the pad looks out of the palm
// ctx: {rig,geom,parts,baseGeo,cast,castA,M,tex2,SKINL,world}
export function makeCoach(ctx,look){
  const {rig,baseGeo,cast,castA,M,SKINL,world}=ctx,geom=n=>ctx.geom(n).clone(),S=new Second(rig),skel=new THREE.Skeleton(S.bones,rig.heads.map(h=>new THREE.Matrix4().makeTranslation(-h[0],-h[1]-.833,-h[2])));
  const add=(g,m,shadow=true)=>{const o=new THREE.SkinnedMesh(g,m);o.frustumCulled=false;o.castShadow=shadow;o.receiveShadow=true;o.bind(skel,new THREE.Matrix4());S.root.add(o);return o;};
  // (geom is copied: the fighter's own shape is rewritten in place for every opponent)
  // a new face: two of the cast blended together, sat on the standard neck
  const mix=n=>{const g=geom(n),P=g.attributes.position,N=g.attributes.normal,b=baseGeo[n],pos=b.p.slice(),nor=Float32Array.from(b.n,v=>v/32767);let first=true;
    for(const [id,w] of look.face){const c=cast[id],q=c.geo[n],d=new Int16Array(castA,q[0],b.p.length),nn=q[1]!==undefined?new Int16Array(castA,q[1],b.n.length):b.n;
      for(let k=0;k<d.length;k++){const up=n==='body'?sm(1.42,1.50,b.p[k-k%3+1]):1;pos[k]+=w*(d[k]/32767*.5-c.off[k%3])*up;nor[k]+=w*(nn[k]-b.n[k])/32767*up;}}
    P.array.set(pos);for(let k=0;k<nor.length;k+=3){const l=Math.hypot(nor[k],nor[k+1],nor[k+2])||1;for(let j=0;j<3;j++)N.array[k+j]=nor[k+j]/l*32767;}return g;};
  const face=(src,map)=>{const m=new THREE.MeshStandardMaterial({color:look.tone||'#e9e2dc',map,normalMap:src.normalMap,roughnessMap:src.roughnessMap,aoMap:src.roughnessMap,roughness:1.25});m.normalScale.set(.8,.8);
    m.onBeforeCompile=s=>{s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vR;').replace('#include <begin_vertex>','#include <begin_vertex>\nvR=position;');
      s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vR;').replace('#include <lights_physical_pars_fragment>',SKINL).replace('#include <map_fragment>',`#include <map_fragment>
       {float l=dot(diffuseColor.rgb,vec3(.3,.6,.1)),g=${look.grey?'1.':'0.'}*(1.-smoothstep(.055,.20,l))*max(1.-smoothstep(1.580,1.590,vR.y),smoothstep(1.652,1.658,vR.y));
        float n=fract(sin(dot(floor(vR*1500.),vec3(127.1,311.7,74.7)))*43758.5);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.25,.235,.22)*(.72+.45*n)*(.55+3.*l),g*.72);}`);};m.customProgramCacheKey=()=>'face'+!!look.grey;return m;};
  add(mix('head'),face(M.head,look.maps.head));const neck=mix('body'),ix=neck.index.array,keep=[],p=neck.attributes.position.array;for(let i=0;i<ix.length;i+=3)if([0,1,2].every(k=>{const x=Math.abs(p[ix[i+k]*3]);return x>.45||(p[ix[i+k]*3+1]>1.43&&x<.10);}))keep.push(ix[i],ix[i+1],ix[i+2]);neck.setIndex(keep);add(neck,face(M.body,look.maps.body));
  add(mix('eye'),M.eye,false);const shoe=new THREE.MeshStandardMaterial({color:'#17181b',roughness:.55,normalMap:M.boot.normalMap});add(geom('boot'),shoe);add(geom('bootR'),shoe);
  const wb=ctx.wearBuf??=wearB.slice().buffer,wg=ctx.wearGeo??={};const cl=n=>wg[n]??=(()=>{const q=wear[n],g=new THREE.BufferGeometry(),A=(k,T)=>new T(wb,q[k][0],q[k][1]),at=(k,a,w,nz)=>g.setAttribute(k,new THREE.BufferAttribute(a,w,nz));at('position',A('p',Float32Array),3);at('normal',A('n',Int16Array),3,true);at('a',A('a',Float32Array),4);g.setIndex(new THREE.BufferAttribute(A('i',Uint16Array),1));if(q.j){at('skinIndex',A('j',Uint8Array),4);at('skinWeight',A('w',Float32Array),4);}return g;})();
  add(cl('jacket'),cloth(look.dye,look.trim));add(cl('trousers'),cloth(look.legs||look.dye,look.trim));
  const hatM=cloth(look.hat,look.hat,{hat:true,roughness:.9}),hats=new THREE.Group(),hd=S.ix.head;for(const n of look.cap?['cap','peak']:['beanie']){const o=new THREE.Mesh(cl(n),hatM);o.castShadow=o.receiveShadow=true;hats.add(o);}hats.position.copy(S.H[hd]).negate();S.bones[hd].add(hats);
  const lm=(c,r=.45)=>new THREE.MeshStandardMaterial({color:c,roughness:r}),mats={pad:lm(look.mitt),back:lm('#151517'),cuff:lm('#151517'),strap:lm(look.trim,.7),dot:lm('#e9e4d8',.55),ringG:lm('#e9e4d8',.55)};
  S.mitts=[mitt(mats),mitt(mats)];S.mitts.forEach(g=>S.root.add(g));
  const up=S.update.bind(S);S.update=(dt,o)=>{up(dt,o);S.mitts.forEach((g,i)=>{g.position.copy(S.gl[i].pos);g.quaternion.copy(S.gl[i].q);});};
  if(look.lift)S.root.traverse(o=>{if(o.material&&o.material!==M.eye)o.material.envMapIntensity=look.lift;});      // he stands outside the spotlight
  world.add(S.root);return S;
}
