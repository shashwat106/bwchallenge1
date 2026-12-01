'use strict';
const fs = require('fs');
const path = require('path');

const { detect } = require('./detect');
const { sections } = require('./generate');
const { merge } = require('./merge');
const { scan } = require('./scan');

const HELP = `whackiest readme - generate or update a project-aware README

  whackiest readme [--root DIR] [--problem FILE] [--out README.md] [--check] [--print] [--explain]

  --root DIR      repository to document (default: current folder)
  --problem FILE  hackathon problem statement (default: PROBLEM.md, problem-statement.md, ... if present)
  --out FILE      README to write (default: README.md)
  --check         do not write; exit 1 if the README is out of date
  --print         print the README instead of writing it
  --explain       show what was detected and why`;

function parse(args) {
  const o = { root: '.', out: 'README.md' };
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    const val = () => {
      const v = args[++i];
      if (v === undefined) throw new Error(`${a} needs a value`);
      return v;
    };
    if (a === '--root') o.root = val();
    else if (a === '--problem') o.problem = val() || undefined;
    else if (a === '--out') o.out = val();
    else if (a === '--check') o.check = true;
    else if (a === '--print') o.print = true;
    else if (a === '--explain') o.explain = true;
    else if (a === '--help' || a === '-h') o.help = true;
    else throw new Error(`unknown option ${a}`);
  }
  return o;
}

/** Keeps a user-supplied path inside the repository. */
function inside(root, rel, what) {
  const abs = path.resolve(root, rel);
  const base = path.resolve(root);
  if (abs !== base && !abs.startsWith(base + path.sep)) throw new Error(`${what} must be inside the repository`);
  return path.relative(base, abs).split(path.sep).join('/');
}

function build(opts) {
  const root = path.resolve(opts.root);
  const out = inside(root, opts.out, '--out');
  const problem = opts.problem ? inside(root, opts.problem, '--problem') : undefined;
  const s = scan(root, { problemPath: problem, readmePath: out });
  const facts = detect(s);
  const secs = sections(s, facts);
  return { root, out, scan: s, facts, sections: secs, readme: merge(s.readme, secs) };
}

function explain({ scan: s, facts, sections: secs }) {
  const c = facts.category;
  const lines = [`category: ${c.primary.label}${c.secondary.length ? ` (also ${c.secondary.map((x) => x.label).join(', ')})` : ''}`];
  for (const r of c.ranked) lines.push(`  ${r.label.padEnd(16)} ${r.score.toFixed(1).padStart(5)}  ${r.why.join('; ')}`);
  lines.push(`problem statement: ${s.problem ? s.problem.path : 'none found (add PROBLEM.md or pass --problem)'}`);
  lines.push(`tech: ${facts.tech.map((t) => t.label).join(', ') || 'none detected'}`);
  lines.push(`sections: ${secs.map((x) => x.id).join(', ')}`);
  return lines.join('\n');
}

function cli(args) {
  const opts = parse(args);
  if (opts.help) {
    console.log(HELP);
    return 0;
  }
  const r = build(opts);
  if (opts.explain) console.error(explain(r));
  if (opts.print) {
    process.stdout.write(r.readme);
    return 0;
  }
  const current = (r.scan.readme ?? '').replace(/\r\n/g, '\n');
  if (opts.check) {
    const ok = current === r.readme;
    console.log(ok ? `${r.out} is up to date` : `${r.out} is out of date; run: whackiest readme`);
    return ok ? 0 : 1;
  }
  if (current === r.readme) {
    console.log(`${r.out} is already up to date`);
    return 0;
  }
  fs.writeFileSync(path.join(r.root, r.out), r.readme);
  console.log(`wrote ${r.out} (${r.facts.category.primary.label}; sections: ${r.sections.map((x) => x.id).join(', ')})`);
  return 0;
}

module.exports = { cli, build, explain };
