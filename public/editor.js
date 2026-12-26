'use strict';
const get = id => document.getElementById(id);
const canvas = document.querySelector('canvas');
const ctx = canvas.getContext('2d');
const tile = document.createElement('canvas');
tile.width = tile.height = 5;
const tiny = tile.getContext('2d');
let photo, masks = [], historyStack = [], start, pointer;
const message = text => get('status').textContent = text;

async function detect(image) {
  const net = faceapi.nets.ssdMobilenetv1;
  if (!net.isLoaded) await net.loadFromUri('./vendor');
  const results = await faceapi.detectAllFaces(image, new faceapi.SsdMobilenetv1Options({minConfidence:0.32,maxResults:300}));
  const confirmed = await verifyRegions(image, results);
  return confirmed.map(b => paddedBox(image,b));
}

function paddedBox(image,b) {
    const x = Math.max(0, Math.floor(b.x - b.width * .22));
    const y = Math.max(0, Math.floor(b.y - b.height * .32));
    return {x,y,w:Math.min(image.width,Math.ceil(b.right+b.width*.22))-x,
      h:Math.min(image.height,Math.ceil(b.bottom+b.height*.22))-y};
}

function sameFace(a,b) {
  return Math.abs(a.x+a.width/2-b.x-b.width/2) < .5*Math.max(a.width,b.width)
    && Math.abs(a.y+a.height/2-b.y-b.height/2) < .5*Math.max(a.height,b.height);
}

async function verifyRegions(image, results) {
  const crop = document.createElement('canvas');
  crop.width = crop.height = 300;
  const context = crop.getContext('2d');
  const confirmed = [];
  const nearby = [];
  for (const {box,score} of results) {
    if (confirmed.some(other=>sameFace(other,box))) continue;
    // Keep strong detections even when a close-up loses context.
    if (score >= .9) {
      confirmed.push(box);
      continue;
    }
    const region = paddedBox(image,box);
    const side = region.h*2;
    const left = region.x+region.w/2-side/2;
    const top = region.y+region.h/2-side/2;
    context.clearRect(0,0,300,300);
    context.drawImage(image,left,top,side,side,0,0,300,300);
    const checks = await faceapi.detectAllFaces(crop,new faceapi.SsdMobilenetv1Options({minConfidence:.4}));
    let matched = false;
    for (const {box:b,score:confidence} of checks) {
      const distance = Math.hypot(b.x+b.width/2-150,b.y+b.height/2-150);
      if (distance <= 30) matched = true;
      // A close-up can separate adjacent faces missed in the full frame.
      else if (distance < 85 && confidence >= .75) {
        const scale = side/300;
        nearby.push({x:left+b.x*scale,y:top+b.y*scale,width:b.width*scale,height:b.height*scale,
          right:left+b.right*scale,bottom:top+b.bottom*scale});
      }
    }
    if (matched) confirmed.push(box);
  }
  for (const box of nearby) {
    if (!confirmed.some(other=>sameFace(other,box))) confirmed.push(box);
  }
  return confirmed;
}

async function load(file) {
  if (!file || get('choose').disabled) return;
  closeVideo();
  if (file.type.startsWith('video/') || /\.(mp4|mov|webm)$/i.test(file.name)) return openVideo(file);
  get('choose').disabled = true;
  get('editor').hidden = get('welcome').hidden = true;
  message('Finding faces on this device…');
  start = null;
  get('outline').hidden = true;
  historyStack = [];
  masks = [];
  photo = null;
  try {
    if (!['image/jpeg','image/png','image/webp'].includes(file.type)) throw Error();
    const bitmap = await createImageBitmap(file);
    const {width,height} = bitmap;
    if (width*height > 32000000 || Math.max(width,height)>16384) {
      bitmap.close();
      throw Error();
    }
    photo = document.createElement('canvas');
    canvas.width = photo.width = width;
    canvas.height = photo.height = height;
    photo.getContext('2d').drawImage(bitmap,0,0);
    bitmap.close();
    try {
      masks = await detect(photo);
      message(masks.length ? '' : 'No faces detected. Drag over any faces to blur them manually.');
    } catch {
      message('Face detection unavailable. No automatic masks applied. Drag to blur manually.');
    }
    render();
    get('editor').hidden = false;
  } catch {
    message('Cannot open this photo. Try a JPG, PNG or WebP up to 32 MP and 16,384 pixels per side.');
    get('welcome').hidden = false;
  } finally {
    get('choose').disabled = false;
  }
}

function position(element,{x,y,w,h}) {
  Object.assign(element.style,{left:x/canvas.width*100+'%',top:y/canvas.height*100+'%',
    width:w/canvas.width*100+'%',height:h/canvas.height*100+'%'});
}

function paint(photo,masks,ctx,canvas) {
  ctx.clearRect(0,0,canvas.width,canvas.height);
  ctx.drawImage(photo,0,0);

  for (const mask of masks) {
    const {x,y,w,h,visible} = mask;
    if (!visible) {
      // Reduce detail before smoothing. Replace even transparent pixels.
      tiny.clearRect(0,0,5,5);
      tiny.imageSmoothingQuality = 'high';
      tiny.drawImage(photo,x,y,w,h,0,0,5,5);
      ctx.clearRect(x,y,w,h);
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(tile,x,y,w,h);
    }
  }
}

function render() {
  paint(photo,masks,ctx,canvas);
  document.querySelectorAll('.box').forEach(el=>el.remove());
  for (const mask of masks) {
    const {visible} = mask;
    const box = document.createElement('div');
    box.className = visible ? 'box visible' : 'box';
    if (mask.track?.name) box.dataset.label=mask.track.name;
    position(box,mask);
    get('frame').append(box);
  }
  const shown = masks.filter(m=>m.visible).length;
  get('count').textContent = (masks.length-shown)+' blurred · '+shown+' revealed';
  get('undo').disabled = !historyStack.length;
  get('reset').disabled = !shown;
  if (clip) updateControls();
}

function point(event) {
  const r = canvas.getBoundingClientRect();
  const scale = value => Math.max(0,Math.min(1,value));
  return {x:Math.round(scale((event.clientX-r.left)/r.width)*canvas.width),
    y:Math.round(scale((event.clientY-r.top)/r.height)*canvas.height)};
}
function rectangle(end) {
  return {x:Math.min(start.x,end.x),y:Math.min(start.y,end.y),
    w:Math.abs(end.x-start.x),h:Math.abs(end.y-start.y)};
}
function remember() {
  historyStack.push(structuredClone(masks));
  if (historyStack.length>100) historyStack.shift();
}
canvas.onpointerdown = e => {
  if (start || e.button!==0) return;
  if (clip) clip.video.pause();
  canvas.setPointerCapture(pointer=e.pointerId);
  start = point(e);
};
canvas.onpointermove = e => {
  if (!start || pointer!==e.pointerId) return;
  get('outline').hidden = false;
  position(get('outline'),rectangle(point(e)));
};
canvas.onlostpointercapture = e => {
  if (pointer===e.pointerId) {
    start = null;
    get('outline').hidden = true;
  }
};
canvas.onpointerup = e => {
  if (!start || pointer!==e.pointerId) return;
  const area = rectangle(point(e));
  const {x,y} = start;
  start = null;
  get('outline').hidden = true;
  if (Math.max(area.w,area.h)*canvas.clientWidth/canvas.width < 4) {
    const hit = masks.findLast(m=>x>=m.x && x<=m.x+m.w && y>=m.y && y<=m.y+m.h);
    if (!hit) return;
    if (clip) return toggleTrack(hit.track);
    remember();
    hit.visible = !hit.visible;
  } else {
    if (area.w<2 || area.h<2) return;
    if (clip) return drawTrack(area);
    remember();
    masks.push(area);
  }
  render();
};
get('undo').onclick = () => { if (clip) return undoVideo(); masks = historyStack.pop(); render(); };
get('reset').onclick = () => { if (clip) return hideTracks(); remember(); masks.forEach(m=>m.visible=false); render(); };
get('save').onclick = () => {
  if (clip) return exportVideo();
  canvas.toBlob(blob=>{
    if (!blob) return message('Export failed. Try a smaller photo.');
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'masked-photo.png';
    link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),30000);
  });
};
get('change').onclick = get('choose').onclick = ()=>get('file').click();
get('file').onchange = e => { load(e.target.files[0]); e.target.value=''; };
window.ondragover = e => { e.preventDefault(); get('drop').classList.add('active'); };
window.ondragleave = ()=>get('drop').classList.remove('active');
window.ondrop = e => { e.preventDefault(); window.ondragleave(); load(e.dataTransfer.files[0]); };
