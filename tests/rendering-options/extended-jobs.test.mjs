import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { EXTENDED_JOBS, extendedJobs, jobCount } from './extended-jobs.mjs';
import { INTERACTION_SPECS, requiredInteractionSpecs } from './interaction-specs.mjs';
import { extendedIgnoredSpecs } from './pr-tier.mjs';
import { compareParity } from './shards.mjs';

const PERF = 'frame-pass-through-perf.spec.mjs';
const run = (...args) => execFileSync(process.execPath, [fileURLToPath(new URL('./extended-jobs.mjs', import.meta.url)), ...args], { encoding: 'utf8', stdio: 'pipe' }).trim();

async function extendedConfig(reportOnly) {
  const env = { SCRIPTOSCOPE_RENDERING_PROFILE: 'extended', SCRIPTOSCOPE_RENDERING_REPORT_ONLY: reportOnly };
  const saved = Object.keys(process.env).filter(key => key.startsWith('SCRIPTOSCOPE_RENDERING_')).map(key => [key, process.env[key]]);
  try {
    for (const [key] of saved) delete process.env[key];
    Object.assign(process.env, env);
    return (await import(`./playwright.config.mjs?report-only=${reportOnly}`)).default;
  } finally {
    for (const key of Object.keys(env)) delete process.env[key];
    for (const [key, value] of saved) process.env[key] = value;
  }
}

test('the job list covers every extended project once, whole or as matrix plus rest', async () => {
  const projects = (await extendedConfig('')).projects.map(project => project.name).sort();
  assert.deepEqual([...new Set(EXTENDED_JOBS.map(job => job.project))].sort(), projects);
  for (const project of projects) {
    const parts = EXTENDED_JOBS.filter(job => job.project === project).map(job => job.part).sort();
    assert.ok(['all', 'matrix,rest'].includes(parts.join()), `${project}: ${parts}`);
  }
});

test('each browser choice selects its own jobs with unique artifact names', () => {
  const all = extendedJobs('all'), name = job => `${job.project}-${job.part}-${job.shard}`;
  assert.equal(new Set(all.map(name)).size, all.length);
  assert.deepEqual(['chromium', 'firefox', 'webkit'].flatMap(browser => extendedJobs(browser)).map(name).sort(), all.map(name).sort());
  assert.ok(extendedJobs('firefox').every(job => job.project === 'firefox-dpr1'));
  assert.deepEqual(JSON.parse(run('matrix', 'webkit')), { include: extendedJobs('webkit') });
  assert.equal(run('count', 'firefox-dpr1'), String(extendedJobs('firefox').length));
  assert.throws(() => extendedJobs('safari'), /browsers must be/);
  assert.throws(() => jobCount('firefox-dpr2'), /no extended jobs/);
  assert.throws(() => run('matrix', ''), /browsers must be/);
});

test('parity fails if any listed job is missing or runs twice', () => {
  const jobs = extendedJobs('all');
  const report = (subset, ran) => ({ suites: [{ title: 'a.spec.mjs', file: 'a.spec.mjs', specs: subset.map(job => ({ title: `${job.part} ${job.shard}`, file: 'a.spec.mjs', line: 1, column: 1,
    tests: [{ projectName: job.project, status: 'expected', results: ran ? [{ status: 'passed' }] : [] }] })) }] });
  const list = report(jobs, false), reports = jobs.map(job => report([job], true));
  assert.deepEqual(compareParity(list, reports).errors, []);
  for (const [index, job] of jobs.entries()) {
    assert.deepEqual(compareParity(list, reports.toSpliced(index, 1)).errors, [`listed but not run: ${job.project} › a.spec.mjs:1:1 › ${job.part} ${job.shard}`]);
    assert.match(compareParity(list, [...reports, reports[index]]).errors.join(), /ran in more than one shard/);
  }
});

test('HPT36 timing always runs in WebKit, and elsewhere only when report-only numbers are requested', async () => {
  for (const [reportOnly, engines] of [['', ['webkit']], ['1', ['chromium', 'firefox', 'webkit']]]) {
    for (const { name, testIgnore, use } of (await extendedConfig(reportOnly)).projects) {
      assert.ok(testIgnore.includes('goldens.spec.mjs'), `${name} keeps the shared ignores`);
      assert.equal(!testIgnore.includes(PERF), engines.includes(use.browserName), `${name}, report-only "${reportOnly}"`);
    }
  }
  assert.deepEqual(extendedIgnoredSpecs('webkit', false), []);
  assert.deepEqual(requiredInteractionSpecs('webkit', false), [...INTERACTION_SPECS]);
  assert.deepEqual(requiredInteractionSpecs('firefox', true), [...INTERACTION_SPECS]);
  assert.deepEqual(requiredInteractionSpecs('firefox', false), INTERACTION_SPECS.filter(name => name !== PERF));
});
