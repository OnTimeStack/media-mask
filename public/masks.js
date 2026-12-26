'use strict';
function paddedBox(image, b) {
  const x = Math.max(0, Math.floor(b.x - b.width * 0.22));
  const y = Math.max(0, Math.floor(b.y - b.height * 0.32));
  return {
    x,
    y,
    w: Math.min(image.width, Math.ceil(b.right + b.width * 0.22)) - x,
    h: Math.min(image.height, Math.ceil(b.bottom + b.height * 0.22)) - y,
  };
}

function sameFace(a, b) {
  return (
    Math.abs(a.x + a.width / 2 - b.x - b.width / 2) < 0.5 * Math.max(a.width, b.width) &&
    Math.abs(a.y + a.height / 2 - b.y - b.height / 2) < 0.5 * Math.max(a.height, b.height)
  );
}

function rectangle(start, end) {
  return {
    x: Math.min(start.x, end.x),
    y: Math.min(start.y, end.y),
    w: Math.abs(end.x - start.x),
    h: Math.abs(end.y - start.y),
  };
}

function videoMasks(image, proposals) {
  const faces = [];
  for (const box of proposals.toSorted((a, b) => b.score - a.score)) {
    if (!faces.some((other) => sameFace(other, box))) faces.push(box);
  }
  return faces.map((box) => ({ ...paddedBox(image, box), score: box.score }));
}
