import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

function checkout(t) {
  const cwd = mkdtempSync(join(tmpdir(), 'scriptoscope-hooks-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  // Never reuse a caller's index, repository, signing config or hook manager.
  const env = { ...process.env };
  for (const key of Object.keys(env)) if (key.startsWith('GIT_')) delete env[key];
  env.GIT_CONFIG_NOSYSTEM = '1';
  env.GIT_CONFIG_GLOBAL = join(cwd, 'empty-config');
  const run = (command, args, expected = 0) => {
    const { status, stderr, error } = spawnSync(command, args, { cwd, env, encoding: 'utf8' });
    if (error) throw error;
    assert.equal(status, expected, JSON.stringify(args) + '\n' + stderr);
  };
  cpSync(new URL('../.githooks/', import.meta.url), join(cwd, '.githooks'), { recursive: true });
  run('git', ['init', '-q']);
  run('git', ['config', 'user.email', 'test@example.invalid']);
  run('git', ['config', 'user.name', 'Test']);
  run('git', ['config', 'core.hooksPath', '.githooks']);
  return {
    stage(text) {
      writeFileSync(join(cwd, 'example'), text);
      run('git', ['add', 'example']);
    },
    commit: (message, status) => run('git', ['commit', '--allow-empty', '-m', message], status),
    title: (title, status) => run('sh', ['.githooks/check-subject', title], status),
  };
}

test('pre-commit rejects staged whitespace errors and conflict markers', t => {
  const { stage, commit } = checkout(t);
  stage('trailing space \n');
  commit('test: reject whitespace', 1);
  stage('<<<<<<< HEAD\n');
  commit('test: reject conflict markers', 1);
  stage('clean\n');
  commit('test: accept clean changes');
});

test('PR titles and commits share a subject check, including dependency updates', t => {
  const { commit, title } = checkout(t);
  for (const subject of ['docs: explain setup', 'fix(ui)!: change layout', 'chore(deps-dev): bump vite']) {
    commit(subject);
    title(subject);
  }
  for (const subject of ['missing prefix', 'fix(): empty scope', 'docs:no space', 'chore:  ']) {
    commit(subject, 1);
    title(subject, 1);
  }
  title('bad\ndocs: valid second line', 1);
});

test('Git exceptions apply only to commits and never bypass attribution rules', t => {
  const { commit, title } = checkout(t);
  for (const subject of ['Merge branch "test"', 'Revert "fix: example"', 'fixup! test: example',
    'squash! fix: example', 'amend! docs: example']) {
    commit(subject);
    title(subject, 1);
  }
  commit('docs: retain credits\n\nSource: Example\n# Co-Authored-By: template');
  commit('docs: reject trailer\n\nCo-Authored-By: Test <test@example.invalid>', 1);
  commit('fixup! docs: example\n\nco-authored-by: Test <test@example.invalid>', 1);
});
