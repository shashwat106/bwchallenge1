'use strict';
// Works out what a project is from evidence in the repository. Every conclusion keeps its evidence,
// so the README can say why, and nothing is claimed that the repository does not show.

// ---------- dependencies ----------

function dependencies(scan) {
  const deps = new Set();
  const add = (n) => n && deps.add(n.trim().toLowerCase());
  const { pkg, read, files } = scan;
  if (pkg) for (const k of ['dependencies', 'devDependencies', 'peerDependencies']) Object.keys(pkg[k] ?? {}).forEach(add);
  for (const f of files.filter((x) => /(^|\/)requirements[^/]*\.txt$/.test(x)).slice(0, 5)) {
    for (const l of (read(f) ?? '').split('\n')) add(l.split(/[<>=~!;[\s#]/)[0]);
  }
  const py = read('pyproject.toml');
  if (py) for (const m of py.matchAll(/^\s*"?([A-Za-z0-9_.-]+)\s*(?:[<>=~!]|"|$)/gm)) add(m[1]);
  const gomod = read('go.mod');
  if (gomod) for (const m of gomod.matchAll(/^\s*([\w.-]+\/[\w./-]+)\s+v/gm)) add(m[1]);
  const cargo = read('Cargo.toml');
  if (cargo) {
    const sec = cargo.split(/^\[dependencies\]/m)[1]?.split(/^\[/m)[0] ?? '';
    for (const m of sec.matchAll(/^([\w-]+)\s*=/gm)) add(m[1]);
  }
  const pub = read('pubspec.yaml');
  if (pub) {
    add('flutter');
    for (const m of pub.matchAll(/^\s{2}([a-z_]+):/gm)) add(m[1]);
  }
  const gem = read('Gemfile');
  if (gem) for (const m of gem.matchAll(/^\s*gem\s+['"]([^'"]+)/gm)) add(m[1]);
  return deps;
}

// name pattern -> [label, tag]
const TECH = [
  [/^expo$/, 'Expo', 'mobile'], [/^react-native$/, 'React Native', 'mobile'], [/^flutter$/, 'Flutter', 'mobile'],
  [/^next$/, 'Next.js', 'web'], [/^react$/, 'React', 'web'], [/^vue$/, 'Vue', 'web'], [/^nuxt$/, 'Nuxt', 'web'],
  [/^svelte$|^@sveltejs\/kit$/, 'Svelte', 'web'], [/^@angular\/core$/, 'Angular', 'web'], [/^vite$/, 'Vite', 'web'],
  [/^express$/, 'Express', 'backend'], [/^fastify$/, 'Fastify', 'backend'], [/^@nestjs\/core$/, 'NestJS', 'backend'], [/^hono$/, 'Hono', 'backend'],
  [/^flask$/, 'Flask', 'backend'], [/^fastapi$/, 'FastAPI', 'backend'], [/^django$/, 'Django', 'backend'], [/^rails$/, 'Rails', 'backend'],
  [/gin-gonic\/gin/, 'Gin', 'backend'], [/^actix-web$/, 'Actix Web', 'backend'], [/^axum$/, 'Axum', 'backend'],
  [/^torch$/, 'PyTorch', 'ml'], [/^tensorflow/, 'TensorFlow', 'ml'], [/^keras$/, 'Keras', 'ml'], [/^scikit-learn$|^sklearn$/, 'scikit-learn', 'ml'],
  [/^transformers$/, 'Hugging Face Transformers', 'ml'], [/^sentence-transformers$/, 'Sentence Transformers', 'ml'],
  [/^openai$/, 'OpenAI API', 'ml'], [/^@anthropic-ai\/sdk$|^anthropic$/, 'Claude API', 'ml'], [/^@google\/genai$|^google-generativeai$/, 'Gemini API', 'ml'],
  [/^langchain|^@langchain\//, 'LangChain', 'ml'], [/^llama\.rn$/, 'llama.rn (on-device LLM)', 'ml'], [/^llama-cpp-python$/, 'llama.cpp', 'ml'],
  [/^onnxruntime/, 'ONNX Runtime', 'ml'], [/^xgboost$/, 'XGBoost', 'ml'], [/^lightgbm$/, 'LightGBM', 'ml'], [/^@tensorflow\/tfjs/, 'TensorFlow.js', 'ml'],
  [/^pandas$/, 'pandas', 'data'], [/^numpy$/, 'NumPy', 'data'],
  [/^stripe$|^@stripe\//, 'Stripe', 'fintech'], [/^razorpay$/, 'Razorpay', 'fintech'], [/^plaid$|^react-plaid-link$/, 'Plaid', 'fintech'],
  [/^@paypal\/|^paypal/, 'PayPal', 'fintech'], [/^braintree$/, 'Braintree', 'fintech'], [/^ethers$/, 'ethers.js', 'fintech'], [/^web3$/, 'web3', 'fintech'],
  [/^@solana\/web3\.js$/, 'Solana', 'fintech'], [/^hardhat$/, 'Hardhat', 'fintech'], [/^ccxt$/, 'CCXT', 'fintech'], [/^yfinance$/, 'yfinance', 'fintech'],
  [/^commander$/, 'Commander', 'cli'], [/^yargs$/, 'yargs', 'cli'], [/^@oclif\/core$/, 'oclif', 'cli'], [/^click$/, 'Click', 'cli'], [/^typer$/, 'Typer', 'cli'],
  [/spf13\/cobra/, 'Cobra', 'cli'], [/^clap$/, 'clap', 'cli'], [/^@actions\/core$/, 'GitHub Actions toolkit', 'cli'],
  [/^expo-sqlite$|^better-sqlite3$|^sqlite3$/, 'SQLite', 'data'], [/^pg$|^postgres$|^psycopg/, 'PostgreSQL', 'data'], [/^@prisma\/client$|^prisma$/, 'Prisma', 'data'],
  [/^mongoose$|^mongodb$|^pymongo$/, 'MongoDB', 'data'], [/^redis$|^ioredis$/, 'Redis', 'data'], [/^@supabase\/supabase-js$|^supabase$/, 'Supabase', 'data'],
  [/^firebase$|^firebase-admin$/, 'Firebase', 'data'],
  [/^tailwindcss$|^nativewind$/, 'Tailwind CSS', 'ui'],
  [/^jest$|^jest-expo$/, 'Jest', 'test'], [/^vitest$/, 'Vitest', 'test'], [/^pytest$/, 'pytest', 'test'], [/^mocha$/, 'Mocha', 'test'], [/^@playwright\/test$/, 'Playwright', 'test'],
];

const SECURITY_LIBS = [
  [/^expo-secure-store$/, 'expo-secure-store (keys in the platform keystore)'], [/sqlcipher/, 'SQLCipher (encrypted database)'],
  [/^bcrypt|^argon2/, 'password hashing'], [/^jsonwebtoken$|^jose$|^pyjwt$/, 'JWT'], [/^helmet$/, 'helmet (HTTP security headers)'],
  [/rate-limit|^slowapi$/, 'rate limiting'], [/^next-auth$|^@auth\/|^passport$|^@clerk\//, 'authentication library'],
  [/^zod$|^joi$|^yup$|^pydantic$|^valibot$/, 'input validation'], [/^cors$/, 'CORS configuration'], [/^expo-local-authentication$/, 'biometric unlock'],
  [/^cryptography$|^libsodium|^tweetnacl$|^expo-crypto$/, 'cryptography library'],
];

const LANG = {
  ts: 'TypeScript', tsx: 'TypeScript', js: 'JavaScript', jsx: 'JavaScript', mjs: 'JavaScript', cjs: 'JavaScript', py: 'Python', go: 'Go',
  rs: 'Rust', java: 'Java', kt: 'Kotlin', swift: 'Swift', rb: 'Ruby', php: 'PHP', cs: 'C#', cpp: 'C++', c: 'C', dart: 'Dart',
  sol: 'Solidity', ipynb: 'Jupyter', vue: 'Vue', svelte: 'Svelte', sh: 'Shell',
};

function languages(files) {
  const counts = {};
  for (const f of files) {
    const l = LANG[f.split('.').pop().toLowerCase()];
    if (l) counts[l] = (counts[l] ?? 0) + 1;
  }
  return Object.entries(counts).sort((a, b) => b[1] - a[1]).map(([l]) => l).slice(0, 4);
}

// ---------- category ----------

const CATEGORIES = {
  'ai-ml': 'AI/ML',
  fintech: 'Fintech',
  'mobile-app': 'Mobile app',
  'web-app': 'Web application',
  'dev-tool': 'Developer tool',
};

const KEYWORDS = {
  'ai-ml': /\b(ai|artificial intelligence|machine learning|ml|model|models|llm|nlp|neural|predict(ion|ive)?|classif(y|ier|ication)|dataset|training|inference|embedding|computer vision|sentiment|recommend(er|ation)?)\b/gi,
  fintech: /\b(fintech|payment(s)?|transaction(s)?|wallet|bank(ing)?|upi|loan|credit|debit|invoice|finance|financial|budget|expense|trading|stock|crypto|ledger|kyc)\b/gi,
  'mobile-app': /\b(mobile|android|ios|phone|app store|play store)\b/gi,
  'web-app': /\b(web ?app|website|dashboard|browser|frontend|backend|portal)\b/gi,
  'dev-tool': /\b(cli|developer(s)?|git|commit|hook(s)?|github action(s)?|plugin|extension|linter|sdk|repository|repositories|devtool)\b/gi,
};

function categorize(scan, tech) {
  const score = Object.fromEntries(Object.keys(CATEGORIES).map((c) => [c, 0]));
  const why = Object.fromEntries(Object.keys(CATEGORIES).map((c) => [c, []]));
  const add = (c, n, reason) => {
    score[c] += n;
    why[c].push(reason);
  };
  const tags = (t) => tech.filter((x) => x.tag === t).map((x) => x.label);
  const { files, pkg } = scan;

  if (tags('ml').length) add('ai-ml', 3 + tags('ml').length, `uses ${tags('ml').join(', ')}`);
  const mlFiles = files.filter((f) => /\.(ipynb|pt|pth|onnx|gguf|h5|safetensors|tflite)$/i.test(f) || /(^|\/)(models|datasets?|training|eval|evaluation)\//i.test(f));
  if (mlFiles.length) add('ai-ml', Math.min(4, 1 + mlFiles.length / 5), `has model/data/evaluation files (${mlFiles.slice(0, 2).join(', ')})`);

  if (tags('fintech').length) add('fintech', 5 + tags('fintech').length, `uses ${tags('fintech').join(', ')}`);
  if (files.some((f) => f.endsWith('.sol'))) add('fintech', 3, 'has Solidity contracts');

  if (tags('mobile').length) add('mobile-app', 6, `built with ${tags('mobile').join(', ')}`);
  if (files.some((f) => /(^|\/)AndroidManifest\.xml$|\.xcodeproj\//.test(f))) add('mobile-app', 2, 'has native Android/iOS projects');

  if (tags('web').length && !tags('mobile').length) add('web-app', 4, `frontend: ${tags('web').join(', ')}`);
  if (tags('backend').length) add('web-app', 3, `backend: ${tags('backend').join(', ')}`);
  if (files.some((f) => /\.html$/.test(f)) && !tags('mobile').length) add('web-app', 1, 'has HTML pages');

  if (pkg?.bin) add('dev-tool', 5, 'package exposes a command-line tool (bin)');
  if (tags('cli').length) add('dev-tool', 3, `uses ${tags('cli').join(', ')}`);
  if (files.includes('action.yml') || files.includes('action.yaml')) add('dev-tool', 4, 'is a GitHub Action (action.yml)');
  if (files.includes('.pre-commit-hooks.yaml')) add('dev-tool', 3, 'publishes pre-commit hooks');

  // What the project says about itself: problem statement, then package description.
  const text = [scan.problem?.text, pkg?.description].filter(Boolean).join('\n');
  for (const [c, re] of Object.entries(KEYWORDS)) {
    const hits = [...new Set((text.match(re) ?? []).map((w) => w.toLowerCase()))];
    if (hits.length) add(c, Math.min(4, hits.length * 0.8), `problem statement mentions ${hits.slice(0, 4).join(', ')}`);
  }

  const ranked = Object.keys(CATEGORIES)
    .filter((c) => score[c] > 0)
    .sort((a, b) => score[b] - score[a])
    .map((c) => ({ id: c, label: CATEGORIES[c], score: score[c], why: why[c] }));
  if (!ranked.length) return { primary: { id: 'project', label: 'Project', score: 0, why: [] }, secondary: [], ranked };
  const [primary, ...rest] = ranked;
  return { primary, secondary: rest.filter((r) => r.score >= 0.5 * primary.score && r.score >= 3), ranked };
}

// ---------- facts from code ----------

const SOURCE = /\.(js|mjs|cjs|ts|tsx|jsx|py|go|rs|java|kt|swift|rb|php|dart)$/;
const isTestPath = (f) => /(\.|_)(test|spec)\.|(^|\/)(__tests__|tests?)\//.test(f);

/** The first comment block at the top of a source file, as one sentence. */
function headerComment(text) {
  if (!text) return null;
  const lines = text.replace(/^#!.*\n/, '').replace(/^\s*['"]use strict['"];?\s*/, '').split('\n');
  const out = [];
  let inBlock = false;
  for (const raw of lines) {
    const l = raw.trim();
    if (!out.length && !inBlock && (l === '' || /^\/\/\/ <reference/.test(l))) continue;
    if (inBlock) {
      if (l.includes('*/')) {
        out.push(l.replace(/\*\/.*$/, '').replace(/^\*\s?/, ''));
        break;
      }
      out.push(l.replace(/^\*\s?/, ''));
      continue;
    }
    if (l.startsWith('/**') || l.startsWith('/*')) {
      const rest = l.replace(/^\/\*\*?/, '');
      if (rest.includes('*/')) {
        out.push(rest.replace(/\*\/.*$/, ''));
        break;
      }
      out.push(rest);
      inBlock = true;
      continue;
    }
    if (l.startsWith('//')) {
      out.push(l.replace(/^\/\/\s?/, ''));
      continue;
    }
    if (l.startsWith('#') && !l.startsWith('#!') && !l.startsWith('#include')) {
      out.push(l.replace(/^#\s?/, ''));
      continue;
    }
    if (/^("""|''')/.test(l)) {
      const body = l.slice(3);
      if (body.includes(l.slice(0, 3))) out.push(body.split(l.slice(0, 3))[0]);
      break;
    }
    break;
  }
  const textOut = out.join(' ').replace(/\s+/g, ' ').trim();
  if (textOut.length < 12 || /eslint|prettier|@ts-|copyright|license|generated/i.test(textOut)) return null;
  const first = textOut.match(/^(.{12,220}?[.!?])(\s|$)/);
  if (first) return first[1].trim();
  return textOut.length <= 160 ? textOut : `${textOut.slice(0, 160).replace(/\s+\S*$/, '')}…`;
}

/** Key modules: top-level folders of the source tree with what their code says they do. */
function modules(scan) {
  const roots = ['src', 'lib', 'app', 'pkg', 'internal', 'server', 'client', 'packages'];
  const src = scan.files.filter((f) => SOURCE.test(f) && !isTestPath(f) && !/\.d\.ts$/.test(f));
  const groups = new Map();
  for (const f of src) {
    const parts = f.split('/');
    let key;
    if (parts.length >= 3 && roots.includes(parts[0])) key = `${parts[0]}/${parts[1]}`;
    else if (parts.length >= 2 && roots.includes(parts[0])) key = f; // file directly under src/
    else if (parts.length >= 2) key = parts[0];
    else key = f;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(f);
  }
  const out = [];
  for (const [key, list] of groups) {
    const ordered = [...list].sort((a, b) => {
      const rank = (f) => (/\/(index|main|__init__|mod)\.[a-z]+$/.test(f) ? 0 : 1) + f.split('/').length;
      return rank(a) - rank(b) || a.localeCompare(b);
    });
    let summary = null;
    for (const f of ordered.slice(0, 6)) {
      summary = headerComment(scan.read(f, 4096));
      if (summary) break;
    }
    out.push({ path: key, files: list.length, summary });
  }
  return out.sort((a, b) => b.files - a.files);
}

function routes(scan) {
  const out = [];
  const re = /\b(?:app|router|server|api|bp)\.(get|post|put|patch|delete)\(\s*['"`]([^'"`]+)['"`]|@(?:app|router|bp)\.(get|post|put|patch|delete|route)\(\s*['"]([^'"]+)['"]/g;
  for (const f of scan.files.filter((x) => SOURCE.test(x) && !isTestPath(x)).slice(0, 2000)) {
    const t = scan.read(f, 128 * 1024);
    if (!t) continue;
    for (const m of t.matchAll(re)) out.push({ method: (m[1] || m[3]).toUpperCase(), path: m[2] || m[4], file: f });
    if (out.length > 40) break;
  }
  // File-based routes (Next.js pages/app router, Expo Router)
  for (const f of scan.files) {
    const m = f.match(/^(?:src\/)?(?:app|pages)\/(.+)\.(tsx|jsx|ts|js)$/);
    if (!m || /(^|\/)(_layout|_app|_document|layout|\+html|\+not-found)$/.test(m[1]) || /\.test$/.test(m[1])) continue;
    if (/^api\//.test(m[1]) || /\/route$/.test(m[1])) out.push({ method: 'API', path: `/${m[1].replace(/\/route$/, '')}`, file: f });
    else out.push({ method: 'SCREEN', path: `/${m[1].replace(/(^|\/)(index|page)$/, '').replace(/\([^)]+\)\/?/g, '')}`.replace(/\/$/, '') || '/', file: f });
  }
  return out.slice(0, 40);
}

/** CLI commands: from help text in bin files, and from commander/yargs/argparse/click/cobra definitions. */
function commands(scan) {
  const binNames = scan.pkg?.bin ? (typeof scan.pkg.bin === 'string' ? [scan.pkg.name] : Object.keys(scan.pkg.bin)) : [];
  const binFiles = scan.pkg?.bin ? (typeof scan.pkg.bin === 'string' ? [scan.pkg.bin] : Object.values(scan.pkg.bin)) : [];
  const out = [];
  const seen = new Set();
  const push = (usage, what) => {
    const k = usage.split(/\s+/).slice(0, 2).join(' ');
    if (!seen.has(k)) {
      seen.add(k);
      out.push({ usage: usage.trim(), what: (what || '').trim() });
    }
  };
  for (const f of binFiles.map((b) => b.replace(/^\.\//, ''))) {
    const t = scan.read(f) ?? '';
    for (const name of binNames) {
      // [ \t] rather than \s: the gap between usage and description must not run onto the next line.
      const re = new RegExp(`^[ \\t]+(${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[ \\t]+[a-z][\\w-]*(?:[ \\t]+\\S.*?)?)[ \\t]{2,}(\\S.*)$`, 'gm');
      for (const m of t.matchAll(re)) push(m[1], m[2]);
    }
  }
  const defs = /\.command\(\s*['"]([\w-]+)[^'"]*['"]\s*\)?(?:[\s\S]{0,120}?\.description\(\s*['"]([^'"]+))?|add_parser\(\s*['"]([\w-]+)['"](?:[^)]*help=['"]([^'"]+))?|Use:\s*"([\w-]+)[^"]*",\s*(?:\n\s*)?Short:\s*"([^"]+)"/g;
  for (const f of scan.files.filter((x) => SOURCE.test(x) && !isTestPath(x)).slice(0, 1500)) {
    const t = scan.read(f, 64 * 1024);
    if (!t || !/\.command\(|add_parser\(|cobra\.Command/.test(t)) continue;
    for (const m of t.matchAll(defs)) push(`${binNames[0] ?? ''} ${m[1] || m[3] || m[5]}`.trim(), m[2] || m[4] || m[6]);
  }
  return out.slice(0, 20);
}

function envVars(scan) {
  const f = scan.files.find((x) => /(^|\/)\.env\.(example|sample|template)$/.test(x));
  if (!f) return [];
  // Names only. Values in example files are never copied into the README.
  return [...new Set((scan.read(f) ?? '').split('\n').map((l) => l.match(/^\s*(?:export\s+)?([A-Z][A-Z0-9_]+)\s*=/)?.[1]).filter(Boolean))];
}

function securityFacts(scan, deps) {
  const found = [];
  for (const [re, what] of SECURITY_LIBS) if ([...deps].some((d) => re.test(d))) found.push(what);
  const sample = scan.files.filter((x) => SOURCE.test(x) && !isTestPath(x)).slice(0, 1500);
  const checks = [
    [/constructEvent\(|verifyWebhook|validateWebhookSignature|createHmac\(|hmac\.(new|compare_digest)|timingSafeEqual/, 'webhook / signature verification'],
    [/FLAG_SECURE|preventScreenCapture|usePreventScreenCapture/, 'screenshots blocked on sensitive screens'],
    [/PRAGMA key|SQLCipher|sqlcipher/i, 'database encrypted at rest'],
    [/SecureStore\.|Keychain|EncryptedSharedPreferences/, 'secrets kept in the OS keystore'],
    [/allowBackup["']?\s*[:=]\s*false|android:allowBackup="false"/, 'app data excluded from cloud backup'],
    [/Content-Security-Policy|helmet\(/, 'security headers'],
  ];
  for (const f of sample) {
    if (checks.length === 0) break;
    const t = scan.read(f, 128 * 1024);
    if (!t) continue;
    for (let i = checks.length - 1; i >= 0; i--) {
      if (checks[i][0].test(t)) {
        found.push(`${checks[i][1]} (\`${f}\`)`);
        checks.splice(i, 1);
      }
    }
  }
  for (const f of scan.files.filter((x) => /(^|\/)(app\.json|app\.config\.(js|ts)|AndroidManifest\.xml)$/.test(x))) {
    const t = scan.read(f) ?? '';
    if (/allowBackup["']?\s*[:=]\s*false|android:allowBackup="false"/.test(t) && !found.some((x) => x.startsWith('app data excluded'))) found.push(`app data excluded from cloud backup (\`${f}\`)`);
  }
  if (scan.files.includes('SECURITY.md')) found.push('security policy (`SECURITY.md`)');
  return [...new Set(found)];
}

/** Permissions the app asks for (Expo app.json, AndroidManifest.xml), minus ones it explicitly blocks. */
function permissions(scan) {
  const out = new Set();
  const blocked = new Set();
  const short = (p) => p.replace(/^android\.permission\./, '');
  const appJson = scan.files.find((x) => x === 'app.json');
  if (appJson) {
    try {
      const j = JSON.parse(scan.read(appJson) ?? '{}');
      const cfg = j.expo ?? j;
      for (const p of cfg.android?.permissions ?? []) out.add(short(p));
      for (const p of cfg.android?.blockedPermissions ?? []) blocked.add(short(p));
      for (const k of Object.keys(cfg.ios?.infoPlist ?? {})) if (/UsageDescription$/.test(k)) out.add(k);
    } catch {
      // not valid JSON: skip
    }
  }
  for (const f of scan.files.filter((x) => /(^|\/)src\/main\/AndroidManifest\.xml$/.test(x))) {
    const t = scan.read(f) ?? '';
    for (const m of t.matchAll(/<uses-permission[^>]*android:name="([^"]+)"(?![^>]*tools:node="remove")/g)) out.add(short(m[1]));
    for (const m of t.matchAll(/<uses-permission[^>]*android:name="([^"]+)"[^>]*tools:node="remove"/g)) blocked.add(short(m[1]));
  }
  return [...out].filter((p) => !blocked.has(p)).slice(0, 15);
}

function mlFacts(scan, tech) {
  const models = new Set();
  const datasets = [];
  const evals = [];
  for (const f of scan.files) {
    if (/\.(gguf|onnx|pt|pth|h5|safetensors|tflite|mlmodel|pkl|joblib)$/i.test(f)) models.add(`\`${f}\``);
    // Data files only (never source code that happens to live in a data/ folder).
    const dataFile = /\.(csv|tsv|jsonl|ndjson|parquet|arrow|npy|npz|json|txt)$/i.test(f) && !SOURCE.test(f);
    if (dataFile && (/(^|\/)(data|datasets?|corpus|gold|eval|evaluation)\//i.test(f) || /\.(csv|tsv|jsonl|ndjson|parquet|arrow)$/i.test(f) || /(^|\/)(gold|train|test|dev|val)[^/]*\.json$/i.test(f))) {
      if (!/package(-lock)?\.json$|tsconfig|\.config\.|(^|\/)(app|eas|metro|babel)\.json$/.test(f)) datasets.push(f);
    }
    if (/(^|\/)(eval|evaluation|benchmarks?|metrics)\//i.test(f) || /(^|\/)(results|metrics|evaluation|benchmark)[^/]*\.(md|json|csv)$/i.test(f)) evals.push(f);
  }
  // A model family name as a whole word (so "phir" is not Phi, "llama.rn" is a library), with an optional version and size.
  const MODEL_NAME = /\b((?:gemma|llama|mistral|qwen|phi|gpt|claude|gemini|bert|roberta|distilbert|t5|whisper|clip|yolo|resnet|mobilenet)(?:[\s-]?\d+(?:\.\d+)?)?(?:[\s-]\d+(?:\.\d+)?[bBmM])?)\b(?![.-]?(?:rn|cpp|js|py)\b)/gi;
  const HF_ID = /['"`]((?:[\w-]+)\/(?:[\w.-]*(?:gguf|bert|llama|gemma|mistral|qwen|phi|t5|gpt|whisper|clip|minilm|e5|bge|mobilenet|resnet|efficientnet|vit|yolo|deberta|wav2vec|stable-diffusion)[\w.-]*))['"`]/gi;
  for (const f of scan.files.filter((x) => SOURCE.test(x) && !isTestPath(x)).slice(0, 1500)) {
    const t = scan.read(f, 64 * 1024);
    if (!t || !/model|llm|gguf|hugging/i.test(t)) continue;
    for (const m of t.matchAll(HF_ID)) models.add(`\`${m[1]}\` (in \`${f}\`)`);
    if (models.size > 12) break;
  }
  const text = [scan.problem?.text ?? '', ...scan.files.filter((f) => /(^|\/)(models?|ml|ai|llm|tagger)\//i.test(f) && SOURCE.test(f)).slice(0, 40).map((f) => scan.read(f, 16 * 1024) ?? '')].join('\n');
  const names = new Map();
  for (const m of text.matchAll(MODEL_NAME)) {
    const n = m[1].replace(/\s+/g, ' ');
    if (/^(gpt|bert|clip|phi|t5)$/i.test(n) || n.length < 4) continue;
    const k = n.toLowerCase();
    names.set(k, (names.get(k) ?? 0) + 1);
  }
  // "gemma 3 1b", "gemma-3-1b" and "gemma" are one model: keep the most specific spelling.
  const key = (n) => n.replace(/[\s-]+/g, ' ');
  const counted = new Map();
  for (const [n, c] of names) {
    const k = key(n);
    const prev = counted.get(k);
    counted.set(k, { name: prev && prev.name.includes(' ') ? prev.name : n.replace(/-/g, ' '), count: (prev?.count ?? 0) + c });
  }
  const all = [...counted.values()].filter((x) => x.count >= 2);
  const named = all
    .filter((x) => !all.some((y) => y !== x && key(y.name).startsWith(`${key(x.name)} `)))
    .sort((a, b) => b.count - a.count)
    .slice(0, 4)
    .map((x) => x.name.replace(/\b(\d+(?:\.\d+)?)([bm])\b/gi, (_, d, u) => `${d}${u.toUpperCase()}`).replace(/^\w/, (c) => c.toUpperCase()));
  return {
    libraries: tech.filter((t) => t.tag === 'ml').map((t) => t.label),
    modelFiles: [...models].slice(0, 10),
    modelNames: named,
    datasets: datasets.slice(0, 12),
    evals: evals.slice(0, 12),
  };
}

const METRIC_WORDS = /accuracy|\bf1\b|precision|recall|\bauc\b|\bloss\b|bleu|rouge|\bmae\b|\brmse\b|\bexact\b|score|latency|within|top-?\d/i;

/** Lines of the first metric tables (tables that talk about accuracy, F1, ...) in results files. */
function metricTables(scan, files, maxLines = 24) {
  const out = [];
  const rank = (f) => (/(results|metrics|benchmark|evaluation)[^/]*\.md$/i.test(f) ? 0 : 1);
  for (const f of files.filter((x) => /\.md$/i.test(x)).sort((a, b) => rank(a) - rank(b))) {
    const t = scan.read(f) ?? '';
    const lines = t.split(/\r?\n/);
    let i = 0;
    while (i < lines.length && out.reduce((s, x) => s + x.lines.length, 0) < maxLines) {
      if (/^\s*\|.*\|\s*$/.test(lines[i]) && /^\s*\|[\s:|-]+\|\s*$/.test(lines[i + 1] ?? '')) {
        let heading = '';
        for (let j = i - 1; j >= 0; j--) {
          if (/^#{1,4}\s/.test(lines[j])) {
            heading = lines[j].replace(/^#+\s*/, '');
            break;
          }
        }
        const table = [];
        while (i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i])) table.push(lines[i++]);
        if (METRIC_WORDS.test(table.join(' ')) && table.every((l) => l.length <= 300)) out.push({ file: f, heading, lines: table.slice(0, 12) });
      } else i++;
    }
    if (out.length >= 2) break;
  }
  return out;
}

function runInfo(scan, tech) {
  const { files, pkg } = scan;
  const pm = files.includes('pnpm-lock.yaml') ? 'pnpm' : files.includes('yarn.lock') ? 'yarn' : files.some((f) => /^bun\.lockb?$/.test(f)) ? 'bun' : 'npm';
  const run = (s) => (pm === 'npm' ? `npm run ${s}` : `${pm} ${s}`);
  const steps = [];
  if (pkg) {
    steps.push({ what: 'Install dependencies', cmd: `${pm} install` });
    const s = pkg.scripts ?? {};
    const pick = ['dev', 'start', 'android', 'ios', 'web', 'build', 'test', 'lint', 'typecheck'].filter((k) => s[k]);
    for (const k of pick) steps.push({ what: k === 'test' ? 'Run the tests' : k === 'build' ? 'Build' : `\`${k}\``, cmd: k === 'start' || k === 'test' ? `${pm} ${k}`.replace('yarn start', 'yarn start') : run(k), script: s[k] });
  }
  if (files.some((f) => /(^|\/)requirements\.txt$/.test(f))) steps.push({ what: 'Install Python dependencies', cmd: 'pip install -r requirements.txt' });
  else if (files.includes('pyproject.toml')) steps.push({ what: 'Install the package', cmd: 'pip install -e .' });
  if (files.includes('go.mod')) steps.push({ what: 'Build and run', cmd: 'go run ./...' });
  if (files.includes('Cargo.toml')) steps.push({ what: 'Build and run', cmd: 'cargo run' });
  if (files.includes('pubspec.yaml')) steps.push({ what: 'Get packages', cmd: 'flutter pub get' }, { what: 'Run on a device', cmd: 'flutter run' });
  if (files.some((f) => /^(docker-compose|compose)\.ya?ml$/.test(f))) steps.push({ what: 'Or run everything with Docker', cmd: 'docker compose up' });
  if (files.includes('manage.py')) steps.push({ what: 'Start the server', cmd: 'python manage.py runserver' });
  const node = pkg?.engines?.node;
  const prereq = [];
  if (pkg) prereq.push(`Node.js${node ? ` ${node}` : ''}`);
  if (tech.some((t) => t.label === 'Expo')) prereq.push('an Android or iOS device or emulator (Expo dev client)');
  if (files.includes('pubspec.yaml')) prereq.push('the Flutter SDK');
  if (files.some((f) => /\.py$/.test(f))) prereq.push('Python 3');
  return { packageManager: pm, steps, prereq };
}

/** Everything the README writer needs. */
function detect(scan) {
  const deps = dependencies(scan);
  const tech = [];
  for (const [re, label, tag] of TECH) if ([...deps].some((d) => re.test(d)) && !tech.some((t) => t.label === label)) tech.push({ label, tag });
  return {
    deps,
    tech,
    languages: languages(scan.files),
    category: categorize(scan, tech),
    modules: modules(scan),
    routes: routes(scan),
    commands: commands(scan),
    env: envVars(scan),
    security: securityFacts(scan, deps),
    permissions: permissions(scan),
    ml: mlFacts(scan, tech),
    run: runInfo(scan, tech),
    usesConvention: scan.subjects.length >= 3 && scan.subjects.filter((s) => /^(whack|unbreak|polish|brainwave|experiment|blueprint|scribble|tune|checkpoint)(\(|:)/.test(s)).length / scan.subjects.length >= 0.3,
    metricTables: (files) => metricTables(scan, files),
  };
}

module.exports = { detect, headerComment, categorize, dependencies, CATEGORIES };
