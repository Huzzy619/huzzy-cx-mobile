#!/usr/bin/env node
// No customer data in logs (M13 security review, MOB-ARCH-41).
//
// Fails when app code (src/, not tests):
//   - calls console.* (use noteDiagnostic or Sentry, which are scrubbed), or
//   - puts a personal field into a diagnostic line or a Sentry breadcrumb / message, e.g.
//     noteDiagnostic(`call from ${call.from_number}`).
// Tests: node --test scripts/check-logs.test.mjs
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

export const PERSONAL = [
  'name',
  'display_name',
  'full_name',
  'customer_ref',
  'email',
  'phone',
  'phone_number',
  'from_number',
  'to_number',
  'body',
  'text',
  'transcript',
  'summary',
  'summary_line',
  'amount',
  'label',
];

const CONSOLE = /\bconsole\.(log|info|warn|error|debug|trace)\s*\(/;
const LOG_CALL = /\b(noteDiagnostic|Sentry\.addBreadcrumb|Sentry\.captureMessage|Sentry\.setContext)\s*\(/g;
const PERSONAL_ACCESS = new RegExp(String.raw`\.(${PERSONAL.join('|')})\b`);

/** The text of a call starting at `open` (the index of its "("), up to the matching ")". */
function callText(text, open) {
  let depth = 0;
  for (let i = open; i < text.length; i += 1) {
    if (text[i] === '(') depth += 1;
    if (text[i] === ')') {
      depth -= 1;
      if (depth === 0) return text.slice(open, i + 1);
    }
  }
  return text.slice(open);
}

/** Problems in one file's source, as "line: message". */
export function findLogLeaks(text) {
  const problems = [];
  const lineOf = (index) => text.slice(0, index).split('\n').length;
  text.split('\n').forEach((line, i) => {
    if (CONSOLE.test(line)) problems.push(`${i + 1}: console call (use noteDiagnostic or Sentry)`);
  });
  for (const match of text.matchAll(LOG_CALL)) {
    const call = callText(text, match.index + match[0].length - 1);
    const field = call.match(PERSONAL_ACCESS);
    if (field) problems.push(`${lineOf(match.index)}: ${match[1]} includes .${field[1]}`);
  }
  return problems;
}

function sourceFiles(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === '__tests__' ? [] : sourceFiles(path);
    return /\.(ts|tsx)$/.test(name) && !/\.test\.tsx?$/.test(name) && !name.endsWith('.d.ts') ? [path] : [];
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = fileURLToPath(new URL('..', import.meta.url));
  const problems = sourceFiles(join(root, 'src')).flatMap((file) =>
    findLogLeaks(readFileSync(file, 'utf8')).map((problem) => `${relative(root, file)}:${problem}`),
  );
  if (problems.length) {
    console.error(`Possible customer data in logs:\n${problems.join('\n')}`);
    process.exit(1);
  }
  console.log('check-logs: no console calls or personal fields in logs.');
}
