// Is every punch physically possible? Measures his arm on every frame, for men of different sizes at different ranges.
// elbow: angle at contact (180 is straight). wrist: worst bend in degrees. behind: worst angle of the upper arm behind the chest line.
// miss: cm between the glove and where he aimed. jump: fastest the glove ever moves, m/s (a real fist peaks near 13). cross: cm the fist strays over his own centre line before contact
import {b,pg} from './shot.mjs';const p=await pg({vp:{width:200,height:150}});
const r=await p.evaluate(async()=>{const g=game,{F,foe,G,THREE}=g,V=(a,b,c)=>new THREE.Vector3(a,b,c);g.renderer.setAnimationLoop(null);g.T.calm=true;const out=[];let bad=0;
 const want={jab:[145,172],cross:[138,172],hook:[78,118],uppercut:[62,112]};
 for(const who of[0,3,9]){await g.setOpponent(who);for(const[eye,dist]of[[1.6,.8],[1.3,.74],[1.85,.95]])for(const name in want){
  g.C.sel=who;G.mode='flat';G.phase='fight';G.round=1;G.eye=eye;G.dist=dist;g.head.set(0,eye,0);F.s=Math.min(1.34,Math.max(.74,eye/1.47))*(g.LADDER[who].big||1);F.fresh=foe.fresh=foe.reseat=true;F.ret=[null,null];F.adv=0;F.act=null;foe.state='guard';
  const k=g.PUNCH[name].arm,e=k?'.R':'.L',P=n=>F.P[F.ix[n]].clone();let prev=null,wrist=0,behind=0,jump=0,cross=0,elbow=0,miss=99,hit=false;
  for(let i=0;i<50;i++){foe.next=99;G.t=60;g.step(1/90,{});}G.me=100;foe.chain=0;foe.fake=false;g.begin(name,false);
  for(let i=0;i<190;i++){foe.chain=0;foe.fake=false;foe.next=99;G.t=60;G.him=100;const pre=G.me;g.step(1/90,{});if(G.me<pre&&G.phase!=='fight'){G.phase='fight';}
   const S=P('upperarm01'+e),E=P('lowerarm01'+e),W=P('wrist'+e),u=E.clone().sub(S).normalize(),f=W.sub(E).normalize(),gf=V(0,0,-1).applyQuaternion(F.gl[k].q),cf=V(0,0,1).applyQuaternion(F.G[F.ix.spine01]);
   const w=f.angleTo(gf)*57.3;wrist=Math.max(wrist,w);if(foe.state==='strike'||foe.state==='recover')behind=Math.max(behind,-Math.asin(Math.max(-1,Math.min(1,u.dot(cf))))*57.3);
   const q=F.out.glove[k];if(prev)jump=Math.max(jump,q.distanceTo(prev)*90);prev=q.clone();
   if(foe.state==='strike'){const sg=k?1:-1;if(foe.st<.12)cross=Math.max(cross,sg*(F.gl[k].pos.x-F.headM.x)*100);const d=q.distanceTo(foe.target)*100;if(d<miss){miss=d;elbow=180-u.angleTo(f)*57.3;}}
   if(G.me<100)hit=true;}
  const a=want[name],ok=elbow>=a[0]&&elbow<=a[1]&&wrist<=9&&behind<50&&miss<9&&jump<13*Math.max(1,F.s)&&cross<9&&hit;if(!ok)bad++;
  out.push(`${g.LADDER[who].last.padEnd(7)}eye ${eye} dist ${dist} ${name.padEnd(9)} elbow ${elbow.toFixed(0).padStart(3)}  wrist ${wrist.toFixed(0).padStart(2)}  behind ${behind.toFixed(0).padStart(3)}  miss ${miss.toFixed(0).padStart(2)}  jump ${jump.toFixed(1).padStart(4)}  cross ${cross.toFixed(0).padStart(3)}  ${hit?'lands':'SHORT'}${ok?'':'   <-- CHECK'}`);}}
 return out.join('\n')+`\n${bad?bad+' TO CHECK':'all possible'}`;});
console.log(r);await b.close();if(/TO CHECK/.test(r))process.exitCode=1;
