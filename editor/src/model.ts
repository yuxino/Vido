export const MIN_CLIP = .05;
export const MAX_OUTPUT_BYTES = 128 * 1024 * 1024;
export const clamp=(n:number,lo:number,hi:number)=>Math.min(hi,Math.max(lo,n));
export function rangeChange(start:number,end:number,duration:number,edge:'start'|'end',value:number):[number,number] {
  if(!Number.isFinite(value)||!Number.isFinite(duration)||duration<=0)return[start,end];
  const gap=Math.min(MIN_CLIP,duration);
  return edge==='start'?[clamp(value,0,Math.max(0,end-gap)),end]:[start,clamp(value,Math.min(duration,start+gap),duration)];
}
export function timecode(seconds:number,fine=false) {
  const ms=Math.max(0,Math.round(seconds*1000));
  const h=Math.floor(ms/3600000),m=Math.floor(ms/60000)%60,s=Math.floor(ms/1000)%60;
  return (h?String(h).padStart(2,'0')+':':'')+String(m).padStart(2,'0')+':'+String(s).padStart(2,'0')+(fine?'.'+String(ms%1000).padStart(3,'0'):'');
}
export function parseTime(text:string):number|null {
  const bits=text.trim().split(':');
  if(bits.length>3||bits.some((p,i)=>!(i===bits.length-1?/^\d+(?:\.\d{1,3})?$/:/^\d+$/).test(p)))return null;
  if(bits.length>1&&bits.slice(1).some(p=>Number(p)>=60))return null;
  const value=bits.reduce((n,p)=>n*60+Number(p),0);
  return Number.isFinite(value)?value:null;
}
export function formatBytes(bytes:number) {return bytes<1024*1024?(bytes/1024).toFixed(1)+' KB':(bytes/1024/1024).toFixed(1)+' MB'}
export interface AssetInfo{duration:number;first:number;sourceDuration:number;width:number;height:number;codec:string;audioCodec:string|null;mime:string}
export type OutputKind='mp4'|'webm';
export type RangeDraft={valid:true;start:number;end:number}|{valid:false;invalidStart:boolean;invalidEnd:boolean;message:string};
export function validateRangeDraft(startText:string,endText:string,duration:number):RangeDraft{
 const a=parseTime(startText),b=parseTime(endText);
 if(!Number.isFinite(duration)||duration<=0)return {valid:false,invalidStart:true,invalidEnd:true,message:'Reopen a valid video first.'};
 // Millisecond timecodes can round a source duration up by <=0.5ms.
 const invalidStart=a===null||a>duration+.0005;
 const invalidEnd=b===null||b>duration+.0005;
 if(invalidStart||invalidEnd)return {valid:false,invalidStart,invalidEnd,message:a===null||b===null?'Enter valid seconds or times like 01:23.450 in both fields.':'Both trim points must be within the source duration.'};
 const start=clamp(a!,0,duration),end=Math.abs(b!-duration)<=.0005?duration:clamp(b!,0,duration);
 if(end-start<Math.min(MIN_CLIP,duration)-.000001)return {valid:false,invalidStart:true,invalidEnd:true,message:'The out point must be after the in point (at least 0.05 seconds for a normal clip).'};
 return {valid:true,start,end};
}
