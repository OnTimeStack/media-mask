// Trusted adapter for the export decision and the browser-only distribution.
// Execute only the exact reviewed pure function. Treat all other proposed files as data.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, lstatSync, realpathSync } from 'node:fs';
import { Session } from 'node:inspector/promises';
import { resolve } from 'node:path';
import { runInNewContext } from 'node:vm';

// Do not log candidate data, exceptions or assertion values.
process.on('uncaughtException', () => {
  console.error('Independent measurement failed. Inspect the policy and reproduce locally.');
  process.exit(1);
});
const [kind, sha] = process.argv.slice(2);
assert(['quality', 'security'].includes(kind) && /^[0-9a-f]{40}$/.test(sha));
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trimEnd();
assert.equal(git('rev-parse', 'HEAD'), sha);
function read(path) {
  assert.equal(realpathSync(path), resolve(path));
  assert(lstatSync(path).isFile() && lstatSync(path).size < 2 ** 20);
  return readFileSync(path, 'utf8');
}
function reviewed(path, expected) {
  const body = read(path);
  assert.equal(createHash('sha256').update(body).digest('hex'), expected);
  return body;
}
const source = reviewed(
  'public/review.js',
  'c1b76c82cd212751e21f52b726d741196340e9c2de1a15de969e5f512c82a092',
);
assert.doesNotMatch(source, /\b(?:import|require)\b/);
const compile = (body, filename) =>
  runInNewContext(body + '\ncanExportMedia;', {}, { filename, timeout: 1000 });
const required = { reviewed: true, busy: false, ready: true, editing: false, masked: true };
const keys = Object.keys(required);
const states = Array.from({ length: 32 }, (_, bits) =>
  Object.fromEntries(keys.map((k, i) => [k, Boolean(bits & (1 << i))])),
);
function exercise(fn) {
  for (const state of states)
    assert.equal(
      fn(state),
      keys.every((k) => state[k] === required[k]),
    );
}
if (kind === 'security') {
  reviewed('package.json', 'ebf438f99ba6212eda4995ad3f35f2aa51e7cec12f6f5c3a85e2e0680b2f5936');
  reviewed('package-lock.json', '5fcced975d2443a9c4a59257ad1da6ee98aa8548ccfcbb612e3ff1db8e6e9a9d');
  assert.equal(git('rev-parse', 'HEAD:public/vendor'), 'b0a022c278378fadd436381150bab1898cd0d093');
  const files = git('ls-files', '-z').split('\0').filter(Boolean);
  const firstParty = files.filter((path) => !path.startsWith('public/vendor/'));
  const scripts = firstParty.filter((path) => /^public\/[^/]+\.js$/.test(path));
  for (const path of firstParty) {
    assert.doesNotMatch(
      read(path),
      /-----BEGIN (?:[A-Z]+ )?PRIVATE KEY-----|\bgh[pousr]_[\w]{30,}|\bgithub_pat_[\w]{22,}|\bAKIA[A-Z0-9]{16}\b/,
    );
  }
  for (const path of scripts) {
    assert.doesNotMatch(
      read(path),
      /\b(?:eval|WebSocket|XMLHttpRequest|sendBeacon)\s*\(|\.innerHTML\s*=|https?:\/\//i,
    );
  }
  const html = read('public/index.html');
  const csp = html.match(/<meta http-equiv="Content-Security-Policy" content="([^"]+)">/g);
  assert.deepEqual(csp, [
    `<meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; media-src 'self' blob:; img-src 'self' blob: data:; object-src 'none'; base-uri 'none'; form-action 'none'">`,
  ]);
  for (const [, ref] of html.matchAll(/\b(?:src|href)\s*=\s*["']([^"']*)["']/gi)) {
    assert(
      ref === 'data:,' || (/^[\w.-]+(?:\/[\w.-]+)*$/.test(ref) && files.includes('public/' + ref)),
    );
  }
  assert(scripts.length + 1 >= 9);
  assert(firstParty.length >= 12);
  assert(files.length - firstParty.length + 2 >= 15);
  exercise(compile(source, 'policy-security.js'));
  console.log(JSON.stringify({ sha, scripts: scripts.length, scanned: firstParty.length,
    dependencyPins: files.length - firstParty.length + 2, deniedStates: states.length - 1 }));
  process.exit(0);
}

// Measure the only executable return statement in the pinned decision function.
const session = new Session();
session.connect();
let called;
try {
  await session.post('Profiler.enable');
  await session.post('Profiler.startPreciseCoverage', { callCount: true, detailed: true });
  const fn = compile(source, 'policy-baseline.js');
  exercise(fn);
  const { result } = await session.post('Profiler.takePreciseCoverage');
  const script = result.find((s) => s.url === 'policy-baseline.js');
  called = script.functions.find((f) => f.functionName === 'canExportMedia').ranges[0].count;
  assert.equal(called, states.length);
} finally {
  session.disconnect();
}
let killed = 0;
for (const key of keys) {
  const mutant = source.replace(key + ' === ' + required[key], 'true');
  assert.notEqual(mutant, source);
  const altered = compile(mutant, 'mutant.js');
  const denied = { ...required, [key]: !required[key] };
  assert.equal(altered(denied), true);
  assert.throws(() => exercise(altered), { code: 'ERR_ASSERTION' });
  killed++;
  exercise(compile(source, 'restored.js'));
}
const restored = compile(source, 'final.js');
const durationsUs = Array.from({ length: 30 }, () => {
  const start = process.hrtime.bigint();
  for (let i = 0; i < 10; i++) exercise(restored);
  return Math.max(1, Math.ceil(Number(process.hrtime.bigint() - start) / 1000));
});
const complexity = 1 + source.match(/&&/g).length;
const p95Us = durationsUs.toSorted((a, b) => a - b)[28];
assert.equal(killed, 5);
assert.equal(states.length, 32);
assert(complexity <= 5 && p95Us <= 100000);
console.log(JSON.stringify({ sha, coveredReturnStatements: Number(called > 0),
  exercisedStates: called, killed, complexity, p95Us }));
