'use strict';
// The git hooks. prepare-commit-msg writes the suggestion (git opens it in the editor, so the developer
// reviews, edits and approves it by saving); commit-msg rejects messages that break the convention.
// If the classifier itself fails, the hooks step aside: a helper must never block a commit.
const fs = require('fs');

const { classify } = require('./classify');
const { NAMES, PREFIXES, checkMessage, firstLine, hasPrefix } = require('./conventions');
const { git, stagedChanges } = require('./git');

const GIT_GENERATED = /^(Merge |Revert "|fixup! |squash! |amend! )/;

function commentCharOf(cwd) {
  try {
    const c = git(['config', '--get', 'core.commentChar'], cwd).trim();
    return c && c !== 'auto' ? c[0] : '#';
  } catch {
    return '#';
  }
}

const pct = (x) => `${Math.round(x * 100)}%`;

/** Comment lines explaining the suggestion. */
function explain(result, cc) {
  const lines = [`whackiest suggests "${result.prefix}" (${pct(result.confidence)} of the evidence${result.unsure ? ', low confidence' : ''})`];
  for (const r of result.ranked.slice(0, 4)) {
    const why = result.files
      .flatMap((s) => s.reasons.filter((x) => x.prefix === r.prefix).map((x) => `${x.why} (${s.file.path})`))
      .slice(0, 2)
      .join('; ');
    lines.push(`  ${r.prefix.padEnd(10)} ${pct(r.share).padStart(4)}  ${why}`);
  }
  if (result.mixed.length) {
    lines.push('', 'This commit mixes kinds of change. To split it, unstage some files:');
    for (const m of result.mixed) lines.push(`  ${m.prefix}: git restore --staged ${m.files.slice(0, 3).join(' ')}`);
  }
  lines.push('', `Edit the first line freely. Prefixes: ${NAMES.join(', ')}.`);
  lines.push('Save to accept, or empty the message to abort the commit.');
  return lines.map((l) => (l ? `${cc} ${l}` : cc));
}

/** The suggested message: header, plus "Also:" lines when the commit mixes kinds of change. */
function suggestion(result) {
  const body = result.mixed.map((m) => `Also ${m.prefix}: ${m.description}`);
  return [result.message, ...(body.length ? ['', ...body] : [])];
}

/**
 * prepare-commit-msg <file> [source] [sha]
 * source: "" (editor) | "template" | "message" (-m/-F) | "merge" | "squash" | "commit" (amend / -c)
 */
function prepareCommitMsg([file, source = ''], { cwd = process.cwd(), log = (s) => process.stderr.write(`${s}\n`) } = {}) {
  if (!file || ['merge', 'squash', 'commit'].includes(source)) return 0;
  const cc = commentCharOf(cwd);
  const original = fs.readFileSync(file, 'utf8');
  if (hasPrefix(original, cc)) return 0;

  let result;
  try {
    result = classify(stagedChanges(cwd));
  } catch (e) {
    log(`whackiest: could not read the staged changes (${e.message}); leaving the message alone.`);
    return 0;
  }
  if (!result.prefix) return 0;

  if (source === 'message') {
    // git commit -m "..." without a prefix: prefix the developer's own words.
    const first = firstLine(original, cc);
    if (!first || GIT_GENERATED.test(first)) return 0;
    const own = first.replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase());
    fs.writeFileSync(file, original.replace(first, `${result.prefix}: ${own}`));
    log(`whackiest: prefixed as "${result.prefix}" (${pct(result.confidence)} sure${result.unsure ? ', low confidence' : ''}).`);
    if (result.mixed.length) log(`whackiest: this commit also contains ${result.mixed.map((m) => m.prefix).join(', ')} changes.`);
    log('whackiest: wrong? Fix it with: git commit --amend');
    return 0;
  }

  // Editor flow: put the suggestion on top; keep whatever git or a template already wrote below it.
  const hasOwnText = firstLine(original, cc) !== '';
  const top = hasOwnText ? [] : suggestion(result);
  fs.writeFileSync(file, [...top, '', ...explain(result, cc), original].join('\n'));
  return 0;
}

/** commit-msg <file>: rejects a message that does not follow the convention. */
function commitMsg([file], { cwd = process.cwd(), log = (s) => process.stderr.write(`${s}\n`) } = {}) {
  if (!file) return 0;
  const cc = commentCharOf(cwd);
  const problem = checkMessage(fs.readFileSync(file, 'utf8'), cc);
  if (!problem) return 0;
  log(`whackiest: commit rejected: ${problem}.`);
  log('Use "<prefix>: <description>", for example "whack: add google login". Prefixes:');
  for (const [p, what] of Object.entries(PREFIXES)) log(`  ${p.padEnd(11)} ${what}`);
  log('To skip once: WHACKIEST_SKIP=1 git commit ...');
  return 1;
}

module.exports = { prepareCommitMsg, commitMsg, explain, suggestion };
