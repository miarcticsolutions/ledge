import {b,pg} from './shot.mjs';let p=await pg({vp:{width:300,height:200}});
console.log(await p.evaluate(()=>{const g=game;g.renderer.setAnimationLoop(null);g.T.calm=true;g.G.mode='flat';g.G.dist=.84;const out=[];
 for(const who of[0,5,9])for(const m of['jab','cross','hook','uppercut'])for(const depth of[.15,.25,.35]){let row=[];for(const lead of[-.30,-.15,-.05,.03]){ // seconds relative to the punch leaving
  g.C.sel=who;g.G.phase='fight';g.G.t=60;g.G.me=100;g.G.him=100;g.G.round=1;g.head.set(0,1.6,0);for(const h of Object.values(g.hands))h.reset();g.foe.state='guard';g.foe.next=99;g.F.act=null;for(let i=0;i<70;i++){g.foe.next=99;g.step(1/90,{})}
  g.foe.chain=0;g.foe.fake=false;g.begin(m,false);const tell=Math.max(.38,g.LADDER[who].tell);let t=0;while(g.foe.state!=='recover'&&t<3){t+=1/90;const u=Math.min(1,Math.max(0,(t-tell-lead)/.22));g.head.y=1.6-depth*u*u*(3-2*u);g.foe.chain=0;g.foe.fake=false;g.step(1/90,{});}
  row.push(g.G.me<100?'HIT':'safe');}out.push(`${g.LADDER[who].last.padEnd(7)}${m.padEnd(9)} duck ${depth*100}cm  early:${row[0]} good:${row[1]} late:${row[2]} very late:${row[3]}`);}return out.join('\n');}));await b.close();
