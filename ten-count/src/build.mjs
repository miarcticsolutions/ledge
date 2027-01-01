// Bundles the game and every asset into one file: ../index.html
import {build} from 'esbuild';import fs from 'fs';import {dirname,resolve} from 'path';import {fileURLToPath} from 'url';
process.chdir(dirname(fileURLToPath(import.meta.url)));
const r=await build({entryPoints:['main.js'],bundle:true,write:false,format:'esm',minifyWhitespace:true,minifySyntax:true,loader:{'.jpg':'dataurl','.webp':'dataurl','.bin':'binary'},alias:{three:resolve('node_modules/three/build/three.module.min.js')}});
const js=r.outputFiles[0].text.replaceAll('</script','<\\/script'),page=fs.readFileSync('page.html','utf8');
fs.writeFileSync('../index.html',page.replace('/*GAME*/',()=>js));console.log('ten-count/index.html',(fs.statSync('../index.html').size/1e6).toFixed(2),'MB');
