import {build} from 'esbuild';
import {cp,mkdir,readFile} from 'node:fs/promises';
import {gzipSync} from 'node:zlib';
await mkdir('dist',{recursive:true});
await build({entryPoints:{app:'src/app.ts',worker:'src/worker.ts'},bundle:true,format:'esm',target:'es2022',minify:true,outdir:'dist',legalComments:'eof',banner:{js:'/*! Vido Studio editor; includes unmodified Mediabunny 1.66.8 (MPL-2.0). License: ./licenses/mediabunny-MPL-2.0.txt. Corresponding source: https://registry.npmjs.org/mediabunny/-/mediabunny-1.66.8.tgz */'}});
for(const f of ['index.html','style.css','THIRD_PARTY_NOTICES.md'])await cp(f,'dist/'+f);
await mkdir('dist/licenses',{recursive:true});
await cp('node_modules/mediabunny/LICENSE','dist/licenses/mediabunny-MPL-2.0.txt');
for(const f of ['app.js','worker.js']) console.log(f, (gzipSync(await readFile('dist/'+f)).length/1024).toFixed(1)+' KiB gzip');
