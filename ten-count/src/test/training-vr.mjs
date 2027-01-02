// Training through a pretend headset: starts from the real button, and tracked hands hit the lit pads. Must say "pads work in VR".
const{b,pg}=await import('./shot.mjs');const p=await pg({xr:true,vp:{width:260,height:160}});await p.waitForFunction(()=>!document.getElementById('vr').disabled);await p.click('#tab-train');await p.click('[data-drill=pads]');await p.click('#vr');
await p.waitForFunction(()=>game.G.phase==='calib'&&game.G.mode==='xr'&&!game.G.needCentre,null,{timeout:30000});await p.waitForTimeout(600);
await p.evaluate(()=>{const g=game,T=g.train;g.TS.len=60;g.G.dist=.8;for(const s of['left','right'])dev.hands[s].poseId='fist';T.start();const V=g.THREE.Vector3;let u=9,seen=0,side='',to,kind;
 const put=(s,v)=>{const q=v.clone().applyMatrix4(g.world.matrixWorld);dev.hands[s].position.set(q.x,q.y,q.z);};let last=g.nowT();
 setInterval(()=>{const n=g.nowT(),dt=n-last,h=g.head;if(dt<=0)return;last=n;u+=dt;const L=T.sub==='go'&&T.lit;if(L&&seen!==T.r.tries&&u>.6){seen=T.r.tries;u=0;side=L.side;kind=L.p;to=T.pads[L.k].at.clone();}
  for(const s of['left','right']){const k=s==='left'?-1:1,a=new V(h.x+k*.16,h.y-.20,h.z-.30);if(s===side&&u<.5){const e=u<.22?u/.22:Math.max(0,1-(u-.22)/.25),q=a.clone().lerp(to,e*1.06);if(kind==='H')q.x+=k*.22*Math.sin(Math.PI*e);if(kind==='U')q.y=to.y-.3*(1-e);put(s,q);}else put(s,a);}},8);});
await p.waitForFunction(()=>game.train.sub==='go'&&(game.train.r.hit>=8||game.G.t<8)||game.train.sub==='end',null,{timeout:200000});
const r=await p.evaluate(()=>({hit:game.train.r.hit,clean:game.train.r.clean,tries:game.train.r.tries,last:game.G.last,eye:game.G.eye.toFixed(2),pad:game.train.pads[1].at.toArray().map(v=>+v.toFixed(2)),head:game.head.toArray().map(v=>+v.toFixed(2)),t:game.G.t|0}));console.log(JSON.stringify(r));
console.log(r.hit>=8?'pads work in VR':'PADS FAIL IN VR');if(r.hit<8)process.exitCode=1;await b.close();
