'use strict';
// Limit both decoded work and memory retained across review and export.
function videoWithinBudget({bytes, duration, width, height, frames}) {
  return Number.isSafeInteger(bytes) && bytes > 0 && bytes <= 100 * 1024 * 1024 &&
    duration > 0 && Number.isFinite(duration) && duration <= 60 &&
    Number.isSafeInteger(width) && Number.isSafeInteger(height) && width > 0 && height > 0 &&
    Math.max(width, height) <= 1920 && width * height <= 1920 * 1080 &&
    Number.isSafeInteger(frames) && frames > 0 && frames <= 1800;
}

function hasHiddenTarget(track) {
  if (track.end <= Math.max(0, track.begin)) return false;
  if (!track.restricted) return !track.visible;
  return track.keys.some(key => key.t !== track.revealedAt);
}

// The interval bounds interpolation across missed detections, not the scan rate.
const interval = 1 / 6;
function overlaps(a, b) {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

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
  // A nearest-neighbor match is evidence of position, never proof of identity.
  const crowded = new Set();
  for (const box of detections) {
    if (detections.some(other => other !== box && overlaps(box, other))) crowded.add(box);
  }
  const next = tracks.slice();
  const matched = new Set();
  const used = new Set();
  for (const { index, track, box } of candidates.sort((a, b) => a.cost - b.cost)) {
    if (matched.has(track) || used.has(box) || track.keys.at(-1).t === t) continue;
    const last = track.keys.at(-1);
    const restricted = track.restricted || crowded.has(box) ||
      candidates.some(c => (c.track === track) !== (c.box === box)) ||
      (box.frame !== undefined && box.frame !== last.frame + 1) ||
      t - last.t > interval * 1.01 || Math.abs(box.tone - last.tone) > 35 ||
      Math.hypot((box.x - last.x) / last.w, (box.y - last.y) / last.h) > 0.45;
    const updated = { ...track, keys: [...track.keys, { ...box, t }], end: t + interval * 1.5 };
    if (restricted) {
      updated.restricted = true;
      updated.visible = false;
    }
    next[index] = updated;
    matched.add(track);
    used.add(box);
  }
  for (const box of detections) {
    if (!used.has(box))
      next.push({ restricted: crowded.has(box), keys: [{ ...box, t }], begin: t - interval, end: t + interval * 1.5 });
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
    // No authorization outside observed frames, even inside the padding window.
    const observed = Math.abs(a.t - t) < 0.000002;
    const visible = track.name ? track.visible : observed &&
      (track.restricted ? track.revealedAt === a.t : track.visible);
    const box = { track, visible };
    for (const k of ['x', 'y', 'w', 'h']) box[k] = Math.round(a[k] + ratio * (b[k] - a[k]));
    boxes.push(box);
  }
  return boxes;
}

// Weak-only detections remain hidden and require frame-specific decisions.
function confirmedTrack(track) {
  return track.keys.some((key) => key.score >= 0.7);
}
