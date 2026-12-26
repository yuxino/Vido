import {CanvasSource,AudioSample,AudioSampleSource,Output,BufferTarget,Mp4OutputFormat,MovOutputFormat,MkvOutputFormat,WebMOutputFormat,Input,BlobSource,MP4,WEBM,QTFF,MATROSKA,CanvasSink,VideoSampleSink,AudioSampleSink,EncodedVideoPacketSource,EncodedAudioPacketSource,EncodedPacketSink,TextSubtitleSource} from 'mediabunny';
import {verifyExportedMedia} from '../src/media-safety';
declare global {interface Window {makeFixture:(kind:'mp4'|'webm',seconds?:number,long?:boolean,audioTail?:number)=>Promise<number[]>; makeSpecial:(kind:'mov'|'mkv')=>Promise<number[]>;makeExtra:(file:Blob,kind:'mp4-subtitle'|'mkv-subtitle'|'mp4-dual'|'audio-only')=>Promise<number[]>;verifyOutputGuard:(file:Blob)=>Promise<string>; inspectFixture:(file:Blob)=>Promise<any>}}
window.makeFixture=async(kind,seconds=6,long=false,audioTail=0)=>{
 const canvas=document.createElement('canvas');canvas.width=long?640:320;canvas.height=long?360:180;
 const ctx=canvas.getContext('2d')!,fps=long?5:24;
 const target=new BufferTarget();
 const output=new Output({format:kind==='mp4'?new Mp4OutputFormat({fastStart:'in-memory'}):new WebMOutputFormat(),target});
 const v=new CanvasSource(canvas,{codec:kind==='mp4'?'avc':'vp8',bitrate:long?750000:300000});
 const a=long?null:new AudioSampleSource({codec:kind==='mp4'?'aac':'opus',bitrate:64000});
 output.addVideoTrack(v,{frameRate:fps});if(a)output.addAudioTrack(a);
 await output.start();
 for(let i=0;i<seconds*fps;i++){
  const t=i/fps;
  ctx.fillStyle=['#c53442','#284dde','#26a85d'][Math.floor(t/2)%3];ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.fillStyle='#fff';ctx.font='18px sans-serif';ctx.fillText('VIDO ORIGINAL TEST · '+t.toFixed(2),10,25);
  ctx.fillRect((i*5)%canvas.width,canvas.height-15,15,15);
  await v.add(t,1/fps,{keyFrame:i%fps===0});
  if(a){
   const rate=48000,n=rate/fps,samples=new Float32Array(n);
   for(let j=0;j<n;j++)samples[j]=.08*Math.sin((i*n+j)*2*Math.PI*431/rate); // non-musical diagnostic tone
   const sample=new AudioSample({data:samples,format:'f32',numberOfChannels:1,sampleRate:rate,timestamp:t});await a.add(sample);sample.close();
  }
 }
 if(a&&audioTail>0){
  v.close();const rate=48000,step=.05;
  for(let t=seconds;t<seconds+audioTail-.0001;t+=step){
   const n=Math.round(rate*Math.min(step,seconds+audioTail-t));const samples=new Float32Array(n);
   const sample=new AudioSample({data:samples,format:'f32',numberOfChannels:1,sampleRate:rate,timestamp:t});await a.add(sample);sample.close();
  }
 }
 await output.finalize();return Array.from(new Uint8Array(target.buffer!));
};
window.inspectFixture=async(file)=>{
 const input=new Input({source:new BlobSource(file),formats:[MP4,WEBM,QTFF,MATROSKA]});
 try{
  const v=await input.getPrimaryVideoTrack(),a=await input.getPrimaryAudioTrack();
  const duration=await input.computeDuration(),first=await input.getFirstTimestamp();
  const sink=v?new CanvasSink(v,{width:16,height:16,fit:'contain'}):null;
  const pixels=[];
  for(const t of [.15,Math.max(.15,duration-.15)]){const c=await sink?.getCanvas(t);if(c){const ctx=c.canvas.getContext('2d') as CanvasRenderingContext2D;pixels.push(Array.from(ctx.getImageData(8,8,1,1).data));}}
  let audioFrames=0;
  if(a){const sample=await new AudioSampleSink(a).getSample(.2);if(sample){audioFrames=sample.numberOfFrames;sample.close();}}
  const times:number[]=[];if(v){for await(const sample of new VideoSampleSink(v).samples(0,Math.min(.5,duration))){times.push(sample.timestamp);sample.close();if(times.length>=8)break;}}
  return {duration,first,video:v?await v.getCodec():null,audio:a?await a.getCodec():null,audioFrames,pixels,width:v?await v.getDisplayWidth():0,height:v?await v.getDisplayHeight():0,rotation:v?await v.getRotation():0,delta:times.slice(1).map((t,i)=>+(t-times[i]).toFixed(3))};
 }finally{input.dispose();}
};

window.makeSpecial=async(kind)=>{
 const canvas=document.createElement('canvas');canvas.width=320;canvas.height=180;const ctx=canvas.getContext('2d')!;
 const target=new BufferTarget(),output=new Output({format:kind==='mov'?new MovOutputFormat({fastStart:'in-memory'}):new MkvOutputFormat(),target});
 const v=new CanvasSource(canvas,{codec:kind==='mov'?'avc':'vp8',bitrate:300000});
 output.addVideoTrack(v,kind==='mov'?{rotation:90}:{});
 await output.start();
 let t=0,i=0;
 while(t<5.999){const duration=Math.min(6-t,i%2===0?1/15:1/30);
  ctx.fillStyle=['#c53442','#284dde','#26a85d'][Math.floor(t/2)%3];ctx.fillRect(0,0,320,180);
  ctx.fillStyle='#fff';ctx.font='18px sans-serif';ctx.fillText('ORIGINAL VFR '+t.toFixed(2),10,25);
  ctx.fillRect(10,140,12,30);
  await v.add(t,duration,{keyFrame:i%20===0});t+=duration;i++;
 }
 await output.finalize();return Array.from(new Uint8Array(target.buffer!));
};

window.makeExtra=async(file,kind)=>{
 const input=new Input({source:new BlobSource(file),formats:[MP4,WEBM,QTFF,MATROSKA]});
 try{
  const video=await input.getPrimaryVideoTrack(),audio=await input.getPrimaryAudioTrack();
  if(!audio)throw new Error('test source needs audio');
  const target=new BufferTarget(),output=new Output({format:kind==='mkv-subtitle'?new MkvOutputFormat():new Mp4OutputFormat(),target});
  const copies:{track:any;source:any}[]=[];
  if(kind!=='audio-only'){
   if(!video)throw new Error('test source needs video');
   const source=new EncodedVideoPacketSource((await video.getCodec())!);output.addVideoTrack(source);copies.push({track:video,source});
  }
  for(let i=0;i<(kind==='mp4-dual'?2:1);i++){
   const source=new EncodedAudioPacketSource((await audio.getCodec())!);output.addAudioTrack(source);copies.push({track:audio,source});
  }
  const subtitle=kind.endsWith('subtitle')?new TextSubtitleSource('webvtt'):null;
  if(subtitle)output.addSubtitleTrack(subtitle,{languageCode:'eng'});
  await output.start();
  await Promise.all([...copies.map(async({track,source})=>{
   const cfg=await track.getDecoderConfig();let first=true;
   for await(const packet of new EncodedPacketSink(track).packets()){await source.add(packet,first?{decoderConfig:cfg}:undefined);first=false;}
   source.close();
  }),...(subtitle?[(async()=>{await subtitle.add('WEBVTT\n\n00:00:02.300 --> 00:00:03.500\nORIGINAL GUARD TEST SUBTITLE\n\n');subtitle.close();})()]:[])]);
  await output.finalize();return Array.from(new Uint8Array(target.buffer!));
 }finally{input.dispose();}
};
window.verifyOutputGuard=async(file)=>{
 try{await verifyExportedMedia(file,'mp4',true,6,320,180);return 'accepted';}catch(e){return String(e);}
};
