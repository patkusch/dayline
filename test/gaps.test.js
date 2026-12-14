import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { digest } from '../src/digest.js';
import { render } from '../src/render.js';

const FAKE_KEY = 'ghp_' + 'a1B2c3D4e5F6g7H8i9J0'; // made up
const session = (text, title = null) => [{ id: 's', cwd: '/tmp/demo', title, events: [{ t: new Date('2026-10-06T10:00:00').getTime(), prompt: text, files: [], shell: [], tokens: null }] }];
const page = (sessions) => render(digest(sessions, { from: '2026-10-06', withGit: false }));

test('a key that sits where a long request is cut is hidden whole, not shown in part', () => {
  const text = page(session(`${'x'.repeat(145)} ${FAKE_KEY}`));
  assert.doesNotMatch(text, /ghp_/);
});

test('a key in a session title is hidden', () => {
  const text = page(session('hello', `Try ${FAKE_KEY}`));
  assert.match(text, /Sessions: Try \[hidden\]/);
});
