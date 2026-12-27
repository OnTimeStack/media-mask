// Run from the reviewed checkout on an isolated read-only worker. The browser
// entry points need a server, generated media and a separate, pinned verifier.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { stripVTControlCharacters } from 'node:util';

const job = JSON.parse(process.argv[2]);
assert.equal(job.profile, 'js-ts');
assert.equal(job.standard, true);
assert.deepEqual(job.entries, [
  'test.cjs', 'tests/core.test.cjs', 'tests/governance.test.cjs', 'tests/verify.cjs', 'video-test.cjs',
]);
const revision = '33d9628c4a7a52cb12ea88ceddcc974823a31002';
const engine = mkdtempSync(join(tmpdir(), 'mask-verifier-'));
const run = (cmd, args, cwd, env = process.env) => execFileSync(cmd, args, {
  cwd, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 180000,
});
const install = ['ci', '--ignore-scripts', '--no-audit', '--no-fund'];
try {
  // This worker is isolated from Browser tests and needs its own FFmpeg.
  if (process.platform === 'linux' && spawnSync('ffmpeg', ['-version'], { cwd: engine, stdio: 'ignore' }).error?.code === 'ENOENT') {
    run('sudo', ['-n', 'apt-get', 'update'], engine);
    run('sudo', ['-n', 'apt-get', 'install', '-y', '--no-install-recommends', 'ffmpeg'], engine);
  }
  run('git', ['init', '-q'], engine);
  run('git', ['fetch', '--depth=1', 'https://github.com/OnTimeStack/ots-sdlc.git', revision], engine);
  run('git', ['checkout', '--detach', revision], engine);
  assert.equal(run('git', ['rev-parse', 'HEAD'], engine).trim(), revision);
  run('npm', install, engine);
  run('npm', ['run', 'build'], engine);
  run('npm', install, process.cwd());
  const log = stripVTControlCharacters(run('npm', ['run', 'verify'], process.cwd(), {
    ...process.env, OTS_SDLC_CLI: join(engine, 'dist/cli.js'),
  }));
  const count = key => {
    const rows = [...log.matchAll(new RegExp('^(?:ℹ|#) ' + key + ' ([0-9]+)$', 'gm'))];
    assert.equal(rows.length, 1);
    return Number(rows[0][1]);
  };
  const tests = count('tests');
  assert.ok(tests >= 25 && tests === count('pass'));
  for (const key of ['fail','skipped','todo','cancelled']) assert.equal(count(key), 0);
  assert.match(log, /Confirmed that the suite rejects a missing review check/);
  assert.match(log, /Only the selected frame was revealed in the exported WebM/);
  assert.match(log, /covered: 30,\s+lastCovered: true,/);
  assert.match(log, /^Verified site files: [1-9]\d* [a-f0-9]{64}$/m);
  console.log('OTS tests passed: ' + tests);
} finally {
  rmSync(engine, { recursive: true, force: true });
}
