'use strict';
// The same pure rules are exercised by Node and by the in-page observer.
const thirdRules=(()=>{
  function locate(s,t,r,w,h,hit){
    if(![s,t,r].every(a=>a && a.width>0 && a.height>0 && a.left>=0 && a.right<=w && a.top>=0 && a.bottom<=h))return null;
    if(Math.abs(s.left-t.left)>1 || Math.abs(s.width-t.width)>1)return null;
    const y=t.top+t.height/2;
    if(y<s.top||y>s.bottom||y<r.top||y>r.bottom)return null;
    return [.15,.25,.37,.49,.58,.63].every(f=>hit(s.left+f*s.width,y))?[s.left,s.width,y]:null;
  }
  function realMove(d){
    return d.input==='pointermove' && d.trusted===true && d.primary===true && d.samePointer===true &&
      d.focus==='seek' && (d.captured===true||d.held===true) && d.inRail===true &&
      d.ratio>.17 && d.ratio<.62 && d.preview===true && Math.abs(d.value-d.ratio)<=.003;
  }
  function pixel(row){
    if(!row || row.length<280*4)return null;
    let id=0;
    for(let i=0;i<9;i++){
      const at=(43+i*28)*4;
      if(row[at+3]!==255||(row[at+1]>64&&row[at+1]<192))return null;
      if(row[at+1]>=192)id|=1<<i;
    }
    return id<120?id:null;
  }
  function landed(a){
    return !!a && a.ready>=2 && !a.seeking && a.seekTrusted===true && a.focus==='seek' &&
      Number.isInteger(a.id) && a.id>=0 && a.id<120 && a.frames>a.releaseFrames &&
      Number.isFinite(a.frame) && Math.abs(a.frame-a.id/10)<.001 &&
      Number.isFinite(a.target) && Math.abs(a.target-7.56)<.04 &&
      Number.isFinite(a.seekTime) && Math.abs(a.seekTime-a.target)<.1 &&
      Math.abs(a.frame-a.target)<=.1 && Math.abs(a.clock-a.frame)<.2;
  }
  return {locate,realMove,pixel,landed};
})();
if(typeof module!=='undefined')module.exports=thirdRules;
