// A robot does a whole training session with its hands: it hits the lit pads, gets out of the way when told, and spars. Must say "good session". Give a file name to get pictures.
import fs from 'fs';const out=process.argv[2];const{b,pg,freeze}=await import('./shot.mjs');const p=await pg({vp:{width:640,height:360}});await freeze(p);
const save=(n,d)=>out&&fs.writeFileSync(`${out}.${n}.jpg`,Buffer.from(d.split(',')[1],'base64'));
await p.evaluate(async()=>{let x=5;Math.random=()=>(x=(x*16807)%2147483647)/2147483647;const g=game;g.renderer.setPixelRatio(1);await g.setOpponent(1);g.C.sel=1;const before=localStorage.getItem('tencount-campaign');g.before=before;
 g.tab(true);Object.assign(g.TS,{drill:'all',len:45,speed:1,best:{}});g.G.mode='flat';g.G.dist=.8;g.G.drill=true;g.train.begin();g.train.start();
 // the robot: hands follow real curves for each punch
 const V=(a,b,c)=>new g.THREE.Vector3(a,b,c),T=g.train,bot=g.bot={u:9,side:'',lean:0,duck:0,seen:null};
 g.play=dt=>{const o=g.readFlat(dt),h=g.head,P=T.sub==='go'&&T.kind==='pads'&&T.lit;bot.u+=dt;
  if(P&&bot.seen!==T.r.tries&&bot.u>.45){bot.seen=T.r.tries;bot.u=0;bot.k=P.p;bot.side=P.side;bot.to=T.pads[P.k].at.clone();}
  if(T.kind==='spar'&&T.sub==='go'&&bot.u>.9){bot.u=0;bot.k=Math.random()<.5?'J':'C';bot.side=bot.k==='J'?'left':'right';bot.to=g.foe.headPos.clone();}
  if(bot.u<.42&&bot.side){const s=bot.side==='left'?-1:1,u=bot.u/.18,a=V(h.x+s*.16,h.y-.22,h.z-.34),t=bot.to,q=a.clone();const e=u<1?u:Math.max(0,1-(u-1)/1.3);
    if(bot.k==='H')q.set(a.x+(t.x-a.x)*e+s*.24*Math.sin(Math.PI*Math.min(1,e*.95)),a.y+(t.y-a.y)*e,a.z+(t.z-a.z)*Math.sin(e*Math.PI/2));else if(bot.k==='U')q.set(a.x+(t.x-a.x)*e,t.y-.34*(1-e)-.02+(e>.9?.04:0),a.z+(t.z-a.z)*Math.min(1,e*1.6));else q.lerp(t,e);
    o[bot.side]={pos:q,fist:true,up:V(s*.5,1,.2).normalize(),dir:V(0,0,-1)};}
  // gets away from punches when it hears the call
  const since=g.train.kind==='defence'?g.nowT()-(T.callAt||-9):g.foe.state==='strike'?.5:9,mv=T.kind!=='pads'&&T.sub==='go'&&since>.32&&since<1.1?g.foe.move:'';const K=g.flat.keys;K.clear();if(mv==='hook')K.add('KeyS');else if(mv==='uppercut')K.add('KeyD');else if(mv)K.add('KeyA');
  return o;};
 g.tt=0;g.log=[];g.go=sec=>{for(const e=g.tt+sec;g.tt<e;){if(T.kind==='defence'&&T.r?.by)g.by=T.r.by;g.step(1/60,g.play(1/60));g.tt+=1/60;}g.render();return[g.renderer.domElement.toDataURL('image/jpeg',.9),`${g.tt.toFixed(0)} ${T.kind} ${T.sub} ${JSON.stringify(T.board().big||T.log)} ${g.Snd.line?.text||''}`];};});
let last='',i=0;for(let n=0;n<(out?64:64);n++){const r=await p.evaluate(()=>game.go(3.2));if(out){save(i++,r[0]);console.log(r[1].slice(0,150));}last=r[1];if(/ end /.test(last))break;}
const r=await p.evaluate(()=>{const g=game,T=g.train;return{by:g.by,log:T.log,best:g.TS.best,me:g.G.me,same:localStorage.getItem('tencount-campaign')===g.before,menu:(document.getElementById('menu').hidden=false,dispatchEvent(new KeyboardEvent('keydown',{code:'Escape'})),g.G.mode+' '+g.G.phase+' '+!!g.G.drill+' '+g.F.root.visible)};});
console.log(JSON.stringify(r));const ok=r.log.length===3&&r.best.pads>=20&&r.best.defence>=70&&r.me===100&&r.same&&r.menu==='menu idle false true';console.log(ok?'good session':'SOMETHING IS WRONG');await b.close();
