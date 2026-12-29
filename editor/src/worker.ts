import {CanvasSink,Conversion,Output,Mp4OutputFormat,WebMOutputFormat,StreamTarget,QUALITY_HIGH,type StreamTargetChunk} from 'mediabunny';
import {MAX_OUTPUT_BYTES,type AssetInfo,type OutputKind} from './model';
import {BoundedOutput} from './bounded-output';
import {inputFor,verifiedTracks,commonTimeline,verifyExportedMedia} from './media-safety';
const scope=self as unknown as DedicatedWorkerGlobalScope;
let active:Conversion|null=null, canceled=false;
const tell=(m:unknown)=>scope.postMessage(m);
const errorText=(err:unknown)=>err instanceof Error?err.message:String(err);
async function inspect(file:File) {
 const input=inputFor(file);
 try{
  const {video,audio}=await verifiedTracks(file,input);
  const track=video[0], codec=await track.getCodec(), audioCodec=audio.length?await audio[0].getCodec():null;
  if(!codec||audio.length&&!audioCodec)throw new Error('This file contains an unrecognized video or audio codec.');
  const timeline=await commonTimeline(video,audio);
  const {first,duration}=timeline;
  const info:AssetInfo={...timeline,width:await track.getDisplayWidth(),height:await track.getDisplayHeight(),codec,audioCodec,mime:await input.getMimeType()};
  tell({kind:'info',info});
  // Keep preview useful even where native playback works but WebCodecs thumbnail decoding does not.
  if(!await track.canDecode())return;
  try{
   const sink=new CanvasSink(track,{width:144,height:81,fit:'contain'});
   const times=Array.from({length:8},(_,i)=>first+duration*(i+.5)/8);
   let i=0;
   for(const time of times){
    const picture=await sink.getCanvas(time);
    if(picture?.canvas instanceof OffscreenCanvas){
     const blob=await picture.canvas.convertToBlob({type:'image/jpeg',quality:.72});
     tell({kind:'thumb',index:i,blob});
    }
    i++;
   }
  }catch{tell({kind:'thumbUnavailable'});}
 }finally{input.dispose();}
}
async function convert(file:File,start:number,end:number,kind:OutputKind,info:AssetInfo){
 const input=inputFor(file);
 const outputData=new BoundedOutput(MAX_OUTPUT_BYTES);
 const mime=kind==='mp4'?'video/mp4':'video/webm';
 const output=new Output({format:kind==='mp4'?new Mp4OutputFormat({fastStart:false}):new WebMOutputFormat(),target:new StreamTarget(new WritableStream({write:(chunk:StreamTargetChunk)=>outputData.write(chunk)}))});
 try{
  const {video,audio}=await verifiedTracks(file,input);
  if(canceled)return;
  const actualAudio=audio.length?await audio[0].getCodec():null;
  if((audio.length&&(!actualAudio||actualAudio!==info.audioCodec))||(!audio.length&&info.audioCodec)||!await video[0].getCodec()){
   throw new Error('The source track layout changed or cannot be exported. Reopen the file.');
  }
  const timeline=await commonTimeline(video,audio);
  if(!Number.isFinite(start)||!Number.isFinite(end)||!Number.isFinite(info.duration)||!Number.isFinite(info.first)||start<0||end<=start||end>info.duration+.001||end>timeline.duration+.001||Math.abs(info.first-timeline.first)>.001)throw new Error('The requested trim range is outside the shared playable video and audio timeline.');
  const width=await video[0].getDisplayWidth(),height=await video[0].getDisplayHeight();
  if(width!==info.width||height!==info.height)throw new Error('The source video dimensions could not be verified. Reopen the file.');
  if(width*height>1920*1080)throw new Error('This prototype exports up to 1080p. The original file is unchanged.');
  active=await Conversion.init({input,output,trim:{start:timeline.first+start,end:timeline.first+Math.min(end,timeline.duration)},video:{codec:kind==='mp4'?'avc':'vp9',quality:QUALITY_HIGH},audio:{codec:kind==='mp4'?'aac':'opus',quality:QUALITY_HIGH},tags:{},showWarnings:false});
  if(canceled){await active.cancel();return;}
  const tracks=active.utilizedTracks;
  if(!active.isValid||active.discardedTracks.length||tracks.filter(t=>t.type==='video').length!==video.length||tracks.filter(t=>t.type==='audio').length!==audio.length||tracks.length!==video.length+audio.length){
   throw new Error('This browser cannot export all source video and audio tracks in this format. Try the other output format or another browser.');
  }
  active.onProgress=(n)=>tell({kind:'progress',percent:Math.min(99,Math.floor(n*100))});
  await active.execute();
  if(canceled)return;
  tell({kind:'verifying'});
  const blob=outputData.takeBlob(mime);
  try{await verifyExportedMedia(blob,kind,!!audio.length,end-start,width,height);}
  catch(err){throw new Error('The finished file failed media verification. No download was created. '+errorText(err));}
  if(!canceled)tell({kind:'done',blob});
 }finally{input.dispose();active=null;}
}
scope.onmessage=(event)=>{
 const d=event.data;
 if(d.kind==='cancel'){canceled=true;void active?.cancel().catch(()=>{});return;}
 canceled=false;
 void (d.kind==='inspect'?inspect(d.file):convert(d.file,d.start,d.end,d.format,d.info)).catch(err=>{
  if(!canceled)tell({kind:'error',message:errorText(err)});
 }).finally(()=>{if(d.kind==='inspect')tell({kind:'inspectDone'});});
};
