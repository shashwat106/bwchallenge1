'use strict';

/** The wHACKiest commit convention: prefix -> what it is for. Order is the tie-break order. */
const PREFIXES = {
  whack: 'New features',
  unbreak: 'Bug fixes',
  polish: 'UI/UX improvements',
  brainwave: 'AI/ML implementations',
  experiment: 'Experiments and prototypes',
  blueprint: 'Architecture and refactoring',
  scribble: 'Documentation',
  tune: 'Performance improvements',
  checkpoint: 'Testing and validation',
};

const NAMES = Object.keys(PREFIXES);

/** `<prefix>: <description>`, optionally `<prefix>(scope): ...`. */
const HEADER = new RegExp(`^(${NAMES.join('|')})(\\([^()\\s]{1,40}\\))?: \\S.*$`);

/** Messages git writes itself; they are allowed through without a prefix. */
const GIT_GENERATED = /^(Merge |Revert "|fixup! |squash! |amend! )/;

/** First line of a commit message that is not a comment. */
function firstLine(message, commentChar = '#') {
  for (const line of message.split(/\r?\n/)) {
    if (line.startsWith(commentChar)) continue;
    if (line.trim()) return line.trim();
  }
  return '';
}

/** Checks a commit message against the convention. Returns null when valid, else the reason. */
function checkMessage(message, commentChar = '#') {
  const line = firstLine(message, commentChar);
  if (!line) return 'the commit message is empty';
  if (GIT_GENERATED.test(line)) return null;
  if (!HEADER.test(line)) {
    const word = line.split(/[:(\s]/)[0].toLowerCase();
    if (line.includes(':') && !NAMES.includes(word)) return `"${word}" is not a wHACKiest prefix`;
    return 'the first line must look like "<prefix>: <description>"';
  }
  if (line.length > 100) return `the first line is ${line.length} characters; keep it under 100`;
  return null;
}

const hasPrefix = (message, commentChar = '#') => HEADER.test(firstLine(message, commentChar));

module.exports = { PREFIXES, NAMES, HEADER, checkMessage, firstLine, hasPrefix };
