'use strict';
const get = (id) => document.getElementById(id);
const canvas = document.querySelector('canvas');
const ctx = canvas.getContext('2d');
const tile = document.createElement('canvas');
tile.width = tile.height = 5;
// Keep the privacy downsample on one raster path across repeated exports.
const tiny = tile.getContext('2d', { willReadFrequently: true });
let photo,
  masks = [],
  historyStack = [],
  start,
  pointer;
const message = (text) => (get('status').textContent = text);

function position(element, { x, y, w, h }) {
  Object.assign(element.style, {
    left: (x / canvas.width) * 100 + '%',
    top: (y / canvas.height) * 100 + '%',
    width: (w / canvas.width) * 100 + '%',
    height: (h / canvas.height) * 100 + '%',
  });
}

function paint(photo, masks, ctx, canvas) {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(photo, 0, 0);

  for (const mask of masks) {
    const { x, y, w, h, visible } = mask;
    if (!visible) {
      // Reduce detail before smoothing. Replace even transparent pixels.
      tiny.clearRect(0, 0, 5, 5);
      tiny.imageSmoothingQuality = 'high';
      tiny.drawImage(photo, x, y, w, h, 0, 0, 5, 5);
      ctx.clearRect(x, y, w, h);
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(tile, x, y, w, h);
    }
  }
}

function render() {
  paint(photo, masks, ctx, canvas);
  document.querySelectorAll('.box').forEach((el) => el.remove());
  for (const mask of masks) {
    const { visible } = mask;
    const box = document.createElement('div');
    box.className = visible ? 'box visible' : 'box';
    if (mask.track?.name) box.dataset.label = mask.track.name;
    position(box, mask);
    get('frame').append(box);
  }
  const list = get('maskList');
  const selection = list.selectedIndex;
  const labels = masks.map(
    (mask, index) =>
      (mask.track?.name || 'Region ' + (index + 1)) + (mask.track && !mask.track.name ? ' · single frame' : '') + (mask.visible ? ' · revealed' : ' · hidden'),
  );
  if (list.length !== labels.length || labels.some((label, i) => list.options[i].text !== label)) {
    list.replaceChildren(...labels.map((label) => new Option(label)));
    if (selection >= 0 && selection < list.length) list.selectedIndex = selection;
  }
  list.disabled = get('toggleMask').disabled = !masks.length;
  const shown = masks.filter((m) => m.visible).length;
  get('count').textContent = masks.length - shown + ' blurred · ' + shown + ' revealed';
  get('undo').disabled = !historyStack.length;
  get('reset').disabled = !shown;
}
