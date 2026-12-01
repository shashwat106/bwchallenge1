'use strict';
// Writes README sections from what detect() found. A section is only written when the repository has
// real content for it, so two different projects never get the same template.
const { execFileSync } = require('child_process');

const { CATEGORIES } = require('./detect');

/** Text from the repository goes into the README; it must not be able to close our marker comments. */
const clean = (s) => String(s).replace(/<!--|-->/g, '').replace(/\r/g, '');
const code = (s) => `\`${clean(s).replace(/`/g, "'")}\``;
const bullets = (items) => items.map((i) => `- ${i}`).join('\n');
const shorten = (s, n) => (s.length <= n ? s : `${s.slice(0, n).replace(/\s+\S*$/, '')}…`);
const moduleName = (p) => p.replace(/^(src|lib|app|pkg)\//, '').replace(/\.[a-z]+$/, '');

function remoteSlug(root) {
  try {
    const url = execFileSync('git', ['config', '--get', 'remote.origin.url'], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    return url.match(/github\.com[:/]([\w.-]+\/[\w.-]+?)(\.git)?$/)?.[1] ?? null;
  } catch {
    return null;
  }
}

// ---------- problem statement ----------

function problemParts(problem) {
  if (!problem) return null;
  const lines = clean(problem.text).split('\n');
  const paragraphs = [];
  const points = [];
  let buf = [];
  const flush = () => {
    const p = buf.join(' ').replace(/\s+/g, ' ').trim();
    if (p.length >= 30) paragraphs.push(p);
    buf = [];
  };
  for (const raw of lines) {
    const l = raw.trim();
    if (/^#{1,6}\s/.test(l) || l === '' || /^[-*_]{3,}$/.test(l)) {
      flush();
      continue;
    }
    const b = l.match(/^(?:[-*•●]|\d+[.)])\s+(.*)$/);
    if (b) {
      flush();
      if (points.length < 8) points.push(b[1]);
      continue;
    }
    if (l.startsWith('|')) continue;
    buf.push(l);
  }
  flush();
  return { paragraphs: paragraphs.slice(0, 2).map((p) => (p.length > 600 ? `${p.slice(0, 597)}...` : p)), points };
}

const firstSentence = (s) => (s ? (s.match(/^(.{20,200}?[.!?])(\s|$)/)?.[1] ?? s.slice(0, 200)) : null);

// ---------- sections ----------

function header(ctx) {
  const { scan, facts } = ctx;
  const name = scan.pkg?.displayName ?? scan.pkg?.name ?? scan.name;
  const tagline = clean(scan.pkg?.description ?? firstSentence(ctx.problem?.paragraphs[0]) ?? facts.modules.find((m) => m.summary)?.summary ?? '');
  const cats = [facts.category.primary, ...facts.category.secondary].filter((c) => c.id !== 'project').map((c) => c.label);
  const built = [...new Set([...facts.languages, ...facts.tech.filter((t) => t.tag !== 'test').map((t) => t.label)])].slice(0, 8);
  const meta = [cats.length ? `**${cats.join(' · ')}**` : null, built.length ? `Built with ${built.join(', ')}` : null].filter(Boolean).join(' — ');
  return [`# ${clean(name)}`, tagline && `> ${tagline}`, meta].filter(Boolean).join('\n\n');
}

function problemSection(ctx) {
  if (!ctx.problem || (!ctx.problem.paragraphs.length && !ctx.problem.points.length)) return null;
  const { paragraphs, points } = ctx.problem;
  const src = ctx.scan.problem.path;
  return [
    `## The problem`,
    paragraphs.join('\n\n'),
    points.length ? `What it has to do:\n\n${bullets(points)}` : null,
    `<sub>From [${clean(src)}](${encodeURI(src)}).</sub>`,
  ].filter(Boolean).join('\n\n');
}

function featuresSection(ctx) {
  const described = ctx.facts.modules.filter((m) => m.summary).slice(0, 10);
  const screens = ctx.facts.routes.filter((r) => r.method === 'SCREEN');
  if (!described.length && !screens.length) return null;
  const parts = ['## What it does'];
  if (described.length) parts.push(bullets(described.map((m) => `**${clean(moduleName(m.path))}** — ${clean(m.summary)}`)));
  if (screens.length && ctx.facts.category.primary.id !== 'dev-tool') {
    parts.push(`Screens: ${screens.slice(0, 15).map((s) => code(s.path)).join(', ')}`);
  }
  return parts.join('\n\n');
}

function modelsSection(ctx) {
  const { ml } = ctx.facts;
  const items = [];
  if (ml.modelNames.length) items.push(`Models referenced in the code: ${ml.modelNames.map((n) => `**${clean(n)}**`).join(', ')}`);
  if (ml.modelFiles.length) items.push(`Model files and ids: ${ml.modelFiles.join(', ')}`);
  if (ml.libraries.length) items.push(`Runs on: ${ml.libraries.join(', ')}`);
  return items.length ? `## Models\n\n${bullets(items)}` : null;
}

function datasetsSection(ctx) {
  const { datasets } = ctx.facts.ml;
  if (!datasets.length) return null;
  const rows = datasets.map((f) => {
    const t = ctx.scan.read(f, 4 * 1024 * 1024);
    let size = '';
    if (t) {
      if (/\.jsonl$/.test(f)) size = `${t.split('\n').filter((l) => l.trim()).length} records`;
      else if (/\.(csv|tsv)$/.test(f)) size = `${Math.max(0, t.split('\n').filter((l) => l.trim()).length - 1)} rows`;
      else if (/\.json$/.test(f)) {
        try {
          const v = JSON.parse(t);
          if (Array.isArray(v)) size = `${v.length} items`;
        } catch {
          // not JSON after all
        }
      }
    }
    return `${code(f)}${size ? ` — ${size}` : ''}`;
  });
  return `## Data\n\n${bullets(rows)}`;
}

function evaluationSection(ctx) {
  const { evals } = ctx.facts.ml;
  if (!evals.length) return null;
  const tables = ctx.facts.metricTables(evals);
  const parts = ['## Evaluation'];
  for (const t of tables) parts.push(`${t.heading ? `**${clean(t.heading)}** ` : ''}(from [${clean(t.file)}](${encodeURI(t.file)}))\n\n${t.lines.map(clean).join('\n')}`);
  const listed = evals.filter((f) => !tables.some((t) => t.file === f)).slice(0, 6);
  if (listed.length) parts.push(`Evaluation files: ${listed.map(code).join(', ')}`);
  return parts.join('\n\n');
}

function transactionsSection(ctx) {
  const money = ctx.facts.routes.filter((r) => /pay|charge|refund|transfer|transaction|checkout|invoice|wallet|deposit|withdraw|webhook/i.test(r.path));
  const libs = ctx.facts.tech.filter((t) => t.tag === 'fintech').map((t) => t.label);
  if (!money.length && !libs.length) return null;
  const parts = ['## Transaction workflow'];
  if (libs.length) parts.push(`Payments and money movement go through ${libs.join(', ')}.`);
  if (money.length) parts.push(bullets(money.map((r) => `${r.method === 'SCREEN' ? 'Screen' : code(r.method)} ${code(r.path)} — ${code(r.file)}`)));
  return parts.join('\n\n');
}

function securitySection(ctx, { fintech = false } = {}) {
  const { security, env } = ctx.facts;
  if (!security.length && !fintech) return null;
  const parts = [fintech ? '## Security considerations' : '## Privacy and security'];
  if (security.length) parts.push(`What the code does:\n\n${bullets(security.map(clean))}`);
  if (fintech) {
    const missing = [];
    if (!security.some((s) => s.startsWith('webhook'))) missing.push('verify payment webhook signatures');
    if (!security.some((s) => /rate limiting/.test(s))) missing.push('rate-limit payment and login endpoints');
    if (!security.some((s) => /validation/.test(s))) missing.push('validate amounts and account ids on the server');
    if (env.length) missing.push('keep the keys listed under Configuration out of the repository');
    if (missing.length) parts.push(`Not found in the code, worth checking:\n\n${bullets(missing)}`);
  }
  return parts.join('\n\n');
}

function architectureSection(ctx) {
  const { tech } = ctx.facts;
  const layer = (tag) => tech.filter((t) => t.tag === tag).map((t) => t.label);
  const rows = [
    ['Frontend', [...layer('web'), ...layer('mobile'), ...layer('ui')]],
    ['Backend', layer('backend')],
    ['Data', layer('data')],
    ['AI', layer('ml')],
  ].filter(([, l]) => l.length);
  const api = ctx.facts.routes.filter((r) => r.method !== 'SCREEN');
  if (rows.length < 2 && !api.length) return null;
  const parts = ['## Architecture'];
  if (rows.length) parts.push(`| Layer | Built with |\n| --- | --- |\n${rows.map(([n, l]) => `| ${n} | ${l.join(', ')} |`).join('\n')}`);
  if (api.length) parts.push(`API:\n\n${bullets(api.slice(0, 15).map((r) => `${code(r.method)} ${code(r.path)} — ${code(r.file)}`))}`);
  return parts.join('\n\n');
}

function permissionsSection(ctx) {
  const p = ctx.facts.permissions;
  return p.length ? `## Device permissions\n\n${bullets(p.map(code))}` : null;
}

function gettingStarted(ctx) {
  const { steps, prereq } = ctx.facts.run;
  if (!steps.length) return null;
  const parts = ['## Getting started'];
  if (prereq.length) parts.push(`You need ${prereq.join(', ')}.`);
  const width = Math.max(...steps.map((s) => s.cmd.length)) + 2;
  const label = (s) => s.what.replace(/`/g, '').toLowerCase();
  parts.push(`\`\`\`sh\n${steps.map((s) => `${clean(s.cmd).padEnd(width)}# ${clean(label(s))}`).join('\n')}\n\`\`\``);
  return parts.join('\n\n');
}

function configurationSection(ctx) {
  const { env } = ctx.facts;
  if (!env.length) return null;
  return `## Configuration\n\nCopy the example env file to \`.env\` and set:\n\n${bullets(env.map(code))}`;
}

function installSection(ctx) {
  const { scan } = ctx;
  const slug = remoteSlug(scan.root);
  const name = scan.pkg?.name;
  const bin = scan.pkg?.bin ? (typeof scan.pkg.bin === 'string' ? name : Object.keys(scan.pkg.bin)[0]) : null;
  const parts = ['## Installation'];
  if (bin) {
    const from = slug ? `github:${slug}` : name;
    parts.push(`Run it without installing:\n\n\`\`\`sh\nnpx ${clean(from)} --help\n\`\`\``);
    parts.push(`Or install it globally:\n\n\`\`\`sh\nnpm install -g ${clean(from)}\n${clean(bin)} --help\n\`\`\``);
  } else {
    const g = gettingStarted(ctx);
    if (!g) return null;
    return g.replace('## Getting started', '## Installation');
  }
  return parts.join('\n\n');
}

function commandsSection(ctx) {
  const c = ctx.facts.commands;
  if (!c.length) return null;
  return `## Commands\n\n| Command | What it does |\n| --- | --- |\n${c.map((x) => `| ${code(x.usage)} | ${clean(x.what).replace(/\|/g, '\\|')} |`).join('\n')}`;
}

function integrationsSection(ctx) {
  const { scan } = ctx;
  const parts = [];
  const actionFile = scan.files.find((f) => /^action\.ya?ml$/.test(f));
  if (actionFile) {
    const yml = scan.read(actionFile) ?? '';
    const slug = remoteSlug(scan.root) ?? 'OWNER/REPO';
    const inputs = [];
    const sec = yml.split(/^inputs:\s*$/m)[1]?.split(/^\S/m)[0] ?? '';
    for (const m of sec.matchAll(/^ {2}([\w-]+):\s*\n((?: {4}.*\n?)*)/gm)) {
      const desc = m[2].match(/description:\s*['"]?(.+?)['"]?\s*$/m)?.[1] ?? '';
      const def = m[2].match(/default:\s*['"]?(.*?)['"]?\s*$/m)?.[1];
      inputs.push(`| ${code(m[1])} | ${clean(desc)} | ${def !== undefined && def !== '' ? code(def) : ''} |`);
    }
    parts.push(
      `**GitHub Action** — add a workflow such as \`.github/workflows/readme.yml\`:\n\n\`\`\`yaml\non:\n  push:\n    branches: [main]\n    paths-ignore: [README.md]\npermissions:\n  contents: write\njobs:\n  readme:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: actions/checkout@v4\n      - uses: ${clean(slug)}@main\n\`\`\``,
    );
    if (inputs.length) parts.push(`| Input | Description | Default |\n| --- | --- | --- |\n${inputs.join('\n')}`);
  }
  if (scan.files.some((f) => /(^|\/)hooks?\.(js|ts|py|sh)$/.test(f) || /(^|\/)\.?hooks\//.test(f))) {
    const install = ctx.facts.commands.find((c) => /\binstall\b/.test(c.usage));
    parts.push(`**Git hooks** — ${install ? `${code(install.usage)} adds them to the current repository.` : 'installed into `.git/hooks`.'}`);
  }
  if (scan.files.includes('.pre-commit-hooks.yaml')) {
    const ids = [...(scan.read('.pre-commit-hooks.yaml') ?? '').matchAll(/-\s*id:\s*([\w-]+)/g)].map((m) => m[1]);
    const slug = remoteSlug(scan.root) ?? 'OWNER/REPO';
    parts.push(`**pre-commit framework** — in \`.pre-commit-config.yaml\`:\n\n\`\`\`yaml\nrepos:\n  - repo: https://github.com/${clean(slug)}\n    rev: main\n    hooks:\n${ids.map((i) => `      - id: ${i}`).join('\n')}\n\`\`\``);
  }
  return parts.length ? `## Integrations\n\n${parts.join('\n\n')}` : null;
}

function techSection(ctx) {
  const { tech, languages } = ctx.facts;
  if (!tech.length && !languages.length) return null;
  const groups = { mobile: 'App', web: 'Frontend', ui: 'UI', backend: 'Backend', ml: 'AI / ML', data: 'Data', fintech: 'Payments', cli: 'CLI', test: 'Testing' };
  const rows = Object.entries(groups)
    .map(([tag, name]) => [name, tech.filter((t) => t.tag === tag).map((t) => t.label)])
    .filter(([, l]) => l.length);
  if (languages.length) rows.unshift(['Languages', languages]);
  return `## Tech stack\n\n| | |\n| --- | --- |\n${rows.map(([n, l]) => `| ${n} | ${l.join(', ')} |`).join('\n')}`;
}

function structureSection(ctx) {
  const top = new Map();
  for (const f of ctx.scan.files) {
    const first = f.split('/')[0];
    if (f.includes('/') && !first.startsWith('.')) top.set(`${first}/`, (top.get(`${first}/`) ?? 0) + 1);
  }
  if (top.size < 2) return null;
  const described = new Map(ctx.facts.modules.filter((m) => m.summary).map((m) => [m.path, m.summary]));
  const lines = [...top.keys()].sort().slice(0, 14).map((d) => {
    const inner = [...described].filter(([p]) => p.startsWith(d)).slice(0, 6);
    const head = `${d}`;
    return [head, ...inner.map(([p, s]) => `  ${p.slice(d.length)}${' '.repeat(Math.max(1, 22 - p.length + d.length))}${shorten(clean(s), 70)}`)].join('\n');
  });
  return `## Project structure\n\n\`\`\`text\n${lines.join('\n')}\n\`\`\``;
}

function contributingSection(ctx) {
  if (!ctx.facts.usesConvention) return null;
  return [
    '## Contributing',
    'Commits follow the wHACKiest convention, `<prefix>: <description>`:',
    '| Prefix | For |\n| --- | --- |\n| `whack` | New features |\n| `unbreak` | Bug fixes |\n| `polish` | UI/UX improvements |\n| `brainwave` | AI/ML |\n| `experiment` | Experiments and prototypes |\n| `blueprint` | Architecture and refactoring |\n| `scribble` | Documentation |\n| `tune` | Performance |\n| `checkpoint` | Testing and validation |',
  ].join('\n\n');
}

function licenseSection(ctx) {
  const f = ctx.scan.files.find((x) => /^licen[cs]e(\.(md|txt))?$/i.test(x));
  if (!f) return null;
  const first = (ctx.scan.read(f, 2048) ?? '').split('\n').find((l) => l.trim()) ?? '';
  const kind = first.match(/(MIT|Apache|GNU|GPL|BSD|MPL|ISC|Unlicense)[^\n]{0,40}/i)?.[0]?.replace(/license/i, '').trim();
  return `## License\n\n${kind ? `${clean(kind)} — see` : 'See'} [${clean(f)}](${encodeURI(f)}).`;
}

// ---------- layouts ----------

const PLAN = {
  'ai-ml': ['problem', 'features', 'models', 'data', 'evaluation', 'security', 'tech', 'getting-started', 'configuration', 'structure'],
  fintech: ['problem', 'features', 'transactions', 'security-fintech', 'architecture', 'getting-started', 'configuration', 'tech', 'structure'],
  'mobile-app': ['problem', 'features', 'security', 'architecture', 'permissions', 'getting-started', 'configuration', 'tech', 'structure'],
  'web-app': ['problem', 'features', 'architecture', 'getting-started', 'configuration', 'security', 'tech', 'structure'],
  'dev-tool': ['problem', 'installation', 'commands', 'integrations', 'features', 'configuration', 'tech', 'structure'],
  project: ['problem', 'features', 'getting-started', 'configuration', 'tech', 'structure'],
};
/** Sections a secondary category adds to the primary layout. */
const EXTRA = {
  'ai-ml': ['models', 'data', 'evaluation'],
  fintech: ['transactions', 'security-fintech'],
  'mobile-app': ['permissions'],
  'web-app': ['architecture'],
  'dev-tool': ['commands', 'integrations'],
};

const BUILDERS = {
  problem: ['The problem', problemSection],
  features: ['What it does', featuresSection],
  models: ['Models', modelsSection],
  data: ['Data', datasetsSection],
  evaluation: ['Evaluation', evaluationSection],
  transactions: ['Transaction workflow', transactionsSection],
  'security-fintech': ['Security considerations', (c) => securitySection(c, { fintech: true })],
  security: ['Privacy and security', securitySection],
  architecture: ['Architecture', architectureSection],
  permissions: ['Device permissions', permissionsSection],
  'getting-started': ['Getting started', gettingStarted],
  installation: ['Installation', installSection],
  commands: ['Commands', commandsSection],
  integrations: ['Integrations', integrationsSection],
  configuration: ['Configuration', configurationSection],
  tech: ['Tech stack', techSection],
  structure: ['Project structure', structureSection],
  contributing: ['Contributing', contributingSection],
  license: ['License', licenseSection],
};

/** The README sections for this project, in order: [{id, title, body}]. */
function sections(scan, facts) {
  const ctx = { scan, facts, problem: problemParts(scan.problem) };
  const primary = facts.category.primary.id;
  const order = [...(PLAN[primary] ?? PLAN.project)];
  // A secondary category adds its own sections right after "What it does".
  const extras = facts.category.secondary.flatMap((s) => EXTRA[s.id] ?? []).filter((id) => !order.includes(id));
  const at = order.includes('features') ? order.indexOf('features') + 1 : order.length;
  order.splice(at, 0, ...extras);
  // Fintech's security section replaces the general one.
  if (order.includes('security-fintech') && order.includes('security')) order.splice(order.indexOf('security'), 1);
  order.push('contributing', 'license');
  const out = [{ id: 'header', title: '', body: header(ctx) }];
  for (const id of order) {
    const [title, build] = BUILDERS[id];
    const body = build(ctx);
    if (body) out.push({ id, title, body });
  }
  return out;
}

module.exports = { sections, problemParts, clean, CATEGORIES };
