// Serve only a private snapshot on an ephemeral loopback port.
const { createServer } = require('node:http');
const { spawn } = require('node:child_process');
const { mkdtempSync, cpSync, readFileSync, rmSync, lstatSync, readdirSync } = require('node:fs');
const { join, extname } = require('node:path');
const { tmpdir } = require('node:os');
const { createHash } = require('node:crypto');
const { once } = require('node:events');

function inventory(dir) {
  const files = new Map();
  for (const name of readdirSync(dir, { recursive: true }).sort()) {
    const file = join(dir, name);
    const stat = lstatSync(file);
    if (stat.isDirectory()) continue;
    if (!stat.isFile()) throw Error('Unexpected site entry');
    files.set(
      name.replaceAll('\\', '/'),
      createHash('sha256').update(readFileSync(file)).digest('hex'),
    );
  }
  if (!files.has('index.html')) throw Error('Missing site entry');
  return files;
}
function run(tool, args, options = {}) {
  const child = spawn(tool, args, { stdio: 'inherit', timeout: 120000, ...options });
  const result = once(child, 'close').then(([code]) => {
    if (code !== 0) throw Error('Browser verification failed for ' + tool);
  });
  return { child, result };
}
// A release operator can explicitly compare the public bytes before local replay.
// Never run downloaded code. The browser only sees the checked-out snapshot.
async function verifyPages(files) {
  const base = 'https://ontimestack.github.io/media-mask/';
  for (const [name, digest] of files) {
    if (name === '.nojekyll') continue;
    if (!/^(vendor\/)?[a-zA-Z0-9._-]+$/.test(name)) throw Error('Unexpected asset name');
    const response = await fetch(base + (name === 'index.html' ? '' : name), {
      redirect: 'error',
      cache: 'no-store',
      signal: AbortSignal.timeout(30000),
    });
    if (!response.ok) throw Error('Unavailable Pages asset: ' + name);
    const hash = createHash('sha256');
    for await (const chunk of response.body) hash.update(chunk);
    if (hash.digest('hex') !== digest) throw Error('Pages differs from the candidate: ' + name);
  }
  console.log('Public assets match. Replaying the same bytes locally.');
}
async function check() {
  const dir = mkdtempSync(join(tmpdir(), 'mask-browser-'));
  const site = join(dir, 'site');
  const sample = join(dir, 'moving.mp4');
  const files = inventory('public');
  const types = {
    '.js': 'text/javascript',
    '.mjs': 'text/javascript',
    '.wasm': 'application/wasm',
    '.html': 'text/html',
    '.css': 'text/css',
    '.json': 'application/json',
  };
  const server = createServer((request, response) => {
    const name = request.url === '/' ? 'index.html' : request.url.slice(1);
    if (!files.has(name)) return response.writeHead(404).end();
    response.writeHead(200, { 'Content-Type': types[extname(name)] || 'application/octet-stream' });
    response.end(readFileSync(join(site, name)));
  });
  try {
    if (process.argv[2] === '--pages') await verifyPages(files);
    cpSync('public', site, { recursive: true });
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const env = { ...process.env, MASK_PORT: String(server.address().port) };
    await run(process.execPath, ['test.cjs'], { env }).result;
    const frames = run(process.execPath, ['tests/fixture.cjs'], {
      stdio: ['ignore', 'pipe', 'inherit'],
    });
    const encoder = run(
      'ffmpeg',
      [
        '-loglevel',
        'error',
        '-framerate',
        '15',
        '-f',
        'image2pipe',
        '-i',
        '-',
        '-f',
        'lavfi',
        '-i',
        'sine=duration=2',
        '-c:v',
        'libx264',
        '-pix_fmt',
        'yuv420p',
        '-c:a',
        'aac',
        '-shortest',
        sample,
      ],
      { stdio: ['pipe', 'inherit', 'inherit'] },
    );
    const { pipeline } = require('node:stream/promises');
    await Promise.all([
      frames.result,
      encoder.result,
      pipeline(frames.child.stdout, encoder.child.stdin),
    ]);
    const brief = join(dir, 'brief.mp4');
    await run('ffmpeg', ['-loglevel', 'error', '-i', sample, '-vf',
      "drawbox=x=0:y=0:w=iw:h=ih:color=gray:t=fill:enable='not(eq(n,1))'",
      '-an', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', brief]).result;
    await run(process.execPath, ['video-test.cjs', sample, join(dir, 'masked.webm'), brief], { env })
      .result;
    for (const folder of [site, 'public']) {
      if (JSON.stringify([...inventory(folder)]) !== JSON.stringify([...files]))
        throw Error('Site changed during verification');
    }
    console.log(
      'Verified site files:',
      files.size,
      createHash('sha256')
        .update(JSON.stringify([...files]))
        .digest('hex'),
    );
  } finally {
    server.close();
    rmSync(dir, { recursive: true, force: true });
  }
}
check().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
