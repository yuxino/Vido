const {chromium,webkit}=require(process.env.VIDO_PLAYWRIGHT_CORE_PATH||'playwright-core');
const fs=require('node:fs/promises');const {createReadStream}=require('node:fs');const path=require('node:path');const assert=require('node:assert/strict');const os=require('node:os');const http=require('node:http');
const project=path.resolve(__dirname,'../..');
const root=path.resolve(process.env.VIDO_TEST_ARTIFACTS||path.join(os.tmpdir(),'vido-editor-browser-'+process.pid));
let base='',editor='',fixture='';
const chromePath=process.env.VIDO_CHROME_EXECUTABLE;
const webkitPath=process.env.VIDO_WEBKIT_EXECUTABLE;
const allowed=u=>new URL(u).origin===base||u.startsWith('blob:'+base+'/');
const types={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.png':'image/png','.svg':'image/svg+xml','.vtt':'text/vtt','.mp4':'video/mp4','.md':'text/plain; charset=utf-8'};
const server=http.createServer(async(req,res)=>{
 try{
  const u=new URL(req.url,'http://localhost'),name=decodeURIComponent(u.pathname);
  let file=name==='/editor/tests/player-test.mp4'?path.join(root,'synthetic-mp4.mp4'):path.resolve(project,'.'+name);
  if(file!==path.join(root,'synthetic-mp4.mp4')&&file!==project&&!file.startsWith(project+path.sep)){res.writeHead(404).end();return;}
  let stat=await fs.stat(file);if(stat.isDirectory()){file=path.join(file,'index.html');stat=await fs.stat(file);}
  const size=stat.size;let start=0,end=size-1,code=200;
  const h=req.headers.range;
  if(h){
   const m=/^bytes=(\d*)-(\d*)$/.exec(h);
   if(!m||(!m[1]&&!m[2])){res.writeHead(416,{'Content-Range':'bytes */'+size}).end();return;}
   if(!m[1])start=Math.max(0,size-Number(m[2]));else{start=Number(m[1]);if(m[2])end=Math.min(end,Number(m[2]));}
   if(start<0||start>=size||end<start){res.writeHead(416,{'Content-Range':'bytes */'+size}).end();return;}
   code=206;res.setHeader('Content-Range',`bytes ${start}-${end}/${size}`);
  }
  res.writeHead(code,{'Content-Type':types[path.extname(file)]||'application/octet-stream','Content-Length':end-start+1,'Accept-Ranges':'bytes','Cache-Control':'no-store'});
  if(req.method==='HEAD')res.end();else createReadStream(file,{start,end}).pipe(res);
 }catch{if(!res.headersSent)res.writeHead(404);res.end();}
});
async function contextFor(browser,viewport,touch=false){
 const c=await browser.newContext({viewport,acceptDownloads:true,...(touch?{isMobile:true,hasTouch:true}:{})});
 let denied=0;c.on('request',r=>{if(!allowed(r.url())) console.log('UNEXPECTED NETWORK',r.url())});
 await c.route('**/*',r=>{if(allowed(r.request().url()))return r.continue();denied++;return r.abort()});
 return{c,denied:()=>denied};
}
async function inspect(p,filename){const b=await fs.readFile(filename);return p.evaluate(async data=>window.inspectFixture(new Blob([new Uint8Array(data)])),Array.from(b))}
async function generate(p,kind,long=false){
 const t=Date.now();const data=await p.evaluate(async args=>args.kind==='mov'||args.kind==='mkv'?window.makeSpecial(args.kind):window.makeFixture(args.kind,args.long?180:6,args.long),{kind,long});
 const file=path.join(root,'synthetic-'+(long?'long':kind)+'.'+kind);await fs.writeFile(file,Buffer.from(data));console.log('generated',kind,long,data.length,Date.now()-t+'ms');
 if(long){const handle=await fs.open(file,'r+');const info=await handle.stat();const pad=96*1024*1024;const box=Buffer.alloc(8);box.writeUInt32BE(pad,0);box.write('free',4);await handle.write(box,0,8,info.size);await handle.truncate(info.size+pad);await handle.close();console.log('padded valid MP4 free box bytes',(await fs.stat(file)).size);}
 return file;
}
async function load(p,file){const t=Date.now();await p.locator('#file').setInputFiles(file);
 await p.waitForFunction(()=>!document.querySelector('#export').disabled||document.querySelector('#status').dataset.error==='true',null,{timeout:30000});
 if(await p.locator('#export').isDisabled()){console.log('import rejected',path.basename(file),await p.locator('#status').textContent());return false;}
 console.log('import',path.basename(file),Date.now()-t+'ms',await p.locator('#fileinfo').textContent());return true;}
async function setRange(p,start,end){for(const [id,v] of [['start',start],['end',end]]){const e=p.locator('#'+id);await e.fill(String(v));await e.press('Enter');}}
async function checkShortSelection(p){
 await setRange(p,2,2.2);
 await p.locator('#strip').scrollIntoViewIfNeeded();
 for(const [id,dx,other] of [['leftHandle',-40,'end'],['rightHandle',40,'start']]){
  const box=await p.locator('#'+id).boundingBox();
  const x=box.x+box.width/2,y=box.y+box.height/2;
  const fixed=await p.locator('#'+other).inputValue();
  const before=Number(await p.locator('#'+id).getAttribute('aria-valuenow'));
  await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(x+dx,y,{steps:6});await p.mouse.up();
  assert.equal(await p.locator('#'+other).inputValue(),fixed,'dragging '+id+' moved the opposite edge');
  const after=Number(await p.locator('#'+id).getAttribute('aria-valuenow'));
  assert((after-before)*dx>0,'dragging '+id+' should extend the selection');
  await setRange(p,2,2.2);
 }
 await p.locator('#reset').click();
}
async function checkScrubBurst(p){
 await p.locator('#strip').scrollIntoViewIfNeeded();
 const box=await p.locator('#strip').boundingBox();
 // Real mouse moves can start a native image drag and cancel scrubbing.
 // Synthetic pointer events below cannot trigger this browser behavior.
 const y=box.y+box.height/2;
 await p.mouse.move(box.x+box.width*.21,y);await p.mouse.down();
 try{await p.mouse.move(box.x+box.width*.63,y,{steps:8});}finally{await p.mouse.up();}
 const dragged=await p.evaluate(()=>({time:document.querySelector('#video').currentTime,max:Number(document.querySelector('#seek').max)}));
 assert(Math.abs(dragged.time-dragged.max*.63)<.02,'dragging across loaded thumbnails must seek to release');
 await p.evaluate(()=>{
  const video=document.querySelector('#video'),strip=document.querySelector('#strip');
  const descriptor=Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype,'currentTime');
  const probe={writes:0,id:0};
  Object.defineProperty(video,'currentTime',{configurable:true,get(){return descriptor.get.call(this);},set(value){probe.writes++;descriptor.set.call(this,value);}});
  strip.addEventListener('pointerdown',event=>{probe.id=event.pointerId;},{once:true});
  window.vidoScrubProbe=probe;
 });
 await p.mouse.move(box.x+box.width*.25,box.y+box.height/2);await p.mouse.down();
 const result=await p.evaluate(async()=>{
  const strip=document.querySelector('#strip'),video=document.querySelector('#video'),probe=window.vidoScrubProbe;
  if(!strip.hasPointerCapture(probe.id))throw Error('timeline did not capture the real pointer');
  const rect=strip.getBoundingClientRect(),y=rect.top+rect.height/2;
  const emit=(type,fraction)=>strip.dispatchEvent(new PointerEvent(type,{pointerId:probe.id,pointerType:'mouse',isPrimary:true,bubbles:true,clientX:rect.left+rect.width*fraction,clientY:y,button:type==='pointerup'?0:-1,buttons:type==='pointerup'?0:1}));
  probe.writes=0;
  for(let i=0;i<40;i++)emit('pointermove',.25+.45*i/39);
  const beforeFrame=probe.writes;
  await new Promise(requestAnimationFrame);
  const afterFrame=probe.writes,frameTime=video.currentTime;
  // Movement and release before another frame must commit the exact release coordinate.
  probe.writes=0;emit('pointermove',.74);emit('pointerup',.78);
  const releaseWrites=probe.writes;
  await new Promise(requestAnimationFrame);
  return {beforeFrame,afterFrame,frameTime,releaseWrites,afterRelease:probe.writes,time:video.currentTime,duration:video.duration};
 });
 await p.mouse.up();
 await p.evaluate(()=>document.querySelector('#strip').addEventListener('pointerdown',event=>{window.vidoScrubProbe.id=event.pointerId;},{once:true}));
 await p.mouse.move(box.x+box.width*.35,box.y+box.height/2);await p.mouse.down();
 const canceled=await p.evaluate(async()=>{
  const strip=document.querySelector('#strip'),video=document.querySelector('#video'),probe=window.vidoScrubProbe;
  const rect=strip.getBoundingClientRect(),init={pointerId:probe.id,pointerType:'mouse',isPrimary:true,bubbles:true,clientX:rect.left+rect.width*.9,clientY:rect.top+rect.height/2};
  const before=video.currentTime;probe.writes=0;
  strip.dispatchEvent(new PointerEvent('pointermove',{...init,buttons:1,button:-1}));
  strip.dispatchEvent(new PointerEvent('pointercancel',{...init,buttons:0,button:-1}));
  await new Promise(requestAnimationFrame);
  return {writes:probe.writes,before,time:video.currentTime};
 });
 await p.mouse.up();
 await p.evaluate(()=>{delete document.querySelector('#video').currentTime;delete window.vidoScrubProbe;});
 console.log('timeline scrub burst (native seek assignments)',JSON.stringify(result),'cancel',JSON.stringify(canceled));
 assert.equal(result.beforeFrame,0,'pointer moves must not seek synchronously');
 assert.equal(result.afterFrame,1,'40 pointer moves in one frame should coalesce to one native seek');
 assert(Math.abs(result.frameTime-result.duration*.70)<.04,'frame should preview the latest position');
 assert.equal(result.releaseWrites,1,'quick release commits one final native seek');
 assert.equal(result.afterRelease,1,'no stale queued seek after release');
 assert(Math.abs(result.time-result.duration*.78)<.04,'release must commit the exact final position');
 assert.equal(canceled.writes,0,'pointer cancellation must discard queued seeks');
 assert(Math.abs(canceled.time-canceled.before)<.001,'canceled scrub must retain the last committed preview');
 await p.locator('#reset').click();
}
async function exportClip(p,kind,name){await p.locator('#format').selectOption(kind);const t=Date.now();await p.locator('#export').click();
 await p.waitForFunction(()=>!document.querySelector('#download').hidden||document.querySelector('#status').dataset.error==='true',null,{timeout:60000});
 if(await p.locator('#download').isHidden()){console.log('export rejected',name,await p.locator('#status').textContent());return null;}
 const d=p.waitForEvent('download');await p.locator('#download').click();const dl=await d;const dest=path.join(root,'result-'+name+'.'+kind);await dl.saveAs(dest);console.log('exported',name,Date.now()-t+'ms',(await fs.stat(dest)).size);return dest;}

async function extraFixture(gen,source,kind,name){
 const data=await fs.readFile(source);
 const b=Buffer.from(await gen.evaluate(async args=>window.makeExtra(new Blob([new Uint8Array(args.bytes)]),args.kind),{bytes:Array.from(data),kind}));
 const dest=path.join(root,name);await fs.writeFile(dest,b);return dest;
}
function ebmlId(n){let hex=n.toString(16);if(hex.length%2)hex='0'+hex;return Buffer.from(hex,'hex')}
function ebmlSize(value,width){let n=width||1;while(!width&&value>=Math.pow(2,7*n)-1)n++;if(value>=Math.pow(2,7*n)-1)throw Error('size overflow');const b=Buffer.alloc(n);let v=BigInt(value)|(1n<<BigInt(7*n));for(let i=n-1;i>=0;i--){b[i]=Number(v&255n);v>>=8n}return b}
function elem(id,...parts){const data=Buffer.concat(parts);return Buffer.concat([ebmlId(id),ebmlSize(data.length),data])}
function ebmlHeader(b,offset,id){let n=1,mask=128;while(!(b[offset]&mask)){n++;mask>>=1;if(n>8)throw Error('bad header')}let value=BigInt(id?b[offset]:b[offset]&~mask);for(let i=1;i<n;i++)value=value*256n+BigInt(b[offset+i]);return{n,value:Number(value),unknown:!id&&value===(1n<<BigInt(7*n))-1n}}
async function addAttachment(source){
 const bytes=await fs.readFile(source),id=ebmlHeader(bytes,0,true),header=ebmlHeader(bytes,id.n,false);
 const seg=id.n+header.n+header.value,sid=ebmlHeader(bytes,seg,true),sizePos=seg+sid.n,ss=ebmlHeader(bytes,sizePos,false);
 assert.equal(sid.value,0x18538067);
 const attached=elem(0x1941a469,elem(0x61a7,elem(0x466e,Buffer.from('original-test.txt')),elem(0x4660,Buffer.from('text/plain')),elem(0x465c,Buffer.from('Original attachment fixture')),elem(0x46ae,Buffer.from([1]))));
 if(!ss.unknown){assert.equal(sizePos+ss.n+ss.value,bytes.length);ebmlSize(ss.value+attached.length,ss.n).copy(bytes,sizePos);}
 const dest=path.join(root,'actual-attachment.mkv');await fs.writeFile(dest,Buffer.concat([bytes,attached]));return dest;
}
async function rejectFile(p,file,pattern){
 assert.equal(await load(p,file),false);
 assert(await p.locator('#drop').isVisible());assert(await p.locator('#export').isDisabled());assert(await p.locator('#download').isHidden());
 const message=await p.locator('#status').textContent();assert.match(message,pattern);console.log('guard rejected',path.basename(file),message);
}
async function assertInvalidDraft(p){
 assert(await p.locator('#export').isDisabled());assert(await p.locator('#play').isDisabled());assert(await p.locator('#download').isHidden());assert.equal(await p.locator('#status').getAttribute('data-error'),'true');
}
function validate(result,expectAudio=true,expectedColor=2){console.log('output',JSON.stringify(result));assert(Math.abs(result.duration-1.6)<.16);assert(result.video);assert.equal(!!result.audio,expectAudio);if(expectAudio)assert(result.audioFrames>0);assert(result.pixels.length===2);for(const rgb of result.pixels){assert(rgb[expectedColor]>rgb[(expectedColor+1)%3]+35&&rgb[expectedColor]>rgb[(expectedColor+2)%3]+35,'wrong selected content: '+rgb);}}
(async()=>{
 await fs.mkdir(root,{recursive:true});await new Promise(r=>server.listen(0,'127.0.0.1',r));base='http://127.0.0.1:'+server.address().port;editor=base+'/editor/dist/';fixture=base+'/editor/tests/fixture.html';
 const chrome=await chromium.launch({headless:true,...(chromePath?{executablePath:chromePath}:{}),args:['--disable-background-networking','--autoplay-policy=no-user-gesture-required']});
 let wb=null;
 try{
 const {c:g}=await contextFor(chrome,{width:700,height:500});const gen=await g.newPage();await gen.goto(fixture);await gen.waitForFunction(()=>!!window.makeSpecial);
 const mp4=await generate(gen,'mp4'),webm=await generate(gen,'webm');
 console.log('source mp4',JSON.stringify(await inspect(gen,mp4)));console.log('source webm',JSON.stringify(await inspect(gen,webm)));
 const {c,denied}=await contextFor(chrome,{width:1280,height:960});const p=await c.newPage();p.on('pageerror',e=>console.log('APP ERROR',e.message));
 if(process.env.VIDO_EDITOR_ONLY==='1')console.log('Player regression explicitly skipped; editor-only run');
 else{
 await p.goto(base+'/tests/regression.html');await p.waitForFunction(()=>window.vidoRegression);assert.equal((await p.evaluate(()=>window.vidoRegression)).failed,0);
 await p.goto(base+'/editor/tests/player.html');await p.waitForFunction(()=>window.fixture?.video?.readyState>=2);await p.locator('[data-vido-control="play"]').click();
 await p.waitForFunction(()=>window.fixture.video.currentTime>.3,null,{timeout:5000});
 const caption=p.locator('[data-vido-control="captions"]');await caption.waitFor();const options=await caption.locator('option').allTextContents();assert(options.includes('English'));
 await caption.selectOption({label:'English'});assert.equal(await p.evaluate(()=>window.fixture.video.textTracks[0].mode),'showing');
 await p.locator('[data-vido-control="play"]').click();
 const seekControl=p.locator('[data-vido-control="seek"]');const sr=await seekControl.boundingBox();await p.mouse.click(sr.x+sr.width*.67,sr.y+sr.height/2);await p.waitForTimeout(200);const pt=await p.evaluate(()=>({time:window.fixture.video.currentTime,duration:window.fixture.video.duration,value:document.querySelector('[data-vido-control=seek]').value,state:window.fixture.container.dataset.vidoState}));console.log('player native seek',pt);assert(Math.abs(pt.time-pt.duration*.67)<.45);
 const marker=p.locator('#player .vido-companion image');
 assert.equal(await marker.getAttribute('href'),base+'/avatars/play.svg');
 assert(await p.locator('#player.vido-has-avatar .vido-companion image').isVisible(),'the player marker must be visible');
 assert.equal(await p.locator('#player').getAttribute('data-vido-state'),'paused');
 await p.evaluate(()=>window.fixture.player.destroy());
 assert(await p.evaluate(()=>{const f=window.fixture;return f.video.controls&&f.video.querySelector('source')===f.source&&f.video.querySelector('track')===f.track;}));
 console.log('existing Vido real player playback, captions, seek, progress/avatar and native destroy passed');
 }
 await p.goto(editor);await p.screenshot({path:path.join(root,'empty-desktop.png')});assert(await load(p,mp4));
 await p.locator('#mute').click();assert(await p.locator('video').evaluate(e=>e.muted));await p.locator('#mute').click();assert.equal(await p.locator('video').evaluate(e=>e.muted),false);
 await p.waitForFunction(()=>document.querySelectorAll('#frames img').length===8,null,{timeout:15000});
 await checkScrubBurst(p);
 let box=await p.locator('#strip').boundingBox(),lh=await p.locator('#leftHandle').boundingBox();
 await p.mouse.move(lh.x+lh.width/2,lh.y+lh.height/2);await p.mouse.down();await p.mouse.move(box.x+box.width*.33,box.y+box.height/2,{steps:7});await p.mouse.up();
 const l=+(await p.locator('#leftHandle').getAttribute('aria-valuenow'));assert(l>1.8&&l<2.2);await p.locator('#leftHandle').press('ArrowRight');assert(+(await p.locator('#leftHandle').getAttribute('aria-valuenow'))>l);
 await p.mouse.click(box.x+box.width*.44,box.y+box.height/2);assert(Math.abs(await p.locator('#video').evaluate(e=>e.currentTime)-2.65)<.2);await setRange(p,2.2,3.8);assert.equal(await p.locator('#length').textContent(),'00:01.600');
 await p.screenshot({path:path.join(root,'editor-desktop.png'),fullPage:true});await p.locator('#play').click();await p.waitForFunction(()=>document.querySelector('video').paused&&Math.abs(document.querySelector('video').currentTime-3.8)<.08,null,{timeout:7000});
 validate(await inspect(gen,await exportClip(p,'mp4','final-mp4')));
 // A completed old download must disappear immediately as either draft becomes invalid.
 await p.locator('#start').fill('bad!');await assertInvalidDraft(p);assert.equal(await p.locator('#start').getAttribute('aria-invalid'),'true');
 await p.locator('#end').fill('oops');await assertInvalidDraft(p);assert.equal(await p.locator('#end').getAttribute('aria-invalid'),'true');
 await p.locator('#start').fill('2.2');await assertInvalidDraft(p);assert.equal(await p.locator('#start').getAttribute('aria-invalid'),null);assert.equal(await p.locator('#end').getAttribute('aria-invalid'),'true');
 await p.locator('#export').dispatchEvent('click');await p.waitForTimeout(100);await assertInvalidDraft(p);
 await p.locator('#end').fill('3.8');assert(await p.locator('#export').isEnabled());assert.equal(await p.locator('#end').getAttribute('aria-invalid'),null);
 await p.locator('#start').fill('4');await assertInvalidDraft(p);
 await p.locator('#end').fill('7');await assertInvalidDraft(p);
 await p.locator('#reset').click();assert(await p.locator('#export').isEnabled());assert.equal(await p.locator('#start').getAttribute('aria-invalid'),null);assert.equal(await p.locator('#end').getAttribute('aria-invalid'),null);
 await p.locator('#start').fill('bad!');await assertInvalidDraft(p);await p.locator('#leftHandle').press('ArrowRight');assert(await p.locator('#export').isEnabled());assert.equal(await p.locator('#start').getAttribute('aria-invalid'),null);
 await p.locator('#start').fill('bad!');await assertInvalidDraft(p);console.log('invalid joint drafts, stale result revocation, disabled synthetic click, undo via Reset/handle passed');

 assert(await load(p,webm));assert.equal(await p.locator('#start').getAttribute('aria-invalid'),null);assert.equal(await p.locator('#end').getAttribute('aria-invalid'),null);assert.equal(await p.locator('#status').textContent(),'');await setRange(p,2.2,3.8);validate(await inspect(gen,await exportClip(p,'webm','final-webm')));
 // Source cross-format conversion in addition to same-container output.
 validate(await inspect(gen,await exportClip(p,'mp4','webm-to-mp4')));
 // Actual browser invalid-file recovery.
 await p.locator('#file').setInputFiles({name:'bad.mp4',mimeType:'video/mp4',buffer:Buffer.from('invalid')});await p.waitForFunction(()=>document.querySelector('#status').dataset.error==='true');assert(await p.locator('#drop').isVisible());
 const mov=await generate(gen,'mov'),mkv=await generate(gen,'mkv');
 for(const f of [mov,mkv]){
  const source=await inspect(gen,f);console.log('special source',path.basename(f),JSON.stringify(source));
  if(await load(p,f)){
   await setRange(p,2.2,3.8);const dest=await exportClip(p,f===mov?'mp4':'webm',f===mov?'mov-vfr-rotated':'mkv-vfr');
   if(dest){const result=await inspect(gen,dest);validate(result,false);assert.equal(result.width,source.width);assert.equal(result.height,source.height);console.log('special verified',path.basename(f),result.rotation,result.delta);}
  }
 }

 const sub=await extraFixture(gen,mp4,'mp4-subtitle','actual-subtitle.mp4');
 const mks=await extraFixture(gen,webm,'mkv-subtitle','actual-subtitle.mkv');
 const dual=await extraFixture(gen,mp4,'mp4-dual','actual-dual-audio.mp4');
 const attach=await addAttachment(mkv);
 await rejectFile(p,sub,/subtitle|caption/i);await rejectFile(p,mks,/subtitle/i);await rejectFile(p,dual,/multiple/i);await rejectFile(p,attach,/attachment/i);
 const aud=await extraFixture(gen,mp4,'audio-only','actual-audio-only.mp4');
 const guard=await gen.evaluate(async a=>window.verifyOutputGuard(new Blob([new Uint8Array(a)])),Array.from(await fs.readFile(aud)));
 assert.notEqual(guard,'accepted');console.log('independent output guard rejects actual audio-only MP4',guard);
 const tail=path.join(root,'actual-audio-tail.mp4');
 await fs.writeFile(tail,Buffer.from(await gen.evaluate(()=>window.makeFixture('mp4',6,false,2.4))));
 assert(await load(p,tail));const tailEnd=await p.locator('#end').inputValue();assert.match(tailEnd,/00:06[.]000/);assert(await p.locator('#rangeNote').isVisible());
 await setRange(p,7,8);await assertInvalidDraft(p);await p.locator('#export').dispatchEvent('click');assert(await p.locator('#download').isHidden());await p.screenshot({path:path.join(root,'invalid-tail.png'),fullPage:true});
 await setRange(p,2.2,3.8);validate(await inspect(gen,await exportClip(p,'mp4','corrected-tail')));
 console.log('actual audio tail rejected outside video interval, valid correction exports both tracks');
 const reviewer=process.env.VIDO_REVIEW_FIXTURE_DIR;
 if(reviewer){
  for(const [name,pattern] of [['with-subtitle.mp4',/subtitle|caption/i],['mkv-subtitle.mkv',/subtitle/i],['mp4-dual-audio.mp4',/multiple/i]])await rejectFile(p,path.join(reviewer,name),pattern);
  assert(await load(p,path.join(reviewer,'independent-long.mp4')));assert(await p.locator('#rangeNote').isVisible());assert.match(await p.locator('#end').inputValue(),/03:00[.]000/);await setRange(p,181,182);await assertInvalidDraft(p);await p.locator('#export').dispatchEvent('click');assert(await p.locator('#download').isHidden());console.log('exact independent 181–182s tail reproduction refused');
  await setRange(p,150.2,151.8);const corrected=await exportClip(p,'mp4','reviewer-long-valid');const correctedInfo=await inspect(gen,corrected);assert(correctedInfo.video&&correctedInfo.audio&&correctedInfo.audioFrames>0);console.log('exact independent long valid corrected clip',JSON.stringify(correctedInfo));
  assert(await load(p,path.join(reviewer,'independent-long-aligned.mp4')));console.log('independent aligned long source remained valid');
 }
 const long=await generate(gen,'mp4',true);
 const heapBefore=await p.evaluate(()=>performance.memory?.usedJSHeapSize??null);assert(await load(p,long));
 const heapAfter=await p.evaluate(()=>performance.memory?.usedJSHeapSize??null);console.log('long main JS heap before/after',heapBefore,heapAfter,'not browser/worker RSS');
 // Start a real transcode and wait for progress before canceling.
 await p.locator('#format').selectOption('webm');await p.locator('#export').click();
 await p.waitForFunction(()=>document.querySelector('#progress').value>0||document.querySelector('#status').dataset.error==='true',null,{timeout:20000}).catch(()=>{});
 const cancelProgress=await p.locator('#progress').evaluate(e=>e.value);
 if(await p.locator('#cancel').isVisible()){await p.locator('#cancel').click();await p.waitForTimeout(350);assert(await p.locator('#download').isHidden());console.log('canceled during actual progress',cancelProgress,await p.locator('#status').textContent());}
 else throw new Error('Long export not cancellable: '+await p.locator('#status').textContent());
 // Export a late segment after cancellation, not the beginning.
 await setRange(p,150.2,151.8);const longOut=await exportClip(p,'mp4','late-long');validate(await inspect(gen,longOut),false,0);
 console.log('desktop denied external',denied());assert.equal(denied(),0);await c.close();
 const mc=await contextFor(chrome,{width:390,height:844},true);const m=await mc.c.newPage();
 await m.goto(editor);assert(await load(m,mp4));box=await m.locator('#strip').boundingBox();await m.touchscreen.tap(box.x+box.width*.41,box.y+box.height/2);assert(Math.abs(await m.locator('video').evaluate(e=>e.currentTime)-2.47)<.22);
 await checkShortSelection(m);await setRange(m,2.2,3.8);
 const layout=await m.evaluate(()=>({vw:innerWidth,sw:document.documentElement.scrollWidth,timeline:document.querySelector('.timeline').getBoundingClientRect().top,inspector:document.querySelector('.inspector').getBoundingClientRect().top}));console.log('touch layout',layout);assert(layout.sw<=layout.vw+1&&layout.timeline<layout.inspector);await m.screenshot({path:path.join(root,'editor-mobile.png'),fullPage:true});validate(await inspect(gen,await exportClip(m,'mp4','touch-mobile')));await mc.c.close();
 if(process.env.VIDO_SKIP_WEBKIT==='1'){console.log('WebKit explicitly skipped');await g.close();return;}
 wb=await webkit.launch({headless:true,...(webkitPath?{executablePath:webkitPath}:{})});const wc=await contextFor(wb,{width:390,height:844});const w=await wc.c.newPage();w.on('pageerror',e=>console.log('WEBKIT ERROR',e.message));await w.goto(editor);assert(await load(w,mp4));await setRange(w,2.2,3.8);await w.screenshot({path:path.join(root,'editor-webkit.png'),fullPage:true});validate(await inspect(gen,await exportClip(w,'mp4','webkit-final')));
 console.log('WebKit viewport and exported AAC AVC passed');await wc.c.close();await g.close();
 }finally{if(wb)await wb.close();await chrome.close();server.close();console.log('Artifacts:',root);}
})().catch(e=>{server.close();console.error(e);process.exit(1)});
