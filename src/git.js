'use strict';
// Reads the staged changes from git. Uses execFileSync with argument arrays (never a shell), so file
// names cannot inject commands.
const { execFileSync } = require('child_process');

const MAX_FILES = 150;
const MAX_PATCH_BYTES = 200_000;

function git(args, cwd) {
  return execFileSync('git', args, {
    cwd,
    encoding: 'utf8',
    maxBuffer: 32 * 1024 * 1024,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
}

/** Parses `git diff --name-status -z` output into [{status, path, oldPath}]. */
function parseNameStatus(out) {
  const t = out.split('\0').filter((x) => x !== '');
  const files = [];
  for (let i = 0; i < t.length; ) {
    const status = t[i];
    const kind = status[0];
    if (kind === 'R' || kind === 'C') {
      files.push({ status: kind, oldPath: t[i + 1], path: t[i + 2] });
      i += 3;
    } else {
      files.push({ status: kind, path: t[i + 1] });
      i += 2;
    }
  }
  return files;
}

/** Splits a -U0 patch into added and removed lines. */
function parsePatch(patch) {
  const added = [];
  const removed = [];
  let binary = false;
  let inHunk = false;
  for (const line of patch.split('\n')) {
    if (line.startsWith('@@')) {
      inHunk = true;
      continue;
    }
    if (!inHunk) {
      if (line.startsWith('Binary files')) binary = true;
      continue;
    }
    if (line.startsWith('+')) added.push(line.slice(1));
    else if (line.startsWith('-')) removed.push(line.slice(1));
    else if (line.startsWith('diff --git')) inHunk = false;
  }
  return { added, removed, binary };
}

/** Changes for a diff selector (['--cached'] = staged, ['abc^', 'abc'] = one commit). */
function changes(cwd, selector) {
  const files = parseNameStatus(git(['diff', ...selector, '--name-status', '-M', '-z'], cwd));
  return files.map((f, i) => {
    if (i >= MAX_FILES) return { ...f, added: [], removed: [], binary: false, truncated: true };
    const paths = f.oldPath ? [f.oldPath, f.path] : [f.path];
    let patch = git(['diff', ...selector, '-U0', '-M', '--no-color', '--no-ext-diff', '--', ...paths], cwd);
    if (patch.length > MAX_PATCH_BYTES) patch = patch.slice(0, MAX_PATCH_BYTES);
    return { ...f, ...parsePatch(patch) };
  });
}

/** The staged changes: [{path, oldPath?, status: 'A'|'M'|'D'|'R'|'C'|'T', added: string[], removed: string[], binary}]. */
const stagedChanges = (cwd = process.cwd()) => changes(cwd, ['--cached']);

const EMPTY_TREE = '4b825dc642cb6eb9a060e54bf8d69288fbee4904';

/** The changes one commit made (against its first parent; the first commit against the empty tree). */
function commitChanges(sha, cwd = process.cwd()) {
  if (!/^[0-9a-f]{7,64}$/i.test(sha)) throw new Error(`not a commit id: ${sha}`);
  let parent = EMPTY_TREE;
  try {
    parent = git(['rev-parse', '--verify', '--quiet', `${sha}^1`], cwd).trim();
  } catch {
    // root commit
  }
  return changes(cwd, [parent, sha]);
}

/** Recent non-merge commits: [{sha, subject}]. */
function recentCommits(n, cwd = process.cwd()) {
  return git(['log', '--no-merges', `-${Math.max(1, Math.min(500, n | 0))}`, '--format=%H%x09%s'], cwd)
    .split('\n')
    .filter(Boolean)
    .map((l) => {
      const [sha, ...rest] = l.split('\t');
      return { sha, subject: rest.join('\t') };
    });
}

module.exports = { git, stagedChanges, commitChanges, recentCommits, parseNameStatus, parsePatch };
