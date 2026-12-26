'use strict';
const interval = 1 / 6;
function trackFrame(tracks, detections, t) {
  const candidates = [];
  for (const [index, track] of tracks.entries()) {
    const last = track.keys.at(-1);
    if (t - last.t > interval * 3.01) continue;
    for (const box of detections) {
      const distance = Math.hypot(
        (last.x - box.x + (last.w - box.w) / 2) / last.w,
        (last.y - box.y + (last.h - box.h) / 2) / last.h,
      );
      const size = Math.abs(Math.log(box.h / last.h));
      if (distance < 0.8 && size < 0.6)
        candidates.push({ index, track, box, cost: distance + size * 0.5 });
    }
  }
  const next = tracks.slice();
  const matched = new Set();
  const used = new Set();
  for (const { index, track, box } of candidates.sort((a, b) => a.cost - b.cost)) {
    if (matched.has(track) || used.has(box) || track.keys.at(-1).t === t) continue;
    next[index] = { ...track, keys: [...track.keys, { ...box, t }], end: t + interval * 1.5 };
    matched.add(track);
    used.add(box);
  }
  for (const box of detections) {
    if (!used.has(box))
      next.push({ keys: [{ ...box, t }], begin: t - interval, end: t + interval * 1.5 });
  }
  return next;
}

function boxesAt(tracks, t) {
  const boxes = [];
  for (const track of tracks) {
    if (t < track.begin || t >= track.end) continue;
    const keys = track.keys;
    let lo = 0,
      hi = keys.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (keys[mid].t <= t) lo = mid + 1;
      else hi = mid;
    }
    const a = keys[Math.max(0, lo - 1)],
      b = keys[lo] || a;
    const ratio = a === b ? 0 : (t - a.t) / (b.t - a.t);
    const box = { track, visible: track.visible };
    for (const k of ['x', 'y', 'w', 'h']) box[k] = Math.round(a[k] + ratio * (b[k] - a[k]));
    boxes.push(box);
  }
  return boxes;
}

// Retain low-confidence samples for continuity only when the track has
// stronger evidence elsewhere. Manual masks never pass through this filter.
function confirmedTrack(track) {
  return track.keys.some((key) => key.score >= 0.7);
}
