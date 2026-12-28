'use strict';
const byId=id=>document.getElementById(id);
const root=byId('player');
const v=root.querySelector('video'), hint=byId('hint'), statusLine=byId('state');
const host=window.webkit?.messageHandlers?.evidence;
const control=n=>n?.dataset?.vidoControl || n?.id || n?.localName || 'none';
const current=()=>document.fullscreenElement||document.webkitFullscreenElement||null;
let phase='key', player, lastFull=false, failed=false, seq=0, frame=null, pending=false, issued=0;
if(v.requestVideoFrameCallback){
  const sample=(_,meta)=>{frame=meta.mediaTime;v.requestVideoFrameCallback(sample)};
  v.requestVideoFrameCallback(sample);
}
function note(event,fields={}){
  const entry={event,phase,seq:++seq,active:!!navigator.userActivation?.isActive,
    userActivationExposed:!!navigator.userActivation,visible:document.visibilityState,
    focused:document.hasFocus(),focus:control(document.activeElement),
    enabled:document.fullscreenEnabled??document.webkitFullscreenEnabled??null,
    element:control(current()),paused:v.paused,time:v.currentTime,frame,ready:v.readyState,
    ...fields};
  host?.postMessage(entry);
  statusLine.textContent='焦点 '+entry.focus+'　·　'+(current()?'全屏':'窗口')+'　·　'+(failed?'有未通过项，已记录':'原生状态另存日志');
}
function offer(){phase='return';hint.textContent='返回后直接核对 K 和播放状态。'}
function fault(reason){failed=true;pending=false;note('failure',{reason})}
function requestStart(){
  pending=true;
  const attempt=++issued;
  setTimeout(()=>{if(pending && attempt===issued && !current())fault('no-entry-5s')},5000);
}
function onFull(e){
  const full=current()===root;
  if(full===lastFull)return;
  pending=false;lastFull=full;
  const stage=phase;
  note(full?'dom-in':'dom-out',{trusted:e.isTrusted,via:e.type});
  if(!full){
    hint.textContent='正在记录返回后的焦点，请稍候…';
    setTimeout(()=>{if(!current()&&stage===phase){note('settled');offer()}},850);
  }
}
for(const name of ['fullscreenchange','webkitfullscreenchange'])document.addEventListener(name,onFull);
for(const name of ['fullscreenerror','webkitfullscreenerror'])document.addEventListener(name,e=>{
  note('dom-error',{trusted:e.isTrusted,via:e.type});
  if(pending)fault('fullscreenerror');
});
for(const name of ['playing','pause','seeked','loadeddata','error'])v.addEventListener(name,e=>note(name,{trusted:e.isTrusted}));
document.addEventListener('visibilitychange',()=>note('visibility'));
for(const name of ['focus','blur'])window.addEventListener(name,()=>note('window-'+name));
root.addEventListener('focusin',e=>note('focus',{target:control(e.target)}));
root.addEventListener('pointerup',e=>note('pointer-up',{target:control(e.target),trusted:e.isTrusted}),true);
document.addEventListener('keydown',e=>{
  if(e.repeat||e.isComposing||e.ctrlKey||e.metaKey||e.altKey)return;
  const key=e.key.toLowerCase();
  if(!['f','k'].includes(key))return;
  note('key',{key,trusted:e.isTrusted,target:control(e.target)});
  if(phase==='key'&&key==='f'&&!current())requestStart();
  const afterReturn=phase==='return'&&key==='k';
  const old=v.paused;
  setTimeout(()=>{
    note('handled',{key,prevented:e.defaultPrevented,changed:old!==v.paused});
    if(afterReturn)hint.textContent='已记录按键与播放状态。点「结束并保存」，以日志判定结果。';
  },300);
},true);

const bytes=Uint8Array.from(atob(byId('clip').content.textContent),c=>c.charCodeAt(0));
const file=URL.createObjectURL(new Blob([bytes],{type:'video/mp4'}));
v.src=file;
player=new Vido({el:root,video:v,muted:true,lang:'zh'});
note('mounted',{sameVideo:player.video===v,sameRoot:player.el===root});
window.addEventListener('pagehide',()=>URL.revokeObjectURL(file),{once:true});
