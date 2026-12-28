'use strict';
const fs=require('node:fs'),rules=require('./page/rules.js');
const env=r=>r.appActive&&r.keyWindow&&r.onScreen;
const usable=r=>env(r)&&r.data.focused&&r.data.visible==='visible'&&r.data.enabled;
const trusted=r=>r.data.trusted&&(!r.data.userActivationExposed||r.data.active);
const event=(r,e,p)=>r.kind==='web'&&r.data.event===e&&r.data.phase===p;
function check(rows){
    const p='key',next='return';
    const a=rows.findIndex(r=>r.data.element==='none'&&event(r,'key',p)&&r.data.expectedCommand===true);
    if(a<0)return {evidence:'missing'};
    const start=rows[a];
    const b=rows.findIndex((r,j)=>j>a&&r.kind==='web'&&r.data.phase===next);
    const part=rows.slice(a,b<0?undefined:b);
    const pos=(f,after=-1)=>part.findIndex((r,j)=>j>after&&f(r));
    const nativeIn=pos(r=>r.kind==='native-state'&&r.native==='in');
    const webIn=pos(r=>event(r,'dom-in',p)&&r.data.trusted&&r.data.element==='player');
    const screen=pos(r=>r.kind==='native-stable'&&r.native==='in'&&env(r)&&(!r.original||r.styleFull),nativeIn);
    const nativeOut=pos(r=>r.kind==='native-state'&&r.native==='out',nativeIn);
    const webOut=pos(r=>event(r,'dom-out',p)&&r.data.trusted&&r.data.element==='none',webIn);
    const restored=pos(r=>event(r,'settled',p)&&r.native==='out'&&r.original&&usable(r)&&r.data.element==='none',Math.max(webOut,nativeOut));
    const errors=part.filter(r=>['dom-error','failure','rejected','error','play-error'].includes(r.data.event)).map(r=>r.data.reason||r.data.name||r.data.event);
    const gesture=!!(trusted(start)&&usable(start)&&start.original&&start.native==='out');
    const cycle=gesture&&nativeIn>=0&&webIn>=0&&screen>nativeIn&&nativeOut>screen&&webOut>webIn&&restored>webOut&&errors.length===0;
      const exit=pos(r=>event(r,'key',p)&&r.data.expectedCommand===true&&r.data.phase==='key'&&r.data.target==='seek'&&r.data.element==='player'&&r.native==='in'&&trusted(r)&&usable(r),nativeIn);
      const drag=rows.slice(0,a).some(r=>event(r,'pointer-up',p)&&r.data.trusted&&r.data.focus==='seek');
      const after=rows.slice(a+Math.max(0,restored)+1);
      const k=after.findIndex(r=>event(r,'key','return')&&r.data.expectedCommand===true&&r.data.phase==='return'&&r.data.focus==='seek'&&trusted(r)&&usable(r));
      const changed=k>=0&&after.slice(k+1).some(r=>event(r,'handled','return')&&r.data.expectedCommand===true&&r.data.phase==='return'&&r.data.prevented&&r.data.changed&&r.data.focus==='seek'&&r.data.paused!==after[k].data.paused);
      const decoded=part.some(r=>r.data.ready>=2&&Number.isFinite(r.data.frame));
      const noRefocus=!after.slice(0,k).some(r=>['focus','click','pointer-up'].includes(r.data.event));
      const shortcutRoundtrip=cycle&&drag&&start.data.focus==='seek'&&exit>nativeIn&&exit<webOut&&part[restored]?.data.focus==='seek'&&changed&&noRefocus&&decoded;
    return {cycle,window:screen>=0,focusAfter:part[restored]?.data.focus||null,
            exitF:exit>=0,kChanged:changed,noRefocus,shortcutRoundtrip};
}
function judge(rows){
 if(rows.some(r=>r.data&&('key' in r.data||'code' in r.data)))throw Error('Unexpected raw input field');
 const key=check(rows);
 const all=kind=>rows.filter(r=>r.kind===kind);
 const web=ev=>all('web').filter(r=>r.data.event===ev);
 const active=r=>!!(r?.appActive&&r.keyWindow&&r.onScreen);
 const visible=r=>active(r)&&r.data.focused&&r.data.visible==='visible';
 const trusted=r=>r?.data?.trusted===true;
 const trace=all('drag-evidence');
 const drag=trace.filter(r=>['pointerdown','pointermove','pointerup'].includes(r.data.input));
 const begin=drag[0],end=drag.at(-1);
 const index=r=>rows.indexOf(r);
 const inOrder=(...args)=>args.every((r,i)=>index(r)>=0&&(!i||index(r)>index(args[i-1])));
 const geometry=all('geometry')[0];
 const move=drag.slice(1,-1).find(r=>rules.realMove(r.data));
 const movement=!!(geometry&&geometry.data.width>0&&drag.length>=3&&begin.data.input==='pointerdown'&&
   begin.data.held&&Math.abs(begin.data.ratio-.15)<=.005&&end.data.input==='pointerup'&&Math.abs(end.data.ratio-.63)<=.005&&
   end.data.x>begin.data.x+20&&end.data.focus==='seek'&&drag.every(r=>trusted(r)&&active(r)&&r.data.primary&&
      r.data.samePointer&&r.data.inRail&&r.data.width===geometry.data.width)&&
   drag.slice(1,-1).every(r=>rules.realMove(r.data))&&inOrder(geometry,begin,move,end)&&
   trace.some(r=>r.data.input==='observed-move'&&r.data.trusted&&r.data.x===move.data.x&&inOrder(begin,r,move))&&
   drag.filter(r=>r.data.input==='pointerdown').length===1&&!trace.some(r=>r.data.fail));
 const focus=web('focus').find(r=>r.data.target==='seek'&&r.data.focus==='seek');
 const seeked=web('seeked')[0],land=all('after-drag')[0],proof=land?.data.landing;
 const fsIn=web('dom-in')[0],fsOut=web('dom-out')[0],back=web('settled')[0];
 const [enter,exit,k]=web('key'),beforeK=all('before-k')[0];
 const up=web('pointer-up').find(r=>r.data.focus==='seek'&&trusted(r));
 const ready=!!(movement&&trusted(seeked)&&visible(seeked)&&seeked.data.focus==='seek'&&proof&&
    rules.landed(proof)&&end.data.releaseFrames===proof.releaseFrames&&end.data.target===proof.target&&
    Math.abs(seeked.data.time-proof.seekTime)<.001&&Math.abs(end.data.ratio*12-proof.target)<.001&&
    active(land)&&land.data.focus==='seek'&&land.data.frames>=proof.frames&&Number.isFinite(land.data.frame)&&
    inOrder(begin,focus,move,end,up,seeked,land,enter)&&web('seeked').length===1);
 const inside=all('inside')[0],cmd=all('local-key');
 const frames=!!(ready&&all('inside').length===1&&active(inside)&&inside.native==='in'&&inside.data.full==='player'&&
   inside.data.focus==='seek'&&inside.data.ready>=2&&Number.isFinite(inside.data.frame)&&inside.data.frames>land.data.frames&&
   fsOut?.data.ready>=2&&Number.isFinite(fsOut.data.frame)&&Number.isFinite(back?.data.frame)&&
   beforeK?.data.frames>inside.data.frames&&beforeK.data.focus==='seek');
 const sequence=cmd.map(r=>r.data.matched===true?r.data.testStep:-1).join(',')==='7,8,9'&&
    all('native-state').map(r=>r.native).join(',')==='entering,in,exiting,out'&&
    inOrder(land,cmd[0],enter,fsIn,inside,cmd[1],exit,fsOut,back,beforeK,cmd[2],k)&&
    web('key').length===3&&web('dom-in').length===1&&web('dom-out').length===1&&
    [enter,exit,k].every(r=>visible(r)&&trusted(r)&&r.data.target==='seek'&&r.data.focus==='seek'&&r.data.expectedCommand)&&
    web('handled').some(r=>r.data.phase==='return'&&r.data.expectedCommand&&r.data.changed&&r.data.prevented&&visible(r)&&inOrder(k,r))&&
    !rows.slice(index(fsOut)+1,index(k)).some(r=>r.kind==='local-mouse'||r.kind==='drag-evidence');
 const finished=rows.at(-1)?.kind==='finish'&&rows.at(-1)?.data.timeout===false&&rows.at(-1)?.ms<25000&&
     rows.at(-2)?.kind==='sequence-ended'&&all('abort').length===0&&all('origin')[0]?.data.physical===false&&
     web('mounted').some(r=>r.data.phase==='key'&&r.data.sameRoot&&r.data.sameVideo)&&web('playing').some(trusted)&&!web('failure').length;
 const passed=!!(movement&&ready&&frames&&sequence&&finished&&key?.cycle&&key?.shortcutRoundtrip);
 return {scope:'third-only',movement,ready,frames,sequence,finished,keys:key,passed,
    abort:all('abort')[0]?.data.reason};
}
function stages(rows){
  const of=k=>rows.filter(r=>r.kind===k), first=k=>of(k)[0], pos=r=>rows.indexOf(r);
  const ordered=(...items)=>items.every((r,i)=>pos(r)>=0&&(!i||pos(items[i-1])<pos(r)));
  const launch=first('launch-ready'),page=first('navigation-finished'),win=first('window-ready');
  const request=first('activation-request'),returned=first('activation-return'),already=first('already-active');
  const armed=first('input-ready'),input=rows.find(r=>r.kind==='local-mouse'||r.kind==='local-key');
  const ready=!!(launch?.data.responderAccepted&&win?.data.ordered&&win.data.attached&&win.original&&win.onScreen&&
                ordered(launch,win)&&ordered(page,win));
  const single=!!(ready&&[request,returned,already].filter(Boolean).every(r=>of(r.kind).length===1)&&
      (already?(!request&&!returned&&already.appActive&&ordered(win,already,armed)):
       (!win.appActive&&returned?.data.returnType==='void'&&ordered(win,request,returned,armed))));
  const before=input?rows.slice(0,pos(input)):rows;
  const app=before.some(r=>r.appActive&&(r.kind==='app-active'||r.kind==='already-active'||r.kind==='activation-return'));
  const key=before.some(r=>r.kind==='window'&&r.data.notification==='NSWindowDidBecomeKeyNotification'&&r.original&&r.keyWindow);
  const state=before.filter(r=>r.kind==='page-state').at(-1);
  const focused=r=>!!(r?.appActive&&r.keyWindow&&r.original&&r.onScreen&&r.native==='out');
  const documentReady=!!(state?.data.visible&&state.data.focused&&ordered(state,armed,input));
  const complete=!!(single&&app&&key&&documentReady&&focused(armed)&&armed.data.visible&&armed.data.focused&&
    of('input-ready').length===1&&focused(input)&&input.kind==='local-mouse'&&input.data.type===1&&
    !before.some(r=>r.kind==='abort'||r.kind==='app-inactive'||r.data.notification==='NSWindowDidResignKeyNotification'));
  return {ready,requests:of('activation-request').length,returned:!!returned,alreadyActive:!!already,
    app,key,pageVisible:state?.data.visible===true,pageFocused:state?.data.focused===true,documentReady,inputSeen:!!input,complete};
}

// Only fresh, guest-local events count. Never emit arbitrary strings or raw records.
const files=fs.readdirSync('.').filter(n=>/^third-[a-f0-9-]+\.jsonl$/i.test(n));
if(files.length!==1){console.log('Missing or ambiguous guest trace');process.exit(1)}
let rows;
try { rows=fs.readFileSync(files[0],'utf8').trim().split('\n').map(line=>JSON.parse(line)); }
catch { console.log('Incomplete guest trace');process.exit(1) }
const start=stages(rows),result=judge(rows),k=result.keys;
const num=x=>Number.isFinite(x)?Number(x.toFixed(3)):null;
const times=kind=>rows.filter(r=>r.kind===kind).map(r=>num(r.ms));
const web=event=>rows.filter(r=>r.kind==='web'&&r.data.event===event).map(r=>num(r.ms));
const proof=rows.find(r=>r.kind==='after-drag')?.data.landing;
const drag=rows.filter(r=>r.kind==='drag-evidence'&&['pointerdown','pointermove','pointerup'].includes(r.data.input));
const recovered=process.argv[2]==='0';
const pass=recovered&&start.complete&&result.passed;
const categories=['outside-input','no-progress','initial-key-lost','page-focus-lost','inactive','deactivated',
  'release-without-proven-move','unreadable-frame','dom-error','lost-focus-after-drag','lost-seek-in-fullscreen','lost-focus-after-exit'];
const receipt={
  passed:pass,recovered,scope:'v2.2.3, Intel macOS 15 hosted WKWebView, application-local automation, third only',
  startup:start,abort:categories.includes(result.abort)?result.abort:result.abort?'other':null,
  drag:result.movement,ratios:drag.map(r=>num(r.data.ratio)),target:num(proof?.target),frameId:num(proof?.id),
  frameSeconds:num(proof?.frame),seekSeconds:num(proof?.seekTime),landingVerified:result.ready,
  webInMs:web('dom-in'),webOutMs:web('dom-out'),keyMs:web('key'),
  nativeInMs:rows.filter(r=>r.kind==='native-state'&&r.native==='in').map(r=>num(r.ms)),
  nativeOutMs:rows.filter(r=>r.kind==='native-state'&&r.native==='out').map(r=>num(r.ms)),
  stableWindow:k.window===true,focusReturned:k.focusAfter==='seek',exitF:k.exitF===true,
  noClickOrRefocus:k.noRefocus===true,toggledK:k.kChanged===true,frames:result.frames,
  roundtrip:k.shortcutRoundtrip===true,sequence:result.sequence,finished:result.finished,finishMs:times('finish')
};
console.log(JSON.stringify(receipt));
if(!pass)process.exitCode=1;
