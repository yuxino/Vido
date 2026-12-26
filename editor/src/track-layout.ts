// Enumerate container-level track declarations independently of the media
// engine: some demuxers expose only decodable audio/video tracks and silently
// ignore unsupported subtitles or attachments. Read headers, not video payload.
export type TrackLayout={container:'isobmff'|'matroska';video:number;audio:number};
const unsafe=()=>new Error('Cannot safely verify all media tracks in this file. No export was attempted.');
const unsupported=(kind:string)=>new Error('This file contains '+kind+'. Studio will not silently remove tracks or attachments. Use a copy containing one video track and optional audio.');
class Reader{
 private cachedStart=-1;
 private cached=new Uint8Array(0);
 private headers=0;
 readonly blob:Blob;
 constructor(blob:Blob){this.blob=blob;}
 count(){if(++this.headers>150000)throw unsafe();}
 async bytes(offset:number,length:number){
  if(!Number.isSafeInteger(offset)||!Number.isSafeInteger(length)||offset<0||length<0||offset+length>this.blob.size)throw unsafe();
  if(offset<this.cachedStart||offset+length>this.cachedStart+this.cached.length){
   this.cachedStart=offset;
   this.cached=new Uint8Array(await this.blob.slice(offset,Math.min(this.blob.size,offset+Math.max(65536,length))).arrayBuffer());
  }
  const slice=this.cached.subarray(offset-this.cachedStart,offset-this.cachedStart+length);
  if(slice.length!==length)throw unsafe();
  return slice;
 }
}
function u32(bytes:Uint8Array,offset=0){return new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength).getUint32(offset);}
function fourcc(bytes:Uint8Array,offset=0){return String.fromCharCode(...bytes.subarray(offset,offset+4));}
type IsoBox={type:string;data:number;end:number};
async function* isoBoxes(r:Reader,start:number,end:number):AsyncGenerator<IsoBox>{
 for(let pos=start;pos<end;){
  r.count();if(end-pos<8)throw unsafe();
  const head=await r.bytes(pos,8),type=fourcc(head,4);let size=u32(head),header=8;
  if(size===1){if(end-pos<16)throw unsafe();const ext=await r.bytes(pos+8,8);size=u32(ext)*4294967296+u32(ext,4);header=16;}
  if(size===0)size=end-pos;
  if(type==='uuid')header+=16;
  if(!Number.isSafeInteger(size)||size<header||size>end-pos)throw unsafe();
  yield{type,data:pos+header,end:pos+size};
  pos+=size;
 }
}
const isoItems=new Set(['covr','iinf','iloc','pitm','iprp','iref','idat']);
async function checkIsoMetadata(r:Reader,box:IsoBox,depth=0):Promise<void>{
 if(depth>6)throw unsafe();
 if(isoItems.has(box.type))throw unsupported('embedded media items or cover art');
 // ISO meta is a FullBox; older QuickTime metadata can be a normal box.
 // Distinguish by the FullBox version/flags field versus a child box size.
 let start=box.data;
 if(box.type==='meta'){
  if(box.end-start<4)throw unsafe();const marker=u32(await r.bytes(start,4));
  if(marker===0||marker===(1<<24))start+=4;
 }
 for await(const child of isoBoxes(r,start,box.end)){
  if(isoItems.has(child.type))throw unsupported('embedded media items or cover art');
  if(['udta','meta','ilst'].includes(child.type))await checkIsoMetadata(r,child,depth+1);
 }
}
async function readIsoTrack(r:Reader,track:IsoBox){
 let handler:string|null=null,mediaCount=0;
 for await(const child of isoBoxes(r,track.data,track.end)){
  if(child.type==='udta'||child.type==='meta')await checkIsoMetadata(r,child);
  if(child.type!=='mdia')continue;
  if(++mediaCount!==1)throw unsafe();
  for await(const media of isoBoxes(r,child.data,child.end)){
   if(media.type!=='hdlr')continue;
   if(handler!==null||media.end-media.data<12)throw unsafe();
   handler=fourcc(await r.bytes(media.data+8,4));
  }
 }
 if(handler==='vide')return 'video';
 if(handler==='soun')return 'audio';
 if(handler===null)throw unsafe();
 throw unsupported(['text','subt','sbtl','clcp'].includes(handler)?'a subtitle or caption track':'an unsupported non-audio/video track');
}
async function scanIso(r:Reader):Promise<TrackLayout>{
 const out:TrackLayout={container:'isobmff',video:0,audio:0};let movieCount=0;
 for await(const box of isoBoxes(r,0,r.blob.size)){
  if(box.type==='meta'||box.type==='udta')await checkIsoMetadata(r,box);
  if(box.type!=='moov')continue;
  if(++movieCount!==1)throw unsafe();
  for await(const child of isoBoxes(r,box.data,box.end)){
   if(child.type==='trak')out[await readIsoTrack(r,child)]++;
   if(child.type==='meta'||child.type==='udta')await checkIsoMetadata(r,child);
  }
 }
 if(movieCount!==1||!out.video)throw unsafe();
 return out;
}
const EBML=0x1a45dfa3,SEGMENT=0x18538067,TRACKS=0x1654ae6b,TRACK=0xae,TYPE=0x83,CLUSTER=0x1f43b675,ATTACHMENTS=0x1941a469,CHAPTERS=0x1043a770,VOID=0xec,CRC=0xbf;
const segmentChildren=new Set([0x114d9b74,0x1549a966,TRACKS,CLUSTER,0x1c53bb6b,ATTACHMENTS,CHAPTERS,0x1254c367,0x1b538667]);
const clusterChildren=new Set([0xe7,0x5854,0xa7,0xab,0xa3,0xa0,0xaf,VOID,CRC]);
function vintLength(first:number,max:number){let n=1,mask=0x80;while(n<=max&&!(first&mask)){n++;mask>>=1;}if(n>max)throw unsafe();return {n,mask};}
type Element={id:number;data:number;end:number|null};
async function ebmlElement(r:Reader,pos:number,end:number):Promise<Element>{
 r.count();if(pos>=end)throw unsafe();
 const prefix=await r.bytes(pos,1);const idLen=vintLength(prefix[0],4).n;
 if(pos+idLen>=end)throw unsafe();
 const idData=await r.bytes(pos,idLen);let id=0;for(const b of idData)id=id*256+b;
 const sizePos=pos+idLen;const sizeHead=(await r.bytes(sizePos,1))[0],{n,mask}=vintLength(sizeHead,8);
 if(sizePos+n>end)throw unsafe();
 const encoded=await r.bytes(sizePos,n);let size=BigInt(encoded[0]&~mask);
 for(let i=1;i<n;i++)size=(size<<8n)+BigInt(encoded[i]);
 const data=sizePos+n;
 if(size===(1n<<BigInt(7*n))-1n)return{id,data,end:null};
 if(size>BigInt(end-data))throw unsafe();
 return{id,data,end:data+Number(size)};
}
async function readEbmlTrack(r:Reader,entry:Element){
 if(entry.end===null)throw unsafe();
 let type:number|null=null;
 for(let pos=entry.data;pos<entry.end;){
  const element=await ebmlElement(r,pos,entry.end);
  if(element.end===null)throw unsafe();
  if(element.id===TYPE){
   if(type!==null||element.end-element.data<1||element.end-element.data>8)throw unsafe();
   const bytes=await r.bytes(element.data,element.end-element.data);let value=0n;for(const b of bytes)value=value*256n+BigInt(b);
   if(value>255n)throw unsupported('an unknown track');type=Number(value);
  }
  // AttachmentLink is deprecated but can refer to an embedded attachment.
  if(element.id===0x7446)throw unsupported('an attached file referenced by a track');
  pos=element.end;
 }
 if(type===1)return 'video';if(type===2)return 'audio';
 if(type===null)throw unsafe();
 throw unsupported(type===17?'a subtitle track':'an unsupported non-audio/video track');
}
async function readTracks(r:Reader,element:Element,out:TrackLayout){
 if(element.end===null)throw unsafe();
 for(let pos=element.data;pos<element.end;){
  const child=await ebmlElement(r,pos,element.end);if(child.end===null)throw unsafe();
  if(child.id===TRACK)out[await readEbmlTrack(r,child)]++;
  else if(child.id!==VOID&&child.id!==CRC)throw unsafe();
  pos=child.end;
 }
}
// Screen-recorded WebM may contain a Cluster of unknown size. Walk only its
// direct child headers until a known Segment-level sibling; skip blocks by size.
async function skipUnknownCluster(r:Reader,pos:number,end:number):Promise<number>{
 while(pos<end){
  const child=await ebmlElement(r,pos,end);
  if(segmentChildren.has(child.id))return pos;
  if(!clusterChildren.has(child.id)||child.end===null)throw unsafe();
  pos=child.end;
 }
 return pos;
}
async function scanMatroska(r:Reader):Promise<TrackLayout>{
 const out:TrackLayout={container:'matroska',video:0,audio:0};let headerCount=0,segmentCount=0,trackCount=0;
 for(let pos=0;pos<r.blob.size;){
  const element=await ebmlElement(r,pos,r.blob.size);
  if(element.id===EBML){if(++headerCount!==1||element.end===null)throw unsafe();}
  else if(element.id===SEGMENT){
   if(headerCount!==1||++segmentCount!==1)throw unsafe();
   const end=element.end??r.blob.size;
   for(let childPos=element.data;childPos<end;){
    const child=await ebmlElement(r,childPos,end);
    if(child.id===ATTACHMENTS)throw unsupported('embedded attachments');
    if(child.id===CHAPTERS)throw unsupported('chapter information that cannot be retained');
    if(child.id===TRACKS){if(++trackCount!==1)throw unsafe();await readTracks(r,child,out);}
    if(child.id===CLUSTER&&child.end===null){childPos=await skipUnknownCluster(r,child.data,end);continue;}
    if(child.end===null||(!segmentChildren.has(child.id)&&child.id!==VOID&&child.id!==CRC))throw unsafe();
    childPos=child.end;
   }
  }else if(element.id!==VOID&&element.id!==CRC)throw unsafe();
  if(element.end===null){if(element.id!==SEGMENT)throw unsafe();break;}
  pos=element.end;
 }
 if(headerCount!==1||segmentCount!==1||trackCount!==1||!out.video)throw unsafe();
 return out;
}
export async function scanTrackLayout(blob:Blob):Promise<TrackLayout>{
 const r=new Reader(blob);
 if(blob.size<8)throw unsafe();
 const first=u32(await r.bytes(0,4));
 const layout=first===EBML?await scanMatroska(r):await scanIso(r);
 if(layout.video!==1||layout.audio>1)throw unsupported('multiple video or audio tracks');
 return layout;
}
