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

test('a day is as long as it really is when the clocks change', () => {
  const code = `
    import { digest } from './src/digest.js';
    const at = (iso) => ({ t: Date.parse(iso), prompt: 'x', files: [], shell: [], tokens: null });
    const count = (day, iso) => digest([{ cwd: '/w/shop', events: [at(iso)] }], { from: day, withGit: false }).projects.length;
    console.log([
      count('2026-10-25', '2026-10-25T23:30:00Z'), // 25 hours long: 23:30 is still that day
      count('2026-10-26', '2026-10-25T23:30:00Z'),
      count('2026-03-29', '2026-03-29T23:30:00Z'), // 23 hours long: 00:30 the next day is not
      count('2026-03-30', '2026-03-29T23:30:00Z'),
    ].join(' '));`;
  const r = spawnSync('node', ['--input-type=module', '-e', code], { encoding: 'utf8', env: { ...process.env, TZ: 'Europe/London' } });
  assert.equal(r.stdout.trim(), '1 0 0 1', r.stderr);
});

test('a day is not dropped from the week because of words in a request', (t) => {
  const root = sessionsToday(t, 'Why does it say Nothing recorded?');
  const r = run(['--week', '--no-git', '--root', root]);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /Why does it say Nothing recorded/);
  assert.equal(r.stdout.match(/^### /gm).length, 1);
});

test('OLLAMA_HOST is read the way Ollama itself reads it', async () => {
  const { address } = await import('../src/ollama.js');
  for (const [given, want] of [
    ['127.0.0.1:11434', 'http://127.0.0.1:11434'], ['0.0.0.0', 'http://localhost:11434'], ['0.0.0.0:9000', 'http://localhost:9000'],
    ['mybox', 'http://mybox:11434'], ['http://localhost:11434/', 'http://localhost:11434'], ['https://models.example', 'https://models.example'],
  ]) assert.equal(address(given), want);
});

test('an empty day is not sent to the model, which would have to make something up', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'dayline-odd-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const r = run(['--root', root, '--summarize', 'gemma3'], { OLLAMA_HOST: 'http://127.0.0.1:1' });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /Nothing recorded/);
});

test('Google keys, GitLab tokens and bearer tokens are hidden', () => {
  for (const secret of ['AIza' + 'B'.repeat(35), 'glpat-' + 'c'.repeat(20), 'Bearer ' + 'd'.repeat(30)]) {
    assert.equal(redact(`use ${secret} here`), 'use [hidden] here');
  }
  assert.equal(redact('the bearer of bad news'), 'the bearer of bad news');
});

test('a password in quotes is hidden, spaces and all', () => {
  assert.equal(redact('password = "correct horse battery" now'), 'password =[hidden] now');
  assert.equal(redact('{"password": "hunter22", "user": "pat"}'), '{"password"=[hidden], "user": "pat"}');
  assert.equal(redact("token: 'abc def'"), 'token=[hidden]');
});
