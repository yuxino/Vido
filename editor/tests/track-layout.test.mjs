import {test} from 'node:test';
import assert from 'node:assert/strict';
import {scanTrackLayout} from '../src/track-layout.ts';
const bytes=(...p)=>Buffer.concat(p);
function box(type,...parts){const data=bytes(...parts),head=Buffer.alloc(8);head.writeUInt32BE(data.length+8);head.write(type,4);return bytes(head,data);}
function track(handler){return box('trak',box('mdia',box('hdlr',Buffer.alloc(8),Buffer.from(handler))));}
const iso=(...children)=>new Blob([box('ftyp',Buffer.from('isom')),box('moov',...children),box('mdat',Buffer.alloc(5))]);
test('ISO declaration count is independent of the demuxer',async()=>{
 assert.deepEqual(await scanTrackLayout(iso(track('vide'),track('soun'))),{container:'isobmff',video:1,audio:1});
 for(const type of ['text','sbtl','subt','clcp','tmcd','meta','hint','xxxx']){
  await assert.rejects(scanTrackLayout(iso(track('vide'),track(type))),/track/);
 }
 await assert.rejects(scanTrackLayout(iso(track('vide'),track('soun'),track('soun'))),/multiple/);
 await assert.rejects(scanTrackLayout(iso(track('vide'),box('udta',box('meta',Buffer.alloc(4),box('ilst',box('covr',Buffer.from([1]))))))),/cover art/);
 await assert.rejects(scanTrackLayout(new Blob([box('moov',box('trak',box('mdia')))])),/safely verify/);
});
const id=(n)=>Buffer.from(n.toString(16).padStart(n<=255?2:n<=65535?4:n<=0xffffff?6:8,'0'),'hex');
function size(n){if(n<127)return Buffer.from([128+n]);if(n<16383){const b=Buffer.alloc(2);b.writeUInt16BE(0x4000+n);return b}throw new Error('test size');}
function ebml(type,...parts){const data=bytes(...parts);return bytes(id(type),size(data.length),data);}
const entry=type=>ebml(0xae,ebml(0x83,Buffer.from([type])));
const header=ebml(0x1a45dfa3);
const unknownCluster=bytes(id(0x1f43b675),Buffer.from([0xff]),ebml(0xe7,Buffer.from([0])),ebml(0xa3,Buffer.from([1,2,3])));
const mat=(...parts)=>new Blob([header,bytes(id(0x18538067),Buffer.from([0xff]),...parts)]);
test('EBML rejects actual declared subtitle/unknown tracks and attached files, including after unknown-size clusters',async()=>{
 const tracks=ebml(0x1654ae6b,entry(1),entry(2));
 assert.deepEqual(await scanTrackLayout(mat(tracks,unknownCluster,ebml(0x1c53bb6b))),{container:'matroska',video:1,audio:1});
 await assert.rejects(scanTrackLayout(mat(ebml(0x1654ae6b,entry(1),entry(17)))),/subtitle/);
 await assert.rejects(scanTrackLayout(mat(ebml(0x1654ae6b,entry(1),entry(33)))),/unsupported/);
 await assert.rejects(scanTrackLayout(mat(tracks,unknownCluster,ebml(0x1941a469))),/attachments/);
 await assert.rejects(scanTrackLayout(mat(tracks,ebml(0x1043a770))),/chapter/);
 await assert.rejects(scanTrackLayout(mat(tracks,bytes(id(0x1f43b675),Buffer.from([0xff]),ebml(0x99)))),/safely verify/);
});
