import { parsePackResult } from './npm-pack-result.mjs';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { commands, installLatest, matchesRegistry, packageName, packPublished, pagesReady, registryVersion, resolveReleaseTag, selectReleaseGate, validateRelease, verifyCandidate, waitForLatest, waitForRegistry } from './npm-release.mjs';

test('release identity rejects a mismatched tag, version constant or example dependency', () => {
  const manifest = { name: packageName, version: '0.10.0', publishConfig: { access: 'public' } };
  const lock = { name: packageName, version: '0.10.0', packages: { '': { name: packageName, version: '0.10.0' } } };
  const example = { dependencies: { [packageName]: '^0.10.0' } };
  const source = "export const VERSION = '0.10.0';";
  validateRelease(manifest, lock, example, source, 'v0.10.0');
  assert.throws(() => validateRelease(manifest, lock, example, source, 'v0.9.0'));
  assert.throws(() => validateRelease(manifest, lock, example, "export const VERSION = '0.9.0';", 'v0.10.0'));
  assert.throws(() => validateRelease(manifest, lock, { dependencies: {} }, source, 'v0.10.0'));
});

test('only a completed green dispatch/schedule on the exact commit qualifies', () => {
  const valid = { head_sha: 'target', status: 'completed', conclusion: 'success', event: 'workflow_dispatch' };
  assert.equal(selectReleaseGate([valid], 'target'), valid);
  for (const changed of [{ head_sha: 'preview' }, { status: 'in_progress' }, { conclusion: 'failure' }, { event: 'pull_request' }]) {
    assert.throws(() => selectReleaseGate([{ ...valid, ...changed }], 'target'));
  }
});

test('release tags must belong to main and match the workflow provenance commit', async () => {
  const gate = { head_sha: 'tagged', status: 'completed', conclusion: 'success', event: 'schedule' };
  const github = {
    rest: {
      git: { getRef: async () => ({ data: { object: { type: 'commit', sha: 'tagged' } } }) },
      repos: { compareCommitsWithBasehead: async () => ({ data: { status: 'ahead' } }) },
      actions: { listWorkflowRuns() {} },
    },
    paginate: async () => [gate],
  };
  assert.equal((await resolveReleaseTag(github, {}, 'v0.10.0', 'tagged')).sha, 'tagged');
  await assert.rejects(() => resolveReleaseTag(github, {}, 'v0.10.0', 'newer-main'), /provenance/);
  github.rest.repos.compareCommitsWithBasehead = async () => ({ data: { status: 'diverged' } });
  await assert.rejects(() => resolveReleaseTag(github, {}, 'v0.10.0', 'tagged'), /belong to main/);
});

test('registry absence is distinct from outage and integrity mismatch', async () => {
  assert.equal(await registryVersion('latest', async () => ({ status: 404 })), null);
  await assert.rejects(() => registryVersion('latest', async () => ({ status: 503, ok: false })), /503/);
  const expected = { name: packageName, version: '0.10.0', integrity: 'sha512-tested' };
  matchesRegistry({ ...expected, dist: { integrity: expected.integrity } }, expected);
  assert.throws(() => matchesRegistry({ ...expected, dist: { integrity: 'sha512-other' } }, expected), /integrity/);
  assert.throws(() => matchesRegistry(null, expected), /not available/);
});

test('publication propagation retries are bounded and never hide wrong bytes or outages', async () => {
  const expected = { name: packageName, version: '0.10.0', integrity: 'sha512-tested' };
  let requests = 0, waits = 0;
  const sleep = async () => { waits++; };
  const fetcher = async () => ++requests < 3 ? { status: 404 } : {
    ok: true, json: async () => ({ ...expected, dist: { integrity: expected.integrity } }),
  };
  await waitForRegistry(expected, { fetcher, sleep });
  assert.deepEqual([requests, waits], [3, 2]);
  requests = 0; waits = 0;
  await assert.rejects(() => waitForRegistry(expected, { fetcher: async () => { requests++; return { status: 404 }; }, sleep, attempts: 3 }), /bounded retries/);
  assert.deepEqual([requests, waits], [3, 2]);
  waits = 0;
  await assert.rejects(() => waitForRegistry(expected, { fetcher: async () => ({ ok: true, json: async () => ({ ...expected, dist: { integrity: 'wrong' } }) }), sleep }), /integrity/);
  await assert.rejects(() => waitForRegistry(expected, { fetcher: async () => ({ ok: false, status: 503 }), sleep }), /503/);
  assert.equal(waits, 0);
});

test('publication and promotion each get ten minutes to propagate by default', async () => {
  const expected = { name: packageName, version: '0.10.0' };
  for (const wait of [
    options => waitForRegistry(expected, { fetcher: async () => ({ status: 404 }), ...options }),
    options => waitForLatest('0.10.0', async () => '0.9.0', options),
  ]) {
    let waited = 0;
    await assert.rejects(() => wait({ sleep: async ms => { waited += ms; } }), /bounded retries/);
    assert.equal(waited, 600_000);
  }
});

test('promotion retries an old version but not a failed install', async () => {
  const versions = ['0.9.0', '0.9.0', '0.10.0'];
  let waits = 0;
  const sleep = async () => { waits++; };
  await waitForLatest('0.10.0', async () => versions.shift(), { sleep });
  assert.deepEqual([versions.length, waits], [0, 2]);
  await assert.rejects(() => waitForLatest('0.10.0', async () => { throw new Error('install failed'); }, { sleep }), /install failed/);
  assert.equal(waits, 2);
});

test('downloading retries only a listing that lacks the version', async () => {
  const failure = stdout => Object.assign(new Error('npm failed'), { stdout });
  const missing = failure(JSON.stringify({ error: { code: 'ETARGET' } }));
  const results = [missing, missing, 'packed'];
  let waits = 0;
  const calls = [];
  const sleep = async () => { waits++; };
  const run = (command, args) => {
    calls.push(args);
    const result = results.shift();
    if (result instanceof Error) throw result;
    return result;
  };
  assert.equal(await packPublished('0.10.0', 'target', { run, sleep }), 'packed');
  assert.equal(waits, 2);
  assert(calls.every(args => args.includes('--prefer-online') && args.includes(`${packageName}@0.10.0`)));
  for (const stdout of [JSON.stringify({ error: { code: 'EINTEGRITY' } }), '', undefined]) {
    await assert.rejects(() => packPublished('0.10.0', 'target', { run: () => { throw failure(stdout); }, sleep }), /npm failed/);
  }
  assert.equal(waits, 2);
  await assert.rejects(() => packPublished('0.10.0', 'target', { run: () => { throw missing; }, sleep }), /bounded retries/);
  assert.equal(waits, 14);
});

test('the ordinary install bypasses the cached listing and reads the installed version', () => {
  const calls = [];
  const version = installLatest('consumer', (command, args) => { calls.push(args); return '0.10.0\n'; });
  assert.equal(version, '0.10.0');
  assert(calls[0].includes('--prefer-online') && calls[0].at(-1) === packageName);
});

test('the workflow calls only known release commands', async () => {
  const workflow = await readFile(new URL('../.github/workflows/publish-npm.yml', import.meta.url), 'utf8');
  const called = [...workflow.matchAll(/npm-release\.mjs (\S+)/g)].map(match => match[1]);
  assert.deepEqual([...called].sort(), [...commands].sort());
});

test('Pages requires matching latest plus a completed successful promotion, not prepare/next', async () => {
  const manifest = { name: packageName, version: '0.10.0' };
  const fetcher = async () => ({ ok: true, json: async () => manifest });
  const run = { head_sha: 'released', status: 'completed', conclusion: 'success', event: 'workflow_dispatch', display_title: 'npm v0.10.0 (latest)' };
  let runs = [run];
  const github = { rest: { git: { getRef: async () => ({ data: { object: { type: 'commit', sha: 'released' } } }) }, actions: { listWorkflowRuns() {} } }, paginate: async () => runs };
  assert.equal(await pagesReady(github, {}, manifest, fetcher), true);
  for (const changed of [{ display_title: 'npm v0.10.0 (prepare)' }, { display_title: 'npm v0.10.0 (next)' }, { conclusion: 'failure' }, { status: 'in_progress' }, { head_sha: 'moved' }]) {
    runs = [{ ...run, ...changed }];
    assert.equal(await pagesReady(github, {}, manifest, fetcher), false);
  }
  runs = [run];
  assert.equal(await pagesReady(github, {}, { ...manifest, version: '0.11.0' }, fetcher), false);
  assert.equal(await pagesReady(github, {}, manifest, async () => ({ status: 404 })), false);
  await assert.rejects(() => pagesReady(github, {}, manifest, async () => ({ status: 503, ok: false })), /503/);
});

test('artifact verification binds bytes and metadata to the pack job and release commit', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'npm-release-check-'));
  try {
    const bytes = Buffer.from('tested candidate');
    const metadata = { name: packageName, version: '0.10.0', sha: 'a'.repeat(40), filename: 'candidate.tgz',
      integrity: `sha512-${createHash('sha512').update(bytes).digest('base64')}` };
    await writeFile(join(dir, 'candidate.tgz'), bytes);
    await writeFile(join(dir, 'release.json'), JSON.stringify(metadata));
    const expected = { sha: metadata.sha, version: metadata.version, integrity: metadata.integrity };
    await verifyCandidate(dir, expected);
    await assert.rejects(verifyCandidate(dir, { ...expected, integrity: undefined }), /Missing candidate job/);
    await assert.rejects(verifyCandidate(dir, { ...expected, sha: undefined }), /full source commit/);
    await assert.rejects(verifyCandidate(dir, { ...expected, sha: 'b'.repeat(40) }), /another commit/);
    await assert.rejects(verifyCandidate(dir, { ...expected, version: '0.11.0' }), /version differs/);
    await writeFile(join(dir, 'candidate.tgz'), 'modified');
    await assert.rejects(verifyCandidate(dir, expected), /changed/);
    const replacement = `sha512-${createHash('sha512').update('modified').digest('base64')}`;
    await writeFile(join(dir, 'release.json'), JSON.stringify({ ...metadata, integrity: replacement }));
    await assert.rejects(verifyCandidate(dir, expected), /differs from the pack job/);
    await writeFile(join(dir, 'release.json'), JSON.stringify({ ...metadata, filename: '../candidate.tgz' }));
    await assert.rejects(verifyCandidate(dir, expected), /inside/);
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test('npm pack identity supports npm 11 arrays and npm 12 keyed results', () => {
  const packed = { name: packageName, filename: 'candidate.tgz', integrity: 'sha512-test' };
  for (const result of [[packed], { [packageName]: packed }]) {
    assert.deepEqual(parsePackResult(JSON.stringify(result)), packed);
  }
  for (const result of [[], {}, [packed, packed], { error: { code: 'E401' } }]) {
    assert.throws(() => parsePackResult(JSON.stringify(result)));
  }
});
