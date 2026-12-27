'use strict';
async function load(file) {
  if (!file || get('choose').disabled) return;
  closeVideo();
  if (file.type.startsWith('video/') || /\.(mp4|mov|webm)$/i.test(file.name))
    return openVideo(file);
  get('choose').disabled = true;
  get('editor').hidden = get('welcome').hidden = true;
  message('Finding faces on this device…');
  start = null;
  get('outline').hidden = true;
  historyStack = [];
  masks = [];
  photo = null;
  try {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) throw Error();
    const bitmap = await createImageBitmap(file);
    const { width, height } = bitmap;
    if (width * height > 32000000 || Math.max(width, height) > 16384) {
      bitmap.close();
      throw Error();
    }
    photo = document.createElement('canvas');
    canvas.width = photo.width = width;
    canvas.height = photo.height = height;
    photo.getContext('2d').drawImage(bitmap, 0, 0);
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
    message(
      'Cannot open this photo. Try a JPG, PNG or WebP up to 32 MP and 16,384 pixels per side.',
    );
    get('welcome').hidden = false;
  } finally {
    get('choose').disabled = false;
    updateExport();
  }
}

function point(event) {
  const r = canvas.getBoundingClientRect();
  const scale = (value) => Math.max(0, Math.min(1, value));
  return {
    x: Math.round(scale((event.clientX - r.left) / r.width) * canvas.width),
    y: Math.round(scale((event.clientY - r.top) / r.height) * canvas.height),
  };
}
function remember() {
  historyStack.push(structuredClone(masks));
  if (historyStack.length > 100) historyStack.shift();
}
canvas.addEventListener('pointerdown', (e) => {
  if (start || e.button !== 0) return;
  if (clip) clip.video.pause();
  canvas.setPointerCapture((pointer = e.pointerId));
  start = point(e);
  invalidateReview();
});
canvas.addEventListener('pointermove', (e) => {
  if (!start || pointer !== e.pointerId) return;
  get('outline').hidden = false;
  position(get('outline'), rectangle(start, point(e)));
});
canvas.addEventListener('lostpointercapture', (e) => {
  if (pointer === e.pointerId) {
    start = null;
    updateExport();
    get('outline').hidden = true;
  }
});
canvas.addEventListener('pointerup', (e) => {
  if (!start || pointer !== e.pointerId) return;
  const area = rectangle(start, point(e));
  const { x, y } = start;
  start = null;
  get('outline').hidden = true;
  if ((Math.max(area.w, area.h) * canvas.clientWidth) / canvas.width < 4) {
    const hit = masks.findLast((m) => x >= m.x && x <= m.x + m.w && y >= m.y && y <= m.y + m.h);
    if (hit) toggleMask(hit);
  } else {
    applyRectangle(area);
  }
  updateExport();
});

function toggleMask(hit) {
  if (clip) return toggleTrack(hit.track);
  remember();
  hit.visible = !hit.visible;
  render();
  invalidateReview();
}

function applyRectangle(area) {
  if (area.w <= tile.width || area.h <= tile.height) {
    message('Choose a rectangle larger than 5 pixels on each side.');
    return;
  }
  if (clip) return drawTrack(area);
  remember();
  masks.push(area);
  render();
  invalidateReview();
}

get('toggleMask').onclick = () => {
  const hit = masks[get('maskList').selectedIndex];
  if (hit && !get('frame').inert && !start) toggleMask(hit);
};

get('applyMask').onclick = () => {
  if (get('frame').inert || start) return;
  if (clip) clip.video.pause();
  const fields = ['left', 'top', 'width', 'height'].map(get);
  if (!fields.every((field) => field.reportValidity())) return;
  const [x, y, w, h] = fields.map((field) => field.valueAsNumber);
  if (x + w > 100 || y + h > 100) {
    message('The rectangle must fit inside the image.');
    return;
  }
  const at = (width, percent) => Math.round((width * percent) / 100);
  applyRectangle(
    rectangle(
      { x: at(canvas.width, x), y: at(canvas.height, y) },
      { x: at(canvas.width, x + w), y: at(canvas.height, y + h) },
    ),
  );
};
get('undo').onclick = () => {
  if (clip) return undoVideo();
  masks = historyStack.pop();
  render();
  invalidateReview();
};
get('reset').onclick = () => {
  if (clip) return hideTracks();
  remember();
  masks.forEach((m) => (m.visible = false));
  render();
  invalidateReview();
};
get('save').onclick = async () => {
  if (clip) return exportVideo();
  if (!exportAllowed()) return;
  get('choose').disabled = get('editor').inert = true;
  invalidateReview();
  try {
    const blob = await new Promise((resolve) => canvas.toBlob(resolve));
    if (!blob) throw Error();
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'masked-photo.png';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
  } catch {
    message('Export failed. Try a smaller photo.');
  } finally {
    get('choose').disabled = get('editor').inert = false;
    updateExport();
  }
};
get('change').onclick = get('choose').onclick = () => get('file').click();
get('file').onchange = (e) => {
  load(e.target.files[0]);
  e.target.value = '';
};
window.ondragover = (e) => {
  e.preventDefault();
  get('drop').classList.add('active');
};
window.ondragleave = () => get('drop').classList.remove('active');
window.ondrop = (e) => {
  e.preventDefault();
  window.ondragleave();
  load(e.dataTransfer.files[0]);
};
