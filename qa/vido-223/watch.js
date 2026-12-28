'use strict';
(()=>{
 const bridge=window.webkit.messageHandlers.shapes, post=row=>bridge.postMessage(row);
 const seek=root.querySelector('.vido-seek'), rail=seek.closest('.vido-progress'), track=rail.querySelector('.vido-track');
 const visible=el=>el&&getComputedStyle(el).visibility==='visible'&&Number(getComputedStyle(el).opacity)>0;
 const hit=(x,y)=>rail.contains(document.elementFromPoint(x,y));
 function locate(){
   if(!visible(rail)||!visible(track)||seek.disabled)return null;
   return thirdRules.locate(seek.getBoundingClientRect(),track.getBoundingClientRect(),rail.getBoundingClientRect(),innerWidth,innerHeight,hit);
 }
 function play(){
   const el=root.querySelector('[data-vido-control="play"]');
   if(!visible(el))return null;
   const b=el.getBoundingClientRect(),y=b.top+b.height/2;
   return el.contains(document.elementFromPoint(b.left+b.width/2,y))?[b.left,b.width,y]:null;
 }
 let chain=null,release=null,seekTime=null,landing=null,frames=0,pts=null,lastPos=0;
 const cvs=document.createElement('canvas');cvs.width=280;cvs.height=1;
 const ctx=cvs.getContext('2d',{willReadFrequently:true});
 function readID(){
   if(v.videoWidth!==640||v.videoHeight!==360||v.readyState<2)return null;
   ctx.drawImage(v,0,39,280,1,0,0,280,1);
   return thirdRules.pixel(ctx.getImageData(0,0,280,1).data);
 }
 function sample(_,m){
   frames++;pts=m.mediaTime;
   if(release&&!landing && !v.seeking && Math.abs(pts-release.target)<=.1){
     try{
       const item={frames,frame:pts,id:readID(),ready:v.readyState,seeking:v.seeking,clock:v.currentTime,
         focus:control(document.activeElement),...release};
       if(item.id!==null && Math.abs(item.id/10-pts)<.001)landing=item;
     }catch{post({fail:'unreadable-frame'});return}
   }
   v.requestVideoFrameCallback(sample);
 }
 if(typeof v.requestVideoFrameCallback==='function')v.requestVideoFrameCallback(sample);
 else post({fail:'no-frame-callback'});
 v.addEventListener('seeked',e=>{
   if(release&&seekTime===null&&e.isTrusted)seekTime=v.currentTime;
 });
 const moves=new WeakMap();
 function capture(e){
   if(e.type==='pointerdown'){
     if(!e.composedPath().includes(rail))return;
     const box=locate();
     if(!box||chain||release||!e.isTrusted||!e.isPrimary||e.button!==0||!hit(e.clientX,e.clientY)){post({fail:'bad-down'});return}
     chain={box,pointer:e.pointerId};lastPos=0;
   }
   if(!chain||chain.pointer!==e.pointerId)return;
   const [left,width,y]=chain.box, x=e.clientX, ratio=(x-left)/width;
   const row={input:e.type,trusted:e.isTrusted,primary:e.isPrimary,samePointer:true,x,ratio,width,
     inRail:ratio>=0&&ratio<=1&&Math.abs(y-e.clientY)<=2,captured:seek.hasPointerCapture(e.pointerId),
     route:e.composedPath().includes(seek)?'seek':e.composedPath().includes(rail)?'rail':'outside',
     held:!!(e.buttons&1),focus:control(document.activeElement)};
   if(e.type==='pointercancel'){post({fail:'pointercancel'});chain=null;return}
   if(e.type==='pointermove'){
     moves.set(e,row);
     post({...row,input:'observed-move'});
     return;
   }
   if(e.type==='pointerup'){
     if(!e.isTrusted||!e.isPrimary||!row.inRail||Math.abs(ratio-.63)>.005||lastPos===0||row.focus!=='seek'){
       post({...row,fail:'release-without-proven-move'});chain=null;return;
     }
     release={releaseFrames:frames,target:ratio*v.duration};
     chain=null;
     post({...row,...release});return;
   }
   if(e.type==='pointerdown' && (!row.inRail||!row.held||Math.abs(ratio-.15)>.005)){post({fail:'bad-start'});return}
   post(row);
 }
 // Capture at window level before retargeting. Read the actual slider and preview
 // again on the same event after Vido's rail handler, before releasing.
 for(const event of ['pointerdown','pointermove','pointerup','pointercancel'])window.addEventListener(event,capture,true);
 window.addEventListener('pointermove',e=>{
   const row=moves.get(e);if(!row||!chain)return;
   const preview=root.querySelector('.vido-preview');
   Object.assign(row,{value:Number(seek.value)/1000,preview:!!preview&&!preview.hidden&&visible(preview)});
   if(!thirdRules.realMove(row)||row.ratio<=lastPos){post({...row,input:'unconfirmed-move'});return}
   lastPos=row.ratio;post(row);
 });
 setInterval(()=>{
   const proof=landing&&seekTime!==null?{...landing,seekTime,seekTrusted:true}:null;
   post({sample:true,docFocus:document.hasFocus(),visible:document.visibilityState==='visible',
     focus:control(document.activeElement),full:control(current()),width:innerWidth,height:innerHeight,
     ready:v.readyState,frame:pts,frames,paused:v.paused,clock:v.currentTime,
     play:!chain&&!release?play():null,rail:!chain&&!release?locate():null,
     landing:thirdRules.landed(proof)?proof:null});
 },70);
})();
