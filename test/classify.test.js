'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');

const { classify, subjectOfPath } = require('../src/classify');

const file = (path, status, added = [], removed = [], extra = {}) => ({ path, status, added, removed, ...extra });

test('a new source file with an exported function is a feature, named after the function', () => {
  const r = classify([
    file('src/auth/google.ts', 'A', ['export async function googleLogin(token: string) {', '  return verify(token);', '}']),
  ]);
  assert.equal(r.prefix, 'whack');
  assert.equal(r.message, 'whack: add google login');
});

test('a fix comment plus a null guard in existing code is a bug fix', () => {
  const r = classify([
    file(
      'src/api/client.ts',
      'M',
      ['  // fix: requests hung forever when the server never answered', '  const res = await fetch(url, { signal: AbortSignal.timeout(5000) });', '  if (!res?.ok) return null;'],
      ['  const res = await fetch(url);'],
    ),
  ]);
  assert.equal(r.prefix, 'unbreak');
  assert.equal(r.message, 'unbreak: fix client');
});

test('markdown is documentation', () => {
  const r = classify([file('docs/installation.md', 'M', ['Run `npm install` first.'], ['Run install.'])]);
  assert.equal(r.message, 'scribble: update installation docs');
});

test('README changes read naturally', () => {
  assert.equal(classify([file('README.md', 'M', ['## Usage'], [])]).message, 'scribble: update readme');
});

test('test files are checkpoint, even when they mention bugs', () => {
  const r = classify([file('src/cart.test.ts', 'A', ["it('fixes the rounding bug', () => {", '  expect(total()).toBe(3);', '});'])]);
  assert.equal(r.prefix, 'checkpoint');
  assert.equal(r.message, 'checkpoint: add tests for cart');
});

test('stylesheets and layout edits are polish', () => {
  const r = classify([
    file('src/styles/dashboard.css', 'M', ['.card { padding: 16px; border-radius: 12px; }'], ['.card { padding: 8px; }']),
  ]);
  assert.equal(r.prefix, 'polish');
  assert.equal(r.message, 'polish: improve dashboard styling');
});

test('a styling-only edit to a component is polish', () => {
  const r = classify([
    file('src/components/Header.tsx', 'M', ['    <View style={{ padding: 12, alignItems: "center" }}>'], ['    <View style={{ padding: 8 }}>']),
  ]);
  assert.equal(r.prefix, 'polish');
});

test('model and prompt code is brainwave', () => {
  const r = classify([
    file('src/ml/predict.py', 'A', ['import torch', 'def predict(text):', '    logits = model(tokenizer(text))', '    return logits.softmax(-1)']),
  ]);
  assert.equal(r.prefix, 'brainwave');
  assert.equal(r.message, 'brainwave: add predict');
});

test('memoisation and caching are tune', () => {
  const r = classify([
    file(
      'src/lib/search.ts',
      'M',
      ['const cache = new Map<string, Result[]>();', '  if (cache.has(q)) return cache.get(q)!;', '  const rows = await Promise.all(parts.map(load));'],
      ['  const rows = [];', '  for (const p of parts) rows.push(await load(p));'],
    ),
  ]);
  assert.equal(r.prefix, 'tune');
  assert.equal(r.message, 'tune: speed up search');
});

test('renames and moves are blueprint', () => {
  const r = classify([
    file('src/core/store/sqlite.ts', 'R', [], [], { oldPath: 'src/db.ts' }),
    file('src/core/store/memory.ts', 'R', [], [], { oldPath: 'src/memoryDb.ts' }),
  ]);
  assert.equal(r.prefix, 'blueprint');
  assert.match(r.message, /^blueprint: restructure /);
});

test('build and CI config is blueprint', () => {
  const r = classify([file('.github/workflows/ci.yml', 'A', ['on: push', 'jobs:', '  test:', '    runs-on: ubuntu-latest'])]);
  assert.equal(r.prefix, 'blueprint');
});

test('code under experiments/ is experiment', () => {
  const r = classify([file('experiments/voice-journal/try_whisper.py', 'A', ['print("hi")'])]);
  assert.equal(r.prefix, 'experiment');
  assert.equal(r.message, 'experiment: prototype try whisper');
});

test('lockfiles are ignored', () => {
  const r = classify([file('package-lock.json', 'M', Array(500).fill('"x": 1,'), Array(400).fill('"y": 2,')), file('README.md', 'M', ['hi'])]);
  assert.equal(r.prefix, 'scribble');
});

test('a feature with its docs is still a feature, and the docs are reported as mixed in', () => {
  const r = classify([
    file('src/export.ts', 'A', ['export function exportJournal(store) {', '  const rows = store.list();', '  return rows.map(toMarkdown).join("\\n");', '}']),
    file('README.md', 'M', ['## Export', 'Use exportJournal() to get Markdown.']),
  ]);
  assert.equal(r.prefix, 'whack');
  assert.deepEqual(r.mixed.map((m) => m.prefix), ['scribble']);
});

test('nothing classifiable gives no prefix', () => {
  assert.equal(classify([]).prefix, null);
  assert.equal(classify([file('yarn.lock', 'M', ['a'])]).prefix, null);
});

test('confidence is a share of the total and marks unclear changes', () => {
  const clear = classify([file('docs/a.md', 'M', ['x'])]);
  assert.equal(clear.confidence, 1);
  assert.equal(clear.unsure, false);
});

test('subjects come from file names, skipping generic ones', () => {
  assert.equal(subjectOfPath('src/screens/JournalEntry.tsx'), 'journal entry');
  assert.equal(subjectOfPath('src/payments/index.ts'), 'payments');
  assert.equal(subjectOfPath('app/models/user_profile.rb'), 'user profile');
  assert.equal(subjectOfPath('tests/test_parser.py'), 'parser');
});
