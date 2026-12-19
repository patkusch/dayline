// Mistyped options, clock changes, and secrets written in other ways.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { digest, localDay } from '../src/digest.js';
import { redact } from '../src/redact.js';

const run = (args, env = {}) => spawnSync('node', ['bin/dayline.js', ...args], { encoding: 'utf8', env: { ...process.env, ...env } });

// A sessions folder holding one request, made today.
function sessionsToday(t, text) {
  const root = mkdtempSync(join(tmpdir(), 'dayline-odd-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, 'p'));
  writeFileSync(join(root, 'p', 'a.jsonl'), JSON.stringify({
    type: 'user', cwd: join(root, 'shop'), timestamp: new Date().toISOString(), message: { content: text },
  }) + '\n');
  return root;
}

test('an option that needs a value is refused without one', () => {
  for (const args of [['--day'], ['--project'], ['--author', '--no-git'], ['--root']]) {
    const r = run(args);
    assert.equal(r.status, 1, args.join(' '));
    assert.match(r.stderr, new RegExp(`${args[0]} needs a value`));
  }
});

test('a day that is not in the calendar is refused', () => {
  for (const day of ['2026-02-30', '2026-13-01', '2026-00-10']) {
    const r = run(['--day', day]);
    assert.equal(r.status, 1, day);
    assert.match(r.stderr, new RegExp(`There is no ${day} in the calendar`));
  }
  assert.equal(run(['--day', '2028-02-29', '--no-git']).status, 0);
});

test('--day and --week together are refused, because --week always ends today', () => {
  const r = run(['--week', '--day', '2026-10-06']);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /--week is always the last 7 days/);
});

test('a --root that is not there is named, not read as an empty day', () => {
  const r = run(['--root', '/no/such/folder']);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /No folder at \/no\/such\/folder/);
});
