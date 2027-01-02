// Training: pads with your coach, a defence drill, light sparring. Nothing here counts for the campaign and nobody can be knocked out.
import * as THREE from 'three';
import {V,Q,clamp} from './fighter.js';
/* ============ CHANGE THESE TO TUNE THE TRAINING ============ */
// a combination: how the coach calls it (line in lines.json) and its punches. J jab, C cross, H left hook, U right uppercut. He goes down the list, then picks at random
export const COMBOS=[['p0','J'],['p1','JJ'],['p2','JC'],['p6','JJC'],['p3','JCH'],['p5','JU'],['p4','CHC'],['p7','UHC'],['p8','JCHC']];
export const TT={reps:3,wait:2.8,lead:.28,padR:.175,minSpeed:.9,rest:9,
  defence:[[0,[6,3,0,0]],[.3,[3,2,4,0]],[.6,[3,2,3,3]]]};        // from which share of the drill on, how often he throws a jab, cross, hook, uppercut
const NAME={J:'Jab',C:'Cross',H:'Hook',U:'Uppercut'},DO={jab:'t_slip',cross:'t_slip',hook:'t_duck',uppercut:'t_right'},SAY={jab:'SLIP',cross:'SLIP',hook:'DUCK',uppercut:'LEAN RIGHT'};
export const DRILLS={pads:'PADS',defence:'DEFENCE',spar:'LIGHT SPARRING'};
export const TS={drill:'all',len:120,speed:1,best:{}};
const KEY='boxout-training';
try{const q=JSON.parse(localStorage.getItem(KEY)||'{}');if(q.drill==='all'||DRILLS[q.drill])TS.drill=q.drill;if(q.len>=30&&q.len<=300)TS.len=+q.len;if(q.speed>=.5&&q.speed<=1.5)TS.speed=+q.speed;for(const k in DRILLS)if(q.best?.[k]>0)TS.best[k]=+q.best[k];}catch{}
export const saveTraining=()=>{try{localStorage.setItem(KEY,JSON.stringify(TS));}catch{}};
// ---- a focus pad: a thick leather disc strapped to the palm, with a spot that lights up when it is wanted
function pad(){const g=new THREE.Group(),lathe=(pts,m)=>{const o=new THREE.Mesh(new THREE.LatheGeometry(new THREE.SplineCurve(pts.map(q=>new THREE.Vector2(...q))).getPoints(40),48),m);o.rotation.z=Math.PI/2;o.castShadow=o.receiveShadow=true;g.add(o);return o;};
  const black=new THREE.MeshStandardMaterial({color:'#17181c',roughness:.5}),red=new THREE.MeshStandardMaterial({color:'#8e1a16',roughness:.46});
  lathe([[.0005,.010],[.07,.010],[.108,.016],[.122,.034],[.116,.054],[.098,.060],[.05,.054],[.0005,.052]],black);          // y runs out of the palm
  lathe([[.052,.0555],[.086,.0605],[.0875,.0615],[.086,.0625],[.052,.0575]],red);
  lathe([[.0005,-.034],[.045,-.032],[.072,-.018],[.080,.004],[.074,.014],[.0005,.016]],black).scale.set(1,1,1.1);            // the back, over his hand
  const spot=new THREE.Mesh(new THREE.CircleGeometry(.047,40),new THREE.MeshStandardMaterial({color:'#e9e2d2',roughness:.5,emissive:'#ffb52e',emissiveIntensity:0,polygonOffset:true,polygonOffsetFactor:-2}));spot.position.x=-.0575;spot.rotation.y=-Math.PI/2;g.add(spot);
  const halo=new THREE.Mesh(new THREE.TorusGeometry(.120,.0085,12,56),new THREE.MeshBasicMaterial({color:'#ffc24a',transparent:true,opacity:0,toneMapped:false,depthWrite:false}));halo.position.x=-.046;halo.rotation.y=-Math.PI/2;g.add(halo);
  g.children.forEach(o=>o.position.x-=.024);g.spot=spot;g.halo=halo;g.at=V();g.was=V();g.glow=0;g.visible=false;return g;}
export function makeTrain(X){
  const {G,T,foe,F,hands,head,crew,Snd,show,world}=X,pads=[pad(),pad()];pads.forEach(p=>world.add(p));       // 0: his left hand, on your right side. 1: his right hand, on your left
  const now=()=>X.now(),sp=()=>TS.speed,coach=()=>crew.me,say=(k,pri=5)=>Snd.say('c','c.'+k,{pri}),free=()=>!Snd.busy;
  const tr={list:[],n:0,kind:'',sub:'',t:0,c:null,r:null,log:[],
    begin(){this.list=TS.drill==='all'?Object.keys(DRILLS):[TS.drill];this.n=0;this.log=[];this.sub='calib';X.partner(false);X.standAt(0);coach().place(0,-1.25,0);coach().light(.55,.70);this.fresh();},
    fresh(){this.r={hit:0,clean:0,tries:0,best:0,dodged:0,caught:0,blocked:0};this.c=null;this.lit=null;this.moved=0;this.due=null;this.call='';Object.assign(G,{landed:0,thrown:0,best:0,combo:0,last:'',body:0,me:100,him:100,round:1});},
    start(){this.n=0;this.log=[];this.next();},
    next(){this.kind=this.list[this.n];this.fresh();this.sub='talk';this.t=0;this.step_=0;X.phase('train',0,DRILLS[this.kind]);G.last='';show.dark=1;},
    stop(){this.sub='';this.lit=null;pads.forEach(p=>p.visible=false);coach().light(null);Snd.hush();},
    // Enter, or both fists up
    enter(){if(this.sub==='end')this.start();else if(this.sub==='talk'&&this.step_>0||this.sub==='rest'){Snd.hush();if(this.sub==='rest'){this.n++;this.next();}else this.go();}},
    go(){this.sub='go';this.t=0;X.bell(1);this.fresh();const d=this.kind;
      if(d==='pads'){this.lvl=0;this.rep=0;this.state='gap';this.w=.7;X.phase('train',TS.len);}
      else{X.partner(true);show.quiet=d==='spar'?now()+4:1e9;X.phase('fight',TS.len);foe.next=1.6;}},
    done(){X.bell(2);this.lit=null;const r=this.r,k=this.kind,acc=(a,b)=>b?Math.round(100*a/b):0;
      const sc=k==='pads'?r.hit:k==='defence'?acc(r.dodged,r.dodged+r.caught+r.blocked):acc(G.landed,G.thrown),rec=sc>(TS.best[k]||0)&&(k==='pads'||(k==='defence'?r.dodged:G.landed)>=5);if(rec){TS.best[k]=sc;saveTraining();}
      const txt=k==='pads'?`${r.hit} clean hits, best row ${r.row||0}, fastest ${r.best.toFixed(1)} m/s`:k==='defence'?`${r.dodged} dodged, ${r.blocked} blocked, ${r.caught} caught you`:`${G.landed} of ${G.thrown} landed, fastest ${G.best.toFixed(1)} m/s`;
      this.log.push([DRILLS[k],txt,rec]);this.t=0;const last=this.n>=this.list.length-1;this.sub=last?'end':'rest';show.quiet=1e9;X.phase('train',last?0:TT.rest,last?'SESSION DONE':'REST');G.last=txt;X.heal();Snd.hush();say(last?'t_end':'t_rest');},
    // ---- told by the fight code
    tell(name){if(this.kind!=='defence'||this.sub!=='go')return;this.due=[now()+1/sp()-TT.lead,name];},        // called just before he lets it go: move earlier and the punch follows you
    saw(what){if(this.sub!=='go')return;const r=this.r;r[what]++;(r.by??={})[foe.move+' '+what]=(r.by[foe.move+' '+what]||0)+1;if(this.kind!=='defence')return;this.call='';if(what==='dodged'&&Math.random()<.4)say('t_dok',3);else if(what==='caught'&&r.caught%3===1)say('t_dno',3);},
    profile(b){if(this.kind==='defence'){const u=1-G.t/TS.len;let mix=TT.defence[0][1];for(const[a,m]of TT.defence)if(u>=a)mix=m;return{...b,pow:0,mix,gap:[1.15/sp(),.55/sp()],chain:0,feint:0,tell:1.0/sp(),hand:1.45/Math.sqrt(sp()),rest:.5,guard:[1,0,0,0],dodge:0,roam:.15,rage:false,counter:false,slip:.1};}
      return{...b,pow:0,gap:b.gap.map(x=>x*1.15/sp()),tell:b.tell*1.2/sp(),hand:b.hand*1.1/Math.sqrt(sp()),rage:false};},
    // ---- pads
    spotFor(p){const left=p==='J'||p==='H';return{k:left?1:0,side:left?'left':'right'};},
    hit(h,k,at){const sp_=h.peak,c=this.lit,p=pads[k];h.spent={t:now(),p:h.pos.clone()};if(sp_<TT.minSpeed)return;
      if(!h.fist){X.pop('MAKE A FIST',at,'#ffd27a');return;}
      const pow=clamp((sp_-1)/4.5,0,1),dir=h.vel.clone().normalize();X.slap(pow);X.squash(h,pow);coach().hnd[k].kick([dir.x*1.5*pow,dir.y*1.2*pow,dir.z*(1+2*pow)]);coach().nod.kick?.([0,10*pow,0]);
      if(!c)return;const r=this.r;
      if(k!==c.k||h.side!==c.side){X.pop(h.side!==c.side?'OTHER HAND':'OTHER PAD',at,'#ffb0a0');if(h.side!==c.side&&free())say('t_wrong',3);r.row_=0;return;}
      const want=NAME[c.p],got=X.punchType(h,head.x,p.at.x),right=G.mode!=='xr'||got===want;r.hit++;if(right)r.clean++;r.row_=(r.row_||0)+1;r.row=Math.max(r.row||0,r.row_);r.best=Math.max(r.best,sp_);p.glow=1.6;
      X.pop(`${want.toUpperCase()}  ${sp_.toFixed(1)}`,at,pow>.55?'#ffc65a':'#fff');G.last=right?`${want}, ${sp_.toFixed(1)} m/s`:`That looked like ${got==='Uppercut'?'an':'a'} ${got.toLowerCase()}. Try ${want==='Uppercut'?'an':'a'} ${want.toLowerCase()}`;
      this.i++;this.w=0;if(this.i>=this.c[1].length){this.lit=null;this.rep++;this.state='gap';this.w=.55/sp();if(this.rep>=TT.reps){this.rep=0;this.lvl++;say('t_up',4);}else if(Math.random()<.55)say('t_good',4);}else this.light();},
    light(){const p=this.c[1][this.i];this.lit={p,...this.spotFor(p)};this.r.tries++;},
    padStep(dt){this.w-=dt;
      if(this.state==='gap'){if(this.w<0&&(free()||this.w<-1.6)){if(this.rep||!this.c||this.lvl<COMBOS.length&&this.c!==COMBOS[this.lvl]||this.lvl>=COMBOS.length)this.c=this.lvl<COMBOS.length?COMBOS[this.lvl]:COMBOS[2+Math.random()*(COMBOS.length-2)|0];say(this.c[0]);this.state='call';this.w=Math.min(.75,Snd.length('c.'+this.c[0])*.7)/sp();}}
      else if(this.state==='call'){if(this.w<0){this.state='go';this.i=0;this.w=0;this.light();}}
      else if(this.w<-TT.wait/sp()){this.lit=null;this.r.row_=0;this.state='gap';this.w=.5;G.last='Too late. Same again';this.slow=(this.slow||0)+1;if(this.slow%2===1)say('t_slow',4);}
      for(const h of Object.values(hands)){if(!h.pos||!h.prev||h.spent)continue;let b=null;pads.forEach((p,k)=>{const c=X.sweep(h.prev.clone().sub(p.was),h.pos.clone().sub(p.at),TT.padR);if(c&&(!b||c.t<b.t))b={k,...c};});if(b)this.hit(h,b.k,h.prev.clone().lerp(h.pos,b.t));}},
    step(dt){this.t+=dt;const s=this.sub;if(!s||s==='calib')return;G.me=G.him=100;
      const up=G.mode==='xr'&&['left','right'].every(k=>{const h=hands[k];return h.pos&&now()-h.seen<.3&&h.pos.y>head.y+.05;});if(!up)this.down=true;if(up&&this.down&&s!=='go'){if((this.hold=(this.hold||0)+dt)>.7){this.hold=0;this.down=false;this.enter();return;}}else this.hold=0;
      if(s==='talk'){
        if(this.step_===0&&this.t>.45){this.step_=1;X.standAt(0);if(G.mode==='xr')G.needCentre='here';const p=this.kind==='pads';X.partner(!p);if(p)coach().place(head.x,-1.25,0);else coach().place(1.15,-.55,-1.1);show.dark=0;this.w=.9;}
        else if(this.step_===1&&(this.w-=dt)<0){this.step_=2;if(!this.n&&!this.met){this.met=true;say('t_hi');}}
        else if(this.step_===2&&free()){this.step_=3;say({pads:'t_pads',defence:'t_def',spar:'t_spar'}[this.kind]);}
        else if(this.step_===3&&free()){this.step_=4;this.w=1.1;}
        else if(this.step_===4&&(this.w-=dt)<0)this.go();}
      else if(s==='go'){G.t-=dt;if(this.due&&now()>=this.due[0]){const n=this.due[1];this.due=null;this.call=SAY[n];this.callAt=now();say(DO[n],6);X.pop(this.call,foe.headPos,'#ffe08a');}if(this.kind==='pads')this.padStep(dt);if(G.t<=0&&!(this.kind==='pads'&&this.lit&&G.t>-2))this.done();}
      else if(s==='rest'){G.t=Math.max(0,G.t-dt);if(!G.t){this.n++;this.next();}}},
    // ---- where your coach stands and what his hands do
    people(dt){const c=coach(),w=c.walk,pd=this.kind==='pads'||this.sub==='calib',E=G.eye,go=this.sub==='go',who=Snd.line?.who==='c'&&Snd.busy,hx=clamp(head.x,-.6,.6),hz=clamp(head.z,-.6,.6),zf=hz-(G.dist-.10),fh=F.out?.head||V(0,1.6,-1);let rope=null,pose='rest',lean=0,bend=0,look=head,body=head;
      c.s=clamp(E/1.60,.82,1.14);
      if(pd&&go){const to=V(hx,0,zf-.47);if(Math.hypot(to.x-w.pos.x,to.z-w.pos.z)>.16&&!w.path.length)w.go([[to.x,to.z]],.8);lean=5;bend=.45;
        const L=this.lit,at=(k,p)=>{const s=k?-1:1,b=.012*Math.sin(now()*2.1+k*2);if(p==='H')return{p:V(hx-.02,E-.11+b,zf+.05),f:V(.15,.95,.25),n:V(.88,0,-.48)};if(p==='U')return{p:V(hx+.05,E-.33+b,zf+.05),f:V(-.86,.30,.38),n:V(.05,.74,-.67)};return{p:V(hx+s*(.175+(L&&L.k!==k?.05:0)),E-.15+b-(L&&L.k!==k?.05:0),zf-(L&&L.k!==k?.09:0)),f:V(s*.12,1,-.05),n:V(s*-.10,.06,-1)};};
        rope=[0,1].map(k=>at(k,L&&L.k===k?L.p:''));}
      else if(go){pose=who?'rest':'watch';look=(now()*.35|0)%3?fh:head;body=V((head.x+fh.x)/2,1.4,(head.z+fh.z)/2);lean=6;bend=.3;const a=1.0-foe.ang,x=clamp(body.x+Math.sin(a)*1.75,-2.3,2.3),z=body.z-Math.cos(a)*1.75;if(Math.hypot(x-w.pos.x,z-w.pos.z)>.5&&!w.path.length)w.go([[x,z]],.8);}
      else{pose=who?'talk':'rest';}
      c.update(dt,{look,body,pose,lean,bend,rope,side:true,small:.45,quick:1.5,talk:Snd.mouth('c'),shape:Snd.form('c'),mood:{up:.25}});
      pads.forEach((p,k)=>{p.visible=true;p.scale.setScalar(c.s);p.was.copy(p.at);p.position.copy(c.palm[k]);p.quaternion.copy(c.palmQ[k]);p.at.copy(V(-.07,0,0).applyQuaternion(p.quaternion).add(p.position));if(!this.moved)p.was.copy(p.at);
        const on=this.lit?.k===k;p.glow+=((on?.75+.25*Math.sin(now()*11):0)-p.glow)*(1-Math.exp(-dt*14));p.spot.material.emissiveIntensity=p.glow*1.5;p.halo.material.opacity=clamp(p.glow,0,1);});this.moved=1;
      show.turn=1;show.gaze=go||this.sub==='rest'||this.sub==='end'?null:c.eyeW;},
    // ---- what the big screen says
    board(){const go=this.sub==='go',k=this.kind,r=this.r;
      if(this.sub==='end')return{title:'SESSION DONE',lines:this.log,foot:G.mode==='xr'?'Raise both fists to go again':'Press Enter to go again, Esc for the menu'};
      if(this.sub==='calib'||!r)return{title:G.msg,big:'',foot:G.last};
      const big=!go?(this.sub==='rest'?'REST':DRILLS[k]):k==='pads'?(this.c?[...this.c[1]].map((p,i)=>(this.lit&&i===this.i?'>':'')+NAME[p].toUpperCase()).join('  '):'GET READY'):k==='defence'?(this.call&&now()-this.callAt<1.6?this.call:'WATCH HIS HANDS'):'JUST WORK';
      const note=!go?'':k==='pads'?`${r.hit} hits   ${r.row_||0} in a row`:k==='defence'?`${r.dodged} dodged   ${r.caught} caught you`:`${G.landed} landed   ${r.dodged} dodged`;
      return{title:DRILLS[k],big,note,time:go||this.sub==='rest'?Math.max(0,Math.ceil(G.t)):'',foot:this.sub==='talk'?(G.mode==='xr'?'Raise both fists to start now':'Press Enter to start now'):G.last};}};
  tr.pads=pads;return tr;}
