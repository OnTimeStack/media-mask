// Use only synthetic changes in an isolated copy. Never execute the mutated project.
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { spawnSync } = require('node:child_process');
const { join } = require('node:path');
const { tmpdir } = require('node:os');

describe('RC10 negative controls', () => {
  let copy;
  before(() => {
    copy = fs.mkdtempSync(join(tmpdir(), 'mask-check-'));
    for (const path of [
      'public',
      'tests',
      'docs',
      'PLAN.md',
      'README.md',
      'test.cjs',
      'video-test.cjs',
      'manifest.json',
    ]) {
      fs.cpSync(path, join(copy, path), { recursive: true });
    }
  });
  after(() => {
    if (copy) fs.rmSync(copy, { recursive: true, force: true });
  });

  function probe(command, file, change, expected) {
    const path = join(copy, file);
    const original = fs.readFileSync(path, 'utf8');
    try {
      const modified = change(original);
      assert.notEqual(modified, original);
      fs.writeFileSync(path, modified);
      const run = spawnSync(process.execPath, [process.env.OTS_SDLC_CLI, command, '--check'], {
        input: fs.readFileSync('docs/' + command + '.json'),
        encoding: 'utf8',
        cwd: copy,
        timeout: 30000,
      });
      assert.equal(run.status, 1, run.stdout);
      const report = JSON.parse(run.stdout);
      assert.equal(report.verdict, 'fail');
      assert.ok(report.findings.some(expected), run.stdout);
    } finally {
      fs.writeFileSync(path, original);
    }
  }

  it('Given a pure module, when it reads the DOM, then the architecture check rejects it', () => {
    probe(
      'architecture',
      'public/masks.js',
      (text) => text + '\nfunction element(){return document.body}\n',
      (f) => f.path === 'public/masks.js',
    );
  });
  it('Given a shared view, when it calls the video controller, then the original cycle is rejected', () => {
    probe(
      'architecture',
      'public/view.js',
      (text) => text + '\nfunction refreshVideo(){ updateControls(); }\n',
      (f) => f.rule === 'new-cycle',
    );
  });
  it('Given the video suite, when its command disappears, then the guide fails', () => {
    probe(
      'documentation',
      'README.md',
      (text) => text.replace(/^node video-test\.cjs .*$/m, ''),
      (f) => f.rule === 'missing-test-instructions' && f.path === 'video-test.cjs',
    );
  });
  it('Given browser checks, when the manual section is lost, then the plan fails', () => {
    probe(
      'documentation',
      'PLAN.md',
      (text) => text.replace('## Browser checks', '## Extra checks'),
      (f) => f.rule === 'separate-browser-checks',
    );
  });
});
