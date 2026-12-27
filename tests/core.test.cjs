const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');

// Exercise the same classic scripts without a browser or injected I/O.
const core = vm.createContext({});
for (const file of ['masks', 'tracking', 'review']) {
  vm.runInContext(readFileSync('public/' + file + '.js', 'utf8'), core, { filename: file + '.js' });
}

describe('Functional core', () => {
  it('Given a reverse drag, when measuring the mask, then geometry is normalized', () => {
    // Given
    const start = { x: 12, y: 11 };
    // When
    const result = core.rectangle(start, { x: 2, y: 1 });
    // Then
    assert.equal(result.x, 2);
    assert.deepEqual({ ...result }, { x: 2, y: 1, w: 10, h: 10 });
  });
  it('Given a face on the image edge, when adding padding, then the mask stays inside the photo', () => {
    // Given
    const bounds = { width: 30, height: 20 };
    // When
    const box = core.paddedBox(bounds, {
      x: 0,
      y: 0,
      width: 30,
      height: 20,
      right: 30,
      bottom: 20,
    });
    // Then
    assert.equal(box.w, 30);
    assert.deepEqual({ ...box }, { x: 0, y: 0, w: 30, h: 20 });
  });
  it('Given frozen history, when two detections compete, then only one extends the original track', () => {
    // Given
    const box = { x: 0, y: 0, w: 40, h: 40, score: 1 };
    const previous = core.trackFrame([], [box], 0);
    Object.freeze(previous[0].keys);
    Object.freeze(previous[0]);
    Object.freeze(previous);
    // When
    const next = core.trackFrame(
      previous,
      [
        { ...box, x: 8 },
        { ...box, x: 3 },
      ],
      0.2,
    );
    // Then
    assert.equal(previous[0].keys.length, 1);
    assert.equal(next.length, 2);
    assert.equal(next[0].keys[1].x, 3);
    assert.equal(next[1].keys[0].x, 8);
  });
  it('Given overlapping video proposals, when deduplicating, then the stronger box wins without changing the input', () => {
    // Given
    const box = { x: 15, y: 15, width: 20, height: 20, right: 35, bottom: 35 };
    const proposals = Object.freeze([
      { ...box, score: 0.6 },
      { ...box, score: 0.95 },
    ]);
    // When
    const result = core.videoMasks({ width: 50, height: 50 }, proposals);
    // Then
    assert.equal(result.length, 1);
    assert.equal(result[0].score, 0.95);
    assert.equal(proposals[0].score, 0.6);
  });
  const valid = { reviewed: true, ready: true, busy: false, editing: false, masked: true };
  it('Given a reviewed and masked file, when ready and idle, then allow export', () => {
    // Given
    const state = Object.freeze({ ...valid });
    // When
    const allowed = core.canExportMedia(state);
    // Then
    assert.equal(allowed, true);
  });
  it('Given unsafe or missing inputs, when checking each export condition, then deny every incomplete request', () => {
    // Given
    const states = Object.keys(valid).flatMap((key) => [
      { ...valid, [key]: !valid[key] },
      { ...valid, [key]: undefined },
    ]);
    // When
    const decisions = states.map(core.canExportMedia);
    // Then
    assert.deepEqual(decisions, Array(states.length).fill(false));
  });
  it('Given an unreviewed photo or video, when all other conditions pass, then require confirmation', () => {
    // Given
    const state = { ...valid, reviewed: false };
    // When
    const allowed = core.canExportMedia(state);
    // Then
    assert.equal(allowed, false);
  });
  it('Given no active masks, when a reviewer confirms, then deny an unprotected download', () => {
    // Given
    const state = { ...valid, masked: false };
    // When
    const allowed = core.canExportMedia(state);
    // Then
    assert.equal(allowed, false);
  });
  it('Given crossing detections, when the boxes change order, then keep two separate regions', () => {
    // Given
    const box = { x: 0, y: 0, w: 40, h: 40, score: 1 };
    const tracks = core.trackFrame([], [box, { ...box, x: 40 }], 0);
    // When
    const next = core.trackFrame(
      tracks,
      [
        { ...box, x: 23 },
        { ...box, x: 17 },
      ],
      1 / 6,
    );
    // Then
    assert.equal(next.length, 2);
    assert.equal(next[0].keys[1].x, 17);
    assert.equal(next[1].keys[1].x, 23);
  });
  it('Given a short occlusion, when rendering a missed sample, then interpolate between detections', () => {
    // Given
    const box = { x: 8, y: 4, w: 40, h: 40, score: 1 };
    const first = core.trackFrame([], [box], 0);
    const tracks = core.trackFrame(first, [{ ...box, x: 28 }], 2 / 6);
    // When
    const regions = core.boxesAt(tracks, 1 / 6);
    // Then
    assert.equal(regions.length, 1);
    assert.equal(regions[0].x, 18);
  });
  it('Given a long absence, when a similar face appears, then do not carry forward a reveal', () => {
    // Given
    const box = { x: 10, y: 3, w: 40, h: 40, score: 1 };
    const tracks = core.trackFrame([], [box], 0);
    tracks[0].visible = true;
    // When
    const next = core.trackFrame(tracks, [box], 1);
    // Then
    assert.equal(next.length, 2);
    assert.equal(next[1].visible, undefined);
  });
  it('Given only uncertain detections, when filtering a track, then it needs manual correction', () => {
    // Given
    const track = { keys: [{ score: 0.69 }, { score: 0.5 }] };
    // When
    const confirmed = core.confirmedTrack(track);
    // Then
    assert.equal(confirmed, false);
  });
});

describe('Video privacy regressions', () => {
  const face = (x, frame, tone = 100) => ({x, y:40, w:50, h:60, score:.95, frame, tone});
  it('Given two crossing faces, when association becomes ambiguous, then no reveal transfers', () => {
    // Given
    let tracks = core.trackFrame([], [face(0,0),face(100,0)], 0);
    tracks[0].visible = true;
    // When
    const exposed = [[35,65],[65,35],[100,0]].map(([a,b],i) => {
      tracks = core.trackFrame(tracks,[face(a,i+1),face(b,i+1)],(i+1)/6);
      return core.boxesAt(tracks,(i+1)/6).some(box => box.visible && box.x === b);
    });
    // Then
    assert.deepEqual(exposed,[false,false,false]);
  });
  it('Given one missing frame, when a face returns at the same position, then mask it again', () => {
    // Given
    const tracks = core.trackFrame([], [face(20,0)], 0);
    tracks[0].visible = true;
    // When
    const result = core.trackFrame(tracks,[face(20,2)],2/30);
    // Then
    assert.equal(result[0].restricted,true);
    assert.equal(result[0].visible,false);
    assert.equal(core.boxesAt(result,2/30).some(box => box.visible),false);
  });
  it('Given a scene cut, when appearance changes at the same position, then stop a previous reveal', () => {
    // Given
    const tracks = core.trackFrame([], [face(20,0)], 0);
    tracks[0].visible = true;
    // When
    const result = core.trackFrame(tracks,[face(20,1,210)],1/30);
    // Then
    assert.equal(result[0].restricted,true);
    assert.equal(result[0].visible,false);
    assert.equal(core.boxesAt(result,1/30).some(box => box.visible),false);
  });
  it('Given an uncertain track, when the user reveals one frame, then its neighbors remain hidden', () => {
    // Given
    const tracks = [{begin:0,end:1,restricted:true,visible:true,revealedAt:1/30,
      keys:[0,1,2].map(i=>({...face(i,i),t:i/30}))}];
    // When
    const visible = [0,1,2].map(i=>Boolean(core.boxesAt(tracks,i/30)[0].visible));
    // Then
    assert.deepEqual(visible,[false,true,false]);
  });
  it('Given only one uncertain detection, when it is revealed, then padding does not count as protection', () => {
    // Given
    const track = {begin:-1/6, end:.3, restricted:true, revealedAt:0, keys:[{t:0}]};
    // When
    const protectedTarget = core.hasHiddenTarget(track);
    // Then
    assert.equal(protectedTarget,false);
  });
  it('Given a clip at the resource ceiling, when any limit is exceeded, then reject the clip', () => {
    // Given
    const limits = {bytes:100*1024*1024,duration:60,width:1920,height:1080,frames:1800};
    // When
    const allowed = [limits,...Object.keys(limits).map(k=>({...limits,[k]:limits[k]+1}))]
      .map(input=>core.videoWithinBudget(input));
    // Then
    assert.deepEqual(allowed,[true,false,false,false,false,false]);
  });
});

describe('Frame-scoped consent', () => {
  const key = { x: 10, y: 10, w: 40, h: 40, tone: 100, score: .96 };
  it('Given identical geometry and brightness at a cut, when revealing one observation, then only that frame is visible', () => {
    // Given
    const tracks = [0, 1, 2].reduce((prior, frame) =>
      core.trackFrame(prior, [{ ...key, frame }], frame / 30), []);
    tracks[0].revealedAt = 1 / 30;
    // When
    const visibility = [0, 1, 2].map(i => Boolean(core.boxesAt(tracks, i / 30)[0].visible));
    // Then
    assert.deepEqual(visibility, [false, true, false]);
  });
  it('Given stale track-wide permission, when rendering automatic detections, then ignore it even on a confident match', () => {
    // Given
    const tracks = [{ visible: true, begin: 0, end: 1, keys: [{ ...key, t: 0 }] }];
    // When
    const rendered = core.boxesAt(tracks, 0);
    // Then
    assert.equal(rendered[0].visible, false);
  });
  it('Given a single revealed automatic observation, when evaluating export, then padding cannot satisfy the mask requirement', () => {
    // Given
    const track = { begin: 0, end: 1, revealedAt: 0, keys: [{ ...key, t: 0 }] };
    // When
    const protectedTarget = core.hasHiddenTarget(track);
    // Then
    assert.equal(protectedTarget, false);
  });
});
