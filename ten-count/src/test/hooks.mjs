import {b,freeze} from './shot.mjs'; import fs from 'fs';
// the same 600 randomised swings, with the hand vanishing from the cameras mid-punch, against old and new builds
for(const [name,file] of [['after',new URL('../../index.html',import.meta.url)]]){
 const p=await b.newPage({viewport:{width:200,height:150}});p.on('pageerror',e=>console.log('ERR',e.message));await p.route('**/*',r=>r.request().url().startsWith('data:')||r.request().url().startsWith('blob:')?r.continue():r.fulfill({contentType:'text/html',body:fs.readFileSync(file)}));
 await p.goto('https://game.example/');await p.waitForSelector('.ready',{timeout:120000});await p.evaluate(()=>{game.renderer.setAnimationLoop(null);game.T.calm=true;});
 console.log(name,JSON.stringify(await p.evaluate(()=>{const g=window.game,V=(...a)=>g.head.clone().set(...a);let sd=7;const R=()=>(sd=(sd*16807)%2147483647)/2147483647;const out={};
  const hold=gd=>{g.foe.guard=gd;g.foe.guardT=9;g.F.dgT=9;g.F.dg=[0,0,0];g.F.goalT=9;g.F.goal.set(0,0,0);g.G.me=100;};
  const go=(kind,gd,lost,miss)=>{let ok=0,typ=0,why={};const N=40;for(let c=0;c<N;c++){const side=c%2?'left':'right',sg=c%2?-1:1;g.G.mode='flat';g.G.dist=.80;g.G.phase='fight';g.G.t=60;g.G.him=100;g.G.landed=0;g.G.last='';g.foe.state='guard';g.foe.next=99;g.F.act=null;g.head.set(0,1.6,0);g.hands.left.reset();g.hands.right.reset();for(let i=0;i<40;i++){hold(gd);g.step(1/60,{});}
    const h=g.foe.headPos.clone(),j=()=>(R()-.5)*.05,a=V(sg*.16,1.42,-.24);let c1,e;
    if(kind==='hook'){c1=V(sg*(.52+j()),h.y-.06+j(),h.z*.62+j());e=V(h.x-sg*.10,h.y+j()-.01,h.z+.07+j());}
    else{c1=V(sg*.20+j(),h.y-.62,h.z*.62+j());e=V(h.x+j(),h.y+.06,h.z+.10+j());}
    if(miss)e.add(V(0,0,.36)),c1.add(V(0,0,.25));
    const T=.24+R()*.10,hz=90,n=Math.round(T*hz),l0=Math.round(n*(.30+R()*.12)),l1=l0+Math.round(lost*hz);const pt=u=>{const w=Math.pow(u,1.15);return a.clone().multiplyScalar((1-w)**2).addScaledVector(c1,2*w*(1-w)).addScaledVector(e,w*w);};
    for(let i=0;i<8;i++){hold(gd);g.step(1/hz,{[side]:{pos:a.clone(),fist:true,dir:V(0,0,-1)}});}
    for(let i=0;i<=n+26&&!g.G.landed;i++){hold(gd);const vis=!(i>=l0&&i<l1),u=Math.min(1,i/n);g.step(1/hz,{[side]:vis?{pos:pt(u),fist:i>l0?(R()<.5?null:false):true,dir:V(0,0,-1)}:null});}
    if(g.G.landed&&!/body/.test(g.G.last)){ok++;if(g.G.last.toLowerCase().startsWith(kind))typ++;}else why[g.G.last||'nothing']=(why[g.G.last||'nothing']||0)+1;}
   out[`${kind} ${gd} lost ${lost*1000}ms${miss?' (aimed short)':''}`]=[ok+'/'+N,'named '+typ,why];};
  for(const k of['hook','uppercut'])for(const gd of['low','high'])for(const l of[0,.12,.25])go(k,gd,l);go('hook','low',0,1);go('hook','low',.15,1);go('uppercut','low',.15,1);return out;}),null,0).replace(/"\w+ (low|high)/g,'\n$&'));await p.close();}
await b.close();
