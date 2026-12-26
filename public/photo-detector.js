'use strict';
async function detect(image) {
  const net = faceapi.nets.ssdMobilenetv1;
  if (!net.isLoaded) await net.loadFromUri('./vendor');
  const results = await faceapi.detectAllFaces(
    image,
    new faceapi.SsdMobilenetv1Options({ minConfidence: 0.32, maxResults: 300 }),
  );
  const confirmed = await verifyRegions(image, results);
  return confirmed.map((b) => paddedBox(image, b));
}

async function verifyRegions(image, results) {
  const crop = document.createElement('canvas');
  crop.width = crop.height = 300;
  const context = crop.getContext('2d');
  const confirmed = [];
  const nearby = [];
  for (const { box, score } of results) {
    if (confirmed.some((other) => sameFace(other, box))) continue;
    // Keep strong detections even when a close-up loses context.
    if (score >= 0.9) {
      confirmed.push(box);
      continue;
    }
    const region = paddedBox(image, box);
    const side = region.h * 2;
    const left = region.x + region.w / 2 - side / 2;
    const top = region.y + region.h / 2 - side / 2;
    context.clearRect(0, 0, 300, 300);
    context.drawImage(image, left, top, side, side, 0, 0, 300, 300);
    const checks = await faceapi.detectAllFaces(
      crop,
      new faceapi.SsdMobilenetv1Options({ minConfidence: 0.4 }),
    );
    let matched = false;
    for (const { box: b, score: confidence } of checks) {
      const distance = Math.hypot(b.x + b.width / 2 - 150, b.y + b.height / 2 - 150);
      if (distance <= 30) matched = true;
      // A close-up can separate adjacent faces missed in the full frame.
      else if (distance < 85 && confidence >= 0.75) {
        const scale = side / 300;
        nearby.push({
          x: left + b.x * scale,
          y: top + b.y * scale,
          width: b.width * scale,
          height: b.height * scale,
          right: left + b.right * scale,
          bottom: top + b.bottom * scale,
        });
      }
    }
    if (matched) confirmed.push(box);
  }
  for (const box of nearby) {
    if (!confirmed.some((other) => sameFace(other, box))) confirmed.push(box);
  }
  return confirmed;
}
