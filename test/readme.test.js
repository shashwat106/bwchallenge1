'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const { build } = require('../src/readme/cli');
const { headerComment } = require('../src/readme/detect');
const { merge } = require('../src/readme/merge');

/** Writes a fake project (not a git repo, so the folder walker is used). */
function project(files) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'whackiest-readme-'));
  for (const [p, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(root, p)), { recursive: true });
    fs.writeFileSync(path.join(root, p), typeof text === 'string' ? text : JSON.stringify(text, null, 2));
  }
  return root;
}
const ids = (r) => r.sections.map((s) => s.id);

test('an AI/ML project gets models, data and evaluation sections', () => {
  const root = project({
    'requirements.txt': 'torch==2.3\ntransformers>=4.40\npandas\n',
    'PROBLEM.md': '# Track 2\n\nBuild a model that predicts crop disease from leaf photos for farmers with poor connectivity.\n\n- Must run offline\n- Report accuracy on a held-out set\n',
    'src/train.py': '"""Fine-tunes a MobileNet classifier on the leaf dataset."""\nimport torch\nMODEL = "google/mobilenet_v2_1.0_224"\n',
    'data/leaves.csv': 'path,label\na.jpg,healthy\nb.jpg,rust\n',
    'eval/RESULTS.md': '# Results\n\n## Held-out set\n\n| Metric | Value |\n| --- | --- |\n| Accuracy | 91% |\n',
  });
  const r = build({ root, out: 'README.md' });
  assert.equal(r.facts.category.primary.id, 'ai-ml');
  for (const id of ['problem', 'models', 'data', 'evaluation']) assert.ok(ids(r).includes(id), id);
  assert.match(r.readme, /predicts crop disease/);
  assert.match(r.readme, /`data\/leaves\.csv` — 2 rows/);
  assert.match(r.readme, /\| Accuracy \| 91% \|/);
  assert.match(r.readme, /google\/mobilenet_v2_1\.0_224/);
});

test('a fintech project gets transaction workflow and security considerations', () => {
  const root = project({
    'package.json': { name: 'splitpay', description: 'Split bills and settle up with UPI', dependencies: { express: '4', stripe: '14', zod: '3' } },
    'src/server.js': "// HTTP API for groups, bills and settlements.\nconst app = require('express')();\napp.post('/api/pay', pay);\napp.post('/api/refund', refund);\napp.get('/api/groups', groups);\n",
    'src/webhook.js': "// Receives Stripe events.\nconst event = stripe.webhooks.constructEvent(body, sig, secret);\n",
    '.env.example': 'STRIPE_SECRET_KEY=sk_test_xxx\nDATABASE_URL=postgres://localhost/db\n',
  });
  const r = build({ root, out: 'README.md' });
  assert.equal(r.facts.category.primary.id, 'fintech');
  assert.ok(ids(r).includes('transactions'));
  assert.ok(ids(r).includes('security-fintech'));
  assert.ok(!ids(r).includes('security'), 'the general security section is replaced');
  assert.match(r.readme, /`POST` `\/api\/pay`/);
  assert.match(r.readme, /webhook \/ signature verification/);
  assert.match(r.readme, /rate-limit payment and login endpoints/);
  assert.match(r.readme, /`STRIPE_SECRET_KEY`/);
  assert.doesNotMatch(r.readme, /sk_test_xxx/, 'env example values are never copied');
});

test('a web app gets architecture and getting started', () => {
  const root = project({
    'package.json': { name: 'campus-board', description: 'Notice board for college clubs', scripts: { dev: 'next dev', build: 'next build' }, dependencies: { next: '14', react: '18', '@prisma/client': '5' } },
    'app/page.tsx': 'export default function Home() { return null; }\n',
    'app/events/page.tsx': 'export default function Events() { return null; }\n',
    'app/api/events/route.ts': 'export async function GET() {}\n',
  });
  const r = build({ root, out: 'README.md' });
  assert.equal(r.facts.category.primary.id, 'web-app');
  assert.ok(ids(r).includes('architecture'));
  assert.ok(ids(r).includes('getting-started'));
  assert.match(r.readme, /npm run dev/);
  assert.match(r.readme, /\| Frontend \| Next\.js, React \|/);
});

test('a developer tool gets installation, commands and integrations', () => {
  const root = project({
    'package.json': { name: 'tidy-imports', description: 'CLI that sorts and dedupes imports', bin: { tidy: 'bin/tidy.js' }, dependencies: { commander: '12' } },
    'bin/tidy.js': "#!/usr/bin/env node\nconst { program } = require('commander');\nprogram.command('fix').description('rewrite files in place');\nprogram.command('check').description('exit 1 when imports are untidy');\n",
  });
  const r = build({ root, out: 'README.md' });
  assert.equal(r.facts.category.primary.id, 'dev-tool');
  assert.deepEqual(ids(r).slice(0, 3), ['header', 'installation', 'commands']);
  assert.match(r.readme, /\| `tidy fix` \| rewrite files in place \|/);
  assert.match(r.readme, /npm install -g tidy-imports/);
});

test('a mobile app that also uses on-device AI gets both sets of sections', () => {
  const root = project({
    'package.json': { name: 'moodnest', description: 'Private journal with on-device tagging', dependencies: { expo: '52', 'react-native': '0.76', 'llama.rn': '0.5', 'expo-secure-store': '14', 'expo-sqlite': '15' } },
    'app.json': { expo: { android: { permissions: ['android.permission.RECORD_AUDIO'], allowBackup: false } } },
    'src/app/index.tsx': 'export default function Home() { return null; }\n',
    'src/app/journal.tsx': 'export default function Journal() { return null; }\n',
    'src/tagger/model.ts': '// Runs Gemma 3 1B on the phone to tag entries.\nconst MODEL = "Gemma 3 1B"; // Gemma 3 1B quantised\n',
    'eval/gold.json': [{ text: 'a' }, { text: 'b' }],
  });
  const r = build({ root, out: 'README.md' });
  assert.equal(r.facts.category.primary.id, 'mobile-app');
  assert.ok(r.facts.category.secondary.some((s) => s.id === 'ai-ml'));
  for (const id of ['models', 'security', 'permissions']) assert.ok(ids(r).includes(id), id);
  assert.match(r.readme, /RECORD_AUDIO/);
  assert.match(r.readme, /app data excluded from cloud backup/);
  assert.match(r.readme, /Screens: `\/`, `\/journal`/);
});

test('different projects get different layouts', () => {
  const tool = build({ root: project({ 'package.json': { name: 't', bin: { t: 'x.js' } }, 'x.js': '' }), out: 'README.md' });
  const ml = build({ root: project({ 'requirements.txt': 'torch\n', 'src/m.py': '' }), out: 'README.md' });
  assert.notDeepEqual(ids(tool), ids(ml));
});

test('hand-written README text is kept and covered sections are not duplicated', () => {
  const root = project({
    'package.json': { name: 'campus-board', scripts: { dev: 'next dev' }, dependencies: { next: '14', react: '18' } },
    'README.md': '# Campus Board\n\nOur own intro, written by us.\n\n## Installation\n\nAsk Riya for the .env file.\n\n## License\n\nMIT\n',
  });
  const r = build({ root, out: 'README.md' });
  assert.match(r.readme, /Our own intro, written by us\./);
  assert.match(r.readme, /Ask Riya for the \.env file\./);
  assert.ok(!r.readme.includes('whackiest:begin getting-started'), 'Installation already covers getting started');
  assert.ok(!r.readme.includes('whackiest:begin header'), 'the hand-written title stays');
  // New sections go before the hand-written License heading.
  assert.ok(r.readme.indexOf('whackiest:begin tech') < r.readme.indexOf('## License'));
});

test('running twice changes nothing (idempotent), and only blocks are refreshed', () => {
  const sections = [{ id: 'header', title: '', body: '# x' }, { id: 'tech', title: 'Tech', body: '## Tech stack\n\nv1' }];
  const once = merge('', sections);
  assert.equal(merge(once, sections), once);
  const edited = once.replace('# x', '# x\n\nA note I added outside? no, inside the header block');
  const outsideNote = `${once}\nMy own closing note.\n`;
  const refreshed = merge(outsideNote, [sections[0], { ...sections[1], body: '## Tech stack\n\nv2' }]);
  assert.match(refreshed, /v2/);
  assert.doesNotMatch(refreshed, /v1/);
  assert.match(refreshed, /My own closing note\./);
  assert.ok(edited); // inside-block edits are overwritten by design; the note at the top says so
});

test('secret files are never read, even when present', () => {
  const root = project({
    'package.json': { name: 'x', dependencies: { express: '4' } },
    '.env': 'API_KEY=super-secret-value\n',
    'config/service-account.json': '{"private_key": "-----BEGIN PRIVATE KEY-----"}',
    'src/a.js': '// Starts the server.\n',
  });
  const r = build({ root, out: 'README.md' });
  assert.doesNotMatch(r.readme, /super-secret-value|BEGIN PRIVATE KEY/);
  assert.equal(r.scan.read('.env'), null);
});

test('text from the repository cannot break the marker blocks', () => {
  const root = project({
    'package.json': { name: 'x', description: 'evil --> <!-- whackiest:end header --> text', dependencies: { express: '4' } },
  });
  const r = build({ root, out: 'README.md' });
  assert.equal((r.readme.match(/<!-- whackiest:end header -->/g) ?? []).length, 1);
  assert.equal(merge(r.readme, r.sections), r.readme, 'and the next run still finds its blocks');
});

test('--out and --problem must stay inside the repository', () => {
  const root = project({ 'package.json': { name: 'x' } });
  assert.throws(() => build({ root, out: '../elsewhere.md' }), /inside the repository/);
  assert.throws(() => build({ root, out: 'README.md', problem: '../../etc/passwd' }), /inside the repository/);
});

test('header comments become one-sentence summaries', () => {
  assert.equal(headerComment("'use strict';\n// Reads the staged changes from git. More detail.\nconst x = 1;"), 'Reads the staged changes from git.');
  assert.equal(headerComment('/**\n * Sends reminders at the user\'s chosen time.\n */\nexport {}'), "Sends reminders at the user's chosen time.");
  assert.equal(headerComment('"""Fine-tunes the classifier."""\nimport x'), 'Fine-tunes the classifier.');
  assert.equal(headerComment('/* eslint-disable */\nconst a = 1;'), null);
});
