'use strict';
// End to end: real git repositories in a temp folder, real hooks, real commits.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const { checkMessage } = require('../src/conventions');
const { commitMsg } = require('../src/hooks');
const { install, uninstall } = require('../src/install');

const BIN = path.join(__dirname, '..', 'bin', 'whackiest.js');

function repo() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'whackiest-'));
  const run = (args, env = {}) =>
    execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', ...args], {
      cwd: dir,
      encoding: 'utf8',
      env: { ...process.env, ...env },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
  run(['init', '-q', '-b', 'main']);
  run(['config', 'core.hooksPath', '.git/hooks']);
  const write = (p, text) => {
    fs.mkdirSync(path.dirname(path.join(dir, p)), { recursive: true });
    fs.writeFileSync(path.join(dir, p), text);
  };
  const lastMessage = () => run(['log', '-1', '--format=%B']).trim();
  return { dir, run, write, lastMessage };
}

test('install adds both hooks and a self-contained copy of the kit', () => {
  const r = repo();
  const out = install({ cwd: r.dir });
  for (const h of ['prepare-commit-msg', 'commit-msg']) assert.ok(fs.existsSync(path.join(out.dir, h)));
  assert.ok(fs.existsSync(path.join(out.dir, 'whackiest', 'bin', 'whackiest.js')));
});

test('git commit -m without a prefix gets the right prefix added to your own words', () => {
  const r = repo();
  install({ cwd: r.dir });
  r.write('src/auth/google.ts', 'export async function googleLogin(token) {\n  return token;\n}\n');
  r.run(['add', '.']);
  r.run(['commit', '-q', '-m', 'Add Google sign in']);
  assert.equal(r.lastMessage(), 'whack: add Google sign in');
});

test('the editor flow suggests a full message the developer can accept as is', () => {
  const r = repo();
  install({ cwd: r.dir });
  r.write('README.md', '# demo\n');
  r.run(['add', '.']);
  r.run(['commit', '-q'], { GIT_EDITOR: 'true' }); // "true" saves the file unchanged = accepting the suggestion
  assert.equal(r.lastMessage(), 'scribble: add readme');
});

test('the developer can edit the suggestion in the editor', () => {
  const r = repo();
  install({ cwd: r.dir });
  r.write('README.md', '# demo\n');
  r.run(['add', '.']);
  const editor = path.join(r.dir, '..', `edit-${path.basename(r.dir)}.js`);
  fs.writeFileSync(editor, "const fs=require('fs');const f=process.argv[2];fs.writeFileSync(f, fs.readFileSync(f,'utf8').replace(/^scribble: .*$/m,'scribble: write the project intro'));");
  r.run(['commit', '-q'], { GIT_EDITOR: `node "${editor.replace(/\\/g, '/')}"` });
  assert.equal(r.lastMessage(), 'scribble: write the project intro');
});

test('an already-prefixed message is left alone', () => {
  const r = repo();
  install({ cwd: r.dir });
  r.write('src/a.ts', 'export const a = 1;\n');
  r.run(['add', '.']);
  r.run(['commit', '-q', '-m', 'experiment: try a constant']);
  assert.equal(r.lastMessage(), 'experiment: try a constant');
});

test('a mixed commit names the other kinds of change in the body', () => {
  const r = repo();
  install({ cwd: r.dir });
  r.write('src/export.ts', 'export function exportJournal(store) {\n  const rows = store.list();\n  return rows.map(String).join("\\n");\n}\n');
  r.write('src/styles/theme.css', '.card { padding: 16px; border-radius: 12px; color: #333; }\n.title { font-size: 20px; margin: 0 0 8px; }\n');
  r.run(['add', '.']);
  r.run(['commit', '-q'], { GIT_EDITOR: 'true' });
  const [head, , also] = r.lastMessage().split('\n');
  // Either kind may lead; the other must be named in the body.
  assert.deepEqual([head, also.replace(/^Also /, '')].sort(), ['polish: improve theme styling', 'whack: add export journal']);
});

test('a feature with its own tests is one feature, not a mixed commit', () => {
  const r = repo();
  install({ cwd: r.dir });
  r.write('src/export.ts', 'export function exportJournal(store) {\n  return store.list().join("\\n");\n}\n');
  r.write('src/export.test.ts', "test('exports', () => {\n  expect(exportJournal({ list: () => ['a', 'b'] })).toBe('a\\nb');\n  expect(exportJournal({ list: () => [] })).toBe('');\n});\n");
  r.run(['add', '.']);
  r.run(['commit', '-q'], { GIT_EDITOR: 'true' });
  assert.equal(r.lastMessage(), 'whack: add export journal');
});

test('commit-msg rejects a message that breaks the convention', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'whackiest-msg-'));
  const f = path.join(dir, 'MSG');
  fs.writeFileSync(f, 'feat: add login\n');
  const logs = [];
  assert.equal(commitMsg([f], { cwd: dir, log: (s) => logs.push(s) }), 1);
  assert.match(logs[0], /"feat" is not a wHACKiest prefix/);
  fs.writeFileSync(f, 'whack: add login\n# a comment\n');
  assert.equal(commitMsg([f], { cwd: dir, log: () => {} }), 0);
});

test('checkMessage accepts scopes and git-generated messages, rejects the rest', () => {
  assert.equal(checkMessage('unbreak(api): resolve timeout'), null);
  assert.equal(checkMessage('Merge branch main into feature'), null);
  assert.equal(checkMessage('fixup! whack: add login'), null);
  assert.match(checkMessage('add login'), /must look like/);
  assert.match(checkMessage(''), /empty/);
  assert.match(checkMessage('whack:no space'), /must look like/);
});

test('WHACKIEST_SKIP=1 skips both hooks', () => {
  const r = repo();
  install({ cwd: r.dir });
  r.write('a.txt', 'x');
  r.run(['add', '.']);
  r.run(['commit', '-q', '-m', 'anything goes'], { WHACKIEST_SKIP: '1' });
  assert.equal(r.lastMessage(), 'anything goes');
});

test('install refuses to overwrite a hook it did not write, and --force keeps it as .bak', () => {
  const r = repo();
  const hook = path.join(r.dir, '.git', 'hooks', 'commit-msg');
  fs.mkdirSync(path.dirname(hook), { recursive: true });
  fs.writeFileSync(hook, '#!/bin/sh\necho mine\n');
  assert.throws(() => install({ cwd: r.dir }), /existing hooks found/);
  install({ cwd: r.dir, force: true });
  assert.equal(fs.readFileSync(`${hook}.bak`, 'utf8'), '#!/bin/sh\necho mine\n');
  uninstall({ cwd: r.dir });
  assert.equal(fs.readFileSync(hook, 'utf8'), '#!/bin/sh\necho mine\n');
});

test('the CLI suggest command prints the message for what is staged', () => {
  const r = repo();
  r.write('src/styles/theme.css', 'body { color: #222; padding: 4px; }\n');
  r.run(['add', '.']);
  const out = execFileSync('node', [BIN, 'suggest'], { cwd: r.dir, encoding: 'utf8' });
  assert.match(out.split('\n')[0], /^polish: improve theme styling$/);
});
