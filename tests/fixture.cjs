// Stream thirty synthetic PNG frames to FFmpeg. No image files or network inputs.
const { chromium } = require('playwright-core');
const { once } = require('node:events');

async function generate() {
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    const page = await browser.newPage();
    for (let i = 0; i < 30; i++) {
      const frame = await page.evaluate((index) => {
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = 480;
        const g = canvas.getContext('2d');
        g.fillStyle = '#728895';
        g.fillRect(0, 0, 480, 480);
        g.translate(148 + index * 6, 215);
        function ellipse(color, x, y, rx, ry) {
          g.fillStyle = color;
          g.beginPath();
          g.ellipse(x, y, rx, ry, 0, 0, 2 * Math.PI);
          g.fill();
        }
        const hair = '#3e2826';
        ellipse(hair, 0, -30, 87, 89);
        const skin = g.createRadialGradient(-10, -16, 12, 0, -4, 114);
        skin.addColorStop(0, '#ffe3c6');
        skin.addColorStop(1, '#cd8861');
        ellipse(skin, 0, 5, 77, 96);
        ellipse(hair, 0, -83, 69, 22);
        for (const x of [-34, 34]) {
          ellipse(hair, x, -26, 25, 5);
          ellipse('#a26549', x, -10, 23, 12);
          ellipse('#fff9f2', x, -9, 20, 8);
          ellipse('#231919', x, -9, 8, 8);
          ellipse('white', x - 3, -12, 2, 2);
        }
        ellipse('#be7857', 0, 18, 12, 18);
        ellipse('#ecb48c', 0, 18, 8, 15);
        for (const x of [-10, 10]) ellipse('#774336', x, 31, 5, 3);
        ellipse('#b45651', 0, 56, 27, 8);
        ellipse('#64221d', 0, 56, 25, 2);
        return canvas.toDataURL().split(',')[1];
      }, i);
      if (!process.stdout.write(Buffer.from(frame, 'base64'))) await once(process.stdout, 'drain');
    }
  } finally {
    await browser.close();
  }
}
generate().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
