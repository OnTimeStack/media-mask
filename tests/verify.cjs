// Use the installed core, never a binary supplied by this project.
const assert = require('node:assert/strict');
const { readFileSync, realpathSync } = require('node:fs');
const { execFileSync } = require('node:child_process');
const path = require('node:path');
const root = realpathSync(path.join(__dirname, '..'));
const cli = process.env.OTS_SDLC_CLI;
assert.ok(
  cli && path.isAbsolute(cli),
  'Set OTS_SDLC_CLI to the absolute path of the installed RC10 dist/cli.js',
);
const executable = realpathSync(cli);
assert.ok(!executable.startsWith(root + path.sep));
const pkg = JSON.parse(readFileSync(path.resolve(path.dirname(executable), '../package.json')));
assert.equal(pkg.name, 'ots-sdlc');
assert.equal(pkg.version, '0.2.0-rc.10');

function check(command, input) {
  try {
    const result = JSON.parse(
      execFileSync(process.execPath, [executable, command, '--check'], {
        cwd: root,
        input,
        timeout: 30000,
      }),
    );
    assert.equal(result.verdict, 'pass');
    return result;
  } catch (error) {
    if (error.stdout) console.error(error.stdout.toString());
    throw error;
  }
}

const baseline = process.env.MEDIA_MASK_BASE;
function record(name) {
  const file = 'docs/' + name + '.json';
  const local = readFileSync(path.join(root, file));
  if (baseline) {
    assert.match(baseline, /^[a-f0-9]{40}$/);
    const trusted = execFileSync('git', ['show', baseline + ':' + file], { cwd: root });
    assert.ok(trusted.equals(local), file + ' needs separate baseline review');
  }
  return local;
}
const adr = record('architecture');
const decision = JSON.parse(adr);
assert.equal(decision.decision, 'functional-core');
for (const file of ['masks', 'tracking', 'review']) {
  assert.equal(decision.modules.find((m) => m.path === 'public/' + file + '.js')?.role, 'domain');
}
assert.deepEqual(check('architecture', adr).existingCycles, []);
const report = check('documentation', record('documentation'));
assert.ok(report.coverage.diagrams && report.coverage.specifications);
assert.ok(
  !report.changed.some((file) => file.startsWith('public/vendor/')),
  'Review changed vendor assets',
);
execFileSync(process.execPath, ['--test', 'tests/core.test.cjs', 'tests/governance.test.cjs'], {
  cwd: root,
  stdio: 'inherit',
});
console.log(
  'RC10 architecture and documentation passed with ' +
    (baseline ? 'Git baseline' : 'working copy records'),
);
