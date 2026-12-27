const port=Number(process.env.MASK_PORT || 8174);
if(!Number.isInteger(port)||port<1||port>65535)throw Error('Invalid local port');
const url='http://127.0.0.1:'+port+'/';
const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({channel:'chrome'});
 try {
 const p=await browser.newPage();
 p.setDefaultTimeout(45000);
 const errors=[];
 p.on('pageerror',error=>errors.push(error.message));
 p.on('console',m=>{if(m.type()==='error')console.log(m.text())});
 const external=[];
 p.on('request',r=>{if(!r.url().startsWith(url) && !r.url().startsWith('blob:'))external.push(r.url())});
 await p.goto(url);
 const regression=await p.evaluate(()=>{
   let tracks=[];
   for (const [i,score] of [.61,.92,.64].entries()) {
     tracks=trackFrame(tracks,[{x:10+i,y:10,w:32,h:45,score},
       {x:150,y:10,w:30,h:45,score:.66}],i*interval);
   }
   return tracks.filter(confirmedTrack).map(t=>t.keys.map(k=>k.x));
 });
 assert.deepEqual(regression,[[10,11,12]]);
 // Simulate an unavailable native video image during initialization.
 await p.evaluate(()=>{
   const original=CanvasRenderingContext2D.prototype.drawImage;
   CanvasRenderingContext2D.prototype.drawImage=function(source,...args) {
     if (!(source instanceof HTMLVideoElement)) return original.call(this,source,...args);
   };
 });
 await p.setInputFiles('#file',process.argv[2]);
 await p.waitForSelector('#editor:not([hidden]) #timeline:not([hidden])');
 assert.ok(await p.isDisabled('#save'));
 const unexpected=[];
 const onDownload=()=>unexpected.push('unreviewed export');
 p.on('download',onDownload);
 await p.evaluate(()=>exportVideo());
 p.off('download',onDownload);
 assert.deepEqual(unexpected,[]);
 assert.ok(await p.isDisabled('#save'));
 await p.check('#reviewed');
 assert.ok(await p.isEnabled('#save'));
 async function checkFrame(time) {
   const matches=await p.evaluate(async t=>{
     const expected=await clip.sink.getCanvas(t);
     const pixels=c=>c.getContext('2d').getImageData(0,0,c.width,c.height).data;
     const reference=pixels(expected.canvas);
     return clip.displayTime===expected.timestamp &&
       pixels(photo).every((value,i)=>value===reference[i]) &&
       JSON.stringify(masks)===JSON.stringify(boxesAt(clip.tracks,expected.timestamp));
   },time);
   assert.ok(matches,'Preview and masks should match the decoded frame');
 }
 await checkFrame(0);
 console.log(await p.evaluate(()=>clip.tracks.map(t=>[t.keys.length,t.keys[0].x,t.keys.at(-1).x])));
 assert.ok(await p.evaluate(()=>clip.tracks.some(track=>track.keys.length>=10 &&
   Math.abs(track.keys[0].x-track.keys.at(-1).x)>80)));
 assert.equal(await p.evaluate(()=>clip.tracks.length),1);
 await p.focus('#keyboard summary');
 await p.keyboard.press('Enter');
 await p.focus('#toggleMask');
 await p.keyboard.press('Enter');
 assert.ok(!await p.isChecked('#reviewed'));
 assert.ok(await p.isEnabled('#reviewed'));
 await p.click('#undo');
 await p.locator('#keyboard summary').click();
 await p.check('#reviewed');
 const canvas=p.locator('canvas');
 const {x,y,width,height}=await canvas.boundingBox();
 const hit=await p.evaluate(()=>({x:masks[0].x+masks[0].w/2,y:masks[0].y+masks[0].h/2}));
 await p.mouse.click(x+hit.x*width/480,y+hit.y*height/480);
 assert.deepEqual(await p.evaluate(()=>clip.frames.map(t=>boxesAt(clip.tracks,t)[0].visible)),
   [true,...Array(29).fill(false)]);
 assert.ok(await p.isDisabled('#save'));
 assert.ok(!await p.isChecked('#reviewed'));
 assert.ok(await p.isEnabled('#reviewed'));
 // The exported pixels must follow the selection, including the last frame.
 await checkFrame(0);
 await p.check('#reviewed');
 const rendered=p.waitForEvent('download');
 await p.click('#save');
 const revealedPath=process.argv[3]+'.selected.webm';
 await (await rendered).saveAs(revealedPath);
 const selected=await p.evaluate(async data=>{
   const mb=await import('./vendor/mediabunny.min.mjs');
   const output=new mb.Input({formats:mb.ALL_FORMATS,source:new mb.BufferSource(Uint8Array.fromBase64(data))});
   try {
     const sink=new mb.CanvasSink(await output.getPrimaryVideoTrack());
     const changes=[];
     for await (const sample of sink.canvases()) {
       const i=changes.length;
       const original=(await clip.sink.getCanvas(clip.frames[i]+.000001)).canvas;
       const region=c=>c.getContext('2d').getImageData(100+6*i,165,96,100).data;
       const before=region(original),after=region(sample.canvas);
       changes.push(before.reduce((n,v,j)=>n+Math.abs(v-after[j]),0)/before.length);
     }
     return changes;
   } finally {output.dispose()}
 },require('node:fs').readFileSync(revealedPath).toString('base64'));
 assert.equal(selected.length,30);
 assert.ok(selected[0]<6 && selected.slice(1).every(error=>error>10), JSON.stringify(selected));
 console.log('Only the selected frame was revealed in the exported WebM');
 await p.click('#undo');
 assert.ok(await p.isDisabled('#save'));
 await p.click('#play');
 await p.waitForFunction(()=>clip.video.currentTime>.1);
 await p.click('#play');
 async function seekTo(t) {
   await p.locator('#time').evaluate((el,t)=>{el.value=t;el.dispatchEvent(new Event('input'))},t);
   await p.waitForFunction(()=>!clip.video.seeking && !get('frame').inert);
 }
 async function drag(left) {
   await canvas.scrollIntoViewIfNeeded();
   const {x,y}=await canvas.boundingBox();
   await p.mouse.move(x+left,y+10);
   await p.mouse.down();
   await p.mouse.move(x+left+65,y+80);
   await p.mouse.up();
 }
 await seekTo(1.9);
 await checkFrame(1.9);
 await seekTo(0);
 await checkFrame(0);
 await p.click('#next');
 await p.waitForFunction(()=>!clip.video.seeking && !get('frame').inert && frameIndex(clip)===1);
 await p.click('#back');
 await p.waitForFunction(()=>!clip.video.seeking && !get('frame').inert && frameIndex(clip)===0);
 await drag(10);
 await seekTo(1);
 await p.click('#move');
 await drag(110);
 await seekTo(.5);
 assert.ok(await p.evaluate(()=>Math.abs(masks.at(-1).x*canvas.clientWidth/canvas.width-60)<6));
 await seekTo(1.5);
 await p.click('#end');
 assert.ok(await p.evaluate(()=>!masks.some(m=>m.track.name)));
 const download=async path=>{
   assert.ok(await p.isDisabled('#save'));
   await p.check('#reviewed');
   const done=p.waitForEvent('download');
   await p.click('#save');
   await (await done).saveAs(path);
 };
 await download(process.argv[3]);
 const bytes=require('node:fs').readFileSync(process.argv[3]).toString('base64');
 const stats=await p.evaluate(async bytes=>{
   const mb=await import('./vendor/mediabunny.min.mjs');
   const output=new mb.Input({formats:mb.ALL_FORMATS,source:new mb.BufferSource(Uint8Array.fromBase64(bytes))});
   const decoded=new mb.CanvasSink(await output.getPrimaryVideoTrack());
   const originals=new mb.CanvasSink(await clip.input.getPrimaryVideoTrack());
   const c=document.createElement('canvas');
   c.width=c.height=480;
   const g=c.getContext('2d',{willReadFrequently:true});
   let frames=0,maxError=0,minChange=Infinity,covered=0,lastCovered=false;
   // Independent oracle from the synthetic actor, not the detector output.
   // Count a frame only if the automatic mask covers the central face area.
   for await(const f of decoded.canvases()) {
     const raw=(await originals.getCanvas(f.timestamp+.002)).canvas;
     const regions=boxesAt(clip.tracks,f.timestamp);
     const center=148+6*frames;
     lastCovered=regions.filter(b=>!b.track.name).length===1 && regions.some(b=>!b.visible && !b.track.name &&
       b.x<=center-48 && b.x+b.w>=center+48 && b.y<=165 && b.y+b.h>=265);
     if(lastCovered)covered++;
     const box=regions[0];
     const read=context=>context.getImageData(box.x,box.y,box.w,box.h).data;
     g.drawImage(raw,0,0);
     const before=read(g);
     paint(raw,regions,g,c);
     const expected=read(g);
     g.drawImage(f.canvas,0,0);
     const actual=read(g);
     const error=data=>data.reduce((n,v,i)=>n+Math.abs(v-actual[i]),0)/data.length;
     maxError=Math.max(maxError,error(expected));
     minChange=Math.min(minChange,error(before));
     frames++;
   }
   return {frames,covered,lastCovered,maxError,minChange,silent:!(await output.getPrimaryAudioTrack())};
 },bytes);
 console.log(stats);
 assert.equal(stats.frames,30);
 assert.equal(stats.covered,30);
 assert.ok(stats.lastCovered);
 assert.ok(stats.silent && stats.maxError<10 && stats.minChange>5);
 await p.check('#reviewed');
 await p.check('#audio');
 const audioPath=process.argv[3]+'.audio.webm';
 await download(audioPath);
 const audioBytes=require('node:fs').readFileSync(audioPath).toString('base64');
 assert.equal(await p.evaluate(async bytes=>{
   const mb=await import('./vendor/mediabunny.min.mjs');
   const output=new mb.Input({formats:mb.ALL_FORMATS,source:new mb.BufferSource(Uint8Array.fromBase64(bytes))});
   try {return (await output.getPrimaryAudioTrack())?.codec}
   finally {output.dispose()}
 },audioBytes),'opus');
 assert.ok(await p.isDisabled('#save'));
 await p.check('#reviewed');
 await p.setInputFiles('#file',process.argv[2]);
 await p.waitForSelector('#editor:not([hidden]) #timeline:not([hidden])');
 assert.ok(!await p.isChecked('#reviewed'));
 assert.ok(!await p.isChecked('#audio'));
 assert.ok(await p.isDisabled('#save'));
 // Check the independent photo detector on the first synthetic frame as well.
 const still=await p.evaluate(async()=> (await clip.sink.getCanvas(0)).canvas.toDataURL().split(',')[1]);
 await p.check('#reviewed');
 await p.setInputFiles('#file',{name:'actor.png',mimeType:'image/png',buffer:Buffer.from(still,'base64')});
 await p.waitForSelector('#editor:not([hidden]) #photoHelp:not([hidden])');
 assert.ok(await p.isDisabled('#save'));
 assert.ok(!await p.isChecked('#reviewed'));
 const photoRegions=await p.evaluate(()=>masks);
 assert.equal(photoRegions.length,1);
 const region=photoRegions[0];
 assert.ok(!region.visible && region.x<=100 && region.x+region.w>=196 &&
   region.y<=165 && region.y+region.h>=265);
 console.log('Photo detector: one synthetic target covered, no extra boxes');
 // Reject oversized inputs before decoding, then recover on the next load.
 await p.evaluate(()=>load({type:'video/mp4',size:100*1024*1024+1}));
 assert.match(await p.textContent('#status'),/Clip too large/);
 assert.ok(await p.isDisabled('#save'));
 assert.ok(await p.isEnabled('#choose'));
 // Only frame 1 contains a target. The original six-sample scan missed it.
 await p.setInputFiles('#file',process.argv[4]);
 await p.waitForSelector('#editor:not([hidden]) #timeline:not([hidden])');
 const shortTarget=await p.evaluate(()=>boxesAt(clip.tracks,clip.frames[1]).some(b=>
   !b.visible && b.x<=106 && b.x+b.w>=202 && b.y<=165 && b.y+b.h>=265));
 assert.equal(shortTarget,true,'A brief face must be covered even between old scan times');
 const shortPath=process.argv[3]+'.brief.webm';
 await download(shortPath);
 const brief=await p.evaluate(async data=>{
   const mb=await import('./vendor/mediabunny.min.mjs');
   const output=new mb.Input({formats:mb.ALL_FORMATS,source:new mb.BufferSource(Uint8Array.fromBase64(data))});
   try {
     const frame=await new mb.CanvasSink(await output.getPrimaryVideoTrack()).getCanvas(.07);
     const original=await clip.sink.getCanvas(.07);
     const region=c=>c.getContext('2d').getImageData(106,165,96,100).data;
     const before=region(original.canvas), after=region(frame.canvas);
     const {detectVideo}=await import('./video-detector.js');
     return {original:(await detectVideo(original.canvas)).length,
       output:(await detectVideo(frame.canvas)).length,
       change:before.reduce((sum,v,i)=>sum+Math.abs(v-after[i]),0)/before.length};
   } finally {output.dispose()}
 },require('node:fs').readFileSync(shortPath).toString('base64'));
 assert.ok(brief.original>0 && brief.output===0 && brief.change>5);
 console.log('Brief appearance masked in the exported frame',brief);
 // Two different pixel patterns with the same RGB mean and geometry must
 // never transfer a selection. Exercise scan, controller and rendering together.
 const sameTone=await p.evaluate(async()=>{
   const times=clip.frames.slice(0,3);
   class Packets {async *packets(){for(const timestamp of times)yield {timestamp}}}
   const state={sink:{async *canvases(){
     for(const [i,timestamp] of times.entries()){
       const canvas=document.createElement('canvas');
       canvas.width=canvas.height=100;
       const g=canvas.getContext('2d');
       g.fillStyle=i?'rgb(20,100,180)':'rgb(180,100,20)';
       g.fillRect(0,0,100,100);
       yield {canvas,timestamp};
     }
   }}};
   state.tracks=[];
   await scanFrames(state,null,{EncodedPacketSink:Packets},async()=>[
     {x:30,y:30,width:30,height:30,right:60,bottom:60,score:.99}
   ]);
   const track=state.tracks[0];
   clip.tracks=state.tracks;
   clip.displayTime=times[0];
   preview(clip);
   toggleTrack(track);
   const visible=()=>times.map(t=>boxesAt(clip.tracks,t)[0].visible);
   const first=visible();
   clip.displayTime=times[2];
   preview(clip);
   toggleTrack(track);
   return {first,last:visible(),tones:track.keys.map(k=>k.tone),restricted:track.restricted};
 });
 assert.deepEqual(sameTone,{first:[true,false,false],last:[false,false,true],tones:[100,100,100],restricted:false});
 // Replay an interrupted match in the actual UI without permitting a whole-track reveal.
 const restricted=await p.evaluate(()=>{
   const [t0,t1,t2]=clip.frames;
   const key=clip.tracks[0].keys[0];
   const track={begin:t0,end:1,restricted:true,keys:[t0,t1,t2].map(t=>({...key,t}))};
   clip.tracks=[track];
   clip.displayTime=t1;
   preview(clip);
   get('reviewed').checked=true;
   toggleTrack(track);
   const visibility=[t0,t1,t2].map(t=>Boolean(boxesAt(clip.tracks,t)[0].visible));
   const revoked=!get('reviewed').checked;
   hideTracks();
   const hidden=!boxesAt(clip.tracks,t1)[0].visible;
   undoVideo();
   return {visibility,revoked,hidden,restored:boxesAt(clip.tracks,t1)[0].visible};
 });
 assert.deepEqual(restricted,{visibility:[false,true,false],revoked:true,hidden:true,restored:true});
 // Extra, missing or re-ordered decoded frames must not complete a scan.
 const rejected=await p.evaluate(async()=>{
   class Packets {async *packets(){yield {timestamp:0};yield {timestamp:1/30}}}
   const attempts=[];
   for (const times of [[0],[0,0],[0,1/30,2/30]]) {
     const state={tracks:[],sink:{async *canvases(){for(const timestamp of times) yield {timestamp}}}};
     try {await scanFrames(state,null,{EncodedPacketSink:Packets},async()=>[])}
     catch {attempts.push(!state.scanned)}
   }
   return attempts;
 });
 assert.deepEqual(rejected,[true,true,true]);
 assert.deepEqual(errors,[]);
 assert.deepEqual(external,[]);
 }finally{await browser.close()}
})();
