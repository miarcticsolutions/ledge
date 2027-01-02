// Voices, crowd and hall. Every sound has a place: it is moved into the player's own space each frame, so turning your head works.
import clipsB from './voices.bin';import clips from './voices.json';
export const Snd={ac:null,now:0,vol:{voice:1,crowd:1},cache:{},last:{},line:null,mood:.35,at:{},
  start(ac){if(this.ac)return;this.ac=ac;const g=v=>{const n=ac.createGain();n.gain.value=v;return n;};
    this.out=g(1);const lim=ac.createDynamicsCompressor();lim.threshold.value=-9;lim.ratio.value=8;lim.attack.value=.003;lim.release.value=.16;this.out.connect(lim).connect(ac.destination);
    // the hall: an echo made from noise that dies away in a second and a half
    const n=ac.sampleRate*1.5|0,ir=ac.createBuffer(2,n,ac.sampleRate);for(let c=0;c<2;c++){const d=ir.getChannelData(c);let lp=0;for(let i=0;i<n;i++){const t=i/ac.sampleRate,k=.5+.45*Math.exp(-t*3);lp+=(Math.random()*2-1-lp)*k*.6;d[i]=t<.012?0:lp*Math.exp(-t/.30);}}
    const cv=ac.createConvolver();cv.buffer=ir;this.hall=g(.30);this.hall.connect(cv).connect(this.out);
    this.voice=g(this.vol.voice);this.voice.connect(this.out);this.voice.connect(this.hall);this.crowd=g(0);this.crowd.connect(this.out);
    this.pan={};for(const k of['c','h','f','r']){const p=ac.createPanner();p.panningModel='HRTF';p.distanceModel='inverse';p.refDistance=1;p.rolloffFactor=.55;p.connect(this.voice);this.pan[k]=p;}
    this.load('crowd',0).then(b=>{if(!b)return;const s=ac.createBufferSource();s.buffer=b;s.loop=true;s.loopStart=.3;s.loopEnd=.3+11;s.connect(this.crowd);s.start(0,.3);});
    for(const k of['roar','ooh'])this.load(k,0);},
  load(key,i){const id=key+i;return this.cache[id]??=(()=>{const[o,n]=clips[key][i],b=clipsB.slice(o,o+n).buffer;return new Promise(ok=>{const p=this.ac.decodeAudioData(b,ok,()=>ok(null));p?.catch?.(()=>ok(null));});})();},
  ready(ids){if(!this.ac)return;const keep=k=>/^(crowd|roar|ooh)/.test(k)||ids.some(i=>k.startsWith(i+'.'));for(const k in this.cache)if(!keep(k))delete this.cache[k];for(const k in clips)if(ids.some(i=>k.startsWith(i+'.')))clips[k].forEach((_,i)=>this.load(k,i));},   // only the people in this fight stay in memory
  length(key,i=0){return clips[key]?.[i]?.[2]||0;},
  pick(key){const n=clips[key].length;let i=Math.random()*n|0;if(n>1&&i===this.last[key])i=(i+1)%n;return this.last[key]=i;},
  get busy(){return!!this.line&&this.now<this.line.end;},
  // who: c your coach, h his coach, f the man in front of you, r the referee. One voice at a time; a more important line cuts in.
  say(who,key,{i,pri=1}={}){if(!clips[key])return 0;if(this.busy&&this.line.pri>=pri)return 0;this.hush();i??=this.pick(key);const[,,len,mouth,text,form]=clips[key][i];const line=this.line={who,text,mouth,form:form||'',pri,t0:this.now,end:this.now+len,len};
    if(this.ac&&this.vol.voice>0)this.load(key,i).then(b=>{if(!b||this.line!==line)return;const s=this.ac.createBufferSource(),late=Math.max(0,this.now-line.t0);if(late>.5)return;s.buffer=b;s.connect(this.pan[who]);s.start(0,late);line.src=s;});return len;},
  hush(){const l=this.line;if(l?.src)try{l.src.stop();}catch{}this.line=null;},
  mouth(who){const l=this.line;if(!l||l.who!==who||this.now>=l.end)return 0;const x=(this.now-l.t0)*20,a=+l.mouth[x|0]||0,b=+l.mouth[(x|0)+1]||0;return(a+(b-a)*(x%1))/9;},
  form(who){const l=this.line;if(!l||l.who!==who||this.now>=l.end)return .5;const c=l.form[((this.now-l.t0)*20)|0];return c===undefined?.5:+c/9;},      // 0 lips round, 1 lips wide
  foot(v=1){const ac=this.ac;if(!ac)return;const t=ac.currentTime,o=ac.createOscillator(),g=ac.createGain();o.frequency.setValueAtTime(88,t);o.frequency.exponentialRampToValueAtTime(38,t+.09);g.gain.setValueAtTime(.16*v,t);g.gain.exponentialRampToValueAtTime(.001,t+.14);o.connect(g).connect(this.out);o.start(t);o.stop(t+.15);},
  shout(key,v=1){const ac=this.ac;if(!ac||this.vol.crowd<=0)return;this.load(key,0).then(b=>{if(!b)return;const s=ac.createBufferSource(),g=ac.createGain();g.gain.value=v*.55*this.vol.crowd;s.buffer=b;s.connect(g).connect(this.out);s.start();});},
  whoosh(v=1){const ac=this.ac;if(!ac)return;const t=ac.currentTime,n=ac.sampleRate*.16|0,b=ac.createBuffer(1,n,ac.sampleRate),d=b.getChannelData(0);for(let i=0;i<n;i++)d[i]=(Math.random()*2-1)*Math.sin(i/n*Math.PI)**2;const s=ac.createBufferSource(),f=ac.createBiquadFilter(),g=ac.createGain();s.buffer=b;f.type='bandpass';f.Q.value=1.1;f.frequency.setValueAtTime(700,t);f.frequency.exponentialRampToValueAtTime(1900,t+.07);f.frequency.exponentialRampToValueAtTime(500,t+.16);g.gain.value=.5*v;s.connect(f).connect(g).connect(this.out);s.start();},
  // at: {c,h,f} points already in the camera's space; level: how loud the room should be, 0-1
  step(now,at,level){this.now=now;if(this.line&&now>=this.line.end&&!this.line.src?.loop)this.line=null;const ac=this.ac;if(!ac)return;this.mood+=(level-this.mood)*.02;
    for(const k in at){const p=this.pan[k],v=at[k];if(!v)continue;if(p.positionX){const t=ac.currentTime;p.positionX.setTargetAtTime(v.x,t,.03);p.positionY.setTargetAtTime(v.y,t,.03);p.positionZ.setTargetAtTime(v.z,t,.03);}else p.setPosition(v.x,v.y,v.z);}
    this.voice.gain.value=1.15*this.vol.voice;this.crowd.gain.value=(this.line&&this.busy?.62:1)*this.mood*.42*this.vol.crowd;},
};
