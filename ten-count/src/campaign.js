// The ladder. hp: health, pow: how hard he hits, tell: seconds of warning before a punch, gap: [least, extra] seconds between attacks,
// chain: chance of a combination, mix: jab/cross/hook/uppercut, guard: how often high/low/left open/right open, slip: head movement 0-1,
// pace: footwork speed, hand: punch speed (lower is faster), rest: how long he is open after missing, feint: chance a wind-up is a fake
export const LADDER=[
 {id:'pell',  first:'Danny', last:'Pell',  nick:'Doorstep',  title:'Newcomer',        hp:.70,pow:.55,tell:.90,gap:[1.7,1.5],chain:.05,mix:[7,3,0,0],guard:[2,4,2,2],slip:.15,pace:.80,hand:1.25,rest:1.05,feint:0,style:'Eager and easy to read',tip:'His hands drop. Go straight down the middle.'},
 {id:'vance', first:'Andre', last:'Vance', nick:'Metronome', title:'Prospect',        hp:.80,pow:.60,tell:.66,gap:[1.25,.05],chain:.15,mix:[10,2,0,0],guard:[4,2,2,2],slip:.25,pace:1.0,hand:.95,rest:.80,feint:0,style:'Jabs on a perfect beat',tip:'Count his rhythm, slip on the beat, then hit back.'},
 {id:'tarr',  first:'Bruno', last:'Tarr',  nick:'The Anvil', title:'Heavy hitter',     hp:1.45,pow:1.75,tell:1.0,gap:[2.0,1.4],chain:.05,mix:[1,5,4,2],guard:[3,3,2,2],slip:.05,pace:.62,hand:1.15,rest:1.15,feint:0,style:'Slow, with huge power',tip:'Never trade with him. Slip first, then unload.'},
 {id:'okada',big:1.06, first:'Ren',   last:'Okada', nick:'Switchback',title:'Contender',       hp:.85,pow:.75,tell:.62,gap:[1.3,1.2],chain:.25,mix:[5,4,2,0],guard:[2,3,3,3],slip:.95,pace:1.35,hand:.92,rest:.75,feint:.05,style:'His head never stays still',tip:'Work the body, or wait until he punches.'},
 {id:'moreau',first:'Silas', last:'Moreau',nick:'The Fence', title:'Gatekeeper',      hp:1.05,pow:1.0,tell:.62,gap:[1.9,1.0],chain:.20,mix:[3,5,2,2],guard:[9,0,1,1],slip:.15,pace:.80,hand:.95,rest:.85,feint:0,counter:true,style:'High guard, sharp counters',tip:'Hooks go around his gloves, uppercuts between them.'},
 {id:'cruz',  first:'Mateo', last:'Cruz',  nick:'Left Turn', title:'Regional champion',hp:1.05,pow:1.15,tell:.58,gap:[1.3,1.1],chain:.30,mix:[3,1,9,0],guard:[3,2,2,4],slip:.45,pace:1.05,hand:.92,rest:.78,feint:.05,style:'Left hooks from everywhere',tip:'Keep your right glove up, and duck or sway to your left.'},
 {id:'hale',  first:'Viktor',last:'Hale',  nick:'Avalanche', title:'Top five',         hp:1.10,pow:.85,tell:.56,gap:[1.5,1.0],chain:.85,mix:[5,4,3,2],guard:[3,3,2,2],slip:.30,pace:1.20,hand:.90,rest:1.0,feint:0,long:3,rage:true,style:'Long combinations',tip:'Cover up, let the storm pass, then answer.'},
 {id:'cole',  first:'Idris', last:'Cole',  nick:'Elevator',  title:'Number two',       hp:1.20,pow:1.35,tell:.54,gap:[1.3,1.0],chain:.40,mix:[3,2,2,8],guard:[4,2,2,2],slip:.50,pace:1.0,hand:.88,rest:.72,feint:.10,style:'Tall, with a rising uppercut',tip:'Never duck him. Sway to your right when his right hand drops.'},
 {id:'amari',big:1.06, first:'Kaz',   last:'Amari', nick:'Mirage',    title:'Number one',       hp:1.20,pow:1.15,tell:.52,gap:[1.0,1.0],chain:.45,mix:[4,4,3,3],guard:[4,2,3,3],slip:.80,pace:1.25,hand:.85,rest:.66,feint:.42,style:'Fakes half his punches',tip:'Do not flinch at the first move. Wait for the real one.'},
 {id:'steele',big:1.04,first:'Roman', last:'Steele',nick:'The Count', title:'World champion',   hp:1.55,pow:1.20,tell:.48,gap:[.9,.9],chain:.55,mix:[4,5,4,4],guard:[6,1,2,2],slip:.65,pace:1.15,hand:.82,rest:.62,feint:.20,long:2,counter:true,rage:true,style:'No weaknesses',tip:'Use everything. He gets faster when he is hurt.'}
];
const KEY='tencount-campaign';
export const C={done:0,log:LADDER.map(()=>({w:0,l:0,best:''})),sel:0};
try{const q=JSON.parse(localStorage.getItem(KEY)||'null');if(q&&q.done>=0&&q.done<=LADDER.length&&Array.isArray(q.log)){C.done=q.done|0;q.log.slice(0,LADDER.length).forEach((r,i)=>{if(r)C.log[i]={w:r.w|0,l:r.l|0,best:String(r.best||'').slice(0,40)};});}}catch{}
C.sel=Math.min(C.done,LADDER.length-1);
export const save=()=>{try{localStorage.setItem(KEY,JSON.stringify({done:C.done,log:C.log}));}catch{}};
export const champion=()=>C.done>=LADDER.length;
export function record(i,won,how){const r=C.log[i],first=won&&C.done===i;if(won){r.w++;if(!r.best||/^KO/.test(how)&&(!/^KO/.test(r.best)||how<r.best))r.best=how;if(first)C.done=i+1;}else r.l++;save();return first;}
export function restart(){C.done=0;C.sel=0;C.log.forEach(r=>{r.w=r.l=0;r.best='';});save();}
export const pick=(w,r=Math.random())=>{const s=w.reduce((a,b)=>a+b,0);r*=s;for(let i=0;i<w.length;i++)if((r-=w[i])<0)return i;return 0;};
