import test from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';

// Load the browser entry directly in Node 24, without building the editor.
const hooks=registerHooks({resolve(specifier,context,next){
 return next(specifier==='./model'&&context.parentURL?.includes('/src/app.ts')?'./model.ts':specifier,context);
}});
let instance=0;
async function editor(t){
 const elements=new Map(),frames=new Map(),workers=[],writes=[];
 let id=0;
 class Element extends EventTarget {
  style={};dataset={};classList={toggle(){}};
  setAttribute(){} removeAttribute(){} append(){} before(){} replaceChildren(){}
  pause(){} load(){} focus(){} closest(){return null}
  get currentSrc(){return this.src}
  get duration(){return 10}
  get currentTime(){return writes.at(-1)??0}
  set currentTime(n){writes.push(n)}
  getBoundingClientRect(){return {left:0,right:100,width:100}}
  setPointerCapture(n){this.pointer=n}
  hasPointerCapture(n){return this.pointer===n}
  releasePointerCapture(){this.pointer=null}
  emit(type,x=0,extra={}){this.dispatchEvent(Object.assign(new Event(type),{clientX:x,pointerId:1,button:0,...extra}))}
 }
 const get=name=>{if(!elements.has(name))elements.set(name,new Element());return elements.get(name)};
 class Worker {
  constructor(){workers.push(this)}
  postMessage(data){this.request=data}
  terminate(){this.terminated=true}
  send(kind,data={}){this.onmessage({data:{kind,...data}})}
 }
 const window=new Element();
 window.setTimeout=setTimeout;
 const globals={window,document:Object.assign(new Element(),{getElementById:get,createElement:()=>new Element()}),
  Worker,ResizeObserver:class {observe(){}},
  requestAnimationFrame:fn=>{frames.set(id,fn);return id++},cancelAnimationFrame:n=>frames.delete(n)};
 Object.assign(globalThis,globals);
 t.after(()=>{window.emit('pagehide');for(const key in globals)delete globalThis[key]});
 await import('../src/app.ts?instance='+instance++);
 get('file').files=[new File(['x'],'sample.webm')];get('file').emit('change');
 workers[0].send('info',{info:{first:0,duration:10,sourceDuration:10,width:320,height:180,codec:'vp9'}});
 get('video').emit('loadedmetadata');get('format').value='webm';writes.length=0;
 const paint=()=>{const callbacks=[...frames.values()];frames.clear();callbacks.forEach(fn=>fn())};
 return {get,window,frames,paint,workers,writes,strip:get('strip')};
}
test('strip coalesces a burst even with frame ID zero and flushes only the release coordinate',async t=>{
 const {strip,frames,writes,paint}=await editor(t);
 strip.emit('pointerdown',10);
 for(let x=11;x<=50;x++)strip.emit('pointermove',x);
 assert.deepEqual(writes,[1]);assert.equal(frames.size,1);paint();
 strip.emit('pointermove',60);strip.emit('pointerup',80);
 assert.equal(frames.size,0);paint();assert.deepEqual(writes,[1,5,8]);
});
for(const reason of ['pointercancel','lostpointercapture','pagehide','persisted','export']){
 test('pending strip and handle frames are discarded on '+reason,async t=>{
  const {get,window,frames,paint,writes,strip}=await editor(t);
  const handle=get('leftHandle');
  strip.emit('pointerdown',10);strip.emit('pointermove',20);
  handle.emit('pointerdown',0,{pointerId:2});handle.emit('pointermove',30,{pointerId:2});
  if(reason==='export')get('export').emit('click');
  else if(reason==='pagehide'||reason==='persisted')window.emit('pagehide',0,{persisted:reason==='persisted'});
  else {strip.emit(reason);handle.emit(reason,0,{pointerId:2})}
  assert.equal(frames.size,0);paint();assert.deepEqual(writes,[1]);
 });
}
test('trim release back at the drag origin restores the original edge',async t=>{
 const {get,paint}=await editor(t),handle=get('leftHandle');
 handle.emit('pointerdown',0);handle.emit('pointermove',40);paint();
 assert.equal(get('start').value,'00:04.000');
 handle.emit('pointerup',0);paint();assert.equal(get('start').value,'00:00.000');
});
test('worker failure, retry, cancel and stale messages cannot replace a successful download',async t=>{
 const {get,workers}=await editor(t),start=()=>{get('export').emit('click');return workers.at(-1)};
 const first=start();first.send('verifying');first.send('error',{message:'invalid output'});
 assert.ok(first.terminated);assert.equal(get('export').disabled,false);assert.equal(get('download').hidden,true);
 const second=start();second.onerror();assert.ok(second.terminated);
 const third=start();get('cancel').emit('click');assert.equal(third.request.kind,'cancel');
 const last=start();third.send('done',{blob:new Blob(['stale'])});second.onerror();
 assert.equal(get('download').hidden,true);assert.equal(get('export').disabled,true);
 last.send('done',{blob:new Blob(['valid'])});assert.equal(get('download').hidden,false);
 last.onerror();assert.equal(get('status').dataset.error,'false');
 assert.equal(await (await fetch(get('download').href)).text(),'valid');
});
test.after(()=>hooks.deregister());
