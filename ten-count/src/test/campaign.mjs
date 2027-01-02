import {b,pg} from './shot.mjs';let p=await pg({vp:{width:480,height:520}});
await p.evaluate(()=>{game.renderer.setAnimationLoop(null);document.querySelector('canvas').style.transition='none';document.getElementById('menu').style.display='none'});
const sleep=ms=>p.waitForTimeout(ms);
for(let i=0;i<10;i++){
 const r=await p.evaluate(async i=>{const g=game,V=(...a)=>g.head.clone().set(...a);g.G.mode='flat';g.head.set(0,1.6,0);
  if(i===0){g.G.dist=.84;g.intro();}
  {const h=[];for(const k of['me','him','ref'])g.crew[k].root.traverse(o=>{if(o.isSkinnedMesh){const a=o.geometry.attributes.position.array;let q=0;for(let j=0;j<a.length;j+=7)q+=a[j]*(j%13);h.push(q.toFixed(4));}});const j=h.join();if((window.shape??=j)!==j)throw new Error('the coaches or the referee changed shape with the opponent');}
  const who=g.LADDER[g.C.sel].id,ph=g.G.phase;let n=0;while(g.G.phase!=='count'&&n++<4200){g.head.set(0,1.6,g.stage.z);g.step(1/60,{});}if(g.stage.z)throw new Error('the walk did not end in the middle');
  n=0;while(g.G.phase!=='fight'&&n++<600)g.step(1/60,{});
  // how dangerous is he to someone standing still, over one minute
  g.G.me=100;let dealt=0,att=0,prev='';g.G.t=60;for(let k=0;k<3590;k++){const m=g.G.me;g.head.set(0,1.6,0);g.step(1/60,{});dealt+=Math.max(0,m-g.G.me);g.G.me=100;if(g.foe.state==='strike'&&prev!=='strike')att++;prev=g.foe.state;}
  const d2=[g.F.out.head.y-0,g.T.rounds];g.G.me=100;g.G.t=50;return{who,ph,attacksPerMin:att,damagePerMin:Math.round(dealt),headY:+d2[0].toFixed(2),rounds:d2[1]};},i);
 await p.evaluate(()=>{const g=game;g.foe.state='guard';g.F.act=null;for(let k=0;k<50;k++){g.foe.next=99;g.foe.guard='low';g.foe.guardT=9;g.F.dgT=9;g.F.dg=[0,0,0];g.step(1/60,{})}const c=g.camera,h=g.foe.headPos;c.fov=46;c.position.set(h.x+.22,h.y+.02,h.z+1.0);c.lookAt(h.x,h.y-.16,h.z);c.updateProjectionMatrix();g.render()});await p.screenshot({path:`o${i}.png`});
 const e=await p.evaluate(async i=>{const g=game;g.G.round=1+i%2;g.G.him=0;g.finish('KNOCKOUT! YOU WIN');for(let k=0;k<200;k++)g.step(1/60,{});return{msg:g.G.msg,last:g.G.last,done:g.C.done};},i);
 if([2,7].includes(i)||i===9){await p.evaluate(i=>{const g=game,c=g.camera;if(i===9){c.position.set(0,1.6,.1);c.fov=66;c.lookAt(0,1.62,-1);}else{c.position.set(1.7,1.4,.2);c.fov=50;c.lookAt(0,.2,-1.3);}c.updateProjectionMatrix();g.render()},i);await p.screenshot({path:`e${i}.png`});}
 console.log(JSON.stringify(r),JSON.stringify(e));
 if(i<9){await p.evaluate(()=>game.advance());await p.waitForFunction(()=>game.G.phase==='intro',null,{timeout:20000});}
}
console.log('texture memory objects',await p.evaluate(()=>JSON.stringify(game.renderer.info.memory)));
await p.reload();await p.waitForSelector('.ready',{timeout:120000});console.log('after reload',await p.evaluate(()=>[game.C.done,document.getElementById('rank').textContent,document.getElementById('c-log').textContent]));
await p.setViewportSize({width:1280,height:900});await sleep(1200);
await p.close();
// headset: lose, rematch, win and move on, hands only
p=await pg({xr:true,vp:{width:700,height:400}});await p.click('#vr');await p.waitForTimeout(1500);
await p.evaluate(()=>{dev.hands.left.poseId='fist';dev.hands.right.poseId='fist';dev.hands.left.position.set(.2,1.5,.05);dev.hands.right.position.set(.55,1.5,-.35);});await p.waitForFunction(()=>game.G.phase==='intro',null,{timeout:30000});console.log('xr intro ok');
const fin=async(him,me,msg)=>{await p.evaluate(([h,m,s])=>{dev.hands.left.position.set(.2,1.4,.0);dev.hands.right.position.set(.6,1.4,.0);game.G.phase='fight';game.G.him=h;game.G.me=m;game.finish(s);game.G.since=2.6},[him,me,msg]);await p.waitForTimeout(900);const a=await p.evaluate(()=>[game.LADDER[game.C.sel].id,game.G.msg,game.G.last]);await p.evaluate(()=>{dev.hands.left.position.set(.2,1.95,.0);dev.hands.right.position.set(.6,1.95,.0)});await p.waitForFunction(()=>game.G.phase==='intro',null,{timeout:40000});console.log('xr',a.join(' | '),'->',await p.evaluate(()=>game.LADDER[game.C.sel].id));};
await fin(50,0,'KNOCKED OUT');await fin(0,50,'KNOCKOUT! YOU WIN');await b.close();
