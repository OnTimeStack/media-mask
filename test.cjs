const { chromium } = require('playwright');
const assert = require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({channel:'chrome'});
 try {
 const page=await browser.newPage();
 const external=[];
 page.on('request',r=>{if(!r.url().startsWith('http://127.0.0.1:8174/')) external.push(r.url())});
 const errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 page.on('console',msg=>{if(msg.type()==='error')console.error(msg.text())});
 await page.goto('http://127.0.0.1:8174/');
 const data=await page.evaluate(()=>{
   const c=document.createElement('canvas'); c.width=500;c.height=300;
   const g=c.getContext('2d');g.fillStyle='white';g.fillRect(0,0,500,300);
   g.fillStyle='black';for(let x=0;x<500;x+=4)g.fillRect(x,0,2,300);
   return c.toDataURL().split(',')[1];
 });
 async function upload(){
   await page.setInputFiles('#file',{name:'pattern.png',mimeType:'image/png',buffer:Buffer.from(data,'base64')});
   await page.waitForSelector('#editor:not([hidden])',{timeout:5000}).catch(async e=>{console.log(await page.innerText('body'));throw e});
   console.log(await page.innerText('#status'));
 }
 await upload();
 assert.match(await page.innerText('#status'),/No faces/);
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
 const pixel=x=>page.evaluate(x=>ctx.getImageData(x,80,1,1).data[0],x);
 assert.ok(await pixel(80)>0 && await pixel(280)>0);
 const click=()=>page.locator('canvas').click({position:{x:80,y:80}});
 await click();assert.equal(await pixel(80),0);assert.ok(await pixel(280)>0);
 await click();assert.ok(await pixel(80)>0);
 const {x,y}=await page.locator('canvas').boundingBox();
 await page.mouse.move(x+390,y+30);await page.mouse.down();await page.mouse.move(x+480,y+170);await page.mouse.up();
 assert.ok(await pixel(420)>0);
 const download=page.waitForEvent('download');await page.click('#save');
 const png=require('node:fs').readFileSync(await (await download).path());
 assert.equal(png.readUInt32BE(16),500);assert.equal(png.readUInt32BE(20),300);
 assert.equal(png.includes('eXIf'),false);
 assert.equal('data:image/png;base64,'+png.toString('base64'),await page.evaluate(()=>canvas.toDataURL()));
 await page.click('#undo');assert.equal(await pixel(420),0);
 await page.evaluate(()=>{faceapi.detectAllFaces=()=>{throw Error()}});
 await upload();assert.match(await page.innerText('#status'),/unavailable/);
 assert.deepEqual(errors,[]);
 assert.deepEqual(external,[]);
 console.log('Passed');
 } finally {await browser.close()}
})();
