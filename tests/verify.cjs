// Use the installed core, never a binary supplied by this project.
const assert = require('node:assert/strict');
const {
  readFileSync,
  realpathSync,
  mkdtempSync,
  mkdirSync,
  copyFileSync,
  writeFileSync,
  rmSync,
} = require('node:fs');
const { execFileSync, spawnSync } = require('node:child_process');
const path = require('node:path');
const root = realpathSync(path.join(__dirname, '..'));
const cli = process.env.OTS_SDLC_CLI;
assert.ok(
  cli && path.isAbsolute(cli),
  'Set OTS_SDLC_CLI to the absolute path of the installed RC13 dist/cli.js',
);
const executable = realpathSync(cli);
assert.ok(!executable.startsWith(root + path.sep));
const pkg = JSON.parse(readFileSync(path.resolve(path.dirname(executable), '../package.json')));
assert.equal(pkg.name, 'ots-sdlc');
assert.equal(pkg.version, '0.2.0-rc.13');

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
// Confirm the behavioral suite, independently of metadata, rejects an omitted review.
const scratch = mkdtempSync(path.join(require('node:os').tmpdir(), 'mask-mutation-'));
try {
  for (const dir of ['public', 'tests']) mkdirSync(path.join(scratch, dir));
  for (const file of ['public/masks.js', 'public/tracking.js', 'tests/core.test.cjs']) {
    copyFileSync(path.join(root, file), path.join(scratch, file));
  }
  const policy = readFileSync(path.join(root, 'public/review.js'), 'utf8');
  const mutant = policy.replace('reviewed === true', 'true');
  assert.notEqual(mutant, policy, 'Update the mutation for the current policy');
  writeFileSync(path.join(scratch, 'public/review.js'), mutant);
  const result = spawnSync(
    process.execPath,
    ['--test', '--test-reporter=tap', 'tests/core.test.cjs'],
    {
      cwd: scratch,
      encoding: 'utf8',
      timeout: 30000,
    },
  );
  assert.equal(result.status, 1);
  assert.match(result.stdout, /not ok [0-9]+ - Given an unreviewed photo or video/);
  console.log('Confirmed that the suite rejects a missing review check');
  writeFileSync(path.join(scratch, 'public/review.js'), policy);
  const tracking = readFileSync(path.join(root, 'public/tracking.js'), 'utf8');
  const inherited = tracking.replace('a.t === t && track.revealedAt === t', 'track.revealedAt !== undefined');
  assert.notEqual(inherited, tracking, 'Update the frame consent mutation');
  writeFileSync(path.join(scratch, 'public/tracking.js'), inherited);
  const leaked = spawnSync(process.execPath, ['--test', '--test-reporter=tap', 'tests/core.test.cjs'],
    { cwd: scratch, encoding: 'utf8', timeout: 30000 });
  assert.equal(leaked.status, 1);
  assert.match(leaked.stdout, /not ok [0-9]+ - Given identical geometry and brightness at a cut/);
  console.log('Confirmed that the suite rejects a transferred reveal');
} finally {
  rmSync(scratch, { recursive: true, force: true });
}
console.log(
  'RC13 architecture and documentation passed with ' +
    (baseline ? 'Git baseline' : 'working copy records'),
);
