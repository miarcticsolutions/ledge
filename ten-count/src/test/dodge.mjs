// Is his dodging fair? Share of well-aimed punches that land on his head, by who he is, how fast the fist travels, and how many you throw.
// slow .34 s, normal .24 s, fast .17 s from guard to face. Must hold: everyone can be hit, fast beats slow, two beat one, he can be hit while recovering.
import {b,pg} from './shot.mjs';const p=await pg({vp:{width:200,height:150}});
const r=await p.evaluate(async()=>{const g=game,{F,foe,G,THREE,hands}=g,V=(a,b,c)=>new THREE.Vector3(a,b,c),J=s=>(Math.random()-.5)*s;g.renderer.setAnimationLoop(null);const out=[];let bad=0;const avg={};
 for(const who of[0,3,5,8,9]){await g.setOpponent(who);g.C.sel=who;const row=[];
  const run=(kind,T,n,rec)=>{let ok=0,N=70;for(let c=0;c<N;c++){G.mode='flat';G.phase='fight';G.round=2;G.t=60;G.me=G.him=100;G.eye=1.6;G.dist=.8;g.head.set(0,1.6,0);g.resetWits();foe.roamT=c%2?9:0;foe.guard=kind==='straight'?'low':'high';foe.state='guard';F.act=null;hands.left.reset();hands.right.reset();
     const keep=()=>{foe.next=rec?foe.next:99;G.me=100;G.t=60;foe.guard=kind==='straight'?'low':'high';foe.guardT=9;};for(let i=0;i<50+c%30;i++){keep();foe.offTo=0;g.step(1/90,{});}
     if(rec){foe.state='recover';foe.st=0;foe.next=9;}
     const got=G.landed;for(let q=0;q<n;q++){const sd=(c+q)%2,sg=sd?-1:1,side=sd?'left':'right',b=Math.atan2(foe.headPos.x,-foe.headPos.z),turn=v=>v.applyAxisAngle(V(0,1,0),-b),a=turn(V(sg*.16,1.42,-.24)),h=foe.headPos.clone().add(V(J(.05),J(.05),J(.03))),fw=turn(V(0,0,-1)),rt=turn(V(1,0,0)),e=h.clone().addScaledVector(fw,-.02),c1=kind==='hook'?h.clone().addScaledVector(rt,sg*.42).addScaledVector(fw,-.22):null;if(c1)e.addScaledVector(rt,-sg*.10).addScaledVector(fw,-.05);
      const M=Math.round(T*90),other=sd?'right':'left';for(let i=0;i<6;i++){keep();g.step(1/90,{[side]:{pos:a.clone(),fist:true,dir:V(0,0,-1)}});}
      for(let i=1;i<=M+4;i++){keep();const u=Math.min(1,Math.pow(i/M,1.35)),w=1-u,P=c1?a.clone().multiplyScalar(w*w).addScaledVector(c1,2*w*u).addScaledVector(e,u*u):a.clone().lerp(e,u);g.step(1/90,{[side]:{pos:P,fist:true,dir:V(0,0,-1)}});}
      for(let i=1;i<=6;i++){keep();g.step(1/90,{[side]:{pos:e.clone().lerp(a,i/6),fist:true,dir:V(0,0,-1)}});}}
     if(G.landed>got&&!/body/.test(G.last))ok++;G.landed=0;}return Math.round(ok/N*100);};
  const k={slow:run('straight',.34,1),normal:run('straight',.24,1),fast:run('straight',.17,1),hook:run('hook',.30,1),three:run('straight',.24,3),recovering:run('straight',.24,1,true)};for(const q in k)avg[q]=(avg[q]||0)+k[q]/5;
  if(k.normal<15||k.three<60||k.recovering<80)bad++;out.push(g.LADDER[who].last.padEnd(8)+Object.entries(k).map(([a,v])=>`${a} ${String(v).padStart(3)}%`).join('   '));}
 if(avg.fast<avg.slow||avg.three<avg.normal)bad++;return out.join('\n')+(bad?'\nUNFAIR':'\nfair');});console.log(r);await b.close();if(/UNFAIR/.test(r))process.exitCode=1;
