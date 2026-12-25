import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';
import { createRequire } from 'node:module';
import test from 'node:test';

const require = createRequire(import.meta.url);

test('the local tsc command runs the primary compiler, including after a lockfile refresh', () => {
  // Hoisting @typescript/typescript6's transitive @typescript/old can
  // silently replace the tsc executable used by npm run build/typecheck.
  const actual = execSync('node_modules/.bin/tsc --version', {
    cwd: new URL('../', import.meta.url), encoding: 'utf8',
  }).trim();
  assert.equal(actual, `Version ${require('typescript/package.json').version}`);
});
