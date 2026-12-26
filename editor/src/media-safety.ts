import {Input,BlobSource,MP4,QTFF,WEBM,MATROSKA,EncodedPacketSink,type InputTrack,type InputVideoTrack,type InputAudioTrack} from 'mediabunny';
import {scanTrackLayout} from './track-layout';
import type {OutputKind} from './model';
export const inputFor=(file:Blob)=>new Input({source:new BlobSource(file,{maxCacheSize:8*1024*1024}),formats:[MP4,QTFF,WEBM,MATROSKA]});
export async function verifiedTracks(file:Blob,input:Input){
 const layout=await scanTrackLayout(file);
 const tracks=await input.getTracks(),video=await input.getVideoTracks(),audio=await input.getAudioTracks();
 if(video.length!==layout.video||audio.length!==layout.audio||tracks.length!==layout.video+layout.audio||tracks.some(t=>t.type!=='video'&&t.type!=='audio')){
  throw new Error('The media parser could not enumerate every declared track. Studio will not silently remove tracks.');
 }
 return {layout,video,audio};
}
async function bounds(track:InputTrack){
 const [first,end]=await Promise.all([track.getFirstTimestampOrNull(),track.computeDurationOrNull()]);
 if(first===null||end===null||!Number.isFinite(first)||!Number.isFinite(end)||end<=first)throw new Error('A declared media track has no playable packets.');
 return {first,end};
}
export async function commonTimeline(video:InputVideoTrack[],audio:InputAudioTrack[]){
 const ranges=await Promise.all([...video,...audio].map(bounds));
 const first=Math.max(0,...ranges.map(r=>r.first));
 const last=Math.min(...ranges.map(r=>r.end));
 const sourceDuration=Math.max(...ranges.map(r=>r.end));
 if(last<=first)throw new Error('The video and audio tracks have no shared playable time range.');
 return {first,duration:last-first,sourceDuration};
}
async function hasMediaPacket(track:InputTrack){
 const {first,end}=await bounds(track);const start=Math.max(0,first);
 if(end<=start)return false;
 const sink=new EncodedPacketSink(track);
 // Inspect actual bytes, not declared track metadata or allocated outputs.
 const packet=await sink.getPacket((start+end)/2);
 return !!packet&&packet.data.byteLength>0&&packet.byteLength>0&&!packet.isMetadataOnly&&packet.timestamp+packet.duration>start;
}
export async function verifyExportedMedia(file:Blob,kind:OutputKind,expectedAudio:boolean,requestedDuration:number,width:number,height:number){
 if(!Number.isFinite(requestedDuration)||requestedDuration<=0||!Number.isFinite(width)||width<=0||!Number.isFinite(height)||height<=0)throw new Error('Invalid output verification requirements.');
 const input=inputFor(file);
 try{
  const {layout,video,audio}=await verifiedTracks(file,input);
  if(layout.container!==(kind==='mp4'?'isobmff':'matroska')||video.length!==1||audio.length!==(expectedAudio?1:0))throw new Error('The exported file does not contain all required tracks.');
  const expectedVideo=kind==='mp4'?'avc':'vp9',expectedAudioCodec=kind==='mp4'?'aac':'opus';
  if(await video[0].getCodec()!==expectedVideo||(audio.length&&await audio[0].getCodec()!==expectedAudioCodec))throw new Error('The exported file did not contain the requested codecs.');
  if(await video[0].getDisplayWidth()!==width||await video[0].getDisplayHeight()!==height)throw new Error('The exported video did not preserve the source display resolution.');
  const timeline=await commonTimeline(video,audio);
  for(const track of [...video,...audio])if(!await hasMediaPacket(track))throw new Error('An exported track has no nonempty playable media packets.');
  // Exact output lengths can differ by normal frame/packet granularity, but
  // neither disappearing tails nor a materially different duration is success.
  if(Math.abs(timeline.duration-requestedDuration)>.15||Math.abs(timeline.sourceDuration-requestedDuration)>.15)throw new Error('The exported media duration does not match the selected video range.');
 }finally{input.dispose();}
}
