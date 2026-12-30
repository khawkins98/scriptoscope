import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import CrashStopReporter, { CRASH_LIMIT, isCrash } from './crash-stop-reporter.mjs';
import { reportTests } from './shards.mjs';

const failed = (message, status = 'failed') => ({ status, errors: [{ message }] });
const crash = failed('Error: page.goto: Page crashed'); // as recorded in run 52829958853
const passed = { status: 'passed', errors: [] };

function run(results) {
  let stops = 0; const logs = [];
  const reporter = new CrashStopReporter({ limit: 3, stop: () => stops++, log: line => logs.push(line) });
  for (const result of results) reporter.onTestEnd({ title: 't' }, result);
  return { stops, logs, end: reporter.onEnd() };
}

test('only page, target and browser crashes count', () => {
  for (const message of ['Error: page.goto: Page crashed', '\u001b[31mError: page.evaluate: Target crashed \u001b[39m', 'Target crashed',
    'browserType.launch: Target page, context or browser has been closed'])
    assert.equal(isCrash(failed(message)), true, message);
  assert.equal(isCrash({ status: 'timedOut', errors: [{ message: 'Test timeout of 180000ms exceeded.' }, { message: 'Error: page.goto: Page crashed' }] }), true);
  for (const message of ['Error: expect(received).toBe(expected)\n\nExpected: "Page crashed"', 'Test timeout of 180000ms exceeded.',
    'Error: page.click: Target page, context or browser has been closed', 'Error: page.goto: net::ERR_CONNECTION_REFUSED'])
    assert.equal(isCrash(failed(message)), false, message);
  assert.equal(isCrash({ ...crash, status: 'passed' }), false, 'an expected failure is not a crash');
  assert.equal(isCrash({ status: 'failed', errors: [{}] }), false);
});

test('a run stops once, after consecutive crashes only', () => {
  const stopped = run([passed, crash, crash, crash, crash]);
  assert.equal(stopped.stops, 1);
  assert.equal(stopped.logs.length, 1);
  assert.match(stopped.logs[0], /crashed in 3 tests in a row.*stopped early/);
  assert.deepEqual(stopped.end, { status: 'failed' });
  assert.equal(run([crash, crash, { status: 'skipped', errors: [] }, crash]).stops, 1, 'a skipped test does not end the streak');

  const assertion = failed('Error: expect(received).toBe(expected)');
  for (const results of [[crash, crash], [crash, crash, passed, crash, crash], [crash, crash, assertion, crash, crash], Array(50).fill(assertion),
    Array(50).fill(failed('Test timeout of 180000ms exceeded.', 'timedOut'))]) {
    const result = run(results);
    assert.equal(result.stops, 0);
    assert.equal(result.end, undefined, 'the run keeps its own status');
  }
});

// The real runner, with a spec that fails like a crashed browser but starts none.
function playwright(t, message) {
  const dir = mkdtempSync(join(tmpdir(), 'crash-stop-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const url = name => JSON.stringify(new URL(name, import.meta.url).href);
  writeFileSync(join(dir, 'fake.spec.mjs'), `import { test } from ${url('../../node_modules/@playwright/test/index.mjs')};
for (let i = 1; i <= ${CRASH_LIMIT + 3}; i++) test('t' + i, async () => { await new Promise(done => setTimeout(done, 50)); throw new Error(${JSON.stringify(message)}); });\n`);
  writeFileSync(join(dir, 'playwright.config.mjs'), `export default { testDir: '.', workers: 1, reporter: [[${JSON.stringify(fileURLToPath(new URL('./crash-stop-reporter.mjs', import.meta.url)))}], ['json', { outputFile: 'report.json' }]] };\n`);
  const cli = fileURLToPath(new URL('../../node_modules/@playwright/test/cli.js', import.meta.url));
  const { NODE_TEST_CONTEXT, ...env } = process.env;
  const result = spawnSync(process.execPath, [cli, 'test', '--config', join(dir, 'playwright.config.mjs')], { cwd: dir, encoding: 'utf8', timeout: 90_000, env });
  const statuses = reportTests(JSON.parse(readFileSync(join(dir, 'report.json'), 'utf8'))).flatMap(row => row.results.map(r => r.status));
  return { ...result, output: result.stdout + result.stderr, failed: statuses.filter(status => status === 'failed').length };
}

test('Playwright stops early, exits red and still writes its report', t => {
  const result = playwright(t, 'page.goto: Page crashed');
  assert.equal(result.status, 1, result.output);
  assert.match(result.output, new RegExp(`crashed in ${CRASH_LIMIT} tests in a row`));
  assert.equal(result.failed, CRASH_LIMIT);
});

test('Playwright runs every test when failures are not crashes', t => {
  const result = playwright(t, 'expect(received).toBe(expected)');
  assert.equal(result.status, 1, result.output);
  assert.doesNotMatch(result.output, /stopped early/);
  assert.equal(result.failed, CRASH_LIMIT + 3);
});
