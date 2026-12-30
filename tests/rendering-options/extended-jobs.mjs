#!/usr/bin/env node
// The extended matrix's CI jobs (rendering-extended.yml). This is the one list:
// the workflow builds its job matrix from it, the release gate takes its expected
// report count from it, and extended-jobs.test.mjs checks it.
//
//   extended-jobs.mjs matrix <all|chromium|firefox|webkit>   GitHub matrix JSON
//   extended-jobs.mjs count <project>                        jobs for one project
//
// Playwright cuts shards as contiguous runs of equal test count, not equal time.
// The chromium-dpr1 corpus matrix is 18 tests and about 30 minutes, so it gets
// its own two jobs. CI.md "CI sharding" has the measurements behind the counts;
// measure again before changing them. The parity job proves the coverage.
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const EXTENDED_JOBS = Object.freeze([
  { project: 'chromium-dpr1', part: 'matrix', shards: 2 },
  { project: 'chromium-dpr1', part: 'rest', shards: 3 },
  { project: 'chromium-dpr2', part: 'all', shards: 3 },
  { project: 'firefox-dpr1', part: 'all', shards: 4 },
  { project: 'webkit-dpr1', part: 'all', shards: 3 },
]);
const BROWSERS = ['chromium', 'firefox', 'webkit'];

/** One entry per CI job: `part` is SCRIPTOSCOPE_RENDERING_PART, `shard`/`of` is --shard. */
export function extendedJobs(browsers = 'all') {
  if (browsers !== 'all' && !BROWSERS.includes(browsers)) throw new Error(`browsers must be all, ${BROWSERS.join(', ')}, not ${browsers}`);
  return EXTENDED_JOBS.filter(({ project }) => browsers === 'all' || project.startsWith(`${browsers}-`))
    .flatMap(({ project, part, shards }) => Array.from({ length: shards }, (_, i) => ({ project, part, shard: i + 1, of: shards })));
}

export function jobCount(project) {
  const count = extendedJobs().filter(job => job.project === project).length;
  if (!count) throw new Error(`no extended jobs for project ${project}`);
  return count;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [command, value] = process.argv.slice(2);
  if (command === 'matrix') console.log(JSON.stringify({ include: extendedJobs(value) }));
  else if (command === 'count') console.log(jobCount(value));
  else throw new Error('usage: extended-jobs.mjs matrix <browsers> | count <project>');
}
