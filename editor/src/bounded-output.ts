// Random-write memory target with an explicit upper bound. No whole-source
// ArrayBuffer; large outputs are rejected before allocating an unbounded buffer.
export class BoundedOutput {
 private readonly pageSize:number;
 private readonly limit:number;
 private readonly pages=new Map<number,Uint8Array<ArrayBuffer>>();
 private length=0;
 constructor(limit:number){this.limit=limit;this.pageSize=Math.min(1024*1024,limit);}
 write({data,position}:{data:Uint8Array<ArrayBuffer>;position:number}){
  if(!Number.isSafeInteger(position)||position<0||position+data.byteLength>this.limit)throw new Error('This export exceeds the 128 MB local output limit. Select a shorter range.');
  this.length=Math.max(this.length,position+data.byteLength);
  for(let offset=0;offset<data.byteLength;){
   const index=Math.floor((position+offset)/this.pageSize),inside=(position+offset)%this.pageSize;
   let page=this.pages.get(index);if(!page){page=new Uint8Array(this.pageSize);this.pages.set(index,page)}
   const size=Math.min(data.byteLength-offset,this.pageSize-inside);
   page.set(data.subarray(offset,offset+size),inside);offset+=size;
  }
 }
 takeBlob(mime:string){
  if(!this.length)throw new Error('No video data was produced.');
  const parts:Uint8Array<ArrayBuffer>[]=[];
  for(let i=0;i<Math.ceil(this.length/this.pageSize);i++)parts.push((this.pages.get(i)??new Uint8Array(this.pageSize)).subarray(0,Math.min(this.pageSize,this.length-i*this.pageSize)));
  const blob=new Blob(parts,{type:mime});
  // The Blob owns a snapshot. Drop the muxer pages before async verification.
  this.pages.clear();
  this.length=0;
  return blob;
 }
}
