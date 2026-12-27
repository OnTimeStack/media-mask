// Complement the protected check without replacing its policy or claiming publisher results.
import assert from 'node:assert/strict';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';

const [engine, base, candidate, reviewed] = process.argv.slice(2).map((p) => resolve(p));
assert.ok(engine && base && candidate && reviewed && new Set([engine, base, candidate, reviewed]).size === 4);
const load = (path) => import(pathToFileURL(join(engine, 'dist', path + '.js')));
const { inspectArchitecture } = await load('adapters/architecture');
const { inspectDocumentation } = await load('adapters/documentation');
const { environment } = await load('adapters/dev-container');
const { governanceCI } = await load('adapters/governance-ci');
const { evaluateArchitecture } = await load('domain/architecture');
const { auditDocumentation, spec } = await load('domain/documentation');
const { readProjectFile } = await load('adapters/project-files');
const { parseIntegerMessage } = await load('adapters/strict-json');

async function inspect(dir) {
  process.chdir(dir);
  const graph = await inspectArchitecture();
  const evidence = inspectDocumentation();
  const policy = governanceCI(graph.families);
  const record = readProjectFile('docs/architecture.json');
  const docs = readProjectFile('docs/documentation.json');
  return { graph, evidence, policy, record, docs, container: environment() };
}
const trusted = await inspect(reviewed);
const prior = await inspect(base);
const next = await inspect(candidate);
const { graph, policy, container, evidence } = next;
assert.deepEqual(graph.families, ['js-ts'], 'Review additional technology profiles separately');
assert.equal(next.record, prior.record, 'Architecture record changed');
assert.equal(next.docs, trusted.docs, 'Documentation reference changed');
if (next.docs !== prior.docs) {
  // A newly added assertion can disappear while still beating the old count.
  // Freeze the complete reviewed test inventory for the transition itself.
  const tests = record => record.files.filter(f => f.kind === 'test');
  assert.deepEqual(tests(evidence.snapshot), tests(parseIntegerMessage(trusted.docs)),
    'Tests differ from the reviewed transition inventory');
}
for (const [path, count] of Object.entries(trusted.graph.assertions)) {
  assert.ok((graph.assertions[path] ?? 0) >= count, 'Reviewed assertion regression');
}
assert.equal(policy.policyDigest, trusted.policy.policyDigest);
assert.ok(policy.guidance && trusted.policy.guidance);
// The pinned comparison engine predates Standard. Compare the entire policy,
// including newly generated modules, against the independent checkout.
const { readdirSync } = await import('node:fs');
function pinned(root, dir = '.github/ots-sdlc') {
  return readdirSync(join(root,dir), {withFileTypes:true}).flatMap(entry => {
    const path = dir + '/' + entry.name;
    if (entry.isDirectory()) return pinned(root,path);
    assert.ok(entry.isFile());
    return [[path, readProjectFile(join(root,path))]];
  }).sort(([a],[b])=>a.localeCompare(b));
}
assert.deepEqual(pinned(candidate), pinned(reviewed));
assert.equal(readProjectFile(join(candidate, '.github/workflows/ots-governance.yml')),
  readProjectFile(join(reviewed, '.github/ots-sdlc/workflow.yml')));
for (const file of ['AGENTS.md','RULES.md','GEMINI.md','CLAUDE.md','docs/engineering.json'])
  assert.equal(readProjectFile(join(candidate,file)), readProjectFile(join(base,file)));
const projectDrift = [...policy.conflicts, ...policy.missing].filter(
  (path) => !path.startsWith('.github/'),
);
assert.deepEqual(projectDrift, [], 'Project instructions or engineering record drift');
assert.ok(container.pass && container.status === 'generated', 'Dev Container drift');
for (const path of ['.devcontainer.json', '.devcontainer-lock.json', '.nvmrc', '.python-version']) {
  assert.ok(
    readProjectFile(join(base, path)) === readProjectFile(join(candidate, path)),
    'Review toolchain change separately',
  );
}
assert.equal(
  evaluateArchitecture(graph.modules, parseIntegerMessage(prior.record)).verdict,
  'pass',
);
assert.deepEqual(graph.gaps, []);
assert.ok(graph.signals.tests && !graph.missingTests.length);
const docs = auditDocumentation(evidence, prior.evidence.snapshot);
assert.equal(docs.verdict, 'pass', 'Documentation regression');
assert.ok(docs.coverage.specifications && docs.coverage.diagrams);
const assets = (record) => record.files.filter((f) => f.kind === 'asset');
assert.deepEqual(assets(evidence.snapshot), assets(parseIntegerMessage(prior.docs)));
const scenariosOf = record => record.files.filter(f=>spec.test(f.path));
assert.deepEqual(scenariosOf(evidence.snapshot), scenariosOf(parseIntegerMessage(next.docs)));
let assertions = 0,
  scenarios = 0;
for (const [file, n] of Object.entries(prior.graph.assertions)) {
  assert.ok((graph.assertions[file] ?? 0) >= n, 'Assertion regression');
  assertions += n;
}
for (const [file, page] of prior.evidence.pages) {
  if (!spec.test(file)) continue;
  const remaining = [...(evidence.pages.get(file)?.cases ?? [])];
  for (const value of page.cases) {
    const match = remaining.indexOf(value);
    assert.ok(match >= 0, 'Acceptance regression');
    remaining.splice(match, 1);
    scenarios++;
  }
}
assert.ok(scenarios >= 34 && assertions >= 115, 'Incomplete base');
console.log(
  'Preserved',
  scenarios,
  'acceptance cases and',
  assertions,
  'assertions. Independent results are separate.',
);
