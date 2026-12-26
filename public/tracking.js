'use strict';
const interval = 1/6;
function trackFrame(tracks, detections, t) {
  const candidates = [];
  for (const track of tracks) {
    const last = track.keys.at(-1);
    if (t-last.t > interval*3.01) continue;
    for (const box of detections) {
      const distance = Math.hypot((last.x-box.x+(last.w-box.w)/2)/last.w,
        (last.y-box.y+(last.h-box.h)/2)/last.h);
      const size = Math.abs(Math.log(box.h/last.h));
      if (distance < .8 && size < .6) candidates.push({track,box,cost:distance+size*.5});
    }
  }
  const used = new Set();
  for (const {track,box} of candidates.sort((a,b)=>a.cost-b.cost)) {
    if (used.has(box) || track.keys.at(-1).t===t) continue;
    track.keys.push({...box,t});
    track.end = t+interval*1.5;
    used.add(box);
  }
  for (const box of detections) {
    if (!used.has(box)) tracks.push({keys:[{...box,t}],begin:t-interval,end:t+interval*1.5});
  }
}

function boxesAt(tracks,t) {
  const boxes = [];
  for (const track of tracks) {
    if (t<track.begin || t>=track.end) continue;
    const keys = track.keys;
    let lo=0, hi=keys.length;
    while (lo<hi) {
      const mid=(lo+hi)>>1;
      if (keys[mid].t<=t) lo=mid+1;
      else hi=mid;
    }
    const a=keys[Math.max(0,lo-1)], b=keys[lo] || a;
    const ratio=a===b ? 0 : (t-a.t)/(b.t-a.t);
    const box={track,visible:track.visible};
    for (const k of ['x','y','w','h']) box[k]=Math.round(a[k]+ratio*(b[k]-a[k]));
    boxes.push(box);
  }
  return boxes;
}

// Retain low-confidence samples for continuity only when the track has
// stronger evidence elsewhere. Manual masks never pass through this filter.
function confirmedTrack(track) {
  return track.keys.some(key=>key.score>=.70);
}
