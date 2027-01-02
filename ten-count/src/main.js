import * as THREE from 'three';
import {Fighter,build,PUNCH,Spring} from './fighter.js';import {makeTrain,TS,DRILLS,saveTraining} from './train.js';
import rig from './fighter.json';
import bin from './fighter.bin';
import envB from './env.bin';
import castB from './cast.bin';import cast from './cast.json';import {SKINS} from './cast_tex.js';
import {Person} from './people.js';import {Walk} from './walk.js';import {Snd} from './sound.js';
import {LADDER,C,save,champion,record,restart,pick} from './campaign.js';
import tHeadN from './cast/s_head_n.webp';import tHeadR from './cast/s_head_r.webp';import tBodyN from './cast/s_body_n.webp';import tBodyR from './cast/s_body_r.webp';
import tTrN from './cast/s_trunks_n.webp';import tTrR from './cast/s_trunks_r.webp';import tBoN from './cast/s_boot_n.webp';import tBoR from './cast/s_boot_r.webp';
import tGlC from './cast/glove_c.webp';import tGlN from './cast/glove_n.webp';import tGlR from './cast/glove_r.webp';import gloveB from './glove.bin';import gloveJ from './glove.json';
import tEye from './cast/s_eye_c.webp';import tArena from './arena.jpg';import tFloor from './floor.jpg';
const V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z),CZ=-.35;      // CZ: the middle of the ring
const clamp=THREE.MathUtils.clamp,$=id=>document.getElementById(id);

/* ============ TUNING: change these first when testing on the headset ============ */
const T={
  minSpeed:1.5,        // m/s; slower contact is a touch, not a punch
  maxSpeed:6.0,        // m/s that counts as full power
  swingSpeed:0.9,      // m/s; hooks and uppercuts need less, they travel further
  fistRatio:1.50,      // fingertip-to-wrist / knuckle-to-wrist. Open hand ~1.9, fist ~1.0
  fistMemory:0.60,     // s; keep the last fist reading while fingers blur or are hidden
  maxGap:0.50,         // s; longest tracking dropout we join up
  coast:0.28,          // s; how long an unseen swing keeps travelling on its own curve
  speedWindow:0.05,    // s; speed is averaged over this window
  gloveR:0.075,headR:0.112,guardR:0.080,bodyR:0.165,
  rearmDist:0.13,      // m the fist must leave the contact point before it can score again
  rearmTime:0.16,
  duckRead:0.42,       // s; how far behind he is in noticing that you ducked. Higher makes ducking easier
  roundTime:60,restTime:15,rounds:3,walkSpeed:1.0,
  calm:false           // tests only: he stands still and lets himself be hit
};
// Chosen on the start screen. Health is a multiple of normal: 3 means three times as many punches to empty the bar.
const DEFAULTS={him:1,me:1,rounds:3,length:60,gap:0,hurt:1,dodge:1,voice:1,crowd:1,walk:1},S={...DEFAULTS};
/* ============ PUNCH DETECTION ============ */
// First moment a moving point enters a sphere at the origin. Catches fast punches
// that would jump straight through the head between two frames.
function sweep(a,b,r){
  const d=b.clone().sub(a),A=d.lengthSq(),B=2*a.dot(d),C=a.lengthSq()-r*r;if(A<1e-10)return null;
  if(C<=0)return B<0?{t:0,point:a.clone()}:null;      // tracking came back with the fist already inside and still driving in
  const q=B*B-4*A*C;if(q<0)return null;const t=(-B-Math.sqrt(q))/(2*A);
  return t>=0&&t<=1?{t,point:a.clone().addScaledVector(d,t)}:null;
}
function isFist(wrist,knuckle,tips){
  const palm=wrist.distanceTo(knuckle);if(palm<.02)return null;
  return tips.reduce((s,p)=>s+p.distanceTo(wrist),0)/tips.length/palm<T.fistRatio;
}
class Hand{
  constructor(side){this.side=side;this.reset();}
  reset(){this.hist=[];this.path=[];this.pos=null;this.prev=null;this.real=null;this.vel=V();this.turn=V();this.speed=0;this.fist=false;this.fistAt=-9;this.dir=V(0,0,-1);this.spent=null;this.seen=-9;this.ghost=false;this.gap=0;this.at=0;}
  update(now,s){
    const dt=Math.max(.001,now-this.at);this.at=now;this.prev=null;this.ghost=false;
    if(!s){                                            // the cameras lost the hand
      const gone=now-this.seen;
      if(!this.pos||gone>T.coast||this.speed<T.swingSpeed)return;
      // carry the swing on along the curve it was already following
      const w=this.turn.length();if(w>.01)this.vel.applyAxisAngle(this.turn.clone().divideScalar(w),Math.min(w,14)*dt);
      this.prev=this.pos.clone();this.pos=this.pos.clone().addScaledVector(this.vel,dt);this.ghost=true;this.note(now);return;
    }
    const gap=now-this.seen;this.gap=gap;
    if(this.real&&gap<=T.maxGap)this.prev=this.real.clone();   // join the last real sighting to this one
    else{this.hist=[];this.path=[];this.prev=null;}
    this.pos=s.pos.clone();this.real=this.pos;this.seen=now;if(s.dir)this.dir.copy(s.dir);
    // an unclear hand counts as the fist it was; only a clearly open hand clears it
    if(s.fist===true||(s.fist===null&&now-this.fistAt>9)){this.fist=true;this.fistAt=now;}else if(s.fist===false&&now-this.fistAt>T.fistMemory)this.fist=false;
    this.hist.push({t:now,p:this.pos});while(this.hist.length>2&&now-this.hist[1].t>=T.speedWindow)this.hist.shift();
    const h=this.hist[0],d=now-h.t,old=this.vel.clone();
    if(d>.001)this.vel.copy(this.pos).sub(h.p).divideScalar(d);else this.vel.set(0,0,0);
    this.speed=this.vel.length();
    if(gap<.05&&this.speed>.6&&old.length()>.6){const ax=old.clone().cross(this.vel),sn=ax.length()/(old.length()*this.speed);ax.normalize().multiplyScalar(Math.asin(Math.min(1,sn))/dt);this.turn.lerp(ax,Math.min(1,dt*18));}else if(gap<.05)this.turn.multiplyScalar(.8);
    this.note(now);
    if(this.spent&&now-this.spent.t>T.rearmTime&&this.pos.distanceTo(this.spent.p)>T.rearmDist)this.spent=null;
  }
  note(now){this.path.push({t:now,p:this.pos.clone(),s:this.speed});while(this.path.length>2&&now-this.path[0].t>.42)this.path.shift();}
  get peak(){return this.path.reduce((m,q)=>this.at-q.t<.12?Math.max(m,q.s):m,this.speed);}   // hooks slow down just before contact
}
// Judged on the shape of the whole swing, not only the instant of contact: a hook goes out wide and comes back in,
// an uppercut dips and climbs. foeX/meX are the two heads' sideways positions.
function punchType(hand,meX=0,foeX=0){
  const p=hand.pos,d=hand.vel.clone().normalize(),sg=hand.side==='left'?-1:1;let low=p,wide=-9;
  for(const q of hand.path){if(q.p.y<low.y)low=q.p;wide=Math.max(wide,sg*(q.p.x-meX));}
  const rise=p.y-low.y,flat=Math.hypot(p.x-low.x,p.z-low.z);
  // bow: how far the path bulges outward from a straight line between where it began and now
  let bow=0;const a=hand.path[0]?.p||p,cx=p.x-a.x,cz=p.z-a.z,cl=Math.hypot(cx,cz)||1;
  for(const q of hand.path)bow=Math.max(bow,sg*-((q.p.x-a.x)*cz-(q.p.z-a.z)*cx)/cl);
  if((rise>.20&&rise>flat*.8&&d.y>-.2&&rise>2.6*bow)||(d.y>.62&&bow<.10))return'Uppercut';
  if(bow>.05||(wide>.25&&sg*(p.x-foeX)>0&&sg*d.x<.6)||(sg*d.x<-.5&&(bow>.025||sg*d.x<-.68)))return'Hook';
  return hand.side==='left'?'Jab':'Cross';             // orthodox stance
}
// the same punch seen square on, when he has circled round to one side of you
const UP=V(0,1,0);
function squareOn(h){const b=Math.atan2(foe.headPos.x-head.x,head.z-foe.headPos.z);if(Math.abs(b)<.02||Math.abs(b)>1.4)return h;const R=p=>p.clone().sub(head).applyAxisAngle(UP,b).add(head);return{side:h.side,pos:R(h.pos),vel:h.vel.clone().applyAxisAngle(UP,b),path:h.path.map(q=>({...q,p:R(q.p)})),foeX:R(foe.headPos).x};}
function faceZone(n,swing){
  if(n.z<(swing?-.85:-.15))return null;               // straight shots to the back of the head never score
  if(n.y<-.38)return{name:'jaw',mult:1.35};
  if(n.y>.6)return{name:'forehead',mult:.7};
  if(Math.abs(n.x)>.62||n.z<0)return n.y>.1?{name:'temple',mult:1.25}:{name:'cheek',mult:1};
  return{name:'nose',mult:1.15};
}

/* ============ RENDERER ============ */
const renderer=new THREE.WebGLRenderer({antialias:true,powerPreference:'high-performance'});
renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.xr.enabled=true;renderer.xr.setReferenceSpaceType('local-floor');
renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.0;renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
document.body.prepend(renderer.domElement);
const scene=new THREE.Scene();scene.background=new THREE.Color('#14161c');
const camera=new THREE.PerspectiveCamera(62,1,.03,60);scene.add(camera);
const world=new THREE.Group();scene.add(world);
const loads=[],loader=new THREE.TextureLoader(),AN=renderer.capabilities.getMaxAnisotropy();
const tex=(u,srgb=false,an=8)=>{let t;loads.push(new Promise((ok,no)=>{t=loader.load(u,ok,undefined,()=>no(new Error('A texture did not load')));}));if(srgb)t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=Math.min(an,AN);return t;};
{ // image-based light rendered from the arena itself
  const f=new Uint16Array(envB.slice().buffer),t=new THREE.DataTexture(f,512,256,THREE.RGBAFormat,THREE.HalfFloatType);t.mapping=THREE.EquirectangularReflectionMapping;t.minFilter=t.magFilter=THREE.LinearFilter;t.wrapS=THREE.RepeatWrapping;t.needsUpdate=true;
  const p=new THREE.PMREMGenerator(renderer);scene.environment=p.fromEquirectangular(t).texture;p.dispose();t.dispose();
}
scene.environmentIntensity=.34;
const key=new THREE.SpotLight("#ffe6c8",50,12,.62,.7,2);key.position.set(.55,4.7,1.15);key.target.position.set(0,1,-.75);key.castShadow=true;key.shadow.intensity=.82;key.shadow.mapSize.set(1536,1536);key.shadow.camera.near=1.5;key.shadow.camera.far=7;key.shadow.bias=-.0004;key.shadow.normalBias=.012;key.shadow.radius=3;world.add(key,key.target);
const rim=new THREE.DirectionalLight('#c4d8ff',1.15);rim.position.set(-2.2,3.0,-3.6);world.add(rim);const rim2=new THREE.DirectionalLight('#ffdcc2',.8);rim2.position.set(2.6,2.6,-3);world.add(rim2);

/* ============ MATERIALS ============ */
const BLANK=new THREE.DataTexture(new Uint8Array([60,60,60,255]),1,1);BLANK.colorSpace=THREE.SRGBColorSpace;BLANK.needsUpdate=true;
const U={off:{value:V()},sweat:{value:.35},dmg:{value:0},headB:{value:Array.from({length:10},()=>new THREE.Vector4(0,9,0,0))},bodyB:{value:Array.from({length:10},()=>new THREE.Vector4(0,9,0,0))},fresh:{value:new THREE.Vector4(0,9,0,0)},hitP:{value:V(0,9,0)},hitD:{value:V()},time:{value:0}};
const WRAP=THREE.ShaderChunk.lights_physical_pars_fragment.replace('float dotNL = saturate( dot( geometryNormal, directLight.direction ) );\n\tvec3 irradiance = dotNL * directLight.color;',
 'float rawNL = dot( geometryNormal, directLight.direction ); float dotNL = saturate( rawNL );\n\tvec3 irradiance = dotNL * directLight.color;\n\tvec3 sssW = vec3(.34,.13,.07); vec3 sss = saturate((rawNL + sssW)/(1.+sssW)); sss = mix(vec3(dotNL), sss*sss*(3.-2.*sss)*.5+sss*.5, .85);');
const SKINL=WRAP.replace('reflectedLight.directDiffuse += irradiance *','reflectedLight.directDiffuse += sss * directLight.color *');
function skin(c,n,r,head){
  const m=new THREE.MeshStandardMaterial({color:'#eceff8',map:c?tex(c,true):BLANK,normalMap:tex(n),aoMap:null,roughness:1,metalness:0});const rm=tex(r);m.roughnessMap=rm;m.aoMap=rm;m.aoMapIntensity=.9;m.normalScale.set(head?.62:.95,head?.62:.95);
  m.onBeforeCompile=s=>{Object.assign(s.uniforms,{uSweat:U.sweat,uDmg:U.dmg,uHitP:U.hitP,uHitD:U.hitD,uT:U.time,uOff:U.off,uB:head?U.headB:U.bodyB,uFresh:U.fresh});
    s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vRest;uniform vec3 uHitP,uHitD,uOff;uniform vec4 uB[10];').replace('#include <begin_vertex>','vec3 transformed=position;vRest=position-uOff;for(int i=0;i<10;i++){vec3 e=vRest-uB[i].xyz;transformed+=normal*uB[i].w*'+(head?'.0065*exp(-dot(e,e)/.00045)':'.0035*exp(-dot(e,e)/.0022)')+';}'+(head?'{float d=distance(position,uHitP);transformed+=uHitD*exp(-d*d/.0021)+uHitD*.45*sin(d*150.)*exp(-d*d/.0045);}':''));
    s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vRest;uniform float uSweat,uDmg,uT;uniform vec4 uB[10],uFresh;\nfloat bh(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5);}\nfloat bn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(bh(i),bh(i+vec3(1,0,0)),f.x),mix(bh(i+vec3(0,1,0)),bh(i+vec3(1,1,0)),f.x),f.y),mix(mix(bh(i+vec3(0,0,1)),bh(i+vec3(1,0,1)),f.x),mix(bh(i+vec3(0,1,1)),bh(i+vec3(1,1,1)),f.x),f.y),f.z);}').replace('#include <lights_physical_pars_fragment>',SKINL)
     .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=clamp(roughnessFactor*mix(1.12,.74,uSweat),.16,1.);')
     .replace('#include <map_fragment>','#include <map_fragment>\n'+`{ // bruises: red at first, then purple in the middle with a blotchy edge
      float S=${head?'1.':'.42'};float n=bn(vRest*150.*S)*.6+bn(vRest*330.*S)*.4,red=0.,pur=0.;
      for(int i=0;i<10;i++){float w=uB[i].w;if(w<=0.)continue;float d=distance(vRest,uB[i].xyz)*S*(.72+.56*n);red=max(red,exp(-d*d/.00095)*min(1.,w*1.7));pur=max(pur,exp(-d*d/.00034)*smoothstep(.28,.95,w));}
      float fr=exp(-pow(distance(vRest,uFresh.xyz)*S/.030,2.))*uFresh.w;
      float lum=dot(diffuseColor.rgb,vec3(.3,.6,.1)),pale=smoothstep(.04,.25,lum);
      diffuseColor.rgb*=mix(vec3(1.),mix(vec3(1.05,.62,.66),vec3(.98,.47,.45),pale),clamp(red*.85+fr*.8,0.,1.));
      diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.050,.012,.026),vec3(.155,.040,.088),pale),pur*(.50+.28*n));}`);};
  m.customProgramCacheKey=()=>'skin'+head;return m;}
const pbr=(c,n,r,o={})=>{const rm=tex(r);return new THREE.MeshStandardMaterial({map:c?tex(c,true):BLANK,normalMap:tex(n),roughnessMap:rm,aoMap:rm,roughness:1,...o});};
const M={head:skin(null,tHeadN,tHeadR,true),body:skin(null,tBodyN,tBodyR,false),trunks:pbr(null,tTrN,tTrR,{side:THREE.DoubleSide}),boot:pbr(null,tBoN,tBoR),eye:new THREE.MeshStandardMaterial({map:tex(tEye,true),roughness:.06,color:'#d9d2cc'})};

// every glove shares one set of textures: the leather is baked in grey and dyed here, tape, laces and thread keep their own colour (mask in the blue channel)
const gloveTex={normalMap:tex(tGlN),map:tex(tGlC,true),roughnessMap:tex(tGlR)};
function gloveMat(c){const u={value:new THREE.Color(c)},m=new THREE.MeshPhysicalMaterial({...gloveTex,aoMap:gloveTex.roughnessMap,normalMapType:THREE.ObjectSpaceNormalMap,roughness:1,clearcoat:.30,clearcoatRoughness:.34,specularIntensity:.9});
  m.onBeforeCompile=s=>{s.uniforms.dye=u;s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nuniform vec3 dye;').replace('#include <map_fragment>',`#include <map_fragment>
    float hide=texture2D(roughnessMap,vRoughnessMapUv).b;diffuseColor.rgb*=mix(vec3(1.),dye*1.66,hide);`).replace('#include <clearcoat_normal_fragment_maps>','#include <clearcoat_normal_fragment_maps>\nclearcoatNormal=normalize(mix(clearcoatNormal,normal,.75));').replace('#include <lights_physical_fragment>','#include <lights_physical_fragment>\nmaterial.clearcoat*=hide;');};
  m.customProgramCacheKey=()=>'glove';m.dye=u.value;return m;}
Object.assign(M,{glove:gloveMat('#31985f'),glove2:gloveMat('#12308f')});
const DYE={pell:'#2c8a58',vance:'#7a38a6',tarr:'#565b61',okada:'#0a9196',moreau:'#c9c4b8',cruz:'#d97f12',hale:'#c9c6c1',cole:'#93b820',amari:'#232326',steele:'#c4933a'};

/* ============ FIGHTER MESHES ============ */
const rigB=bin.slice().buffer;
function geom(n,g=rig.geo[n],ab=rigB){const b=new THREE.BufferGeometry(),A=(k,T_)=>new T_(ab,g[k][0],g[k][1]);b.setAttribute('position',new THREE.BufferAttribute(A('p',Float32Array),3));b.setAttribute('normal',new THREE.BufferAttribute(A('n',Int16Array),3,true));b.setAttribute('uv',new THREE.BufferAttribute(A('uv',Float32Array),2));b.setIndex(new THREE.BufferAttribute(A('i',Uint16Array),1));
  if(g.j){b.setAttribute('skinIndex',new THREE.BufferAttribute(A('j',Uint8Array),4));b.setAttribute('skinWeight',new THREE.BufferAttribute(A('w',Float32Array),4));}return b;}
const F=new Fighter(rig);world.add(F.root);
const skel=new THREE.Skeleton(F.bones,F.H.map(h=>new THREE.Matrix4().makeTranslation(-h.x,-h.y,-h.z)));
const parts={};
for(const [n,m] of [['head','head'],['body','body'],['trunks','trunks'],['boot','boot'],['bootR','boot'],['eye','eye']]){const o=new THREE.SkinnedMesh(geom(n),M[m]);parts[n]=o;o.frustumCulled=false;o.castShadow=n!=='eye';o.receiveShadow=true;o.bind(skel,new THREE.Matrix4());F.root.add(o);}
// ---- put a different man in the ring: new skull, build, skin and kit on the same skeleton
const baseGeo={};for(const n in parts){const g=parts[n].geometry;baseGeo[n]={p:g.attributes.position.array.slice(),n:g.attributes.normal.array.slice()};}
const castA=castB.slice().buffer,texCache={};
function skinOf(id){return texCache[id]??=Promise.all(Object.entries(SKINS[id]).map(([k,u])=>new Promise((ok,no)=>{const t=loader.load(u,()=>{renderer.initTexture(t);ok([k,t]);},undefined,()=>no(new Error('A fighter did not load')));t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=Math.min(8,AN);}))).then(Object.fromEntries);}
function freeSkins(keep){for(const id in texCache)if(!keep.includes(id)){texCache[id].then(s=>Object.values(s).forEach(t=>t.dispose())).catch(()=>{});delete texCache[id];}}
// the part of the forearm inside the cuff has to fit it, however big the man
function slimWrist(p,heads){for(const e of['.L','.R']){const A=V(...heads[rig.names.indexOf('lowerarm01'+e)]),W=V(...heads[rig.names.indexOf('wrist'+e)]),d=W.clone().sub(A),L=d.length(),q=V();d.divideScalar(L);
  for(let i=0;i<p.length;i+=3){q.set(p[i],p[i+1],p[i+2]).sub(A);const t=q.dot(d);if(t<L-.19||t>L+.25)continue;q.addScaledVector(d,-t);const r=q.length();if(r>.14)continue;const k=clamp((t-L+.19)/.07,0,1),m=.0325,to=r>m?m+(r-m)*.12:r,f=1+(to/Math.max(r,1e-5)-1)*k*k*(3-2*k);
    p[i]=A.x+d.x*t+q.x*f;p[i+1]=A.y+d.y*t+q.y*f;p[i+2]=A.z+d.z*t+q.z*f;}}}
let onDeck=-1,ticket=0;
async function setOpponent(i){
  const my=++ticket,id=LADDER[i].id,s=await skinOf(id);if(my!==ticket)return false;
  for(const [k,t] of Object.entries(s)){M[k].map=t;M[k].needsUpdate=true;}M.glove.dye.set(DYE[id]);
  const c=cast[id];const raw=(c?c.heads:rig.heads).map(h=>[h[0],h[1]+.833,h[2]]);let heads=raw,top=0;
  for(const n in parts){const src=n==='bootR'?'boot':n,g=parts[n].geometry,P=g.attributes.position,b=baseGeo[n],q=c?.geo[src];
    if(!q){P.array.set(b.p);g.attributes.normal.array.set(b.n);}
    else{const d=new Int16Array(castA,q[0],b.p.length);for(let k=0;k<d.length;k++)P.array[k]=b.p[k]+d[k]/32767*.5*(n==='bootR'&&k%3===0?-1:1);g.attributes.normal.array.set(q[1]!==undefined?new Int16Array(castA,q[1],b.n.length):b.n);}
    if(n==='head')for(let k=1;k<P.array.length;k+=3)top=Math.max(top,P.array[k]);
    if(n==='head'||n==='body'){const fit=build(rig.names,raw,top);fit.skin(P.array,g);slimWrist(P.array,heads=fit.heads);}      // the left hand belongs to the head's mesh
    P.needsUpdate=g.attributes.normal.needsUpdate=true;}
  F.setHeads(heads.map(h=>[h[0],h[1]-.833,h[2]]));F.H.forEach((h,k)=>skel.boneInverses[k].makeTranslation(-h.x,-h.y,-h.z));U.off.value.set(...(c?c.off:[0,0,0]));
  F.style={slip:LADDER[i].slip,pace:LADDER[i].pace};onDeck=i;heal();freeSkins([id]);return true;
}
const gG=geom('glove',gloveJ,gloveB.slice().buffer),armG=(()=>{const P=[[.0005,.150],[.030,.152],[.031,.17],[.0325,.212],[.0375,.245],[.042,.29],[.0445,.315],[.0425,.345],[.036,.367],[.022,.382],[.0005,.386]].map(q=>new THREE.Vector2(q[0],q[1])),g=new THREE.LatheGeometry(new THREE.SplineCurve(P).getPoints(40),28);g.rotateX(Math.PI/2);g.translate(0,0,-.10);return g;})(),
  upG=(()=>{const g=new THREE.LatheGeometry([[.0415,0],[.042,.15],[.046,.5],[.047,1],[.0005,1.04]].map(q=>new THREE.Vector2(q[0],q[1])),24);g.rotateX(Math.PI/2);return g;})(),
  sleeveM=(()=>{const c=document.createElement('canvas');c.width=c.height=64;const x=c.getContext('2d'),im=x.createImageData(64,64);for(let i=0;i<4096;i++){const u=i%64,v=i>>6,k=i*4;im.data[k]=128+34*Math.sin(u*Math.PI/4);im.data[k+1]=128+26*Math.sin(v*Math.PI/4+(u>>2)%2*3.14);im.data[k+2]=235;im.data[k+3]=255;}x.putImageData(im,0,0);const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(26,30);return new THREE.MeshStandardMaterial({color:'#1d222c',roughness:.78,normalMap:t,normalScale:new THREE.Vector2(.35,.35)});})();
function glove(m,right){const g=new THREE.Group(),o=new THREE.Mesh(gG,m);o.scale.set(right?-1.03:1.03,1.03,1.03);o.castShadow=o.receiveShadow=true;g.add(o);g.o=o;g.sq=0;return g;}
function squash(g,dt){g.sq*=Math.exp(-15*dt);const q=g.sq,o=g.o;o.scale.set(Math.sign(o.scale.x)*1.03*(1+.07*q),1.03*(1+.07*q),1.03*(1-.15*q));}      // the padding gives when it lands
const hisG=[glove(M.glove,false),glove(M.glove,true)];hisG.forEach(g=>F.root.add(g));
const mine={left:glove(M.glove2,false),right:glove(M.glove2,true)};Object.values(mine).forEach(g=>{g.visible=false;world.add(g);g.arm=new THREE.Mesh(armG,sleeveM);g.arm.position.z=.10;g.add(g.arm);g.up=new THREE.Mesh(upG,sleeveM);g.up.frustumCulled=false;g.add(g.up);});
// your own arm in a dark training sleeve: the forearm leaves the cuff towards where your elbow must be, the upper arm runs on to your shoulder
function aimArm(g,side){const s=side==='left'?-1:1,iq=g.quaternion.clone().invert(),w=V(0,0,.10).applyQuaternion(g.quaternion).add(g.position),sh=V(head.x+s*.19,head.y-.27,head.z+.07),d=w.clone().sub(sh),D=clamp(d.length(),.14,.53);d.normalize();
  const a=(.29*.29-.26*.26+D*D)/(2*D),h=Math.sqrt(Math.max(0,.29*.29-a*a)),p=V(s*.45,-1,.1);p.addScaledVector(d,-p.dot(d)).normalize();
  const e=sh.clone().addScaledVector(d,a).addScaledVector(p,h).sub(w).normalize().applyQuaternion(iq),back=V(0,0,1),an=e.angleTo(back),dir=back.clone().lerp(e,an>1e-3?Math.min(1,.075/an):0).normalize();g.arm.quaternion.slerp(new THREE.Quaternion().setFromUnitVectors(back,dir),.35);
  const el=V(0,0,.232).applyQuaternion(g.arm.quaternion).add(V(0,0,.10)),top=sh.sub(g.position).applyQuaternion(iq).sub(el),n=top.length();g.up.position.copy(el);g.up.scale.set(1,1,n);g.up.quaternion.setFromUnitVectors(back,top.divideScalar(n));}

/* ============ THE OTHER PEOPLE ============ */
const pctx={loader:tex,SKINL,world},crew={me:new Person(pctx,'coach',{lift:2.3,shape:{joint:.212,drop:.012,bulk:.16,arm:.05,waist:.02}}),him:new Person(pctx,'rival',{lift:6.5,shape:{joint:.218,drop:.012,bulk:.14,arm:.04,waist:0}}),ref:new Person(pctx,'ref',{lift:1.5,shadow:true,shape:{joint:.206,drop:.016,bulk:.26,arm:.06,waist:0}})};

/* ============ ARENA ============ */
{ const g=new THREE.BufferGeometry(),p=[],uv=[],ix=[],W=96,H=56,th0=0,th1=140*Math.PI/180,R=15;       // panorama cropped below the ring
  for(let j=0;j<=H;j++)for(let i=0;i<=W;i++){const a=(i/W-.5)*Math.PI*2,th=th0+(th1-th0)*j/H;p.push(R*Math.sin(a)*Math.sin(th),1.6+R*Math.cos(th),-R*Math.cos(a)*Math.sin(th));uv.push(i/W,1-j/H);}
  for(let j=0;j<H;j++)for(let i=0;i<W;i++){const a=j*(W+1)+i,b=a+W+1;ix.push(a,b,a+1,a+1,b,b+1);}
  g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(ix);
  const t=tex(tArena,true,8);const m=new THREE.MeshBasicMaterial({map:t,side:THREE.DoubleSide,toneMapped:false,depthWrite:false});
  const o=new THREE.Mesh(g,m);o.renderOrder=-10;o.frustumCulled=false;world.add(o);}
const ring=new THREE.Group();ring.position.z=CZ;ring.rotation.y=-Math.PI/4;world.add(ring);      // turned so that your corner is straight behind you and his is straight ahead
{ const f=new THREE.Mesh(new THREE.PlaneGeometry(7.32,7.32),new THREE.MeshBasicMaterial({map:tex(tFloor,true,16),toneMapped:false}));f.rotation.x=-Math.PI/2;ring.add(f);
  const sh=new THREE.Mesh(new THREE.PlaneGeometry(6,6),new THREE.ShadowMaterial({opacity:.62,color:'#1a1206'}));sh.rotation.x=-Math.PI/2;sh.position.y=.003;sh.receiveShadow=true;ring.add(sh);
  const std=(c,r,o={})=>new THREE.MeshStandardMaterial({color:c,roughness:r,envMapIntensity:1,...o});
  // vinyl-wrapped ropes: spiral tape seams come from a small procedural normal map
  const cv=document.createElement('canvas');cv.width=cv.height=64;const x=cv.getContext('2d'),im=x.createImageData(64,64);for(let j=0;j<64;j++)for(let i=0;i<64;i++){const u=((i+j)%64)/64,h=u<.10?Math.cos(u/.10*Math.PI):0,k=(j*64+i)*4;im.data[k]=128+h*88;im.data[k+1]=128+h*60;im.data[k+2]=235;im.data[k+3]=255;}x.putImageData(im,0,0);
  const nt=new THREE.CanvasTexture(cv);nt.wrapS=nt.wrapT=THREE.RepeatWrapping;nt.repeat.set(70,1);
  const rc=['#8f1218','#cfc9bd','#cfc9bd','#14307c'],rm=rc.map(c=>std(c,.38,{normalMap:nt,normalScale:new THREE.Vector2(.55,.55)})),steel=std('#b9bcc2',.26,{metalness:1}),black=std('#0c0d10',.5);
  const hs=[.46,.76,1.06,1.36],E=3.05;
  hs.forEach((h,i)=>{for(let k=0;k<4;k++){const a=k*Math.PI/2,c=new THREE.CatmullRomCurve3([-E,-E*.5,0,E*.5,E].map(q=>V(q,h-.022*(1-(q/E)**2),-E-.012*(1-(q/E)**2))));const o=new THREE.Mesh(new THREE.TubeGeometry(c,40,.0205,12),rm[i]);o.rotation.y=a;ring.add(o);}});
  for(let k=0;k<4;k++)for(const q of[-1.05,1.05]){const g=new THREE.Group();g.rotation.y=k*Math.PI/2;const st=new THREE.Mesh(new THREE.BoxGeometry(.034,.96,.006),black);st.position.set(q,.91,-E-.012);g.add(st);for(const h of hs){const c=new THREE.Mesh(new THREE.CylinderGeometry(.029,.029,.05,16),black);c.rotation.z=Math.PI/2;c.position.set(q,h-.02,-E-.01);g.add(c);}ring.add(g);}
  const shape=(w,d,r)=>{const s=new THREE.Shape(),a=w/2,b=d/2;s.moveTo(-a+r,-b);s.lineTo(a-r,-b);s.quadraticCurveTo(a,-b,a,-b+r);s.lineTo(a,b-r);s.quadraticCurveTo(a,b,a-r,b);s.lineTo(-a+r,b);s.quadraticCurveTo(-a,b,-a,b-r);s.lineTo(-a,-b+r);s.quadraticCurveTo(-a,-b,-a+r,-b);return s;};
  const padG=new THREE.ExtrudeGeometry(shape(.27,.12,.05),{depth:1.0,bevelEnabled:true,bevelSize:.02,bevelThickness:.03,bevelSegments:4,curveSegments:8});padG.rotateX(-Math.PI/2);padG.translate(0,.36,0);
  [[-1,-1,'#8f1218'],[1,-1,'#cfc9bd'],[-1,1,'#cfc9bd'],[1,1,'#14307c']].forEach(([sx,sz,c])=>{const g=new THREE.Group(),P=3.33;const post=new THREE.Mesh(new THREE.CylinderGeometry(.057,.057,2.75,24),steel);post.position.set(sx*P,.14,sz*P);g.add(post);const cap=new THREE.Mesh(new THREE.SphereGeometry(.062,20,12),steel);cap.position.set(sx*P,1.52,sz*P);g.add(cap);
    const pad=new THREE.Mesh(padG,std(c,.42));pad.position.set(sx*3.05,0,sz*3.05);pad.rotation.y=Math.atan2(sx,sz);g.add(pad);
    for(const h of hs){const b=new THREE.Mesh(new THREE.CylinderGeometry(.017,.017,.36,12),steel);b.position.set(sx*3.2,h,sz*3.2);b.rotation.set(Math.PI/2,0,0);b.rotation.order='YXZ';b.rotation.y=Math.atan2(sx,sz);g.add(b);const n=new THREE.Mesh(new THREE.CylinderGeometry(.028,.028,.075,6),steel);n.position.copy(b.position);n.rotation.copy(b.rotation);g.add(n);}ring.add(g);});
}

/* ============ SCREENS, TEXT, EFFECTS ============ */
const mesh=(g,m,p,parent)=>{const o=new THREE.Mesh(g,m);if(p)o.position.set(...p);parent&&parent.add(o);return o;};
function panel(w,h,mw){const c=document.createElement('canvas');c.width=w;c.height=h;const tx=new THREE.CanvasTexture(c);tx.colorSpace=THREE.SRGBColorSpace;tx.anisotropy=8;const m=mesh(new THREE.PlaneGeometry(mw,mw*h/w),new THREE.MeshBasicMaterial({map:tx,transparent:true,fog:false,depthWrite:false,toneMapped:false}));return{c,g:c.getContext('2d'),tx,m};}
const board=panel(1024,512,6.05);world.add(board.m);board.m.material.transparent=false;                        // the arena's own big screen
const FONT='"Avenir Next Condensed","Arial Narrow",Arial,sans-serif';
const pops=[0,1,2,3].map(()=>{const p=panel(512,96,.30);p.life=0;p.m.visible=false;p.m.material.depthTest=false;p.m.renderOrder=20;world.add(p.m);return p;});let popI=0;
function pop(text,pos,color='#fff'){const p=pops[popI++%pops.length],g=p.g;g.clearRect(0,0,512,96);g.font=`700 46px ${FONT}`;g.textAlign='center';g.textBaseline='middle';g.lineWidth=9;g.lineJoin='round';g.strokeStyle='#0a0c10cc';g.strokeText(text,256,48,490);g.fillStyle=color;g.fillText(text,256,48,490);p.tx.needsUpdate=true;p.m.position.copy(pos);p.m.position.y+=.19;p.m.position.z+=.10;p.life=1;p.m.visible=true;}
/* ---- what you see through battered eyes: lids swell shut from above and below, each eye on its own.
   Drawn over everything, straight onto the screen of each eye, in degrees from where that eye is looking, so it is the same size in VR and on a flat screen. */
const H={hurt:[0,0],lid:[0,0],blink:0,u:{lid:{value:new THREE.Vector2()},blink:{value:0},hit:{value:new THREE.Vector4()},veil:{value:0},dark:{value:0},tunnel:{value:0},time:U.time,flat_:{value:1},eye:{value:0}}};      // eye: -1 left, 1 right, 0 flat screen
const eyes=mesh(new THREE.PlaneGeometry(2,2),new THREE.ShaderMaterial({uniforms:H.u,transparent:true,depthTest:false,depthWrite:false,toneMapped:false,side:THREE.DoubleSide,
  vertexShader:`varying vec2 r;void main(){vec2 p=position.xy;r=vec2((p.x+projectionMatrix[2][0])/projectionMatrix[0][0],(p.y+projectionMatrix[2][1])/projectionMatrix[1][1]);gl_Position=vec4(p,0.,1.);}`,
  fragmentShader:`precision highp float;varying vec2 r;uniform float eye;uniform vec2 lid;uniform vec4 hit;uniform float blink,veil,time,flat_,dark,tunnel;
   float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}
   float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
   void main(){float e=eye;
    vec2 a=degrees(atan(r))*(e==0.?flat_:1.);float s=e==0.?smoothstep(-22.,22.,a.x):step(0.,e),side=e==0.?s*2.-1.:e;     // a flat screen shows both eyes at once: left half, right half
    float l=mix(lid.x,lid.y,s),out_=clamp(a.x*side/42.,-.5,1.3),q=pow(l,.75);
    float lump=(n(vec2(a.x*.055+side*7.,1.3))-.5)*14.*l+(n(vec2(a.x*.13,side*3.))-.5)*4.*l;
    float up=mix(70.,11.,q)-l*17.*out_*out_*sign(out_)-.0045*a.x*a.x+lump,lo=-mix(74.,25.,q)+l*13.*max(out_,0.)+.0055*a.x*a.x-lump*.7;
    float b=blink;up=mix(up,-6.,b);lo=mix(lo,-7.,b);
    float soft=mix(30.,15.,l)*(1.-.5*b),cu=smoothstep(up-soft*.55,up+soft*.65,a.y),cl=smoothstep(lo+soft*.5,lo-soft*.6,a.y),c=1.-(1.-cu)*(1.-cl);
    // lashes of a drooping lid, far too close to be in focus
    float la=n(vec2(a.x*.42+a.y*.10*side,4.))*smoothstep(up-soft*1.25,up-soft*.1,a.y)*(1.-cu)*smoothstep(.25,.7,l)*.42;
    float dusk=n(a*.05+3.),deep=smoothstep(.25,1.,c);
    vec3 flesh=mix(vec3(.46,.105,.085),vec3(.135,.022,.040),deep);flesh=mix(flesh,vec3(.20,.05,.13),.45*dusk*cl);flesh=mix(flesh,vec3(.022,.006,.010),smoothstep(.72,1.,c)*.72);
    float A=c*mix(.90,.965,deep);
    // watering, bloodshot: a thin veil that gathers near the lids, a dark rim that beats with the pulse
    float rim=smoothstep(16.,52.,length(a*vec2(.85,1.))),wet=veil*(.05+.30*rim*(.7+.6*n(a*.07+vec2(time*.05,0.))));
    vec3 col=mix(vec3(.50,.16,.14),flesh,clamp(A/(A+wet+.001),0.,1.));A=1.-(1.-A)*(1.-wet)*(1.-la);
    // the punch itself: a burst of light from the side it landed on, gone in a blink
    float sp=hit.w*(.35+.65*exp(-dot(a-hit.xy,a-hit.xy)/1500.));col=mix(col,vec3(.95,.42,.33),sp*.75/(A+sp+.001));A=1.-(1.-A)*(1.-sp*.62);
    // between places: a moment of darkness, and a softly narrowed view while you are carried along
    float k=max(dark,tunnel*smoothstep(26.,50.,length(a)));col=mix(col,vec3(0.),k/(k+A*(1.-k)+.0001));A=1.-(1.-A)*(1.-k);
    gl_FragColor=vec4(col,A);}`}),null,world);eyes.frustumCulled=false;eyes.renderOrder=30;
eyes.onBeforeRender=(r,s,c)=>{const i=r.xr.isPresenting?r.xr.getCamera().cameras.indexOf(c):-1;H.u.eye.value=i<0?0:i?1:-1;eyes.material.uniformsNeedUpdate=true;(H.seen??={})[H.u.eye.value]=1;};
function hurtMe(move,dmg){const near=move==='hook'||move==='jab'?1:0;H.hurt[near]+=dmg;H.hurt[1-near]+=dmg*(move==='jab'?.7:move==='uppercut'?.6:.3);H.blink=1;H.u.hit.value.set((near?1:-1)*(move==='jab'?8:26),move==='uppercut'?-22:4,0,1);}
function seeHurt(dt){const on=G.mode!=='menu',d=on?clamp((100-G.me)/100,0,1):0,worst=Math.max(H.hurt[0],H.hurt[1]),top=.96*Math.pow(clamp((d-.10)/.90,0,1),.85)*(G.phase==='over'?.62:1)*S.hurt;
  if(d<=0)H.hurt=[0,0];for(let k=0;k<2;k++){const to=worst?top*(.38+.62*H.hurt[k]/worst):0;H.lid[k]+=(to-H.lid[k])*(1-Math.exp(-(to>H.lid[k]?1.6:d?.9:9)*dt));}      // swelling comes up over a second or two
  H.blink*=Math.exp(-11*dt);const u=H.u,hit=u.hit.value;hit.w*=Math.exp(-9*dt);u.lid.value.set(H.lid[0],H.lid[1]);u.blink.value=.78*Math.min(1,H.blink*1.25)*Math.min(1,S.hurt*2);
  const beat=Math.pow(Math.max(0,Math.sin(now*(5.5+4*d))),6);u.veil.value=S.hurt*clamp((d-.22)/.7,0,1)*(.62+.38*beat);u.flat_.value=camera.fov>90?1:1.35;eyes.visible=on&&(u.dark.value>.003||u.tunnel.value>.01||hit.w>.01||H.blink>.02||H.lid[0]+H.lid[1]>.004||u.veil.value>.004);}
// sweat thrown off by clean shots
const SP=150,sP=new Float32Array(SP*3).fill(-9),sV=Array.from({length:SP},()=>V()),sL=new Float32Array(SP);let sI=0;const sG=new THREE.BufferGeometry();sG.setAttribute('position',new THREE.BufferAttribute(sP,3));
{const c=document.createElement('canvas');c.width=c.height=32;const x=c.getContext('2d'),g=x.createRadialGradient(13,12,1,16,16,15);g.addColorStop(0,'#fff');g.addColorStop(.35,'#dfe9f2cc');g.addColorStop(1,'#bcd0e000');x.fillStyle=g;x.fillRect(0,0,32,32);var sweatT=new THREE.CanvasTexture(c);}
const spray=new THREE.Points(sG,new THREE.PointsMaterial({size:.009,map:sweatT,transparent:true,depthWrite:false,opacity:.85,color:'#fff4e2'}));spray.frustumCulled=false;world.add(spray);
function burst(at,dir,n){for(let i=0;i<n;i++){const k=sI++%SP;sP[k*3]=at.x+(Math.random()-.5)*.07;sP[k*3+1]=at.y+(Math.random()-.5)*.09;sP[k*3+2]=at.z+(Math.random()-.5)*.05;sV[k].set(dir.x*2.2+(Math.random()-.5)*2.6,dir.y*1.6+Math.random()*1.9,dir.z*1.7+(Math.random()-.5)*2);sL[k]=.5+Math.random()*.3;}}
const dbg=new THREE.Group();world.add(dbg);const wire=(r,c)=>mesh(new THREE.SphereGeometry(r,14,10),new THREE.MeshBasicMaterial({color:c,wireframe:true,transparent:true,opacity:.4,depthTest:false}),null,dbg);
const Z={head:wire(T.headR,'#6cff9a'),body:wire(T.bodyR,'#6cc8ff'),g0:wire(T.guardR,'#ff7866'),g1:wire(T.guardR,'#ff7866'),l:wire(T.gloveR,'#ffe066'),r:wire(T.gloveR,'#ffe066')};

/* ============ SOUND ============ */
let ac;
function audio(){try{ac??=new(window.AudioContext||window.webkitAudioContext)();ac.resume();Snd.start(ac);Snd.ready(['c','h','r',LADDER[C.sel].id]);}catch{}}
function thump(power,dull){if(!ac)return;const t=ac.currentTime,o=ac.createOscillator(),g=ac.createGain();o.frequency.setValueAtTime(dull?95:170,t);o.frequency.exponentialRampToValueAtTime(42,t+.13);g.gain.setValueAtTime(.3+.5*power,t);g.gain.exponentialRampToValueAtTime(.001,t+.2);o.connect(g).connect(Snd.out);o.start(t);o.stop(t+.21);
  const n=ac.createBufferSource(),b=ac.createBuffer(1,ac.sampleRate*.05,ac.sampleRate),d=b.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=(Math.random()*2-1)*(1-i/d.length)**2;n.buffer=b;const ng=ac.createGain(),f=ac.createBiquadFilter();f.type='lowpass';f.frequency.value=dull?500:2600;ng.gain.value=.25+.5*power;n.connect(f).connect(ng).connect(Snd.out);n.start(t);}
function bell(k=1){if(!ac)return;for(let i=0;i<k;i++)for(const [f,v] of [[880,.22],[1320,.12],[2217,.07]]){const t=ac.currentTime+i*.28,o=ac.createOscillator(),g=ac.createGain();o.frequency.value=f;g.gain.setValueAtTime(v,t);g.gain.exponentialRampToValueAtTime(.001,t+1.1);o.connect(g);g.connect(Snd.out);g.connect(Snd.hall);o.start(t);o.stop(t+1.2);}}


/* ============ GAME ============ */
const hands={left:new Hand('left'),right:new Hand('right')},head=V(0,1.6,0);
const G={mode:'menu',phase:'idle',t:0,round:1,me:100,him:100,dist:.80,eye:1.6,msg:'',landed:0,thrown:0,best:0,combo:0,comboAt:-9,body:0,ate:{jab:0,cross:0,hook:0,uppercut:0},last:'',hold:0,reach:0};
const foe={guard:'high',guardT:1,state:'guard',st:0,arm:0,move:'jab',chain:0,from:V(),target:V(),done:false,next:2,headPos:V(),headPrev:V(),bodyPos:V(),bodyPrev:V(),fresh:true,legs:1,ang:0,angTo:0,off:0,offTo:0,roamT:1,evT:-9},arms=[0,1].map(()=>({p:V(),prev:V()}));
let now=0;
function setPhase(p,t=0,msg=''){G.phase=p;G.t=t;G.msg=msg;G.hold=0;}
// ---- his size follows your standing height, read continuously so one bad moment can't shrink him
const wantSize=()=>clamp(G.eye/1.47,.74,1.34)*(LADDER[C.sel].big||1);
const tall={q:[],t:0,clear(){this.q.length=0;this.t=0;},
  add(y){if(now-this.t<.1&&this.q.length)return;this.t=now;this.q.push(y);if(this.q.length>120)this.q.shift();},     // last 12 seconds
  read(){const s=[...this.q].sort((a,b)=>a-b);return s.length?clamp(s[Math.min(s.length-1,s.length*.8|0)],.9,2.1):G.eye;}};
// ---- where you are standing: he walks with you, but leaning, slipping and quick steps back still make him miss
const spot=V();
/* ---- the corner. The game is played around the middle of the ring, where 0,0 is where you stand to fight. Before a round you stand in your corner instead:
   "stage" is how far you are from the middle, and riding it back to 0 is the walk. In VR the world moves, on a flat screen the camera does. */
const CORNER=CZ+3.53,HIS=CZ-3.58,stage=V(),ride={to:0,v:0,foot:0,gone:0},base={x:0,z:0,yaw:0};
function putWorld(){if(G.mode!=='xr'){world.position.set(0,0,0);world.rotation.y=0;}else{world.rotation.y=base.yaw;world.position.copy(stage).applyAxisAngle(V(0,1,0),base.yaw).multiplyScalar(-1);world.position.x+=base.x;world.position.z+=base.z;}world.updateMatrixWorld(true);}
function shift(d){if(!d)return;stage.z+=d;head.z+=d;spot.z+=d;for(const h of Object.values(hands)){for(const q of new Set([h.pos,h.real,...h.hist.map(a=>a.p),...h.path.map(a=>a.p)]))if(q)q.z+=d;}if(G.mode==='flat')camera.position.z+=d;putWorld();}
function standAt(z){shift(z-stage.z);ride.to=z;ride.v=0;}
function carry(dt,input){const L=ride.to-stage.z,a=Math.abs(L);if(a<1e-4){ride.v=0;return;}const top=T.walkSpeed,want=Math.min(top,.08+a*1.35);ride.v+=clamp(want-ride.v,-2.2*dt,.85*dt);const d=Math.sign(L)*Math.min(a,ride.v*dt);shift(d);for(const k of['left','right'])if(input[k])input[k].pos.z+=d;
  ride.gone+=Math.abs(d);if((ride.foot+=Math.abs(d))>.64){ride.foot=0;Snd.foot(.55+.45*ride.v);}}
function follow(dt){
  if(G.mode!=='xr'){spot.copy(stage);return;}
  tall.add(head.y);const still=G.phase!=='fight';
  if(still&&G.phase!=='over'){G.eye=tall.read();F.s+=(wantSize()-F.s)*(1-Math.exp(-4*dt));}
  const dx=clamp(head.x,-1.7,1.7)-spot.x,dz=clamp(head.z-stage.z,-1.2,1.8)+stage.z-spot.z,d=Math.hypot(dx,dz),slack=still?.03:.12;
  if(d>slack&&G.phase!=='over'){if(!still&&dz<0&&-dz<d*1.01&&Math.abs(dz)>Math.abs(dx)&&foe.headPos.distanceTo(head)>.46)return;const k=(1-slack/d)*(1-Math.exp(-(still?4:1.3)*dt));spot.x+=dx*k;spot.z+=dz*k;}
}
function refit(){foe.fresh=foe.reseat=true;F.ret=[null,null];F.adv=0;F.fresh=true;F.s=wantSize();F.fall=0;F.goal.set(0,0,0);}
// ---- bruises: each clean shot marks the nearest point of his skin; repeated shots to one place build up and swell
function heal(){for(const k of['headB','bodyB'])for(const b of U[k].value)b.set(0,9,0,0);U.fresh.value.w=0;U.dmg.value=0;F.puff=[0,0];}
function bruise(part,p,amount){                       // p: rest-pose point
  const a=parts[part].geometry.attributes.position.array,o=U.off.value;let bd=9,bi=0;for(let i=0;i<a.length;i+=3){const d=(a[i]-p.x)**2+(a[i+1]-p.y)**2+(a[i+2]-p.z)**2;if(d<bd){bd=d;bi=i;}}
  const q=V(a[bi]-o.x,a[bi+1]-o.y,a[bi+2]-o.z),L=U[part==='head'?'headB':'bodyB'].value,near=part==='head'?.022:.05;let s=null,best=near,weak=L[0];
  for(const b of L){const d=Math.hypot(b.x-q.x,b.y-q.y,b.z-q.z);if(b.w>0&&d<best){best=d;s=b;}if(b.w<weak.w)weak=b;}
  if(s){s.w=Math.min(1,s.w+amount);}else weak.set(q.x,q.y,q.z,amount);U.fresh.value.set(q.x,q.y,q.z,1);
  if(part==='head')for(const k of[0,1]){const d=Math.hypot(q.x-(k?-.033:.033),q.y-1.640,q.z-.125);F.puff[k]=Math.min(.78,F.puff[k]+amount*.55*Math.exp(-d*d/.0016));}   // an eye can swell shut
}
function resetBout(){heal();resetWits();show.reset();Object.assign(G,{round:1,me:100,him:100,landed:0,thrown:0,best:0,combo:0,last:'',reach:0,body:0,ate:{jab:0,cross:0,hook:0,uppercut:0}});foe.state='guard';foe.next=2;F.act=null;refit();}
const foeInfo=()=>G.drill?train.profile(LADDER[C.sel]):LADDER[C.sel],setRounds=()=>{T.rounds=S.rounds+(C.sel===LADDER.length-1?2:0);};
function startRound(){setPhase('count',3,'ROUND '+G.round);foe.walk=null;foe.state='guard';foe.next=1.8;F.act=null;}
function intro(){setRounds();setPhase('intro',0,'');G.won=false;foe.state='guard';F.act=null;party.stop();show.intro();}
function finish(msg){
  const won=G.him<=0||(G.me>0&&/YOU WIN/.test(msg)),title=C.sel===LADDER.length-1,ko=G.him<=0||G.me<=0;
  const first=record(C.sel,won,(ko?'KO round ':'Points, round ')+G.round);G.won=won;
  setPhase('over',0,won&&title?(first?'NEW WORLD CHAMPION':'STILL THE CHAMPION'):msg);G.since=0;bell(3);F.act=null;foe.state='guard';show.over(won,ko,!won&&/DRAW/.test(msg));
  if(won&&title)party.start();else if(won)skinOf(LADDER[C.sel+1].id).catch(()=>{});
}
async function advance(){
  if(G.phase!=='over'||G.since<2.5)return;const mode=G.mode;if(G.won&&C.sel<LADDER.length-1)C.sel++;
  setPhase('load',0,'');F.root.visible=false;show.stop();H.u.dark.value=1;if(G.mode==='xr')G.needCentre=true;
  try{if(onDeck!==C.sel&&!await setOpponent(C.sel))return;}catch(e){F.root.visible=true;G.msg='COULD NOT LOAD';G.last='Leave the fight and try again';return;}
  F.root.visible=true;if(G.mode!==mode)return;resetBout();intro();
}
/* ---- how he defends. He watches your fist, and needs a moment to react: a fast punch still beats him, and so does the second of two,
   a faked first one, or any punch while he is throwing or getting his hands back. Dodging tires his legs, and body shots tire them more. */
function resetWits(){foe.legs=1;foe.ang=foe.angTo=foe.off=foe.offTo=0;foe.roamT=1;foe.evT=-9;foe.slipped=null;F.ev.t=9;for(const h of Object.values(hands))h.see=null;}
function watch(h,o_){
  const q=h.see??={on:false};if(!h.pos||h.ghost)return;const to=foe.headPos.clone().sub(h.pos),d=to.length();to.divideScalar(d||1);const close=h.vel.dot(to);
  if(close<.3){if(q.on&&q.dodged&&!h.spent){q.dodged=false;const n={duck:'DUCKED',slip:'SLIPPED',pull:'PULLED BACK'}[foe.evK];G.thrown++;G.combo=0;G.last=`He ${n==='PULLED BACK'?'leaned away':n==='DUCKED'?'ducked it':'slipped it'}. Throw two or three together!`;pop(n,foe.headPos,'#ffb0a0');Snd.whoosh(.7);show.slipped();
      if(foe.state==='guard'&&Math.random()<.22+.45*o_.dodge+(o_.counter?.2:0))foe.next=Math.min(foe.next,.10+Math.random()*.12);}q.on=false;return;}
  if(!q.on&&close>.85&&d<.78&&d>.17){q.on=true;q.t=now;q.done=q.dodged=false;}
  if(!q.on||q.done||now-q.t<.10-.065*o_.dodge)return;q.done=true;
  const miss=h.pos.clone().addScaledVector(h.vel,d/Math.max(h.vel.length(),.1)).distanceTo(foe.headPos);if(miss>.34)return;                 // not coming at his head
  const ready=foe.state==='guard'?1:foe.state==='tell'&&foe.st<.2?.35:0,hurt=clamp((45-G.him)/45,0,1),p=(o_.dodge+.10*(LV()-1)/2)*S.dodge*ready*clamp(foe.legs*1.25-.12,0,1)*(1-.45*hurt);
  if(now-foe.evT<.5||Math.random()>=p){if(foe.state==='guard'&&Math.random()<.35+.3*o_.dodge&&foe.guard!=='high'&&S.dodge>0){foe.guard='high';foe.guardT=.6;}return;}
  const type=punchType(squareOn(h),head.x,foe.headPos.x),sq=squareOn(h),side=type==='Hook'?Math.sign(sq.vel.x)||1:Math.random()<.72?(h.side==='left'?-1:1):(h.side==='left'?1:-1),u=Math.random();       // usually to the outside of the arm
  const kind=type==='Hook'?(u<.62?'duck':'pull'):type==='Uppercut'?(u<.6?'pull':'slip'):u<.62?'slip':u<.82?'pull':'duck';
  if(foe.state==='tell'){foe.state='guard';F.act=null;}F.evade(kind,side);foe.evT=now;foe.evK=kind;foe.legs=Math.max(0,foe.legs-.36);foe.next=Math.max(foe.next,.34);q.dodged=true;
}
function roam(dt,o_){
  foe.legs=Math.min(1,foe.legs+dt*(.20-.08*clamp((60-G.him)/60,0,1)));
  const wide=G.mode==='flat'?.26:.46;if(T.calm||G.phase!=='fight'){foe.angTo=0;foe.offTo=G.drill?.75:0;}
  else if((foe.roamT-=dt)<0){const k=o_.roam*(.55+.45*foe.legs);foe.roamT=(1.1+Math.random()*2.2)/o_.pace;foe.angTo=clamp((Math.random()*2-1)*wide*1.35*k,-wide,wide);foe.offTo=Math.random()<.34*k?.12+.12*Math.random():0;if(foe.offTo)foe.roamT=.7+Math.random()*.6;}
  if(foe.state!=='guard')foe.offTo=0;const v=clamp((foe.angTo-foe.ang)*2.6,-.62*o_.pace,.62*o_.pace);foe.angV=(foe.angV||0)+(v-(foe.angV||0))*(1-Math.exp(-6*dt));if(foe.state==='guard'||G.phase!=='fight')foe.ang+=foe.angV*dt;foe.off+=(foe.offTo-foe.off)*(1-Math.exp(-5*dt));
}
function begin(name,quick){if(G.drill)train.tell(name);foe.state='tell';foe.st=0;foe.move=name;foe.arm=PUNCH[name].arm;foe.quick=quick;F.strike(name);}
// difficulty runs from 1 in the first round to 3 in the last, however many rounds are chosen
const LV=()=>1+2*(G.round-1)/Math.max(2,T.rounds-1);
function updateFoe(dt){
  foe.st+=dt;
  // he reads your head height a moment late, so straights and hooks sail over a duck; stay down and he adjusts
  const eyes=foe.eyes??=[];eyes.push([now,head.y]);while(eyes.length>1&&now-eyes[1][0]>=T.duckRead)eyes.shift();foe.sawY=foe.fresh?head.y:eyes[0][1];
  if(foe.state==='strike'&&foe.move==='uppercut'&&!foe.done)foe.target.y=Math.min(foe.target.y,head.y-.05);          // uppercuts catch you on the way down
  const fighting=G.phase==='fight',A=()=>F.act,o_=foeInfo(),late=(LV()-1)/2,rage=o_.rage&&G.him<45?1:0;
  foe.guardT-=dt;if(foe.guardT<=0&&foe.state==='guard'){foe.guard=['high','low','left','right'][pick(o_.guard)];foe.guardT=(.8+Math.random()*1.1)/o_.pace;}
  const wait=()=>(o_.gap[0]+Math.random()*o_.gap[1])*(1-.18*late)*(rage?.65:1),go=q=>begin(['jab','cross','hook','uppercut'][pick(o_.mix)],q);
  if(fighting){
    if(foe.state==='guard'&&(foe.next-=dt)<=0){foe.chain=Math.random()<o_.chain+.08*late+rage*.2?1+(Math.random()*(o_.long||1.6)|0):0;foe.fake=Math.random()<o_.feint;go(false);}
    if(foe.state==='tell'&&foe.fake&&foe.st>Math.max(.24,o_.tell*.55)){foe.fake=false;foe.state='guard';F.act=null;foe.next=.16+Math.random()*.35;foe.chain=Math.max(foe.chain,Math.random()<.4?1:0);foe.guard='high';foe.guardT=.5;}
    if(foe.state==='tell'&&foe.st>(foe.quick?Math.max(.24,o_.tell*.48):Math.max(.38,o_.tell*(1-.14*late)*(rage?.86:1)))){foe.state='strike';foe.st=0;foe.done=false;foe.target.copy(head).add(foe.headPos.clone().sub(head).setLength(.15));
      if(foe.move==='hook')foe.target.add(V(.055,0,.02));foe.target.y+=(foe.move==='uppercut'?0:foe.sawY-head.y)-.05;const a=A();a.phase='strike';a.t=0;a.time*=o_.hand;}
    if(foe.state==='strike'&&foe.st>A().time+.06){if(!foe.done){if(G.drill)train.saw('dodged');const under=foe.sawY-head.y>.12||G.eye-head.y>.15;pop(under?'DUCKED':'SLIPPED',head.clone().lerp(foe.headPos,.6),'#9fe8b8');G.last=under?'Good duck. Come up punching!':'Good slip. Counter now!';}
      const a=A();a.phase='recover';a.t=0;a.last=foe.chain<=0;
      if(foe.chain>0){foe.chain--;begin(PUNCH[foe.move].arm?(o_.mix[2]&&Math.random()<.6?'hook':'jab'):(o_.mix[3]&&Math.random()<.35?'uppercut':'cross'),true);}
      else{foe.state='recover';foe.st=0;}}
    if(foe.state==='recover'&&foe.st>o_.rest){foe.state='guard';F.act=null;foe.next=wait();foe.guardT=.6;foe.guard='high';}
  }else if(foe.state!=='guard'){foe.state='guard';F.act=null;}
  if(F.act)F.act.t+=dt;
  roam(dt,o_);if(fighting&&!T.calm)for(const h of Object.values(hands))watch(h,o_);follow(dt);if(foe.walk)foe.walk.update(dt,Math.atan2(head.x-foe.walk.pos.x,head.z-foe.walk.pos.z),{s:F.s});const aim=foe.aim??=V(0,1.6,0);if(foe.reseat)aim.copy(head);foe.reseat=false;aim.x+=(head.x-aim.x)*(1-Math.exp(-2*dt));aim.z+=(head.z-aim.z)*(1-Math.exp(-2*dt));aim.y=G.eye;   // where you usually stand, so leaning away still works
  F.update(dt,{spot,aim,eye:fighting||!foe.look?head:foe.look,walk:foe.walk,touch:foe.touch,ang:foe.ang,talk:Snd.mouth('f'),amble:!fighting,dist:G.dist+foe.off+(G.mode==='menu'?0:S.gap/100),guard:foe.guard,target:foe.target,fight:fighting,idle:G.phase==='idle'||G.phase==='intro',ko:G.phase==='over'&&G.him<=0,win:G.phase==='over'&&(G.me<=0||foe.cheer),tired:clamp((60-G.him)/60,0,1),calm:T.calm,brace:Object.values(hands).some(h=>h.speed>2.5)});
  const o=F.out;foe.headPrev.copy(foe.headPos);foe.bodyPrev.copy(foe.bodyPos);foe.headPos.copy(o.head);foe.bodyPos.copy(o.body);
  arms.forEach((a,i)=>{a.prev.copy(a.p);a.p.copy(o.glove[i]);hisG[i].position.copy(F.gl[i].pos);hisG[i].quaternion.copy(F.gl[i].q);});
  if(foe.fresh){foe.headPrev.copy(foe.headPos);foe.bodyPrev.copy(foe.bodyPos);arms.forEach(a=>a.prev.copy(a.p));foe.fresh=false;}
  if(fighting&&foe.state==='strike'&&!foe.done){const a=arms[foe.arm];
    for(const h of Object.values(hands))if(h.pos&&now-h.seen<.2&&h.pos.distanceTo(a.p)<.17&&a.p.distanceTo(head)<.5){foe.done=true;if(G.drill)train.saw('blocked');hisG[foe.arm].sq=.8;pop('BLOCKED',a.p,'#a9d8ff');thump(.3,true);G.last='Blocked';return;}
    if(a.p.distanceTo(head)<.205&&F.act&&F.act.t>F.act.time*(foe.move==='uppercut'?.84:.62)){   // only the end of the punch has any force
      foe.done=true;if(G.drill)train.saw('caught');const dmg=(9+1.5*(LV()-1)/2)*foeInfo().pow*PUNCH[foe.move].pow/S.me;G.me=Math.max(0,G.me-dmg);G.combo=0;hurtMe(foe.move,dmg);G.ate[foe.move]++;show.ouch(dmg);hisG[foe.arm].sq=1;thump(.75,true);G.last=`${foeInfo().last} lands ${foe.move==="uppercut"?"an":"a"} ${foe.move}. Move your head!`;if(G.me<=0)finish('KNOCKED OUT');}}
}
function checkPunch(h){
  if(!h.pos||!h.prev||h.spent)return;const hits=[];
  const sq=squareOn(h),type=punchType(sq,head.x,sq.foeX??foe.headPos.x),unseen=h.ghost||h.gap>.06,swing=type==='Hook'||type==='Uppercut',s=F.s,speed=h.peak;h.type=type;
  const test=(kind,p0,p1,r)=>{const c=sweep(h.prev.clone().sub(p0),h.pos.clone().sub(p1),r);if(c)hits.push({kind,...c});};
  test('face',foe.headPrev,foe.headPos,T.headR*s+T.gloveR+(swing?.055:0));
  const toBody=foe.bodyPos.clone().sub(h.prev).normalize();
  if(type!=='Uppercut'&&!h.ghost&&h.vel.dot(toBody)>.6*h.speed)test('body',foe.bodyPrev,foe.bodyPos,T.bodyR*s+T.gloveR);          // an uppercut slides up past the chest
  if(!(swing&&unseen)){const curving=swing||Math.abs(sq.vel.x)>.5*h.speed||h.vel.y>.45*h.speed;arms.forEach(a=>test('guard',a.prev,a.p,curving?T.guardR*s*.28+.022:T.guardR*s+.05));}       // hooks go round the gloves, uppercuts between them; a swing the cameras missed gets the benefit of the doubt
  if(!hits.length)return;mine[h===hands.left?'left':'right'].sq=clamp(speed/5,.3,1);const hit=hits.sort((a,b)=>a.t-b.t)[0];          // whatever the fist meets first wins
  const floor=swing?T.swingSpeed:T.minSpeed;if(speed<floor)return;const at=h.prev.clone().lerp(h.pos,hit.t);h.spent={t:now,p:at.clone()};
  if(!h.fist){pop('MAKE A FIST',at,'#ffd27a');return;}
  const power=clamp((speed-floor)/((swing?4.8:T.maxSpeed)-floor),0,1),dir=h.vel.clone().normalize(),iq=new THREE.Quaternion().setFromAxisAngle(V(0,1,0),-F.yaw),md=dir.clone().applyQuaternion(iq);
  G.thrown++;
  if(hit.kind==='guard'){pop('BLOCKED',at,'#c9c2b6');thump(power*.5,true);G.last=type+' blocked by his guard';if(foeInfo().counter&&foe.state==='guard')foe.next=Math.min(foe.next,.14);G.combo=0;F.impact(md,power*.22,'body');arms.forEach((a,i)=>{if(a.p.distanceTo(at)<.2)F.hand[i].kick([md.x*1.6*power,md.y*1.2*power,md.z*2.2*power]);});return;}
  let zone={name:'body',mult:.6};if(hit.kind==='face'){zone=faceZone(hit.point.clone().normalize().applyQuaternion(iq),swing);if(!zone){G.thrown--;pop('BACK OF HEAD',at,'#ffd27a');return;}}
  const counter=foe.state==='recover';G.combo=now-G.comboAt<1.4?G.combo+1:1;G.comboAt=now;G.landed++;if(h.see)h.see.dodged=false;foe.legs=Math.max(0,foe.legs-(zone.name==='body'?.15+.35*power:.10*power));if(zone.name==='body')G.body++;G.best=Math.max(G.best,speed);
  G.him=Math.max(0,G.him-(2.5+6.3*power)/S.him/foeInfo().hp*zone.mult*(counter?1.5:1)*(1+Math.min(4,G.combo-1)*.08));
  F.impact(md,power*(counter?1.2:1),zone.name==='body'?'body':'face');
  if(zone.name==='body'){const r=F.G[F.ix.spine03].clone().invert(),d=hit.point.clone().normalize().applyQuaternion(iq).applyQuaternion(r).multiplyScalar(.17),c=F.H[F.ix.spine02].clone().add(V(0,.01,.03));bruise('body',d.add(c).add(V((Math.random()-.5)*.05,(Math.random()-.5)*.05,0)),(.22+.45*power)/Math.sqrt(S.him*foeInfo().hp));}
  if(zone.name!=='body'){const rq=F.out.qh.clone().invert(),n=hit.point.clone().normalize().applyQuaternion(iq);U.hitP.value.copy(n.applyQuaternion(rq).multiplyScalar(.105)).add(V(0,1.658,.077)).add(U.off.value);ripple.d.copy(md.clone().applyQuaternion(rq));ripple.a=.006+.010*power;ripple.t=0;{const r=F.out.qh.clone().invert(),d=hit.point.clone().normalize().applyQuaternion(iq).applyQuaternion(r),c=V(0,1.658,.077).add(U.off.value),j=()=>(Math.random()-.5)*.034;bruise('head',d.multiplyScalar(.115).add(c).add(V(j(),j(),0)),(.20+.42*power)*Math.min(1.2,zone.mult)/Math.sqrt(S.him*foeInfo().hp));}burst(at,dir,8+power*46|0);}
  if(foe.state==='tell'&&power>.35){foe.state='guard';foe.next=1;foe.chain=0;F.act=null;}
  thump(power,hit.kind==='body');
  pop((counter?'COUNTER  ':'')+(zone.name==='body'?'BODY':zone.name.toUpperCase())+'  '+speed.toFixed(1),at,power>.6||counter?'#ffc65a':'#fff');G.last=`${type} to the ${zone.name}, ${speed.toFixed(1)} m/s`;
  if(G.him<=0)finish('KNOCKOUT! YOU WIN');else show.landed(power,zone.name,counter);
}
const ripple={d:V(),a:0,t:9};
function updatePhase(dt){
  const L=hands.left,R=hands.right,ok=h=>h.pos&&now-h.seen<.3;
  if(G.phase==='calib'){const seen=ok(L)||ok(R);
    G.msg=seen?'HOLD ONE FIST STRAIGHT OUT':'SHOW BOTH HANDS';G.last=seen?'This sets how far away he stands':'Allow hand tracking if asked';
    let r=0;for(const h of[L,R])if(ok(h)&&h.fist&&h.speed<.35)r=Math.max(r,Math.hypot(h.pos.x-head.x,h.pos.z-head.z));
    if(r>.42&&Math.abs(r-G.reach)<.06){G.hold+=dt;if(G.hold>.9){G.dist=clamp(r+.18,.74,1.0);G.last='';G.drill?train.start():intro();}}else{G.hold=0;G.reach=r;}}
  else if(G.phase==='intro'||G.phase==='rest'){G.t=Math.max(0,G.t-dt);const up=ok(L)&&ok(R)&&L.pos.y>head.y+.05&&R.pos.y>head.y+.05;if(!up)show.down=true;      // fists still up from starting this fight do not count
    if(G.mode==='xr'&&up&&show.down){if((G.hold+=dt)>.7)show.skip();}else G.hold=0;}
  else if(G.phase==='fight'&&!G.drill){G.t-=dt;if(G.t<=0){bell(2);
      if(G.round>=T.rounds)finish(G.him<G.me?'YOU WIN ON POINTS':G.him>G.me?'HE WINS ON POINTS':'DRAW');else{setPhase('rest',T.restTime,'REST');show.rest();}}}
  else if(G.phase==='over'){G.since+=dt;if(G.since<2.5)return;const last=C.sel===LADDER.length-1,nx=LADDER[C.sel+1];
    G.last=(G.mode==='xr'?'Raise both fists ':'Press Enter or tap ')+(G.won?(last?'to defend your title':`to face ${nx.first} ${nx.last}`):'for a rematch');
    if(G.mode==='xr'&&ok(L)&&ok(R)&&L.fist&&R.fist&&L.pos.y>head.y+.05&&R.pos.y>head.y+.05){if((G.hold+=dt)>1)advance();}else G.hold=0;}
}
/* ============ THE SHOW: who stands where, and who says what ============
   Everything around the fighting is a little script: a function that says what happens, and yields either seconds to wait or a question to wait for. */
const ROPE=Math.SQRT2*3.05,ropeAt=(mine,t,y)=>mine?V(-t,y,CZ+ROPE-t):V(t,y,CZ-ROPE+t);       // a point on the rope beside a corner, t metres out from the post
const SEAT=1.30,OUT=.36,seat=mine=>ropeAt(mine,SEAT,0).add(mine?V(-OUT*.707,0,OUT*.707):V(OUT*.707,0,-OUT*.707));
const show={q:[],quiet:0,met:-1,flags:{},g:null,wait:0,gaze:null,turn:1,refPose:'rest',dark:0,
  run(g){this.g=g;this.wait=0;},
  stop(){this.g=null;this.q=[];this.set=false;this.dark=0;foe.walk=foe.touch=foe.look=null;foe.cheer=false;this.gaze=null;this.refPose='rest';Snd.hush();},
  reset(){this.stop();this.flags={};standAt(0);},
  cue(t,who,key,o={}){this.q.push({t:now+t,who,key:this.key(who,key),o:{pri:5,...o}});},
  key:(who,k)=>(who==='f'?foeInfo().id:who)+'.'+k,
  // everybody to his corner
  setup(){this.set=true;this.down=false;const me=seat(true),him=seat(false);crew.me.place(me.x,me.z,Math.PI*.75);crew.him.place(him.x,him.z,-Math.PI*.25);crew.ref.place(1.0,CZ-.55,-.9);this.refPose='rest';this.toCorner();foe.walk=new Walk();foe.walk.place(0,HIS,0);F.fresh=true;},
  toCorner(){standAt(CORNER);if(G.mode==='flat')head.set(0,1.6,CORNER);},
  *say(who,key,i,gap=.3){const k=this.key(who,key);i??=Snd.pick(k);while(Snd.busy)yield .05;Snd.say(who,k,{i,pri:5});const l=Snd.line;yield()=>Snd.line!==l||!Snd.busy;if(gap)yield gap*(.8+.4*Math.random());},
  // both of you to the middle. He sets off a moment after you do, and nobody is in a hurry
  *walkOut(){this.set=false;this.refPose='rest';this.cue_=0;crew.ref.go([[1.04,-.68]],.8);yield .25;
    if(S.walk)ride.to=0;yield .35;foe.walk.go([[.03,-1.9],[0,-1.06]],1.12);
    if(!S.walk){yield 1.7;this.dark=1;yield .4;standAt(0);this.dark=0;}
    yield()=>stage.z===0&&!foe.walk.moving&&!crew.ref.moving;this.refPose='front';},
  intro(){const again=this.met===C.sel;this.met=C.sel;this.q=[];this.flags={};Snd.hush();if(!this.set)this.setup();H.u.dark.value=Math.max(H.u.dark.value,.6);this.dark=0;Snd.ready(['c','h','r',foeInfo().id]);this.run(this.opening(again));},
  *opening(again){const id=foeInfo().id;yield 1.0;
    if(!again){yield*this.say('c','start');yield*this.say('c',id,0);}yield*this.say('c',id,1,.5);
    this.refPose='come';yield .35;yield*this.say('r','call',undefined,.15);this.refPose='come2';this.cue(.05,'c','go');yield .9;
    yield*this.walkOut();yield .3;
    this.refPose='talk';yield*this.say('r','rules',undefined,.35);this.refPose='front';yield*this.say('f','intro',undefined,.35);
    yield*this.gloves('touch');yield*this.say('r','back',undefined,.1);yield*this.box();},
  *gloves(k){this.refPose='talk';yield*this.say('r',k,undefined,0);const q=V(head.x*.5,G.eye*.79,(head.z-1.06)*.5-.02);foe.touch=q;this.touched=0;let n=0;
    yield()=>{n++;const a=G.mode==='flat'?n>70:Object.values(hands).some(h=>h.pos&&now-h.seen<.3&&arms.some(a=>a.p.distanceTo(h.pos)<.19));if(a&&!this.touched){this.touched=now;thump(.18,true);hisG.forEach(g=>g.sq=.35);mine.left.sq=mine.right.sq=.35;}return this.touched?now-this.touched>.35:n>480;};
    foe.touch=null;this.refPose='front';yield .25;},
  *box(){startRound();foe.angTo=0;this.refPose='between';yield 1.0;yield*this.say('r','ready',undefined,.55);this.refPose='chop';yield .12;Snd.say('r','r.box',{i:0,pri:5});yield .12;setPhase('fight',T.roundTime);bell();this.refA=.95;this.refT=now+1.6;this.refLong=now+14;this.quiet=now+2;},
  skip(){if(!(G.phase==='intro'||G.phase==='rest')||this.jumping)return;this.q=[];Snd.hush();G.hold=0;this.run(this.jump());},
  *jump(){this.jumping=true;this.dark=1;yield .3;if(G.phase==='rest')this.nextRound();this.middle();this.dark=0;this.jumping=false;yield*this.box();},
  middle(){this.set=false;foe.touch=foe.look=null;standAt(0);foe.walk=new Walk();foe.walk.place(0,-1.06,0);F.fresh=foe.fresh=true;crew.ref.place(1.04,-.68,-1.3);},
  nextRound(){G.me=Math.min(100,G.me+8/S.me);G.round++;G.msg='ROUND '+G.round;foe.ang=foe.off=0;Object.assign(G,{body:0,ate:{jab:0,cross:0,hook:0,uppercut:0}});},
  rest(){this.q=[];Snd.hush();this.run(this.between());},
  *between(){const a=G.ate,top=Object.keys(a).sort((x,y)=>a[y]-a[x])[0],acc=G.landed/Math.max(1,G.thrown),say=[];
    if(G.me<38)say.push('r_hurt');if(a[top]>1)say.push({jab:'r_jab',cross:'r_cross',hook:'r_hook',uppercut:'r_upper'}[top]);if(acc<.5&&G.thrown>6)say.push('r_slip');if(say.length<2&&!G.body)say.push('r_body');say.push(G.him<G.me?'r_win':'r_lose');
    // the bell: the referee steps in, he turns away and walks back
    const r=crew.ref,sx=Math.sign(r.walk.pos.x)||1;r.go([[sx*.80,-.55]],1.5);this.refPose='apart';yield .25;Snd.say('r','r.time',{pri:5});yield .55;this.walkHim([[foe.headPos.x*.5,-2.2],[0,HIS]]);yield 1.9;
    this.dark=1;yield .5;this.toCorner();if(G.mode==='xr')G.needCentre='here';const me=seat(true);crew.me.place(me.x,me.z,Math.PI*.75);r.place(1.0,CZ-.55,-.9);this.refPose='rest';foe.walk.place(0,HIS,0);F.fresh=true;this.down=false;yield .2;this.dark=0;yield .7;
    for(const k of say.slice(0,2))yield*this.say('c',k);
    if(Math.random()<.5)yield*this.say('f','rest');else yield*this.say('h','rest');
    yield()=>G.t<2.2;this.nextRound();this.refPose='come';yield*this.say('r','out',undefined,.1);this.cue(.05,'c','go');yield .7;yield*this.walkOut();
    if(G.round>=T.rounds)yield*this.gloves('last');else yield*this.say('r','next',undefined,.1);yield*this.box();},
  walkHim(path,sp=1.15){const w=foe.walk=new Walk();w.place(F.home.x,F.home.z,F.yaw);w.fresh=false;w.feet.forEach((f,k)=>{f.p.copy(F.feet[k].p);f.yaw=F.yaw+F.feet[k].yaw/57.3;});if(path)w.go(path,sp);},
  over(won,ko,draw){this.q=[];Snd.hush();Snd.shout('roar',won?1.25:.9);this.quiet=now+9;this.run(this.ending(won,ko,draw));},
  *ending(won,ko,draw){const r=crew.ref,sx=Math.sign(r.walk.pos.x)||1;
    if(ko){r.go(won?[[sx*1.32,-1.0]]:[[sx*.72,-.72]],1.7);this.refPose='stop';yield .5;this.wave=true;Snd.say('r','r.over',{pri:5});yield 3.2;this.wave=false;this.refPose='rest';if(won){yield*this.say('c','win');yield .8;}else{yield*this.say('f','win');yield*this.say('c','lose');}
      if(won){this.refPose='up';yield*this.say('r','won');yield 2;this.refPose='rest';}return;}
    r.go([[sx*.80,-.60]],1.5);this.refPose='apart';yield .3;yield*this.say('r','time',0,.9);this.walkHim(null);this.refPose='rest';yield .8;
    if(draw){this.refPose='talk';yield*this.say('r','draw');this.refPose='rest';return;}
    r.go([won?[sx*.62,-.50]:[sx*.70,-1.0]],.7);yield 1;this.refPose='up';foe.cheer=!won;Snd.shout('roar',1);yield*this.say('r','won',undefined,1.4);this.refPose='rest';yield*this.say('f',won?'lose':'win');yield*this.say('c',won?'win':'lose');},
  // one short remark now and then, never a commentary track
  quip(who,key,chance,wait=3.2,pri=1){if(G.drill&&who!=='f')return false;if(G.phase!=='fight'||now<this.quiet||Snd.busy||Math.random()>chance)return false;if(!Snd.say(who,this.key(who,key),{pri}))return false;this.quiet=now+wait+Math.random()*2.5;return true;},
  slipped(){this.quip('f','slip',.75,2)||this.quip('c','miss',.35);},
  ouch(d){if(d>12)Snd.shout('ooh',.7);this.quip('f','hit',.6,2)||this.quip('c','ouch',.5);},
  landed(power,zone,counter){if(power>.72)Snd.shout('ooh',.5+.6*power);const f=this.flags;if(G.him<32&&!f.hurt){f.hurt=1;this.quiet=0;Snd.hush();this.quip('f','hurt',1,1.2,2);}else if(G.him<28&&!f.fin&&now>this.quiet){f.fin=1;this.quip('c','finish',1);}else if(power>.6||counter)this.quip('c','nice',.4);},
  step(dt){
    if(G.drill)train.step(dt);
    const go=()=>typeof this.wait==='function'?this.wait():(this.wait-=dt)<=0;
    if(G.phase==='fight'){this.g=null;foe.walk=foe.touch=foe.look=null;if(stage.z)standAt(0);}
    else for(let n=0;this.g&&n<6&&go();n++){const g=this.g,r=g.next();if(this.g!==g)continue;if(r.done)this.g=null;this.wait=r.value??0;if(typeof this.wait==='number'&&this.wait>0)break;}
    for(let i=0;i<this.q.length;i++)if(now>=this.q[i].t){const[e]=this.q.splice(i--,1);Snd.say(e.who,e.key,e.o);}
    if(G.phase==='fight'){if(!G.drill&&G.t<10&&G.t>9&&!this.flags['t'+G.round]&&!Snd.busy){this.flags['t'+G.round]=1;Snd.say('c','c.ten',{pri:3});this.quiet=now+2;}if(now>this.quiet+.8&&foe.state==='guard'){if(G.him>20)this.quip('f','taunt',dt*.30,2.5);this.quip('h',G.him<30?'hurt':'shout',dt*.10,3);this.quip('r','clean',dt*.03,3);}}
    const dk=H.u.dark;dk.value+=clamp(this.dark-dk.value,-dt*2.6,dt*3.4);H.u.tunnel.value+=((G.mode==='xr'?clamp(ride.v*1.1,0,.94):0)-H.u.tunnel.value)*Math.min(1,dt*4);
    const on=G.mode!=='menu'&&G.phase!=='load',{me,him,ref}=crew;for(const k in crew)crew[k].root.visible=on&&(!G.drill||k==='me');
    if(on)G.drill?train.people(dt):this.people(dt,me,him,ref);
    camera.updateMatrixWorld();const loc=p=>p&&camera.worldToLocal(world.localToWorld(p.clone()));
    const lvl=G.mode==='menu'?.22:G.phase==='fight'?clamp(.50+(G.combo>2?.3:0)+(Math.min(G.me,G.him)<30?.22:0),0,1):G.phase==='over'?.8:G.phase==='count'?.62:ride.v>.1?.6:.34;
    Snd.vol.voice=S.voice;Snd.vol.crowd=G.drill?0:S.crowd;Snd.step(now,on?{c:loc(me.headW),h:loc(him.headW),f:loc(F.out?.head),r:loc(ref.headW)}:{},lvl);},
  // he shows you the guard when he talks about it, otherwise he talks the way people do
  gesture(text,u){return/hands up|glove|guard|cheek|cover|chin/i.test(text)&&u>.25&&u<2.4?'guard':'talk';},
  people(dt,me,him,ref){
    const k=clamp(F.s/(foeInfo().big||1)/1.088,.8,1.16),L=Snd.busy?Snd.line:null,who=L?.who||'',u=L?now-L.t0:0,fh=F.out?.head||V(0,1.6,-1),near=stage.z>1.5,talk=w=>({talk:Snd.mouth(w),shape:Snd.form(w)});me.s=him.s=ref.s=k;
    // ---- your coach: outside the ropes, one hand on the top one
    {const t=who==='c',foeT=who==='f'||who==='h',pose=!near?(t||((now*.11)|0)%3===0?'clap':'rest'):t?(/go!|Go get|Let's go/i.test(L.text)?'clap':this.gesture(L.text,u)):'rest',two=pose!=='rest';
      me.update(dt,{look:near?(foeT?fh:who==='r'&&ref.headW?ref.headW:head):V(head.x*.5+fh.x*.5,1.5,(head.z+fh.z)/2),body:near?V(.10,1.4,CORNER-.9):V(0,1.4,CZ),pose,lean:near?13:8,bend:.35,rope:[pose==='guard'||pose==='clap'?null:ropeAt(true,SEAT+.22,1.385),two?null:ropeAt(true,SEAT-.20,1.385)],reach:.8,over:{p:seat(true),n:V(.707,0,-.707),d:OUT,y:1.47},...talk('c'),mood:near?{down:t?.25:.1,up:.1}:{down:.3}});
    // ---- his: talking to him, too low for you to hear
    const t2=who==='h',gab=near&&!L&&this.set&&Math.sin(now*.7)>-.2;
      him.update(dt,{look:t2&&near?head:near?V(0,1.62,HIS):fh,body:near?V(0,1.4,HIS+.5):V(0,1.4,CZ),over:{p:seat(false),n:V(-.707,0,.707),d:OUT,y:1.47},pose:t2?'cup':gab?'argue':!near&&((now*.13)|0)%3===0?'clap':'rest',lean:t2?14:10,bend:.3,rope:[t2||(!near&&((now*.13)|0)%3===0)?null:ropeAt(false,SEAT+.22,1.385),gab||t2||(!near&&((now*.13)|0)%3===0)?null:ropeAt(false,SEAT-.20,1.385)],talk:t2?Snd.mouth('h'):gab?Math.max(0,Math.sin(now*9)*Math.sin(now*3.7))*.5:0,shape:t2?Snd.form('h'):.5+.4*Math.sin(now*5),mood:{down:.3}});
      foe.look=near&&foe.walk&&!foe.walk.moving&&gab?him.headW:null;}
    // ---- the referee
    const mid=V((head.x+fh.x)/2,1.45,(head.z+fh.z)/2),w=ref.walk;let look=mid,body=mid,pose=this.refPose,lean=0,side=true;
    let bend=0;
    if(G.phase==='fight'){
      // he keeps the two of you in view from about two metres, always a step or two on the move, and gets lower when the punches fly
      const busy=foe.state!=='guard'||now-G.comboAt<.9,chop=now-(this.quiet||0)<-1.2&&G.t>T.roundTime-1,heat=this.heat=(this.heat||0)+((busy?1:0)-(this.heat||0))*(1-Math.exp(-dt*(busy?2.2:.7)));
      if(now>(this.eyeT||0)){this.eyeT=now+1.1+Math.random()*2.2;this.eyeTo=Math.random();}const e_=this.eyeTo<.34?.12:this.eyeTo<.68?.88:.5;
      look=V(head.x+(fh.x-head.x)*e_,1.42+.1*Math.abs(e_-.5),head.z+(fh.z-head.z)*e_);body=mid;
      pose=who==='r'&&!/box!/i.test(L.text)?'talk':chop?'chop':now>this.refLong-4&&heat<.25&&!ref.moving?'rest':'watch';lean=chop?3:8+7*heat;bend=chop?0:.35+.45*heat;
      const at=(a,r)=>{const t=a-foe.ang;return[clamp(mid.x+Math.sin(t)*r,-2.35,2.35),mid.z-Math.cos(t)*r+.02];},R_=1.95;
      if(ref.moving);else if(now>this.refLong){this.refLong=now+15+Math.random()*12;this.refT=now+4;const a0=this.refA,a1=-Math.sign(a0)*(.80+Math.random()*.28);this.refA=a1;ref.go([1,2,3,4].map(i=>at(a0+(a1-a0)*i/4,R_+.12*Math.sin(i/4*Math.PI))),1.05);}
      else if(now>this.refT){const sd=Math.sign(this.refA)||1,a=Math.abs(this.refA);this.refA=sd*clamp(a+(Math.random()<.5?-1:1)*(.13+Math.random()*.22),.62,1.14);this.refT=now+.9+Math.random()*2.3;ref.go([at(this.refA,R_-.10*heat+Math.random()*.12)],.62+.25*Math.random());}}
    else if(G.phase==='calib')look=body=head;
    else if(this.wave){pose=((now*1.5)|0)%2?'cross':'uncross';look=G.him<=0?V(fh.x,.6,fh.z):head;body=V(0,1.4,-.6);}
    else if(who==='r')look=pose==='come'||pose==='come2'?(u<.9?head:fh):((u+.4)/1.7|0)%2?fh:head;
    else if(near)look=((now*.3)|0)%2?head:fh;else if(who==='f')look=fh;
    if(near&&pose==='rest')body=V(-1,1.4,CZ+.2);
    ref.update(dt,{look,body,pose,lean,bend,small:pose==='talk'?.40:1,reach:!near&&G.phase!=='calib'?.8:1,side:G.phase==='fight'||G.phase==='over',quick:pose==='chop'?1.9:1,...talk('r'),mood:{down:.15}});
    // ---- where a flat screen looks
    this.turn=1;this.gaze=near?(who==='c'&&!ride.v?me.eyeW:who==='r'?ref.eyeW:fh):fh;if(!near&&who==='r')this.turn=.62;if(foe.touch){this.turn=.25;this.gaze=V(fh.x,fh.y-.42,fh.z);}if(G.phase==='calib')this.gaze=null;if(G.phase==='over')this.gaze=V((fh.x+w.pos.x)/2,G.him<=0?1.05:1.5,(fh.z+w.pos.z)/2-.2);}
};
const narrow=()=>G.mode==='flat'&&camera.aspect<1;
/* ============ CHAMPIONSHIP ============ */
const party=(()=>{
  const c=document.createElement('canvas');c.width=c.height=512;const x=c.getContext('2d'),g=x.createRadialGradient(200,170,20,256,256,260);g.addColorStop(0,'#ffeeb0');g.addColorStop(.5,'#d9a531');g.addColorStop(1,'#8a5c10');x.fillStyle=g;x.fillRect(0,0,512,512);
  x.strokeStyle='#6b4508';x.lineWidth=10;for(const r of[238,205])x.beginPath(),x.arc(256,256,r,0,7),x.stroke();x.save();x.translate(256,256);for(let i=0;i<40;i++){x.rotate(Math.PI/20);x.fillStyle=i%2?'#7c1118':'#fff1be';x.beginPath();x.arc(0,-221,8,0,7);x.fill();}x.restore();
  x.fillStyle='#4a2f05';x.textAlign='center';x.textBaseline='middle';x.font='800 74px "Avenir Next Condensed","Arial Narrow",Arial,sans-serif';x.fillText('WORLD',256,178);x.font='800 62px "Avenir Next Condensed","Arial Narrow",Arial,sans-serif';x.fillText('CHAMPION',256,252,330);x.font='700 42px "Avenir Next Condensed","Arial Narrow",Arial,sans-serif';x.fillText('BOX OUT',256,328);
  const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;const gold=new THREE.MeshStandardMaterial({color:'#e0aa38',metalness:.8,roughness:.3,emissive:'#6b4508',emissiveIntensity:.6}),face=new THREE.MeshStandardMaterial({map:t,metalness:.25,roughness:.32,emissive:'#fff',emissiveMap:t,emissiveIntensity:.38}),strap=new THREE.MeshStandardMaterial({color:'#14090a',roughness:.45,side:THREE.DoubleSide});
  const belt=new THREE.Group(),R=.30,bend=(w,h,r,mt)=>{const o=new THREE.Mesh(new THREE.CylinderGeometry(r,r,h,48,1,true,-w/2,w),mt);o.position.z=-R;belt.add(o);};bend(3.7,.115,R,strap);bend(3.66,.006,R+.002,gold);
  const disc=(r,a,m2)=>{const o=new THREE.Group(),d=new THREE.Mesh(new THREE.CylinderGeometry(r,r*1.04,.014,48),[gold,m2,gold]);d.rotation.order='XYZ';d.rotation.set(Math.PI/2,Math.PI/2,0);o.add(d);o.position.set(Math.sin(a)*(R+.008),0,Math.cos(a)*(R+.008)-R);o.rotation.y=a;belt.add(o);};disc(.105,0,face);disc(.060,.68,gold);disc(.060,-.68,gold);disc(.044,1.18,gold);disc(.044,-1.18,gold);
  belt.visible=false;world.add(belt);
  const N=170,conf=new THREE.InstancedMesh(new THREE.PlaneGeometry(.022,.034),new THREE.MeshStandardMaterial({side:THREE.DoubleSide,roughness:.35,metalness:.3}),N),q=[],o=new THREE.Object3D(),col=new THREE.Color();
  for(let i=0;i<N;i++){q.push({x:(Math.random()-.5)*4.4,y:3+Math.random()*4,z:-.4+(Math.random()-.5)*4.4,v:.55+Math.random()*.5,a:Math.random()*6,s:2+Math.random()*4});conf.setColorAt(i,col.set(['#f2c14e','#d8412b','#f6efe2','#2f6de0'][i%4]));}
  conf.visible=false;conf.frustumCulled=false;world.add(conf);let on=false,t0=0;
  return{belt,start(){on=true;t0=0;conf.visible=belt.visible=true;},stop(){on=false;conf.visible=belt.visible=false;},
    step(dt){if(!on)return;t0+=dt;for(let i=0;i<N;i++){const p=q[i];p.y-=p.v*dt;if(p.y<.01)p.y=4.5+Math.random()*2;o.position.set(p.x+Math.sin(t0*1.3+p.a)*.12,p.y,p.z);o.rotation.set(t0*p.s+p.a,t0*p.s*.7,p.a);o.updateMatrix();conf.setMatrixAt(i,o.matrix);}conf.instanceMatrix.needsUpdate=true;
      const k=1-Math.pow(1-clamp((t0-1.6)/1.6,0,1),3);belt.position.set(head.x,head.y-.17+(1-k)*1.6+Math.sin(t0*1.5)*.006,head.z-.62);belt.rotation.set(-.10,Math.sin(t0*.6)*.38,0);belt.scale.setScalar(1);}};
})();
let boardKey='';
function drawBoard(){
  const menu=G.mode==='menu',t=Math.max(0,Math.ceil(G.t)),fight=G.phase==='fight',dbgTxt=$('debug').checked?['left','right'].map(k=>{const h=hands[k];return`${k[0].toUpperCase()} ${now-h.seen>.05?'not seen':h.fist?'fist':'open'} ${h.speed.toFixed(1)} ${h.type||''}`;}).join('   '):'';
  const say=Snd.busy?Snd.line:null,sub=say?{c:'COACH',h:'HIS CORNER',r:'REFEREE',f:foeInfo().last.toUpperCase()}[say.who]+':  '+say.text:'';
  const o=foeInfo(),k=[G.drill?JSON.stringify(train.board()):'',sub,menu,C.sel,G.phase,t,G.me|0,G.him|0,G.msg,G.last,G.round,G.combo,dbgTxt].join('|');if(k===boardKey)return;boardKey=k;
  const tb=G.drill&&!menu?train.board():null;const g=board.g,bgd=g.createLinearGradient(0,0,0,512);bgd.addColorStop(0,'#1b0f1c');bgd.addColorStop(1,'#4a1218');g.fillStyle=bgd;g.fillRect(0,0,1024,512);g.textBaseline='middle';g.textAlign='center';
  if(tb){g.fillStyle='#ff6a55';g.font=`700 58px ${FONT}`;g.textAlign='left';g.fillText(tb.title,40,66,720);g.textAlign='right';g.fillStyle='#fff';if(tb.time!==undefined&&tb.time!=='')g.fillText((tb.time/60|0)+':'+String(tb.time%60).padStart(2,'0'),984,66);g.textAlign='center';
    if(tb.lines)tb.lines.forEach((l,i)=>{const y=168+i*104;g.fillStyle='#ffdf9e';g.font=`700 44px ${FONT}`;g.fillText(l[0]+(l[2]?'   NEW BEST':''),512,y);g.fillStyle='#fff4e0';g.font=`600 40px ${FONT}`;g.fillText(l[1],512,y+46,960);});
    else{const w=tb.big.split('  ');g.font=`800 ${w.length>3?74:w.length>2?88:112}px ${FONT}`;{const full=w.reduce((a,x)=>a+g.measureText(x.replace('>','')).width+34,0);if(full>960)g.font=g.font.replace(/[\d.]+px/,z=>(parseFloat(z)*960/full|0)+'px');}const gap=34,ws=w.map(x=>g.measureText(x.replace('>','')).width),tot=ws.reduce((a,b)=>a+b,0)+gap*(w.length-1);let x=512-tot/2;g.textAlign='left';w.forEach((q,i)=>{g.fillStyle=q[0]==='>'?'#ffc24a':w.length>1||train.kind==='pads'&&train.sub==='go'?'#cdb9a8':'#ffecc8';g.fillText(q.replace('>',''),x,210);x+=ws[i]+gap;});g.textAlign='center';
      g.fillStyle='#fff4e0';g.font=`600 54px ${FONT}`;g.fillText(tb.note||'',512,322,960);}
    g.fillStyle=sub?'#fff4e0':'#d9b9ae';g.font=`600 42px ${FONT}`;g.fillText(dbgTxt||sub||tb.foot||'',512,tb.lines?480:440,980);}
  else if(menu||G.phase==='intro'||G.phase==='load'){
    const title=C.sel===LADDER.length-1;g.fillStyle='#ff6a55';g.font=`700 54px ${FONT}`;g.fillText(title?'WORLD TITLE FIGHT':`FIGHT ${C.sel+1} OF ${LADDER.length}`,512,74);
    g.fillStyle='#ffecc8';g.font=`800 132px ${FONT}`;g.fillText((o.first+' '+o.last).toUpperCase(),512,190,960);g.fillStyle='#ffc65a';g.font=`700 66px ${FONT}`;g.fillText('"'+o.nick+'"',512,296,960);
    g.fillStyle='#fff4e0';g.font=`600 52px ${FONT}`;g.fillText(o.style,512,382,960);g.fillStyle='#d9b9ae';g.font=`600 42px ${FONT}`;if(sub)g.fillStyle='#fff4e0';const two=sub.length>54;if(two){const c=sub.lastIndexOf(' ',sub.length/2+6);g.font=`600 38px ${FONT}`;g.fillText(sub.slice(0,c),512,436,980);g.fillText(sub.slice(c+1),512,480,980);}else g.fillText(sub||(foe.touch?'Touch gloves':G.phase==='intro'?(G.mode==='xr'?'Raise both fists to start now':'Press Enter to start now'):o.tip),512,452,980);}
  else{const bar=(x,v,c,name,right)=>{g.fillStyle='#ffffff1c';g.fillRect(x,112,384,40);g.fillStyle=c;const w=384*v/100;g.fillRect(right?x+384-w:x,112,w,40);g.fillStyle='#fff4e0';g.font=`800 62px ${FONT}`;g.textAlign=right?'right':'left';g.fillText(name,right?x+384:x,66,300);};
  bar(36,G.me,'#3d78ff','YOU',false);bar(604,G.him,'#ff3d33',o.last.toUpperCase(),true);g.textAlign='center';g.fillStyle='#fff';g.font=`800 118px ${FONT}`;g.fillText(fight||G.phase==='rest'&&t?(t>99?(t/60|0)+':'+String(t%60).padStart(2,'0'):t):'R'+G.round,512,102);
  g.font=`800 100px ${FONT}`;g.fillStyle='#ffdf9e';g.fillText(fight?(G.combo>1&&now-G.comboAt<1.6?G.combo+' HIT COMBO':'ROUND '+G.round):G.msg,512,262,970);
  g.font=`700 60px ${FONT}`;g.fillStyle='#fff4e0';g.fillText(G.phase==='rest'&&sub?sub:G.last,512,372,970);g.font=`600 44px ${FONT}`;g.fillStyle='#d9b9ae';if(sub)g.fillStyle='#fff4e0';g.fillText(dbgTxt||(G.phase==='rest'?'':sub)||(G.phase==='over'?`${G.landed} of ${G.thrown} punches landed   fastest ${G.best.toFixed(1)} m/s`:''),512,456,970);}
  board.tx.needsUpdate=true;
}
/* ============ INPUT: XR HANDS ============ */
const TIPS=['index-finger-tip','middle-finger-tip','ring-finger-tip','pinky-finger-tip'];
const inv=new THREE.Matrix4();
function readXR(frame){
  const ref=renderer.xr.getReferenceSpace(), out={left:null,right:null}; if(!ref) return out;
  const vp=frame.getViewerPose(ref); if(!vp) return out;
  const p=vp.transform.position;
  if(G.needCentre){                                   // put the ring around wherever the player stands
    const q=vp.transform.orientation,f=V(0,0,-1).applyQuaternion(new THREE.Quaternion(q.x,q.y,q.z,q.w));
    base.x=p.x;base.z=p.z;if(G.needCentre!=='here')base.yaw=Math.atan2(-f.x,-f.z);putWorld();
    if(!tall.q.length)G.eye=clamp(p.y,.9,2.1);G.needCentre=false;spot.copy(stage);hands.left.reset();hands.right.reset();if(G.phase!=='fight')refit();   // centre the ring on the player again
  }
  inv.copy(world.matrixWorld).invert(); head.set(p.x,p.y,p.z).applyMatrix4(inv);
  for(const src of frame.session.inputSources){
    if(!src.hand||!(src.handedness in out)) continue;
    const j=n=>{const s=src.hand.get(n),o=s&&frame.getJointPose(s,ref);return o?V(o.transform.position.x,o.transform.position.y,o.transform.position.z).applyMatrix4(inv):null;};
    const w=j('wrist'),k=j('middle-finger-phalanx-proximal')||j('index-finger-phalanx-proximal')||j('ring-finger-phalanx-proximal')||j('middle-finger-metacarpal'); if(!w||!k) continue;   // any knuckle will do
    const tips=TIPS.map(j).filter(Boolean),ia=j('index-finger-phalanx-proximal'),pi=j('pinky-finger-phalanx-proximal');let up=null;if(ia&&pi){up=ia.sub(w).cross(pi.sub(w)).normalize();if(src.handedness==='right')up.negate();}
    out[src.handedness]={pos:k,up,dir:k.clone().sub(w).normalize(),fist:tips.length>=3?isFist(w,k,tips):null};
  }
  return out;
}

/* ============ INPUT: MOUSE, TOUCH, KEYS ============ */
const flat={left:{t:9,aim:V()},right:{t:9,aim:V()},keys:new Set(),lean:0,yaw:0}, ray=new THREE.Raycaster();
function throwFlat(side,e){const r=renderer.domElement.getBoundingClientRect(),f=flat[side];if(f.t<.3)return;
  ray.setFromCamera(new THREE.Vector2((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1),camera);
  const n=V(Math.sin(flat.yaw),0,-Math.cos(flat.yaw)),k=(G.dist-.1-ray.ray.origin.dot(n))/ray.ray.direction.dot(n);f.aim.copy(ray.ray.origin).addScaledVector(ray.ray.direction,k).addScaledVector(n,.04);f.t=0;}
renderer.domElement.addEventListener('contextmenu',e=>e.preventDefault());
renderer.domElement.addEventListener('pointerdown',e=>{if(G.mode!=='flat')return;audio();if(G.drill&&train.sub==='end'){if(e.pointerType!=='mouse')train.enter();return;}if(G.phase==='over'){if(e.pointerType!=='mouse')advance();return;}throwFlat(e.pointerType==='mouse'?(e.button===2?'right':'left'):(e.clientX<innerWidth/2?'left':'right'),e);});
addEventListener('keydown',e=>{if(G.mode!=='flat')return;if(e.code==='Space')e.preventDefault();flat.keys.add(e.code);if(e.code==='Escape')toMenu();if(e.code==='Enter'&&G.drill){e.preventDefault();train.enter();}else if(e.code==='Enter'&&(G.phase==='intro'||G.phase==='rest')){e.preventDefault();show.skip();}if(e.code==='Enter'&&G.phase==='over'){e.preventDefault();advance();}});
addEventListener('keyup',e=>flat.keys.delete(e.code)); addEventListener('blur',()=>flat.keys.clear());
function readFlat(dt){
  const K=flat.keys,lean=(K.has('KeyD')||K.has('ArrowRight')?1:0)-(K.has('KeyA')||K.has('ArrowLeft')?1:0);
  flat.lean+=(lean*.26-flat.lean)*Math.min(1,dt*12);
  flat.duck=(flat.duck||0)+((K.has('KeyS')||K.has('ArrowDown')?.32:0)-(flat.duck||0))*Math.min(1,dt*13);{const g=show.gaze,at=G.phase==='fight'||G.phase==='count'||!g?[Math.atan2(F.root.position.x,stage.z-F.root.position.z)*.9,0]:[Math.atan2(g.x-head.x,head.z-g.z)*show.turn,Math.atan2(g.y-head.y,Math.hypot(g.x-head.x,g.z-head.z))*.8],c=Math.min(1,dt*2.6);flat.yv=(flat.yv||0)+((at[0]-flat.yaw)*3.4-(flat.yv||0))*Math.min(1,dt*7);flat.yaw+=flat.yv*dt;flat.pitch=(flat.pitch||0)+(at[1]-(flat.pitch||0))*c;}
  const fov=show.gaze&&show.gaze===crew.me.eyeW&&!narrow()?44:62;if(Math.abs(fov-camera.fov)>.05){camera.fov+=(fov-camera.fov)*Math.min(1,dt*2.2);camera.updateProjectionMatrix();}      // lean in a little while your coach talks
  const ready=flat.ready=(flat.ready??0)+((G.phase==='fight'||G.phase==='count'||(G.drill&&train.sub==='go')?1:0)-(flat.ready??0))*Math.min(1,dt*4),bob=ride.v*.014*Math.sin(ride.gone/.64*Math.PI*2);flat.tap=(flat.tap||0)+((foe.touch?1:0)-(flat.tap||0))*Math.min(1,dt*3.2);
  const turn=v=>v.applyAxisAngle(UP,-flat.yaw);head.copy(turn(V(flat.lean,0,0))).add(stage).setY(1.6-Math.abs(flat.lean)*.25-flat.duck+bob);camera.position.copy(head).add(turn(V(0,0,.12)));camera.rotation.set(-.03+flat.pitch,-flat.yaw,-flat.lean*.25,'YXZ');
  const out={};for(const side of ['left','right']){const f=flat[side],s=side==='left'?-1:1;f.t+=dt;
    const rest=K.has('Space')?V(s*.075,-.045,-.27):V(s*.165,-.215,-.36).lerp(V(s*.20,-.47+bob*1.5,-.30+s*ride.v*.05*Math.sin(ride.gone/.64*Math.PI)),1-ready);turn(rest).add(head);if(foe.touch)flat.t_=foe.touch.clone();if(flat.t_&&flat.tap>.01)rest.lerp(V(flat.t_.x+s*.062,flat.t_.y,flat.t_.z+.13),flat.tap);
    const u=f.t<.14?f.t/.14:f.t<.32?1-(f.t-.14)/.18:0;
    const pos=rest.lerp(f.aim,u);out[side]={pos,fist:true,up:V(s*(1-u)*.9,1,.2).normalize(),dir:turn(K.has('Space')&&u===0?V(-s*.15,1,-.35).normalize():V(-s*.16*(1-u),.55*(1-u),-1).normalize())};}
  return out;
}


/* ============ LOOP ============ */
function step(dt,input){
  now+=dt;U.time.value=now%600;carry(dt,input);updateFoe(dt);
  for(const side of['left','right']){const h=hands[side];h.update(now,input[side]);const g=mine[side];g.visible=G.mode!=='menu'&&!!h.pos&&now-h.seen<.25;
    if(g.visible){const s=input[side],f=h.dir,up=s?.up||h.up||V(0,1,0);h.up=up;const x=f.clone().cross(up).normalize(),u=x.clone().cross(f);g.position.copy(h.pos);g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x,u,f.clone().negate()));aimArm(g,side);}
    if(G.phase==='fight')checkPunch(h);}
  updatePhase(dt);
  ripple.t+=dt;U.hitD.value.copy(ripple.d).multiplyScalar(ripple.a*Math.exp(-ripple.t*13)*Math.cos(ripple.t*62));
  const hurt=clamp((100-G.him)/100,0,1);U.fresh.value.w*=Math.exp(-dt*2.2);U.sweat.value=clamp(.35+.2*(G.round-1)+hurt*.35,0,1);
  for(let i=0;i<SP;i++)if(sL[i]>0){sL[i]-=dt;sV[i].y-=8.5*dt;sP[i*3]+=sV[i].x*dt;sP[i*3+1]+=sV[i].y*dt;sP[i*3+2]+=sV[i].z*dt;if(sL[i]<=0||sP[i*3+1]<0)sP[i*3+1]=-9,sL[i]=0;}sG.attributes.position.needsUpdate=true;
  seeHurt(dt);hisG.forEach(g=>squash(g,dt));squash(mine.left,dt);squash(mine.right,dt);
  for(const p of pops)if(p.life>0){p.life-=dt*1.4;p.m.position.y+=dt*.10;p.m.material.opacity=clamp(p.life*2,0,1);p.m.visible=p.life>0;}
  const K=.80;board.m.position.set(0,1.6+(8.7-1.6)*K,-17.5*K);
  dbg.visible=$('debug').checked&&G.mode!=='menu';if(dbg.visible){Z.head.position.copy(foe.headPos);Z.head.scale.setScalar(F.s);Z.body.position.copy(foe.bodyPos);Z.g0.position.copy(arms[0].p);Z.g1.position.copy(arms[1].p);[['l','left'],['r','right']].forEach(([z,s])=>{Z[z].visible=!!hands[s].pos;if(hands[s].pos)Z[z].position.copy(hands[s].pos);});}
  party.step(dt);show.step(dt);drawBoard();
}
let lastT=0;
function frame(t,fr){const dt=clamp((t-lastT)/1000,.001,.1);lastT=t;let input={left:null,right:null};
  if(G.mode==='xr'){if(fr)input=readXR(fr);}else if(G.mode==='flat')input=readFlat(dt);
  else{const wide=innerWidth>760;head.set(wide?-.25:0,1.62,.35);camera.position.set(wide?-.52:0,wide?1.50:1.42,wide?.52:.95);camera.rotation.set(wide?.015:.07,wide?.13+Math.sin(now*.2)*.015:0,0,'XYZ');}
  step(dt,input);renderer.render(scene,camera);}
function resize(){if(renderer.xr.isPresenting)return;camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);}
addEventListener('resize',resize);resize();
/* ============ SETTINGS ============ */
const clock=s=>s<60?s+' sec':(s/60|0)+(s%60?':'+String(s%60).padStart(2,'0'):'')+' min';
function showSettings(){
  for(const k in S){$('s-'+k).value=S[k];}
  const t=k=>S[k]===1?'Normal':S[k]+'x';$('o-him').textContent=t('him');$('o-me').textContent=t('me');$('o-rounds').textContent=S.rounds;$('o-length').textContent=clock(S.length);
  const gp=S.gap?(S.gap>0?'+':'-')+Math.abs(S.gap)+' cm':'Normal';$('o-gap').textContent=gp;const hv=S.hurt?Math.round(S.hurt*100)+'%':'Off';$('o-hurt').textContent=hv;$('s-hurt').setAttribute('aria-valuetext',hv);for(const k of['dodge','voice','crowd']){const v=S[k]?Math.round(S[k]*100)+'%':'Off';$('o-'+k).textContent=v;$('s-'+k).setAttribute('aria-valuetext',v);}$('o-walk').textContent=S.walk?'Smooth walk':'Short fade';$('s-walk').setAttribute('aria-valuetext',S.walk?'Smooth walk':'Short fade');$('s-gap').setAttribute('aria-valuetext',gp);$('s-him').setAttribute('aria-valuetext',t('him'));$('s-me').setAttribute('aria-valuetext',t('me'));$('s-length').setAttribute('aria-valuetext',clock(S.length));
  $('total').textContent=`Up to ${clock(S.rounds*S.length)} a fight, or until a knockout. The title fight has 2 extra rounds.`;T.roundTime=S.length;setRounds();
}
try{const q=JSON.parse(localStorage.getItem('tencount-settings')||'{}');for(const k in S){const e=$('s-'+k),v=+q[k];if(v>=+e.min&&v<=+e.max)S[k]=v;}}catch{}
function saveSettings(){showSettings();try{localStorage.setItem('tencount-settings',JSON.stringify(S));}catch{}}
for(const k in S)$('s-'+k).addEventListener('input',e=>{S[k]=+e.target.value;saveSettings();});
$('reset').onclick=()=>{Object.assign(S,DEFAULTS);saveSettings();};
showSettings();
/* ============ THE LADDER ============ */
function card(){const o=foeInfo(),i=C.sel,r=C.log[i],title=i===LADDER.length-1;$('c-no').textContent=title?'World title fight':`Fight ${i+1} of ${LADDER.length}, ${o.title.toLowerCase()}`;$('c-name').textContent=o.first+' '+o.last;$('c-nick').textContent=o.nick;$('c-style').textContent=o.style+'.';$('c-tip').textContent=o.tip;
  $('c-log').textContent=r.w||r.l?`You ${r.w}, ${o.last} ${r.l}.${r.best?' Best win: '+r.best+'.':''}`:'You have not met yet.';}
function ladder(){const ol=$('ladder');ol.textContent='';
  for(let i=0;i<LADDER.length;i++){const o=LADDER[i],li=document.createElement('li'),b=document.createElement('button'),open=i<=C.done,beat=i<C.done;b.type='button';b.disabled=!open;b.className='rung'+(i===C.sel?' on':'')+(beat?' beat':'');if(i===C.sel)b.setAttribute('aria-current','true');
    for(const [c,t] of[['no',i===LADDER.length-1?'C':i+1],['who',o.first+' '+o.last],['st',beat?'Beaten':open?(i===LADDER.length-1?'Title fight':'Next'):'Locked']]){const s=document.createElement('span');s.className=c;s.textContent=t;b.append(s);}
    b.onclick=()=>{choose(i);};li.append(b);ol.append(li);}
  $('rank').textContent=champion()?'World champion. Defend your title, or fight anyone again.':C.done?`${C.done} beaten, ${LADDER.length-C.done} to go.`:'Ten fights to the world title.';card();}
async function choose(i){const had=document.activeElement?.classList.contains('rung');C.sel=i;ladder();if(had)document.querySelector('.rung.on')?.focus();setRounds();if(onDeck===i)return;
  try{if(await setOpponent(i)&&G.mode==='menu'){foe.fresh=F.fresh=true;}}catch(e){$('status').textContent=e.message+'. Choose him again to retry.';}}
let sure=0;$('restart').onclick=()=>{const b=$('restart');if(!sure){sure=setTimeout(()=>{sure=0;b.textContent='Start campaign over';},4000);b.textContent='Erase all progress?';return;}clearTimeout(sure);sure=0;b.textContent='Start campaign over';restart();choose(0);};
/* ============ TRAINING ============ */
const train=makeTrain({G,T,foe,F,hands,head,crew,Snd,show,world,now:()=>now,standAt,phase:setPhase,bell,pop,sweep,heal,punchType:(h,a,b)=>punchType(h,a,b),
  squash:(h,p)=>{mine[h.side].sq=clamp(.3+p,.3,1);},slap(p){thump(.25+.6*p,true);if(!ac)return;const t=ac.currentTime,n=ac.createBufferSource(),b=ac.createBuffer(1,ac.sampleRate*.07,ac.sampleRate),d=b.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=(Math.random()*2-1)*Math.exp(-i/d.length*9);n.buffer=b;const f=ac.createBiquadFilter(),g=ac.createGain();f.type='bandpass';f.frequency.value=1500+900*p;f.Q.value=.7;g.gain.value=.5+.8*p;n.connect(f).connect(g);g.connect(Snd.out);g.connect(Snd.hall);n.start(t);},
  partner(on){F.root.visible=on;foe.walk=foe.touch=foe.look=null;foe.state='guard';F.act=null;if(on){resetWits();foe.off=foe.offTo=.75;refit();}}});
const training=()=>document.body.classList.contains('training');
function showTraining(){for(const b of document.querySelectorAll('[data-drill]'))b.setAttribute('aria-pressed',b.dataset.drill===TS.drill),b.classList.toggle('on',b.dataset.drill===TS.drill);
  for(const k of['pads','defence','spar'])$('b-'+k).textContent=TS.best[k]?'Best '+TS.best[k]+(k==='pads'?' hits':'%'):'';
  $('t-len').value=TS.len;$('t-speed').value=TS.speed;$('o-tlen').textContent=clock(TS.len);$('o-tspeed').textContent=Math.round(TS.speed*100)+'%';$('t-who').textContent=LADDER[C.sel].first+' '+LADDER[C.sel].last;}
function tab(t){document.body.classList.toggle('training',t);$('tab-fight').setAttribute('aria-pressed',!t);$('tab-train').setAttribute('aria-pressed',t);if(!$('flat').disabled)$('flat').textContent=t?'Train on this screen':'Fight on this screen';showTraining();}
$('tab-fight').onclick=()=>tab(false);$('tab-train').onclick=()=>tab(true);
for(const b of document.querySelectorAll('[data-drill]'))b.onclick=()=>{TS.drill=b.dataset.drill;saveTraining();showTraining();};
$('t-len').oninput=e=>{TS.len=+e.target.value;saveTraining();showTraining();};$('t-speed').oninput=e=>{TS.speed=+e.target.value;saveTraining();showTraining();};
/* ============ START AND STOP ============ */
function toMenu(){if(G.drill){train.stop();G.drill=false;}show.stop();party.stop();F.root.visible=true;if(G.phase==='over'&&G.won&&C.sel<LADDER.length-1)C.sel++;ladder();choose(C.sel);G.mode='menu';G.phase='idle';standAt(0);putWorld();camera.fov=62;G.eye=1.6;G.dist=.74;head.set(0,1.6,0);resetBout();hands.left.reset();hands.right.reset();$('menu').hidden=false;$('hint').hidden=true;showTraining();resize();}
$('flat').onclick=async()=>{audio();if(!await ready())return;G.eye=1.6;resetBout();G.mode='flat';G.dist=.80;$('menu').hidden=true;$('hint').hidden=false;document.activeElement?.blur();if(training()){G.drill=true;train.begin();train.start();}else intro();};
async function ready(){if(onDeck===C.sel)return true;try{await setOpponent(C.sel);}catch(e){$('status').textContent=e.message+'. Try again.';}return onDeck===C.sel;}
$('vr').onclick=async()=>{audio();$('status').textContent='';if(onDeck!==C.sel){$('status').textContent='Your opponent is still walking in. Try again in a second.';return;}
  try{const s=await navigator.xr.requestSession('immersive-vr',{requiredFeatures:['local-floor'],optionalFeatures:['hand-tracking']});
    s.addEventListener('end',toMenu);resetBout();hands.left.reset();hands.right.reset();G.mode='xr';G.needCentre=true;tall.clear();$('menu').hidden=true;setPhase('calib');if(training()){G.drill=true;train.begin();}else show.setup();await renderer.xr.setSession(s);renderer.xr.getReferenceSpace()?.addEventListener?.('reset',()=>{G.needCentre=true;tall.clear();});renderer.xr.setFoveation(.6);
  }catch(e){if(G.mode==='xr')toMenu();$('status').textContent='VR did not start: '+(e.message||e.name);}};
(async()=>{let ok=false;try{ok=!!navigator.xr&&await navigator.xr.isSessionSupported('immersive-vr');}catch{}
  show.reset();try{await Promise.all([...loads,setOpponent(C.sel)]);}catch(e){$('status').textContent=e.message+'. Reload the page to try again.';return;}
  G.dist=.74;refit();renderer.setAnimationLoop(frame);document.body.classList.add('ready');$('flat').disabled=false;tab(training());ladder();
  $('vr').disabled=!ok;$('vr').textContent=ok?'Enter VR':'VR not available here';
  if(!ok)$('status').textContent=isSecureContext?'Open this page in Safari on Apple Vision Pro to play in VR.':'VR needs an https:// address.';})();
window.game={nowT:()=>now,train,TS,tab,stage,standAt,flat,readFlat,crew,Snd,show,watch,resetWits,spot,mine,hisG,H,hurtMe,tall,bruise,heal,S,C,LADDER,setOpponent,advance,finish,intro,party,parts,PUNCH,G,T,foe,hands,arms,Hand,sweep,isFist,faceZone,checkPunch,step,F,THREE,head,camera,renderer,scene,key,U,begin,world,render:()=>renderer.render(scene,camera)};
