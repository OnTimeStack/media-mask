'use strict';
let clip, downloadUrl;
function releaseDownload() {
  if (downloadUrl) URL.revokeObjectURL(downloadUrl);
  downloadUrl=null;
}
function closeVideo() {
  releaseDownload();
  if (clip) {
    clip.video.pause();
    URL.revokeObjectURL(clip.url);
    clip.input?.dispose();
    clip=null;
  }
  get('reviewed').checked=false;
  get('save').disabled=true;
  get('reviewed').disabled=true;
  get('reviewText').textContent='I reviewed this photo and all visible faces.';
  get('frame').inert=false;
  get('timeline').hidden=true;
  get('photoHelp').hidden=false;
  get('save').textContent='Download PNG';
  get('cancel').hidden=true;
  get('editor').inert=false;
  start=null;
  get('outline').hidden=true;
}

function busy(active) {
  get('choose').disabled=active;
  get('editor').inert=active;
  get('cancel').hidden=!active;
  if (clip) updateExport();
}

function exportState() {
  const ready = clip
    ? clip.scanned===true && Number.isFinite(clip.displayTime) && !clip.video.seeking && !get('frame').inert
    : !!photo;
  return {
    ready: ready && !get('editor').hidden,
    busy: get('editor').inert || get('choose').disabled,
    editing: !!start || !!clip?.moving,
    reviewed: get('reviewed').checked,
    masked: clip
      ? clip.tracks.some(hasHiddenTarget)
      : masks.some(mask => !mask.visible),
  };
}

function exportAllowed() {
  return canExportMedia(exportState());
}

function updateExport() {
  const state = exportState();
  const warning = state.masked ? '' : 'No active masks. Add a mask or hide a revealed region before exporting.';
  if (get('protection').textContent !== warning) get('protection').textContent = warning;
  get('reviewed').disabled = !state.masked || !state.ready || state.editing || state.busy;
  get('save').disabled = !canExportMedia(state);
}

function invalidateReview() {
  get('reviewed').checked=false;
  updateExport();
}

get('reviewed').onchange=updateExport;

function clipLimit() {
  throw new RangeError('Clip exceeds the local processing budget');
}

// Use the same presentation timestamps for scanning, review and encoding.
async function scanFrames(state, source, mb, detectVideo) {
  state.frames=[];
  const packets=new mb.EncodedPacketSink(source);
  for await (const packet of packets.packets(undefined,undefined,{metadataOnly:true})) {
    if (state.cancelled) throw Error();
    if (state.frames.length>=1800) clipLimit();
    state.frames.push(packet.timestamp);
  }
  state.frames.sort((a,b)=>a-b);
  if (!state.frames.length) throw Error('No video frames');
  const probe=document.createElement('canvas');
  probe.width=probe.height=8;
  const context=probe.getContext('2d',{willReadFrequently:true});
  let index=0, regions=0;
  for await (const sample of state.sink.canvases()) {
    if (state.cancelled) throw Error();
    const t=sample.timestamp;
    // Packet and decoded timestamps may differ by a rounded microsecond.
    // Reject overlapping tolerance windows and retain the decoded timestamp.
    if (!Number.isFinite(t) || t<0 || t>60 || !(Math.abs(t-state.frames[index])<0.000002) ||
        (index && t-state.frames[index-1]<0.000004)) throw Error('Incomplete video timeline');
    message('Scanning frame '+(index+1)+' of '+state.frames.length);
    const proposals=await detectVideo(sample.canvas);
    if (state.cancelled) throw Error();
    if (proposals.length>512) clipLimit();
    const detections=videoMasks(sample.canvas,proposals);
    regions+=detections.length;
    if (detections.length>64 || regions>20000) clipLimit();
    for (const box of detections) {
      context.drawImage(sample.canvas,box.x,box.y,box.w,box.h,0,0,8,8);
      const pixels=context.getImageData(0,0,8,8).data;
      let sum=0;
      for (let i=0;i<pixels.length;i+=4) sum+=pixels[i]+pixels[i+1]+pixels[i+2];
      box.tone=sum/192;
      box.frame=index;
    }
    state.tracks=trackFrame(state.tracks,detections,t);
    if (state.tracks.length>1000) clipLimit();
    state.frames[index++]=t;
  }
  if (state.cancelled || index!==state.frames.length) throw Error('Incomplete scan');
  for (const track of state.tracks) {
    if (!confirmedTrack(track)) track.restricted=true;
  }
  state.scanned=true;
}

async function openVideo(file) {
  const video=document.createElement('video');
  video.playsInline=true;
  video.muted=true;
  const state=clip={video,tracks:[],undo:[],moving:false};
  historyStack=[];
  masks=[];
  photo=null;
  get('editor').hidden=get('welcome').hidden=true;
  busy(true);
  message('Opening video…');
  get('cancel').onclick=()=>{
    state.cancelled=true;
    video.removeAttribute('src');
    video.load();
    state.stop?.();
  };
  try {
    if (file.size>100*1024*1024) clipLimit();
    const mb=await import('./vendor/mediabunny.min.mjs');
    if (state.cancelled) throw Error();
    await new Promise((resolve,reject)=>{
      state.stop=reject;
      video.onloadeddata=resolve;
      video.onerror=reject;
      state.url=URL.createObjectURL(file);
      video.src=state.url;
    });
    state.stop=null;
    const duration=video.duration;
    if (!videoWithinBudget({bytes:file.size,duration,width:video.videoWidth,
        height:video.videoHeight,frames:1})) clipLimit();
    canvas.width=video.videoWidth;
    canvas.height=video.videoHeight;
    photo=document.createElement('canvas');
    photo.width=canvas.width;
    photo.height=canvas.height;
    state.input=new mb.Input({source:new mb.BlobSource(file),formats:mb.ALL_FORMATS});
    const source=await state.input.getPrimaryVideoTrack();
    if (!source || !await source.canDecode()) throw Error();
    const audio=await state.input.getPrimaryAudioTrack();
    get('audio').checked=false;
    get('audio').disabled=!audio;
    const {detectVideo}=await import('./video-detector.js');
    state.sink=new mb.CanvasSink(source,{poolSize:2,width:canvas.width,height:canvas.height,fit:'fill'});
    await scanFrames(state,source,mb,detectVideo);
    get('time').max=duration;
    get('timeline').hidden=false;
    get('photoHelp').hidden=true;
    get('save').textContent='Export WebM';
    get('reviewText').textContent='I reviewed the entire clip, including brief appearances, masks and audio.';
    state.revision=0;
    await decodePosition(state);
    if (state.cancelled) throw Error();
    get('editor').hidden=false;
    video.onseeked=()=>syncPosition(state);
    video.onplay=()=>{
      state.revision++;
      get('play').textContent='Pause';
      const tick=()=>{
        if (clip!==state || video.paused) return;
        if (!video.seeking && video.readyState>=2) {
          // Snapshot pixels and presentation time together, even on dropped frames.
          const frame=new VideoFrame(video);
          try {
            displayFrame(state,frame,frame.timestamp/1e6);
          } finally {
            frame.close();
          }
        }
        state.animation=video.requestVideoFrameCallback(tick);
      };
      state.animation=video.requestVideoFrameCallback(tick);
    };
    video.onpause=()=>{
      video.cancelVideoFrameCallback(state.animation);
      if (state===clip) get('play').textContent='Play';
    };
    get('play').textContent='Play';
    refreshTracks();
    preview(state);
    message(state.tracks.length ? 'Reveals apply to one frame only. Review the entire clip before sharing.' :
      'No faces detected. Drag to add manual masks.');
  } catch (error) {
    if (!state.cancelled && !(error instanceof RangeError)) console.error(error);
    closeVideo();
    get('welcome').hidden=false;
    message(state.cancelled?'':error instanceof RangeError?
      'Clip too large. Try a shorter or lower-resolution clip with fewer faces.':'Video analysis failed. Try an H.264 MP4 or WebM in Chrome.');
  } finally {
    busy(false);
  }
}

// Use the timestamp of the displayed frame for edits between frame boundaries.
function frameIndex(state) {
  const t=state.displayTime ?? state.video.currentTime;
  const frames=state.frames;
  let lo=0, hi=frames.length;
  while (lo<hi) {
    const mid=(lo+hi)>>1;
    if (frames[mid]<=t+.000001) lo=mid+1;
    else hi=mid;
  }
  return Math.max(0,lo-1);
}

function frameTime(state) {
  return state.frames[frameIndex(state)] ?? state.video.currentTime;
}

function stepFrame(direction) {
  const index=Math.max(0,Math.min(clip.frames.length-1,frameIndex(clip)+direction));
  seek(clip.frames[index]+.00001);
}

function displayFrame(state,frame,t) {
  const context=photo.getContext('2d');
  context.clearRect(0,0,photo.width,photo.height);
  context.drawImage(frame,0,0,photo.width,photo.height);
  state.displayTime=t;
  get('frame').inert=false;
  preview(state);
}

async function decodePosition(state) {
  const revision=++state.revision;
  const time=Math.max(state.frames[0],Math.min(state.video.currentTime,state.frames.at(-1)));
  const sample=await state.sink.getCanvas(time+.000001);
  if (state!==clip || revision!==state.revision || state.video.seeking) return;
  if (!sample) throw Error('Missing preview frame');
  displayFrame(state,sample.canvas,sample.timestamp);
}

function syncPosition(state) {
  if (state!==clip || !state.video.paused) return;
  decodePosition(state).catch(()=>{
    if (state===clip) message('Frame unavailable. Seek again before editing.');
  });
}

function preview(state) {
  if (clip!==state || state.video.seeking) return;
  const t=state.displayTime;
  masks=boxesAt(state.tracks,t);
  get('time').value=t;
  get('clock').textContent=t.toFixed(2)+' / '+state.video.duration.toFixed(2)+' s';
  render();
  updateControls();
}
function seek(t) {
  clip.video.pause();
  clip.revision++;
  get('frame').inert=true;
  updateExport();
  clip.video.currentTime=Math.max(0,Math.min(t,clip.video.duration));
}
get('audio').onchange=()=>{invalidateReview();clip.video.muted=!get('audio').checked};
get('play').onclick=()=>clip.video.paused ? clip.video.play() : clip.video.pause();
get('time').oninput=e=>seek(Number(e.target.value));
get('back').onclick=()=>stepFrame(-1);
get('next').onclick=()=>stepFrame(1);

function selected() { return clip.tracks.find(track=>track.name===get('track').value); }
function updateControls() {
  updateExport();
  get('undo').disabled=!clip.undo.length;
  get('reset').disabled=!clip.tracks.some(track=>track.visible || track.revealedAt!==undefined);
  const track=selected(), t=frameTime(clip);
  get('move').disabled=!track || t<track.begin || t>=track.end;
  get('end').disabled=get('move').disabled || t===track?.begin;
  get('move').setAttribute('aria-pressed',String(clip.moving));
  get('move').textContent=clip.moving?'Cancel position':'Set position';
}
function refreshTracks(name=get('track').value) {
  const options=clip.tracks.filter(track=>track.name).map(track=>new Option(track.name,track.name));
  get('track').replaceChildren(...options);
  if (options.some(o=>o.value===name)) get('track').value=name;
  get('track').disabled=!options.length;
  clip.moving=false;
}
get('track').onchange=()=>{clip.moving=false;updateControls()};
get('move').onclick=()=>{
  clip.video.pause();
  clip.moving=!clip.moving;
  invalidateReview();
  message(clip.moving?'Drag a new rectangle for the selected mask.':'');
  updateControls();
};

function editTracks(change) {
  invalidateReview();
  clip.video.pause();
  // Geometry is immutable after scanning. Manual edits replace the key array.
  clip.undo.push(clip.tracks.map(track=>({...track})));
  if (clip.undo.length>25) clip.undo.shift();
  const name=change();
  refreshTracks(name);
  preview(clip);
  message('');
}
function undoVideo() {
  invalidateReview();
  clip.video.pause();
  clip.tracks=clip.undo.pop();
  refreshTracks();
  preview(clip);
}
function toggleTrack(track) {
  if (!track.name) {
    const time=clip.displayTime;
    if (!clip.video.paused || clip.video.seeking || get('frame').inert) {
      clip.video.pause();
      message('Pause and check the displayed frame before revealing it.');
      return;
    }
    if (!track.keys.some(key=>key.t===time)) {
      message('This mask bridges a detection gap and must stay hidden.');
      return;
    }
    editTracks(()=>{track.revealedAt=track.revealedAt===time ? undefined : time});
    message('Only one frame per detected track can be revealed at a time.');
    return;
  }
  editTracks(()=>{track.visible=!track.visible;return track.name});
}
function hideTracks() {
  editTracks(()=>clip.tracks.forEach(track=>{track.visible=false;delete track.revealedAt}));
}
get('end').onclick=()=>editTracks(()=>{selected().end=frameTime(clip)});
function drawTrack(area) {
  const t=frameTime(clip);
  if (!(clip.moving && !get('move').disabled) && clip.tracks.length>=1000) {
    message('Mask limit reached. Shorten the clip before adding more masks.');
    return;
  }
  editTracks(()=>{
    if (clip.moving && !get('move').disabled) {
      const track=selected();
      track.keys=track.keys.filter(k=>Math.abs(k.t-t)>.001);
      track.keys.push({...area,t});
      track.keys.sort((a,b)=>a.t-b.t);
      track.visible=false;
      return track.name;
    }
    const name='Mask '+(get('track').length+1);
    clip.tracks.push({name,begin:t,end:Infinity,keys:[{...area,t}]});
    return name;
  });
}

async function exportVideo() {
  if (!clip || !exportAllowed()) return;
  const keep=get('audio').checked;
  const approvedTracks=clip.tracks.map(track=>({...track}));
  invalidateReview();
  clip.video.pause();
  busy(true);
  message('Preparing masked video…');
  let job, cancelled=false;
  get('cancel').onclick=()=>{cancelled=true;job?.cancel()};
  try {
    const mb=await import('./vendor/mediabunny.min.mjs');
    const target=new mb.BufferTarget();
    target.onwrite=(_,end)=>{if (end>128*1024*1024) clipLimit()};
    const output=new mb.Output({format:new mb.WebMOutputFormat(),target});
    const frame=document.createElement('canvas');
    const result=document.createElement('canvas');
    frame.width=result.width=canvas.width;
    frame.height=result.height=canvas.height;
    const source=frame.getContext('2d',{willReadFrequently:true}), dest=result.getContext('2d',{willReadFrequently:true});
    let processed=0, maskedFrames=0;
    job=await mb.Conversion.init({input:clip.input,output,tracks:'primary',tags:{},
      audio:keep?{codec:'opus'}:{discard:true},
      video:{codec:'vp9',forceTranscode:true,allowTransformationMetadata:false,
        process(sample) {
          source.clearRect(0,0,frame.width,frame.height);
          sample.draw(source,0,0,frame.width,frame.height);
          const time=clip.frames[processed];
          if (time!==sample.timestamp) throw Error('Unreviewed frame');
          const regions=boxesAt(approvedTracks,time);
          if (regions.some(box=>!box.visible)) maskedFrames++;
          paint(frame,regions,dest,result);
          processed++;
          return result;
        }}});
    if (cancelled) return;
    if (!job.isValid || job.utilizedTracks.length!==(keep?2:1)) throw Error('Unsupported tracks');
    job.onProgress=p=>message('Exporting masked video · '+Math.floor(p*100)+'%');
    await job.execute();
    if (cancelled) return;
    if (!maskedFrames || processed !== clip.frames.length || !target.buffer?.byteLength || target.buffer.byteLength>128*1024*1024) throw Error('Missing video');
    const link=document.createElement('a');
    releaseDownload();
    link.href=downloadUrl=URL.createObjectURL(new Blob([target.buffer],{type:'video/webm'}));
    link.download='masked-video.webm';
    link.click();
    const activeUrl=downloadUrl;
    setTimeout(()=>{if (activeUrl===downloadUrl) releaseDownload()},60000);
    message('Exported. Review the downloaded video before sharing.');
  } catch (error) {
    if (!cancelled) {
      console.error(error);
      message(error instanceof RangeError ? 'Output too large. Export a shorter clip.' :
        'Export failed. Check codec support and available memory in Chrome.');
    }
  } finally {
    if (cancelled) message('Export cancelled.');
    busy(false);
  }
}
