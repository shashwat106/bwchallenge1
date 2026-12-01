'use strict';
// Classifies staged changes into a wHACKiest prefix and writes a commit message for them.
// Two kinds of evidence, both explainable: WHERE the change is (file paths) and WHAT it does
// (the added/removed lines). Every point of score is recorded with its reason, so the hook can show why.
const path = require('path');

const { NAMES } = require('./conventions');

// ---------- where: file path signals ----------

const norm = (p) => p.replace(/\\/g, '/').toLowerCase();
const baseOf = (p) => path.posix.basename(norm(p));

const LOCKFILE = /(^|\/)(package-lock\.json|npm-shrinkwrap\.json|yarn\.lock|pnpm-lock\.yaml|bun\.lockb?|poetry\.lock|pipfile\.lock|cargo\.lock|go\.sum|composer\.lock|gemfile\.lock|podfile\.lock)$/;
const SOURCE = /\.(js|mjs|cjs|ts|mts|cts|tsx|jsx|py|go|rs|java|kt|kts|swift|rb|php|cs|c|cc|cpp|h|hpp|m|mm|dart|scala|vue|svelte|astro|sql|sh|lua|ex|exs)$/;

const isDoc = (p) =>
  /\.(md|mdx|rst|adoc|txt)$/.test(p) ||
  /(^|\/)(docs?|documentation|wiki)\//.test(p) ||
  /^(license|licence|changelog|contributing|authors|code_of_conduct|security)(\.|$)/.test(baseOf(p));
const isTest = (p) =>
  /[._](test|spec)\.[a-z0-9]+$/.test(p) ||
  /(^|\/)(__tests__|__mocks__|tests?|specs?|e2e|cypress|playwright|fixtures?)\//.test(p) ||
  /(^|\/)test_[^/]+\.py$/.test(p) ||
  /_test\.(go|py|rb|exs)$/.test(p) ||
  /(^|\/)(conftest\.py|jest\.config\.[a-z]+|vitest\.config\.[a-z]+|pytest\.ini)$/.test(p);
const isStyle = (p) =>
  /\.(css|scss|sass|less|styl|pcss)$/.test(p) ||
  /(^|\/)(styles?|themes?|design-tokens|tokens)\//.test(p) ||
  /(^|\/)(tailwind|postcss)\.config\.[a-z]+$/.test(p) ||
  /(^|\/)(colors?|theme|typography|spacing)\.[a-z]+$/.test(p);
const isUi = (p) =>
  /\.(tsx|jsx|vue|svelte|astro|html|xaml|storyboard|xib)$/.test(p) ||
  /(^|\/)(components?|ui|views?|screens?|pages|layouts?|widgets?)\//.test(p);
const isMl = (p) =>
  /\.(ipynb|pt|pth|onnx|gguf|h5|keras|pkl|joblib|safetensors|tflite|mlmodel)$/.test(p) ||
  /(^|\/)(ml|ai|llm|nlp|models|training|inference|prompts?|embeddings?|datasets?|notebooks?|taggers?|classifiers?|recommend(er|ations?)?|vision)\//.test(p) ||
  /(^|[/_-])(train|training|predict|inference|prompt|embedding|classifier|tokeni[sz]er|finetune|fine_tune)[^/]*\.[a-z]+$/.test(p);
const isExperiment = (p) =>
  /(^|\/)(experiments?|sandbox|playground|prototypes?|poc|spikes?|scratch|labs?)\//.test(p) ||
  /(^|[/_.-])(experiment|prototype|poc|spike|scratch)[^/]*\.[a-z]+$/.test(p);
const isArch = (p) =>
  /(^|\/)(\.github\/workflows|\.circleci|docker|infra|terraform|k8s|helm|deploy)\//.test(p) ||
  /^(dockerfile|docker-compose\.ya?ml|compose\.ya?ml|makefile|tsconfig(\..+)?\.json|jsconfig\.json|(webpack|vite|rollup|babel|metro|next|nuxt|svelte|astro)\.config\.[a-z]+|\.eslintrc(\..+)?|eslint\.config\.[a-z]+|\.prettierrc(\..+)?|pyproject\.toml|setup\.cfg|cargo\.toml|go\.mod)$/.test(
    baseOf(p),
  );

// ---------- what: line signals ----------

const FEATURE_DEF =
  /^\s*(export\s+(default\s+)?(async\s+)?(function\*?|class|const|let|interface|type|enum)\s+[A-Za-z_$]|(async\s+)?def\s+[a-zA-Z_]|func\s+(\([^)]*\)\s*)?[A-Za-z_]|(pub\s+)?(async\s+)?fn\s+[a-z_]|(public|private|protected)?\s*(static\s+)?class\s+[A-Z]|(app|router|server|api)\.(get|post|put|patch|delete|route|use)\(|@(app|router|bp)\.(get|post|put|patch|delete|route)\(|<Route\b|CREATE TABLE)/;
const FIX_WORD = /\b(fix(es|ed|ing)?|bug(s|fix)?|crash(es|ed)?|broken|regression|workaround|hotfix|resolve[sd]?|prevent(s|ed)?|wrong|incorrect|edge case|race condition|leak)\b/i;
const GUARD =
  /(\?\.|\?\?|!==?\s*(null|undefined)|===?\s*(null|undefined)|\bis None\b|\bis not None\b|\bcatch\b|\bexcept\b|\btry\b|if\s*\(\s*!|Number\.isNaN|isFinite|Math\.(min|max)\(|\bclamp\(|\.trim\(\)|\bfinally\b|\btimeout\b)/;
const PERF =
  /\b(useMemo|useCallback|React\.memo|memo(i[sz]e[ds]?)?|cache[ds]?|caching|lru|debounce|throttle|lazy|prefetch|preload|batch(ed|ing)?|Promise\.all|worker|pool(ed|ing)?|stream(ing)?|benchmark|perf(ormance)?|faster|optimi[sz](e|ed|ation)|O\(n|CREATE INDEX|EXPLAIN|virtuali[sz]ed?|FlatList|requestAnimationFrame)\b/i;
const ML =
  /\b(torch|tensorflow|keras|sklearn|scikit|xgboost|lightgbm|transformers|huggingface|openai|anthropic|claude|gemini|llama|gemma|mistral|ollama|langchain|llm|embedding(s)?|tokeni[sz]er|inference|fine-?tun(e|ing)|predict(ion|ions)?|logits|softmax|gradient|epoch(s)?|dataset|classifier|f1|precision|recall|accuracy|model\.(fit|predict|generate)|prompt(s)?)\b/i;
const UI =
  /\b(className|style=|styled\.|StyleSheet|padding|margin|color|colour|font(Size|Weight|Family)?|flex|grid|align(Items|Self)?|justify(Content)?|border(Radius)?|radius|shadow|opacity|animation|animate|transition|hover|aria-|accessibility(Label|Role)?|tailwind|theme|dark mode|icon|spacing|layout|responsive)\b/i;
const REFACTOR = /\b(refactor(ed|ing)?|extract(ed)?|rename[ds]?|move[ds]?|split|restructure[ds]?|clean(ed)?\s?up|simplif(y|ied)|reorgani[sz]e[ds]?|deprecat(e|ed)|dedupe|consolidate[ds]?)\b/i;
const EXPERIMENT = /\b(experiment(al)?|prototype|poc|proof of concept|spike|try(ing)? out|feature flag|EXPERIMENTAL|playground|hack(y)?)\b/i;

const isComment = (line) => /^\s*(\/\/|#|\*|\/\*|--|<!--)/.test(line);

// ---------- scoring ----------

/** How much a file weighs: grows with its size, but slowly, so one huge file cannot drown the rest. */
const weightOf = (f) => 1 + Math.log2(1 + f.added.length + f.removed.length);

function countLines(lines, re, max = 8) {
  let n = 0;
  for (const l of lines) if (re.test(l) && ++n >= max) break;
  return n;
}

/** Which kind of file this is, by path. One label per file; the first match wins. */
function fileKind(p) {
  const n = norm(p);
  if (LOCKFILE.test(n)) return 'lockfile';
  if (/\.(md|mdx|rst|adoc)$/.test(n)) return 'doc'; // a Markdown spec under specs/ is a document, not a test
  if (isTest(n)) return 'test';
  if (isDoc(n)) return 'doc';
  if (isExperiment(n)) return 'experiment';
  if (isStyle(n)) return 'style';
  if (isMl(n)) return 'ml';
  if (isArch(n)) return 'arch';
  if (isUi(n)) return 'ui';
  if (SOURCE.test(n)) return 'source';
  return 'other';
}

/** Scores one file. Returns {scores: {prefix: number}, reasons: [{prefix, points, why}]}. */
function scoreFile(f, { withCode = false } = {}) {
  const scores = {};
  const reasons = [];
  const add = (prefix, points, why) => {
    if (points <= 0) return;
    scores[prefix] = (scores[prefix] ?? 0) + points;
    reasons.push({ prefix, points, why });
  };
  const w = weightOf(f);
  const kind = fileKind(f.path);
  const added = f.added.filter((l) => l.trim());
  const removed = f.removed.filter((l) => l.trim());
  const addedCode = added.filter((l) => !isComment(l));
  const addedComments = added.filter(isComment);

  if (kind === 'lockfile') return { scores, reasons, kind };
  // Tests and docs that come with code changes verify or explain that change; the code says what the
  // commit is. (Test-first work often writes as many test lines as code lines, so tests drop the most.)
  if (kind === 'test') {
    add('checkpoint', 3 * w * (withCode ? 0.3 : 1), withCode ? 'test file (alongside code)' : 'test file');
    return { scores, reasons, kind };
  }
  if (kind === 'doc') {
    add('scribble', 3 * w * (withCode ? 0.5 : 1), withCode ? 'documentation file (alongside code)' : 'documentation file');
    return { scores, reasons, kind };
  }
  if (kind === 'experiment') {
    add('experiment', 3 * w, 'lives in an experiments/prototype path');
    return { scores, reasons, kind };
  }
  if (kind === 'style') add('polish', 3 * w, 'stylesheet or theme');
  if (kind === 'ml') add('brainwave', 2.5 * w, 'model, prompt or ML path');
  if (kind === 'arch') add('blueprint', 2 * w, 'build, CI or project config');

  if (f.status === 'R' || f.status === 'C') add('blueprint', 2 * w, `moved from ${f.oldPath}`);
  if (f.status === 'D' && kind !== 'style') add('blueprint', 1.5 * w, 'file removed');
  if (f.binary) return { scores, reasons, kind };

  // Line evidence
  const defs = countLines(addedCode, FEATURE_DEF, 10);
  const defsGone = countLines(removed, FEATURE_DEF, 10);
  const fixes = countLines(addedComments, FIX_WORD) + countLines(addedCode, /\b(fix|bug|hotfix|workaround)\w*/i, 3);
  const guards = countLines(addedCode, GUARD);
  const perf = countLines(addedCode, PERF);
  const ml = countLines(added, ML);
  const ui = countLines(addedCode, UI);
  const refactor = countLines(addedComments, REFACTOR);
  const experiment = countLines(added, EXPERIMENT, 4);

  const isCode = kind === 'source' || kind === 'ui' || kind === 'ml' || kind === 'arch';
  if (f.status === 'A' && isCode && kind !== 'arch') add('whack', 2 * w, 'new source file');
  if (f.status !== 'A' && defs > defsGone) add('whack', 1 * (defs - defsGone), `${defs - defsGone} new function/class/route`);
  if (f.status === 'A' && defs) add('whack', 0.3 * defs, `${defs} definitions`);
  if (fixes) add('unbreak', 1.5 * fixes, 'fix/bug wording');
  if (guards && f.status === 'M') add('unbreak', 0.5 * guards, `${guards} guard/error-handling lines`);
  if (perf) add('tune', 1.2 * perf, `${perf} performance lines (cache, memo, batch...)`);
  if (ml) add('brainwave', 0.7 * ml, `${ml} ML/AI lines`);
  if (ui && (kind === 'ui' || kind === 'style')) add('polish', 0.4 * ui, `${ui} layout/style lines`);
  if (refactor) add('blueprint', 1.2 * refactor, 'refactor wording');
  if (experiment) add('experiment', 1 * experiment, 'experimental wording');

  // Shape of the change: roughly as much removed as added, no new definitions = reshaping existing code.
  const a = addedCode.length;
  const r = removed.length;
  if (f.status === 'M' && isCode && a >= 6 && r >= 6 && Math.min(a, r) / Math.max(a, r) >= 0.6 && defs <= defsGone) {
    add('blueprint', 0.8 * w, 'rewrites existing code without adding to it');
  }
  // A small edit to existing UI code with nothing else to go on is usually a visual tweak.
  if (f.status === 'M' && kind === 'ui' && !Object.keys(scores).length) add('polish', 0.8 * w, 'edit to a UI file');
  // Nothing matched: small changes that remove lines lean towards a fix, otherwise towards a feature.
  if (!Object.keys(scores).length && isCode) {
    if (r > 0 && a + r <= 12) add('unbreak', 0.5 * w, 'small edit to existing code');
    else add('whack', 0.5 * w, 'adds code');
  }
  if (!Object.keys(scores).length && kind === 'other') add('blueprint', 0.3 * w, 'project file');

  return { scores, reasons, kind };
}

// ---------- subjects and the message ----------

const STEM_SKIP = new Set(['index', 'main', 'mod', '__init__', 'init', 'app', 'lib', 'src', 'utils', 'util', 'helpers', 'core', 'types', 'readme']);

/** "src/auth/GoogleLogin.tsx" -> "google login"; "index" files use their folder name. */
function humanize(name) {
  return name
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .replace(/[_\-.]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function subjectOfPath(p) {
  const parts = p.replace(/\\/g, '/').split('/');
  let stem = parts[parts.length - 1]
    .replace(/\.[^.]+$/, '')
    .replace(/[._](test|spec|stories|story|module|styles?)$/i, '')
    .replace(/^test_/, '')
    .replace(/_test$/, '');
  if (/^readme$/i.test(stem)) return 'readme';
  for (let i = parts.length - 2; STEM_SKIP.has(stem.toLowerCase()) && i >= 0; i--) stem = parts[i];
  stem = stem.replace(/^[([{+]+|[)\]}]+$/g, ''); // route groups like (tabs), [id], +layout
  return humanize(stem) || humanize(parts[parts.length - 1]);
}

/** Names of definitions the file adds (export function googleLogin -> "google login"). */
function newNames(f) {
  const names = [];
  const re = /(?:function\*?|class|const|let|interface|type|enum|def|fn|func)\s+([A-Za-z_$][\w$]*)|(?:app|router|server|api)\.(?:get|post|put|patch|delete)\(\s*['"`]([^'"`]+)/;
  for (const l of f.added) {
    if (!FEATURE_DEF.test(l)) continue;
    const m = l.match(re);
    const n = m && (m[1] || (m[2] && `${m[2]} endpoint`));
    if (n && !/^(default|props|styles?|_.*)$/i.test(n)) names.push(n.startsWith('/') ? n : humanize(n));
  }
  return names;
}

function joinSubjects(list) {
  const uniq = [...new Set(list.filter(Boolean))];
  if (uniq.length <= 1) return uniq[0] ?? 'project files';
  if (uniq.length === 2) return `${uniq[0]} and ${uniq[1]}`;
  return `${uniq[0]}, ${uniq[1]} and ${uniq.length - 2} more`;
}

function describe(prefix, files) {
  // files: changes that contributed to this prefix, heaviest first
  const allNew = files.every((f) => f.status === 'A');
  const subjects = files.slice(0, 4).map((f) => subjectOfPath(f.path));
  switch (prefix) {
    case 'whack': {
      const names = files.flatMap(newNames);
      return `add ${joinSubjects(names.length && names.length <= 3 ? names : subjects)}`;
    }
    case 'unbreak':
      return `fix ${joinSubjects(subjects)}`;
    case 'polish':
      return `improve ${joinSubjects(subjects)} ${files.some((f) => fileKind(f.path) === 'style') ? 'styling' : 'ui'}`;
    case 'brainwave':
      return `${allNew ? 'add' : 'improve'} ${joinSubjects(subjects)}`;
    case 'experiment':
      return `prototype ${joinSubjects(subjects)}`;
    case 'blueprint':
      if (files.some((f) => f.status === 'R')) return `restructure ${joinSubjects(subjects)}`;
      if (files.every((f) => fileKind(f.path) === 'arch')) return `update ${joinSubjects(subjects)} config`;
      return `refactor ${joinSubjects(subjects)}`;
    case 'scribble': {
      const docs = joinSubjects(subjects);
      return `${allNew ? 'add' : 'update'} ${docs}${/readme|docs?|guide|changelog|license/.test(docs) ? '' : ' docs'}`;
    }
    case 'tune':
      return `speed up ${joinSubjects(subjects)}`;
    case 'checkpoint':
      return `${allNew ? 'add' : 'update'} tests for ${joinSubjects(subjects)}`;
    default:
      return `update ${joinSubjects(subjects)}`;
  }
}

/** How close the runner-up must be (as a share of the winner) for the change to count as mixed. */
const MIXED = 0.45;
/** Below this share of the total score, the winner is reported as low confidence. */
const UNSURE = 0.5;

/**
 * Classifies staged changes.
 * @param {Array<{path:string, oldPath?:string, status:string, added:string[], removed:string[], binary?:boolean}>} changes
 */
function classify(changes) {
  const CODE = new Set(['source', 'ui', 'ml', 'style']);
  const withCode = changes.some((f) => CODE.has(fileKind(f.path)));
  const scored = changes.map((f) => ({ file: f, ...scoreFile(f, { withCode }) }));
  const totals = Object.fromEntries(NAMES.map((n) => [n, 0]));
  for (const s of scored) for (const [p, v] of Object.entries(s.scores)) totals[p] += v;
  const ranked = NAMES.map((n) => ({ prefix: n, score: totals[n] })).filter((r) => r.score > 0);
  ranked.sort((a, b) => b.score - a.score || NAMES.indexOf(a.prefix) - NAMES.indexOf(b.prefix));

  if (!ranked.length) {
    return { prefix: null, confidence: 0, ranked: [], mixed: [], description: '', message: '', files: scored, reasons: [] };
  }
  const sum = ranked.reduce((s, r) => s + r.score, 0);
  const top = ranked[0];
  // Tests that come with code are part of that change, never a reason to split the commit.
  const mixed = ranked.slice(1).filter((r) => r.score >= MIXED * top.score && !(withCode && r.prefix === 'checkpoint'));
  const filesFor = (prefix) =>
    scored
      .filter((s) => (s.scores[prefix] ?? 0) > 0)
      .sort((a, b) => b.scores[prefix] - a.scores[prefix])
      .map((s) => s.file);
  const description = describe(top.prefix, filesFor(top.prefix)).slice(0, 90).trim();
  return {
    prefix: top.prefix,
    confidence: top.score / sum,
    unsure: top.score / sum < UNSURE,
    ranked: ranked.map((r) => ({ ...r, share: r.score / sum })),
    mixed: mixed.map((r) => ({ prefix: r.prefix, files: filesFor(r.prefix).map((f) => f.path), description: describe(r.prefix, filesFor(r.prefix)) })),
    description,
    message: `${top.prefix}: ${description}`,
    files: scored,
  };
}

module.exports = { classify, scoreFile, fileKind, subjectOfPath, humanize };
