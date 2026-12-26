import * as ort from './vendor/ort.wasm.min.mjs';

ort.env.wasm.numThreads=1;
let session;
const surface=document.createElement('canvas');
const context=surface.getContext('2d',{willReadFrequently:true});

export async function detectVideo(image) {
  session ??= await ort.InferenceSession.create('./vendor/yunet.onnx',{executionProviders:['wasm']});
  const scale=Math.min(1,960/Math.max(image.width,image.height));
  // YuNet takes a fixed 640px square. Overlap tiles to retain faces across seams.
  const dx=Math.max(0,image.width*scale-640);
  const dy=Math.max(0,image.height*scale-640);
  const proposals=[];
  for (const x of dx ? [0,dx] : [0]) {
    for (const y of dy ? [0,dy] : [0]) {
      await scanTile(image,scale,x,y,proposals);
    }
  }
  const faces=[];
  for (const box of proposals.sort((a,b)=>b.score-a.score)) {
    if (!faces.some(other=>sameFace(other,box))) faces.push(box);
  }
  return faces.map(box=>({...paddedBox(image,box),score:box.score}));
}

async function scanTile(image,scale,x,y,proposals) {
  const w=640,h=640;
  surface.width=w;
  surface.height=h;
  context.drawImage(image,-x,-y,image.width*scale,image.height*scale);
  const rgb=context.getImageData(0,0,w,h).data;
  const n=w*h;
  // The model expects planar BGR values in the original 0–255 range.
  const data=new Float32Array(n*3);
  for (let i=0;i<n;i++) {
    data[i]=rgb[i*4+2];
    data[i+n]=rgb[i*4+1];
    data[i+2*n]=rgb[i*4];
  }
  const output=await session.run({input:new ort.Tensor('float32',data,[1,3,h,w])});
  for (const stride of [8,16,32]) {
    const cls=output['cls_'+stride].data;
    const obj=output['obj_'+stride].data;
    const coords=output['bbox_'+stride].data;
    const cols=w/stride;
    const unit=stride/scale;
    for (let i=0;i<cls.length;i++) {
      const score=Math.sqrt(cls[i]*obj[i]);
      if (!Number.isFinite(score) || score<.60) continue;
      const cx=x/scale+(i%cols+coords[4*i])*unit;
      const cy=y/scale+(Math.floor(i/cols)+coords[4*i+1])*unit;
      if (cx<0 || cy<0 || cx>=image.width || cy>=image.height) continue;
      const width=Math.exp(coords[4*i+2])*unit;
      const height=Math.exp(coords[4*i+3])*unit;
      proposals.push({x:cx-width/2,y:cy-height/2,right:cx+width/2,bottom:cy+height/2,width,height,score});
    }
  }
}
