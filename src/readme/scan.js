'use strict';
// Reads a repository: which files it tracks, its manifests, its problem statement and its existing docs.
// Uses `git ls-files` when it can, so ignored files (build output, .env, secrets) are never read.
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const MAX_FILES = 20_000;
const MAX_READ = 256 * 1024;
const SKIP_DIRS = new Set([
  '.git', 'node_modules', 'dist', 'build', 'out', '.next', '.nuxt', '.expo', '.turbo', 'coverage', 'vendor', 'venv', '.venv',
  'env', '__pycache__', 'target', '.gradle', 'Pods', '.idea', '.vscode', '.dart_tool', '.cache', '.claude', '.pytest_cache',
]);
/** Never read, even if tracked: they can hold secrets. */
const SECRET = /(^|\/)(\.env(\.(?!example|sample|template)[^/]*)?|.*\.(pem|key|p12|pfx|keystore|jks)|id_rsa[^/]*|credentials[^/]*\.json|service-account[^/]*\.json)$/i;

function listFiles(root) {
  try {
    const out = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], {
      cwd: root,
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    const files = out.split('\0').filter(Boolean);
    if (files.length) return files.filter((f) => !f.split('/').some((p) => SKIP_DIRS.has(p))).slice(0, MAX_FILES);
  } catch {
    // not a git checkout: walk the folder instead
  }
  const files = [];
  const walk = (rel) => {
    if (files.length >= MAX_FILES) return;
    for (const e of fs.readdirSync(path.join(root, rel), { withFileTypes: true })) {
      if (e.isSymbolicLink()) continue;
      const p = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory()) {
        if (!SKIP_DIRS.has(e.name)) walk(p);
      } else if (e.isFile()) files.push(p);
    }
  };
  walk('');
  return files;
}

function makeReader(root) {
  const base = path.resolve(root);
  return (rel, max = MAX_READ) => {
    if (SECRET.test(rel)) return null;
    const abs = path.resolve(base, rel);
    if (abs !== base && !abs.startsWith(base + path.sep)) return null; // stay inside the repo
    try {
      const st = fs.lstatSync(abs);
      if (!st.isFile()) return null;
      const fd = fs.openSync(abs, 'r');
      try {
        const buf = Buffer.alloc(Math.min(st.size, max));
        fs.readSync(fd, buf, 0, buf.length, 0);
        const text = buf.toString('utf8');
        return text.includes('\u0000') ? null : text; // binary
      } finally {
        fs.closeSync(fd);
      }
    } catch {
      return null;
    }
  };
}

const PROBLEM_NAMES = /^(docs\/)?(problem[-_ ]?statement|problem|hackathon|challenge|brief|idea)\.(md|txt)$/i;

function readJson(read, rel) {
  const t = read(rel);
  if (!t) return null;
  try {
    return JSON.parse(t);
  } catch {
    return null;
  }
}

/** Recent commit subjects (to see whether the repo already uses the wHACKiest convention). */
function recentSubjects(root) {
  try {
    return execFileSync('git', ['log', '-50', '--format=%s'], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
      .split('\n')
      .filter(Boolean);
  } catch {
    return [];
  }
}

/**
 * Scans a repository.
 * @returns {{root, name, files: string[], read: (rel) => string|null, pkg, problem: {path, text}|null, readme: string, subjects: string[]}}
 */
function scan(root, { problemPath, readmePath = 'README.md' } = {}) {
  const files = listFiles(root);
  const read = makeReader(root);
  let problem = null;
  const candidates = problemPath ? [problemPath] : files.filter((f) => PROBLEM_NAMES.test(f)).sort((a, b) => a.length - b.length);
  for (const c of candidates) {
    const text = read(c);
    if (text && text.trim()) {
      problem = { path: c, text };
      break;
    }
  }
  return {
    root,
    name: path.basename(path.resolve(root)),
    files,
    read,
    pkg: readJson(read, 'package.json'),
    problem,
    readme: read(readmePath, 1024 * 1024) ?? '',
    readmePath,
    subjects: recentSubjects(root),
  };
}

module.exports = { scan, listFiles, makeReader, SECRET };
