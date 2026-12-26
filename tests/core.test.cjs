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
    const result = core.rectangle({ x: 12, y: 11 }, { x: 2, y: 1 });
    assert.deepEqual({ ...result }, { x: 2, y: 1, w: 10, h: 10 });
  });
  it('Given a face on the image edge, when adding padding, then the mask stays inside the photo', () => {
    const box = core.paddedBox(
      { width: 30, height: 20 },
      { x: 0, y: 0, width: 30, height: 20, right: 30, bottom: 20 },
    );
    assert.deepEqual({ ...box }, { x: 0, y: 0, w: 30, h: 20 });
  });
  it('Given frozen history, when two detections compete, then only one extends the original track', () => {
    const box = { x: 0, y: 0, w: 40, h: 40, score: 1 };
    const previous = core.trackFrame([], [box], 0);
    Object.freeze(previous[0].keys);
    Object.freeze(previous[0]);
    Object.freeze(previous);
    const next = core.trackFrame(
      previous,
      [
        { ...box, x: 8 },
        { ...box, x: 3 },
      ],
      0.2,
    );
    assert.equal(previous[0].keys.length, 1);
    assert.equal(next.length, 2);
    assert.equal(next[0].keys[1].x, 3);
    assert.equal(next[1].keys[0].x, 8);
  });
  it('Given overlapping video proposals, when deduplicating, then the stronger box wins without changing the input', () => {
    const box = { x: 15, y: 15, width: 20, height: 20, right: 35, bottom: 35 };
    const proposals = Object.freeze([
      { ...box, score: 0.6 },
      { ...box, score: 0.95 },
    ]);
    const result = core.videoMasks({ width: 50, height: 50 }, proposals);
    assert.equal(result.length, 1);
    assert.equal(result[0].score, 0.95);
    assert.equal(proposals[0].score, 0.6);
  });
  it('Given a confirmed review, when editing or processing, then export stays blocked', () => {
    const valid = { reviewed: true, ready: true, busy: false, editing: false };
    assert.equal(core.canExportVideo(valid), true);
    for (const key of Object.keys(valid)) {
      assert.equal(core.canExportVideo({ ...valid, [key]: !valid[key] }), false);
      assert.equal(core.canExportVideo({ ...valid, [key]: undefined }), false);
    }
  });
});
