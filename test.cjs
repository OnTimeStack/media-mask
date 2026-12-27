const port=Number(process.env.MASK_PORT || 8174);
if(!Number.isInteger(port)||port<1||port>65535)throw Error('Invalid local port');
const url='http://127.0.0.1:'+port+'/';
const { chromium } = require('playwright-core');
const assert = require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({channel:'chrome'});
 try {
 const page=await browser.newPage();
 const external=[];
 page.on('request',r=>{if(!r.url().startsWith(url)) external.push(r.url())});
 const errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 page.on('console',msg=>{if(msg.type()==='error')console.error(msg.text())});
 await page.goto(url);
 const data=await page.evaluate(()=>{
   const c=document.createElement('canvas'); c.width=500;c.height=300;
   const g=c.getContext('2d');g.fillStyle='white';g.fillRect(0,0,500,300);
   g.fillStyle='black';for(let x=0;x<500;x+=4)g.fillRect(x,0,2,300);
   return c.toDataURL().split(',')[1];
 });
 async function upload(){
   await page.setInputFiles('#file',{name:'pattern.png',mimeType:'image/png',buffer:Buffer.from(data,'base64')});
   await page.waitForSelector('#editor:not([hidden])',{timeout:30000}).catch(async e=>{console.log(await page.innerText('body'));throw e});
   console.log(await page.innerText('#status'));
 }
 await upload();
 assert.match(await page.innerText('#status'),/No faces/);
 assert.equal(await page.evaluate(()=>masks.length),0);
 assert.ok(await page.isDisabled('#reviewed'));
 const verified = await page.evaluate(async()=>{
   const box = (x,y=100)=>({x,y,width:50,height:60,right:x+50,bottom:y+60});
   const checks = [[],[{box:box(125,120),score:.85}]];
   faceapi.detectAllFaces = async()=>checks.shift();
   return (await verifyRegions(photo,[
     {box:box(25),score:.98}, {box:box(28),score:.95},
     {box:box(160),score:.79}, {box:box(300),score:.57}
   ])).map(b=>b.x);
 });
 assert.deepEqual(verified,[25,300]);
 await page.evaluate(()=>{faceapi.detectAllFaces=async()=>[]});
 await upload();assert.match(await page.innerText("#status"),/No faces/);
 await page.evaluate(()=>{faceapi.detectAllFaces=async()=>[50,250].map(x=>({score:.99,box:{x,y:50,width:80,height:80,right:x+80,bottom:130}}))});
 await upload();
 const targets=await page.evaluate(()=>[masks.length,...[90,290].map(x=>
   masks.filter(m=>!m.visible && m.x<=x-40 && m.x+m.w>=x+40 && m.y<=50 && m.y+m.h>=130).length)]);
 assert.deepEqual(targets,[2,1,1]);
 console.log('Photo: zero false detections on pattern, two injected targets covered once each');
 const pixel=x=>page.evaluate(x=>ctx.getImageData(x,80,1,1).data[0],x);
 assert.ok(await pixel(80)>0 && await pixel(280)>0);
 const click=()=>page.locator('canvas').click({position:{x:80,y:80}});
 await click();assert.equal(await pixel(80),0);assert.ok(await pixel(280)>0);
 await click();assert.ok(await pixel(80)>0);
 const {x,y}=await page.locator('canvas').boundingBox();
 await page.mouse.move(x+390,y+30);await page.mouse.down();await page.mouse.move(x+480,y+170);await page.mouse.up();
 assert.ok(await pixel(420)>0);
 assert.ok(await page.isDisabled('#save'));
 await page.check('#reviewed');
 assert.ok(await page.isEnabled('#save'));
 const download=page.waitForEvent('download');await page.click('#save');
 const png=require('node:fs').readFileSync(await (await download).path());
 assert.equal(png.readUInt32BE(16),500);assert.equal(png.readUInt32BE(20),300);
 assert.equal(png.includes('eXIf'),false);
 assert.equal('data:image/png;base64,'+png.toString('base64'),await page.evaluate(()=>canvas.toDataURL()));
 assert.ok(await page.isDisabled('#save'));
 await page.check('#reviewed');
 await page.click('#undo');
 assert.ok(!await page.isChecked('#reviewed'));assert.equal(await pixel(420),0);
 await page.evaluate(()=>{faceapi.detectAllFaces=()=>{throw Error()}});
 await upload();assert.match(await page.innerText('#status'),/unavailable/);
 assert.ok(await page.isDisabled('#save'));
 assert.ok(await page.isDisabled('#reviewed'));
 const unexpected=[];
 const onUnexpected=()=>unexpected.push('unprotected download');
 page.on('download',onUnexpected);
 await page.evaluate(()=>document.getElementById('save').onclick());
 await page.setViewportSize({width:375,height:720});
 await page.focus('#keyboard summary');
 await page.keyboard.press('Enter');
 await page.fill('#width','1');
 await page.click('#applyMask');
 assert.ok(await page.isDisabled('#reviewed'));
 await page.fill('#width','50');
 await page.focus('#applyMask');
 await page.keyboard.press('Enter');
 assert.equal(await page.innerText('#count'),'1 blurred · 0 revealed');
 await page.check('#reviewed');
 assert.ok(await page.isEnabled('#save'));
 await page.focus('#toggleMask');
 await page.keyboard.press('Enter');
 assert.ok(await page.isDisabled('#save'));
 assert.ok(await page.isDisabled('#reviewed'));
 await page.click('#reset');
 assert.ok(!await page.isChecked('#reviewed'));
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 assert.deepEqual(unexpected,[]);
 page.off('download',onUnexpected);
 await page.check('#reviewed');
 const corrected=page.waitForEvent('download');
 await page.click('#save');
 const result=require('node:fs').readFileSync(await (await corrected).path());
 assert.notDeepEqual(result,Buffer.from(data,'base64'));
 assert.equal(result.toString('base64'),await page.evaluate(()=>canvas.toDataURL().split(',')[1]));
 assert.ok(await pixel(240)>0);
 assert.ok(await page.isDisabled('#save'));
 await page.check('#reviewed');
 await upload();
 assert.ok(!await page.isChecked('#reviewed'));
 assert.ok(await page.isDisabled('#save'));
 assert.deepEqual(errors,[]);
 assert.deepEqual(external,[]);
 console.log('Passed');
 } finally {await browser.close()}
})();
