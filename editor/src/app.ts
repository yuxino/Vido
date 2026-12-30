import {clamp,rangeChange,timecode,validateRangeDraft,formatBytes,type AssetInfo,type OutputKind} from './model';
const $=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T;
const drop=$('drop'),workspace=$('workspace'),fileInput=$<HTMLInputElement>('file'),video=$<HTMLVideoElement>('video'),status=$('status');
const startInput=$<HTMLInputElement>('start'),endInput=$<HTMLInputElement>('end'),seek=$<HTMLInputElement>('seek'),loop=$<HTMLInputElement>('loop');
const play=$<HTMLButtonElement>('play'),format=$<HTMLSelectElement>('format'),exportBtn=$<HTMLButtonElement>('export'),cancelBtn=$<HTMLButtonElement>('cancel'),progress=$<HTMLProgressElement>('progress'),download=$<HTMLAnchorElement>('download');
const strip=$('strip'),selection=$('selection'),needle=$('needle'),left=$<HTMLButtonElement>('leftHandle'),right=$<HTMLButtonElement>('rightHandle'),frames=$('frames'),ruler=$('ruler');
let file:File|null=null, info:AssetInfo|null=null, previewUrl='',outUrl='', thumbUrls:string[]=[], start=0,end=0;
let inspectWorker:Worker|null=null,exportWorker:Worker|null=null,loadSeq=0,exportSeq=0,loading=false,ready=false,playing=false;
let rangeValid=true;
let nativeReady=false, mediaTimeout:number|undefined, infoTimeout:number|undefined;
let scrubPointer:number|null=null,scrubFrame:number|null=null,scrubTime=0,scrubLast=0;
const notify=(text:string,error=false)=>{
 if(ready)$('localStatusSlot').append(status);
 else workspace.before(status);
 status.textContent=text;status.dataset.error=String(error)
};
const toggle=(el:HTMLElement,visible:boolean)=>el.hidden=!visible;
function clearRangeValidation(){
 rangeValid=true;startInput.removeAttribute('aria-invalid');endInput.removeAttribute('aria-invalid');
}
function clearResult(){if(outUrl)URL.revokeObjectURL(outUrl);outUrl='';download.removeAttribute('href');toggle(download,false);}
function revokeFrames(){thumbUrls.forEach(URL.revokeObjectURL);thumbUrls=[];frames.replaceChildren(...Array.from({length:8},()=>document.createElement('span')));}
let pendingCancel:{worker:Worker;timer:number}|null=null;
function finishCancel(){
 if(!pendingCancel)return;
 clearTimeout(pendingCancel.timer);
 pendingCancel.worker.terminate();pendingCancel=null;
}
function stopExport(message='Export canceled. Your original file is unchanged.',announce=true){
 if(!exportWorker)return;
 const worker=exportWorker;exportWorker=null;exportSeq++;
 try{
  worker.postMessage({kind:'cancel'});
  // Give the encoder time to cancel unless a new job or teardown needs it gone.
  pendingCancel={worker,timer:window.setTimeout(finishCancel,200)};
 }
 catch{worker.terminate();}
 updateControls();
 if(announce)notify(message);
}
function stopPlayer(){playing=false;video.pause();drawPlay();}
function clearMedia(){
 cancelDrags();clearTimeout(mediaTimeout);clearTimeout(infoTimeout);
 stopExport('',false);finishCancel();inspectWorker?.terminate();inspectWorker=null;loadSeq++;
 stopPlayer();video.removeAttribute('src');video.load();
 if(previewUrl)URL.revokeObjectURL(previewUrl);previewUrl='';
 revokeFrames();clearResult();clearRangeValidation();ready=nativeReady=false;info=null;file=null;loading=false;
}
function failLoad(text:string){
 clearMedia();toggle(workspace,false);toggle(drop,true);notify(text,true);
}
function finalizeLoad(seq:number){
 if(seq!==loadSeq||!info||!nativeReady||ready||!file)return;
 clearTimeout(mediaTimeout);clearTimeout(infoTimeout);
 if(Math.abs(info.first)>.05){failLoad('This file uses an offset media timeline. Precise trimming of that timeline is not supported in this prototype.');return;}
 const native=video.duration;
 if(Number.isFinite(native)&&Math.abs(native-info.sourceDuration)>.15){failLoad('The browser and the media parser disagree on this video’s timeline. No export was attempted.');return;}
 if(Number.isFinite(native)&&native>0)info.duration=Math.min(native-info.first,info.duration);
 if(!Number.isFinite(info.duration)||info.duration<=0){failLoad('No shared playable video range is available.');return;}
 ready=true;loading=false;start=0;end=info.duration;clearRangeValidation();
 $('filename').textContent=file.name;$('fileinfo').textContent=info.width+' × '+info.height+' · '+formatBytes(file.size)+' · '+info.codec.toUpperCase()+(info.audioCodec?' + '+info.audioCodec.toUpperCase():' · silent video');
 $('audioLabel').textContent=info.audioCodec?'Audio required in export':'No audio track';
 $('total').textContent=' / '+timecode(info.duration);
 $('rangeNote').textContent=info.sourceDuration-info.first-info.duration>.08?'The source has a longer audio or video tail. Only '+timecode(info.duration,true)+' of shared playable media can be trimmed.':'';
 $('rangeNote').hidden=!$('rangeNote').textContent;
 seek.max=String(info.duration);seek.value='0';$('screenPlaceholder').hidden=true;
 ruler.replaceChildren(...Array.from({length:5},(_,i)=>{const s=document.createElement('span');s.textContent=timecode(info!.duration*i/4);return s;}));
 drawSelection(true);updateControls();notify('');seekTo(0);
}
function loadFile(next:File){
 if(!next.size){notify('That file is empty. Choose a video with actual media data.',true);return;}
 clearMedia();file=next;loading=true;const seq=loadSeq;
 toggle(drop,false);toggle(workspace,true);$('filename').textContent=next.name;$('fileinfo').textContent='Reading local media…';$('screenPlaceholder').hidden=false;$('screenPlaceholder').textContent='Loading preview…';updateControls();notify('');
 previewUrl=URL.createObjectURL(next);
 infoTimeout=window.setTimeout(()=>{if(seq===loadSeq&&!info)failLoad('The file could not be inspected in time. Try a smaller or complete video.');},25000);
 const unavailable='The local media inspector could not start. Try reopening the video or using another browser.';
 let worker:Worker;
 try{worker=new Worker('./worker.js',{type:'module'});}
 catch{failLoad(unavailable);return;}
 inspectWorker=worker;
 const finish=()=>{worker.terminate();inspectWorker=null;};
 const fail=(message=unavailable)=>{
  if(seq!==loadSeq||worker!==inspectWorker)return;
  // After info, only optional thumbnails remain. Native metadata may still be pending.
  if(info)finish();
  else failLoad(message);
 };
 worker.onmessage=(event)=>{
  if(seq!==loadSeq||worker!==inspectWorker)return;const d=event.data;
  if(d.kind==='info'){
   info=d.info;clearTimeout(infoTimeout);video.src=previewUrl;video.load();
   mediaTimeout=window.setTimeout(()=>{if(seq===loadSeq&&!nativeReady)failLoad('The browser could not decode this video for preview. Try an MP4 (H.264) or WebM (VP8/VP9) file.');},15000);
   finalizeLoad(seq);
  }
  else if(d.kind==='thumb'&&d.index>=0&&d.index<8){
   const url=URL.createObjectURL(d.blob);thumbUrls.push(url);
   const img=document.createElement('img');img.draggable=false;img.src=url;img.alt='';frames.children[d.index]?.replaceWith(img);
  }else if(d.kind==='inspectDone')finish();
  else if(d.kind==='error')fail('Cannot open this file: '+d.message);
 };
 worker.onerror=worker.onmessageerror=()=>fail();
 try{worker.postMessage({kind:'inspect',file:next});}
 catch{fail();}
}
video.addEventListener('loadedmetadata',()=>{if(!file||video.currentSrc!==previewUrl)return;nativeReady=true;finalizeLoad(loadSeq);});
video.addEventListener('error',()=>{if(video.currentSrc&&video.currentSrc!==previewUrl)return;if(file&&loading)failLoad('This browser cannot decode that file for preview. The file was not uploaded or changed.');else if(file)notify('Video playback failed. Reopen the source or try another browser.',true);});
for(const id of ['choose','newFile'])$(id).addEventListener('click',()=>fileInput.click());
fileInput.addEventListener('change',()=>{const next=fileInput.files?.[0];fileInput.value='';if(next)loadFile(next);});
for(const event of ['dragenter','dragover'])drop.addEventListener(event,e=>{e.preventDefault();drop.classList.add('dragging')});
drop.addEventListener('dragleave',()=>drop.classList.remove('dragging'));
drop.addEventListener('drop',e=>{e.preventDefault();drop.classList.remove('dragging');const next=e.dataTransfer?.files[0];if(next)loadFile(next)});
function updateControls(){
 const disabled=!ready;
 for(const el of [play,seek,left,right,startInput,endInput,$<HTMLButtonElement>('back'),$<HTMLButtonElement>('forward'),$<HTMLButtonElement>('mute'),$<HTMLButtonElement>('reset'),$<HTMLButtonElement>('setIn'),$<HTMLButtonElement>('setOut'),loop])el.disabled=disabled||!!exportWorker;
 format.disabled=disabled||!!exportWorker;exportBtn.disabled=disabled||!!exportWorker||!rangeValid;play.disabled=disabled||!!exportWorker||!rangeValid;
 toggle(cancelBtn,!!exportWorker);toggle(progress,!!exportWorker);
 if(!ready){$('length').textContent='00:00.000';startInput.value=endInput.value='';}
}
function layoutHandles(){
 // Separate overlapping hit areas without moving either trim point in time.
 strip.classList.toggle('stacked',left.getBoundingClientRect().right>right.getBoundingClientRect().left);
}
new ResizeObserver(layoutHandles).observe(strip);
function drawSelection(forceFields=false){
 if(!info)return;
 const p=(n:number)=>n/info!.duration*100;
 selection.style.left=p(start)+'%';selection.style.width=(p(end)-p(start))+'%';
 left.style.left=p(start)+'%';right.style.left=p(end)+'%';
 // Keep touch handles inside the strip.
 left.style.transform=start===0?'translateX(0)':'translateX(-50%)';right.style.transform=end===info.duration?'translateX(-100%)':'translateX(-50%)';
 layoutHandles();
 for(const [el,value,min,max] of [[left,start,0,end],[right,end,start,info.duration]] as const){
  el.setAttribute('aria-valuenow',value.toFixed(3));el.setAttribute('aria-valuemin',min.toFixed(3));el.setAttribute('aria-valuemax',max.toFixed(3));el.setAttribute('aria-valuetext',timecode(value,true));
 }
 if(forceFields||document.activeElement!==startInput)startInput.value=timecode(start,true);
 if(forceFields||document.activeElement!==endInput)endInput.value=timecode(end,true);
 $('length').textContent=timecode(end-start,true);drawPlayhead();
}
const relativeTime=()=>Math.max(0,(video.currentTime||0)-(info?.first||0));
function drawPlayhead(){if(!info)return;const n=clamp(relativeTime(),0,info.duration);seek.value=String(n);needle.style.left=n/info.duration*100+'%';$('clock').textContent=timecode(n,true);}
function seekTo(t:number){if(!ready||!info)return;video.currentTime=info.first+clamp(t,0,info.duration);drawPlayhead();}
function edit(edge:'start'|'end',value:number,preview=true){
 if(!info||!ready||exportWorker)return;
 stopPlayer();[start,end]=rangeChange(start,end,info.duration,edge,value);
 clearResult();clearRangeValidation();drawSelection(true);updateControls();notify('');
 if(preview)seekTo(edge==='start'?start:Math.max(start,end-.001));
}
function applyDraft(edge?:'start'|'end',normalize=false){
 if(!ready||!info||exportWorker)return false;
 const draft=validateRangeDraft(startInput.value,endInput.value,info.duration);
 const wasValid=rangeValid;
 rangeValid=draft.valid;
 if(!draft.valid){
  for(const [el,invalid] of [[startInput,draft.invalidStart],[endInput,draft.invalidEnd]] as const){
   if(invalid)el.setAttribute('aria-invalid','true');else el.removeAttribute('aria-invalid');
  }
  stopPlayer();clearResult();updateControls();notify(draft.message,true);return false;
 }
 clearRangeValidation();
 const changed=draft.start!==start||draft.end!==end;
 if(changed||!wasValid){stopPlayer();clearResult();start=draft.start;end=draft.end;notify('');}
 drawSelection(normalize);updateControls();
 if(edge&&normalize)seekTo(edge==='start'?start:Math.max(start,end-.001));
 return true;
}
function onTimeInput(el:HTMLInputElement,edge:'start'|'end'){
 el.addEventListener('input',()=>{applyDraft();});
 el.addEventListener('change',()=>{applyDraft(edge,true);});
 el.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();if(applyDraft(edge,true))el.blur();}});
}
onTimeInput(startInput,'start');onTimeInput(endInput,'end');
$('setIn').addEventListener('click',()=>edit('start',relativeTime(),false));$('setOut').addEventListener('click',()=>edit('end',relativeTime(),false));
$('reset').addEventListener('click',()=>{if(!info||exportWorker)return;stopPlayer();start=0;end=info.duration;clearResult();clearRangeValidation();drawSelection(true);updateControls();notify('');seekTo(0);});
seek.addEventListener('input',()=>{stopPlayer();seekTo(Number(seek.value));});
function point(e:PointerEvent){const rect=strip.getBoundingClientRect();return info?clamp((e.clientX-rect.left)/rect.width,0,1)*info.duration:0;}
// A fast pointer can deliver many moves before a frame can be decoded. Keep the
// latest position and seek at most once per paint, with an exact final release.
const cancelHandleDrags:(()=>void)[]=[];
function cancelDrags(){
 cancelStripScrub();
 for(const cancel of cancelHandleDrags)cancel();
}
function cancelStripScrub(){
 if(scrubFrame!==null)cancelAnimationFrame(scrubFrame);scrubFrame=null;
 const pointer=scrubPointer;scrubPointer=null;
 if(pointer!==null&&strip.hasPointerCapture(pointer))strip.releasePointerCapture(pointer);
}
function seekScrub(t:number){
 if(!ready||exportWorker||t===scrubLast)return;
 scrubLast=t;seekTo(t);
}
strip.addEventListener('pointerdown',e=>{
 if(e.target===left||e.target===right||(e.target as HTMLElement).closest('.handle'))return;
 if(!ready||exportWorker||e.button!==0||scrubPointer!==null)return;
 stopPlayer();scrubPointer=e.pointerId;scrubTime=scrubLast=point(e);
 strip.setPointerCapture(e.pointerId);seekTo(scrubTime);
});
strip.addEventListener('pointermove',e=>{
 if(scrubPointer!==e.pointerId||!strip.hasPointerCapture(e.pointerId))return;
 scrubTime=point(e);
 if(scrubFrame===null)scrubFrame=requestAnimationFrame(()=>{scrubFrame=null;if(scrubPointer!==null)seekScrub(scrubTime);});
});
strip.addEventListener('pointerup',e=>{
 if(scrubPointer!==e.pointerId)return;
 const finalTime=point(e);cancelStripScrub();seekScrub(finalTime);
});
for(const name of ['pointercancel','lostpointercapture'] as const){
 strip.addEventListener(name,e=>{if(scrubPointer===e.pointerId)cancelStripScrub();});
}
for(const [handle,edge] of [[left,'start'],[right,'end']] as const){
 let dragX=0,dragValue=0,dragPlayhead=0,pending:number|null=null,pointer:number|null=null,moved=false,latest:PointerEvent|null=null;
 const cancel=()=>{
  if(pending!==null)cancelAnimationFrame(pending);
  pending=null;latest=null;
  const id=pointer;pointer=null;
  if(id!==null&&handle.hasPointerCapture(id))handle.releasePointerCapture(id);
 };
 cancelHandleDrags.push(cancel);
 const move=(e:PointerEvent)=>{
  if(!info)return;
  const width=strip.getBoundingClientRect().width;
  let value=dragValue+(e.clientX-dragX)/width*info.duration;
  const candidates=[0,info.duration,dragPlayhead];
  if(!e.shiftKey){
   const near=candidates.reduce((a,b)=>Math.abs(a-value)<Math.abs(b-value)?a:b);
   if(Math.abs(near-value)/info.duration*width<8)value=near;
  }
  edit(edge,value);
 };
 handle.addEventListener('pointerdown',e=>{
  if(!ready||exportWorker||e.button!==0||pointer!==null)return;
  e.preventDefault();e.stopPropagation();handle.focus();stopPlayer();
  pointer=e.pointerId;moved=false;
  dragX=e.clientX;dragValue=edge==='start'?start:end;dragPlayhead=relativeTime();
  handle.setPointerCapture(e.pointerId);
 });
 handle.addEventListener('pointermove',e=>{
  if(pointer!==e.pointerId||!handle.hasPointerCapture(e.pointerId))return;
  e.stopPropagation();latest=e;
  if(pending===null)pending=requestAnimationFrame(()=>{
   pending=null;
   if(latest){move(latest);moved=true;latest=null;}
  });
 });
 handle.addEventListener('pointerup',e=>{
  if(pointer!==e.pointerId)return;
  cancel();
  if(Math.abs(e.clientX-dragX)>.5)move(e);
  else if(moved)edit(edge,dragValue);
 });
 for(const name of ['pointercancel','lostpointercapture'] as const){
  handle.addEventListener(name,e=>{if(pointer===e.pointerId)cancel();});
 }
 handle.addEventListener('keydown',e=>{if(!ready||!info)return;let n=edge==='start'?start:end;const delta=e.shiftKey?1:.1;if(e.key==='ArrowLeft'||e.key==='ArrowDown')n-=delta;else if(e.key==='ArrowRight'||e.key==='ArrowUp')n+=delta;else if(e.key==='Home')n=0;else if(e.key==='End')n=info.duration;else return;e.preventDefault();edit(edge,n);});
}
function drawPlay(){
 play.setAttribute('aria-label',playing?'Pause selection':'Play selection');
 play.innerHTML=playing?'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14M16 5v14" stroke-width="3"/></svg>':'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m8 5 12 7-12 7Z" fill="currentColor" stroke="none"/></svg>';
}
async function togglePlay(){
 if(!ready||exportWorker||!rangeValid)return;
 if(playing){stopPlayer();return;}
 if(relativeTime()<start||relativeTime()>=end-.02)seekTo(start);
 const seq=loadSeq;
 try{await video.play();if(seq!==loadSeq||!ready)return;playing=true;drawPlay();}catch{notify('Playback was blocked by the browser. Use Play selection to try again.',true);}
}
function stopAtEdge(){
 if(playing&&relativeTime()>=end-.005){
  if(loop.checked){seekTo(start);}else{stopPlayer();seekTo(end);}
 }
 drawPlayhead();
}
video.addEventListener('timeupdate',stopAtEdge);
video.addEventListener('ended',()=>{if(playing&&loop.checked){seekTo(start);void video.play();}else stopPlayer();});
if('requestVideoFrameCallback' in video){
 const frame=()=>{stopAtEdge();video.requestVideoFrameCallback(frame);};video.requestVideoFrameCallback(frame);
}
play.addEventListener('click',()=>void togglePlay());
$('back').addEventListener('click',()=>{stopPlayer();seekTo(relativeTime()-1)});
$('forward').addEventListener('click',()=>{stopPlayer();seekTo(relativeTime()+1)});
const mute=$<HTMLButtonElement>('mute');
mute.addEventListener('click',()=>{video.muted=!video.muted;mute.setAttribute('aria-label',video.muted?'Unmute preview':'Mute preview');mute.innerHTML=video.muted?'<svg viewBox="0 0 24 24"><path d="M3 9v6h4l5 4V5L7 9H3Zm13 1 5 5m0-5-5 5"/></svg>':'<svg viewBox="0 0 24 24"><path d="M3 9v6h4l5 4V5L7 9H3Zm13 0a4 4 0 0 1 0 6m3-9a8 8 0 0 1 0 12"/></svg>';});
document.addEventListener('keydown',e=>{
 if(!ready||exportWorker||e.altKey||e.ctrlKey||e.metaKey||e.target instanceof HTMLInputElement||e.target instanceof HTMLSelectElement||e.target instanceof HTMLTextAreaElement||(e.target instanceof HTMLElement&&e.target.isContentEditable))return;
 if(e.code==='Space'&&!(e.target instanceof HTMLButtonElement)&&!(e.target instanceof HTMLAnchorElement)){e.preventDefault();void togglePlay();}
 if(e.key.toLowerCase()==='i')edit('start',relativeTime(),false);
 if(e.key.toLowerCase()==='o')edit('end',relativeTime(),false);
});
async function exportClip(){
 if(!file||!info||!ready||exportWorker)return;
 if(!applyDraft())return;
 if(info.width*info.height>1920*1080){notify('Local export is limited to 1080p in this prototype. Source is unchanged.',true);return;}
 finishCancel();
 cancelDrags();clearResult();stopPlayer();inspectWorker?.terminate();inspectWorker=null;const seq=++exportSeq,kind=format.value as OutputKind,fileName=file.name.replace(/\.[^.]+$/,'')+'-trimmed.'+kind;
 let worker:Worker;
 try{worker=new Worker('./worker.js',{type:'module'});}
 catch{notify('The local encoder could not start. Try another browser.',true);return;}
 exportWorker=worker;progress.value=0;updateControls();notify('Preparing local export…');
 const finish=()=>{worker.terminate();exportWorker=null;updateControls();};
 worker.onmessage=event=>{
  if(seq!==exportSeq||worker!==exportWorker)return;const d=event.data;
  if(d.kind==='progress'){progress.value=Math.max(progress.value,d.percent);notify('Exporting locally · '+progress.value+'%');}
  else if(d.kind==='verifying'){notify('Checking the finished video and audio…');}
  else if(d.kind==='done'){outUrl=URL.createObjectURL(d.blob);download.href=outUrl;download.download=fileName;download.textContent='Download '+kind.toUpperCase()+' · '+formatBytes(d.blob.size);toggle(download,true);notify('Your clip is ready. Download the new file below.');finish();}
  else if(d.kind==='error'){notify('Export failed: '+d.message,true);finish();}
 };
 const fail=()=>{
  if(seq!==exportSeq||worker!==exportWorker)return;
  notify('The local encoder stopped unexpectedly. Try a shorter selection or another browser.',true);
  finish();
 };
 worker.onerror=fail;
 worker.onmessageerror=fail;
 try{worker.postMessage({kind:'convert',file,start,end,format:kind,info});}
 catch{fail();}
}
exportBtn.addEventListener('click',()=>void exportClip());cancelBtn.addEventListener('click',()=>stopExport());
format.addEventListener('change',clearResult);
window.addEventListener('pagehide',event=>{if(event.persisted){cancelDrags();stopPlayer();}else clearMedia();});
updateControls();
