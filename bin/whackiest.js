#!/usr/bin/env node
'use strict';
const path = require('path');

const src = path.join(__dirname, '..', 'src');
const { classify } = require(path.join(src, 'classify'));
const { checkMessage, PREFIXES } = require(path.join(src, 'conventions'));
const { stagedChanges } = require(path.join(src, 'git'));
const { commitMsg, explain, prepareCommitMsg, suggestion } = require(path.join(src, 'hooks'));

const HELP = `whackiest - wHACKiest commit convention helper

  whackiest install [--force]   add the commit hooks to this repository
  whackiest uninstall           remove them
  whackiest suggest [--json]    classify what is staged and print the suggested message
  whackiest history [-n 20]     show how recent commits would have been classified
  whackiest check "<message>"   check a message against the convention
  whackiest readme [options]    generate or update README.md (see: whackiest readme --help)

Prefixes:
${Object.entries(PREFIXES).map(([p, w]) => `  ${p.padEnd(11)} ${w}`).join('\n')}

Skip the hooks once with WHACKIEST_SKIP=1.`;

function main(argv) {
  const [cmd, ...rest] = argv;
  switch (cmd) {
    case 'install': {
      const { install } = require(path.join(src, 'install'));
      const r = install({ force: rest.includes('--force') });
      console.log(`whackiest: installed ${r.hooks.join(' and ')} in ${r.dir}`);
      if (r.backedUp.length) console.log(`whackiest: kept your old ${r.backedUp.join(', ')} as .bak`);
      return 0;
    }
    case 'uninstall': {
      const { uninstall } = require(path.join(src, 'install'));
      const r = uninstall();
      console.log(r.removed.length ? `whackiest: removed ${r.removed.join(', ')}` : 'whackiest: no hooks of ours to remove');
      return 0;
    }
    case 'suggest': {
      const result = classify(stagedChanges());
      if (rest.includes('--json')) {
        const { files, ...summary } = result;
        console.log(JSON.stringify({ ...summary, files: files.map((f) => ({ path: f.file.path, kind: f.kind, reasons: f.reasons })) }, null, 2));
        return 0;
      }
      if (!result.prefix) {
        console.log('whackiest: nothing staged to classify.');
        return 1;
      }
      console.log(suggestion(result).join('\n'));
      console.log(`\n${explain(result, '#').join('\n')}`);
      return 0;
    }
    case 'history': {
      // How the classifier would have labelled recent commits, next to what they were actually called.
      const { commitChanges, recentCommits } = require(path.join(src, 'git'));
      const n = Number(rest[rest.indexOf('-n') + 1]) || 20;
      for (const c of recentCommits(rest.includes('-n') ? n : 20)) {
        const r = classify(commitChanges(c.sha));
        const label = r.prefix ? `${r.prefix.padEnd(10)} ${String(Math.round(r.confidence * 100)).padStart(3)}%` : '-'.padEnd(15);
        console.log(`${c.sha.slice(0, 7)}  ${label}  ${c.subject.slice(0, 70)}`);
        if (r.prefix) console.log(`${' '.repeat(26)}-> ${r.message}`);
      }
      return 0;
    }
    case 'check': {
      const problem = checkMessage(rest.join(' '));
      console.log(problem ? `invalid: ${problem}` : 'ok');
      return problem ? 1 : 0;
    }
    case 'hook': {
      if (process.env.WHACKIEST_SKIP === '1') return 0;
      const [name, ...args] = rest;
      // The pre-commit framework passes only the message file and puts the source in the environment.
      if (args.length === 1 && process.env.PRE_COMMIT_COMMIT_MSG_SOURCE) args.push(process.env.PRE_COMMIT_COMMIT_MSG_SOURCE);
      if (name === 'prepare-commit-msg') return prepareCommitMsg(args);
      if (name === 'commit-msg') return commitMsg(args);
      console.error(`whackiest: unknown hook ${name}`);
      return 0;
    }
    case 'readme': {
      const { cli } = require(path.join(src, 'readme', 'cli'));
      return cli(rest);
    }
    case undefined:
    case 'help':
    case '--help':
    case '-h':
      console.log(HELP);
      return 0;
    default:
      console.error(`whackiest: unknown command "${cmd}"\n\n${HELP}`);
      return 2;
  }
}

try {
  process.exitCode = main(process.argv.slice(2));
} catch (e) {
  console.error(`whackiest: ${e.message}`);
  // Inside a hook, our own failure must not block the commit.
  process.exitCode = process.argv[2] === 'hook' ? 0 : 1;
}
