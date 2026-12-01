'use strict';
// Installs the hooks into a repository. The kit copies itself into the repo's hooks folder, so the hooks
// keep working after an `npx` cache is cleared and do not depend on where the kit was downloaded.
const fs = require('fs');
const path = require('path');

const { git } = require('./git');

const MARK = '# installed by whackiest-kit';
const HOOKS = ['prepare-commit-msg', 'commit-msg'];
const KIT_ROOT = path.join(__dirname, '..');

function hookScript(name) {
  return `#!/bin/sh
${MARK}
[ "$WHACKIEST_SKIP" = "1" ] && exit 0
command -v node >/dev/null 2>&1 || { echo "whackiest: node not found, skipping ${name}" >&2; exit 0; }
exec node "$(dirname "$0")/whackiest/bin/whackiest.js" hook ${name} "$@"
`;
}

function hooksDir(cwd) {
  const rel = git(['rev-parse', '--git-path', 'hooks'], cwd).trim();
  return path.resolve(cwd, rel);
}

function copyDir(from, to) {
  fs.mkdirSync(to, { recursive: true });
  for (const entry of fs.readdirSync(from, { withFileTypes: true })) {
    const a = path.join(from, entry.name);
    const b = path.join(to, entry.name);
    if (entry.isDirectory()) copyDir(a, b);
    else if (entry.isFile()) fs.copyFileSync(a, b);
  }
}

/** Installs both hooks. An existing hook that is not ours is kept as <name>.bak only with force. */
function install({ cwd = process.cwd(), force = false } = {}) {
  const dir = hooksDir(cwd);
  fs.mkdirSync(dir, { recursive: true });
  const clashes = HOOKS.filter((h) => {
    const p = path.join(dir, h);
    return fs.existsSync(p) && !fs.readFileSync(p, 'utf8').includes(MARK);
  });
  if (clashes.length && !force) {
    throw new Error(`existing hooks found (${clashes.join(', ')}). Re-run with --force to keep them as .bak and install.`);
  }
  for (const h of clashes) fs.renameSync(path.join(dir, h), path.join(dir, `${h}.bak`));

  const target = path.join(dir, 'whackiest');
  fs.rmSync(target, { recursive: true, force: true });
  for (const sub of ['bin', 'src']) copyDir(path.join(KIT_ROOT, sub), path.join(target, sub));
  fs.copyFileSync(path.join(KIT_ROOT, 'package.json'), path.join(target, 'package.json'));
  for (const h of HOOKS) fs.writeFileSync(path.join(dir, h), hookScript(h), { mode: 0o755 });
  return { dir, hooks: HOOKS, backedUp: clashes };
}

/** Removes our hooks (only ours) and restores any .bak we made. */
function uninstall({ cwd = process.cwd() } = {}) {
  const dir = hooksDir(cwd);
  const removed = [];
  for (const h of HOOKS) {
    const p = path.join(dir, h);
    if (fs.existsSync(p) && fs.readFileSync(p, 'utf8').includes(MARK)) {
      fs.rmSync(p);
      removed.push(h);
      if (fs.existsSync(`${p}.bak`)) fs.renameSync(`${p}.bak`, p);
    }
  }
  fs.rmSync(path.join(dir, 'whackiest'), { recursive: true, force: true });
  return { dir, removed };
}

module.exports = { install, uninstall, hookScript, MARK };
