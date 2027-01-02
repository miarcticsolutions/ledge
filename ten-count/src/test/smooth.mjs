// Plays long stretches of fighting and looks for snapping: the fastest his gloves, elbows and head move (m/s), how fast a glove turns (deg per frame at 90 Hz),
// the worst wrist bend, and how often a joint moves faster than a body could.
import {b,pg} from './shot.mjs';const p=await pg({vp:{width:200,height:150}});
const r=await p.evaluate(async()=>{const g=game,{F,foe,G,THREE}=g;g.renderer.setAnimationLoop(null);const out=[];let bad=0;
 for(const who of[1,3,6,7,9]){await g.setOpponent(who);g.C.sel=who;G.mode='flat';G.round=1;G.eye=1.6;G.dist=.8;g.head.set(0,1.6,0);foe.reseat=F.fresh=foe.fresh=true;F.ret=[null,null];foe.state='guard';F.act=null;
  let dodged=0;const m={glove:0,elbow:0,head:0,turn:0,wrist:0},at={};let prev=null,n=0;const put=(k,v)=>{if(v>m[k]){m[k]=v;at[k]=foe.state+' '+foe.st.toFixed(2)+' '+(foe.move||'');}};
  for(let i=0;i<90*50;i++){G.phase='fight';G.t=60;G.me=100;G.him=70;g.head.x=.12*Math.sin(i/90);const ph=(i%70)/90,u=Math.min(1,ph/.24),L=(i/70|0)%2,V=(a,b,c)=>new THREE.Vector3(a,b,c),T0=F.out.head,a=V(L?-.16:.16,1.42,-.24),e=a.clone().lerp(T0.clone().setZ(T0.z+.05),ph<.24?u:Math.max(0,1-(ph-.24)/.25));const k=foe.evT;g.step(1/90,{[L?'left':'right']:{pos:e,fist:true,dir:V(0,0,-1)}});if(foe.evT!==k)dodged++;
   const c={gl:F.out.glove.map(v=>v.clone()),q:F.gl.map(a=>a.q.clone()),el:['.L','.R'].map(e=>F.P[F.ix['lowerarm01'+e]].clone()),hd:F.out.head.clone()};
   for(let k=0;k<2;k++){const f=F.P[F.ix['wrist'+(k?'.R':'.L')]].clone().sub(c.el[k]).normalize();put('wrist',f.angleTo(new THREE.Vector3(0,0,-1).applyQuaternion(c.q[k]))*57.3);}
   if(prev&&i>30)for(let k=0;k<2;k++){const a=c.gl[k].distanceTo(prev.gl[k])*90,e=c.el[k].distanceTo(prev.el[k])*90,t=c.q[k].angleTo(prev.q[k])*57.3;put('glove',a);put('elbow',e);put('turn',t);if(a>15||e>14||t>30)n++;}
   if(prev&&i>30)put('head',c.hd.distanceTo(prev.hd)*90);prev=c;}
  if(n)bad++;out.push(g.LADDER[who].last.padEnd(7)+Object.keys(m).map(k=>`${k} ${m[k].toFixed(1)} (${at[k]})`).join('  ')+`  dodges ${dodged}  snaps ${n}`);}
 return out.join('\n')+(bad?'\nSNAPS FOUND':'\nsmooth');});console.log(r);await b.close();if(/FOUND/.test(r))process.exitCode=1;
