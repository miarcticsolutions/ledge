import {chromium} from 'playwright'; import fs from 'fs';
export const b=await chromium.launch({channel:'chrome',args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
export async function pg({xr=false,vp={width:1000,height:640}}={}){const p=await b.newPage({viewport:vp});p.on('pageerror',e=>console.log('ERR',e.message,(e.stack||'').slice(0,300)));p.on('console',m=>['error','warning'].includes(m.type())&&!/GPU stall|swiftshader|GL Driver/i.test(m.text())&&console.log('C',m.text().slice(0,900)));
 await p.route('**/*',r=>r.request().url().startsWith('data:')||r.request().url().startsWith('blob:')?r.continue():r.request().url()=='https://game.example/'?r.fulfill({contentType:'text/html',body:fs.readFileSync(new URL('../../index.html',import.meta.url))}):r.fulfill({status:204}));
 if(xr){await p.addInitScript(fs.readFileSync(new URL('../node_modules/iwer/build/iwer.js',import.meta.url),'utf8'));await p.addInitScript(()=>{const d=window.dev=new IWER.XRDevice(IWER.metaQuest3,{});d.installRuntime({forceInstall:true});d.primaryInputMode='hand';d.position.set(.4,1.7,.3);});}
 await p.goto('https://game.example/');await p.waitForSelector('.ready',{timeout:120000});return p;}
// deterministic pose sheets: freeze the loop and step by hand
export async function freeze(p){await p.evaluate(()=>{game.renderer.setAnimationLoop(null);document.getElementById('menu').hidden=true;document.getElementById('hint').hidden=true;document.querySelector('canvas').style.transition='none';});}
