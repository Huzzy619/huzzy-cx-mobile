#!/usr/bin/env node
// Fails when a domain enum field is rendered straight into JSX (CMP-66).
// Render enums through enumLabel() / humanize() / a *_LABEL map / StatusBadge instead.
// Tests: node --test scripts/check-enums.test.mjs
// Ported unchanged from huzzy-cx/scripts/check-enums.mjs @ 8429c77 (RN <Text>{row.status}</Text> is the same JSX shape).
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

export const FIELDS = [
  'status',
  'routing_strategy',
  'preferred_delivery',
  'direction',
  'disposition_code',
  'channel',
  'channel_type',
  'provider_type',
  'role',
  'mode',
  'severity',
];

const FIELD_ACCESS = new RegExp(String.raw`[\w$\]\)]\??\.(${FIELDS.join('|')})\b`, 'g');
// Calls/lookups that turn an enum into words.
const SAFE_WRAPPER = /(humanize|enumLabel|label|Label|LABEL|format\w*|StatusBadge|String)$/;

/** True when the `{` at `index` is a JSX child: walking back (skipping balanced `{…}` siblings and text),
 * the first structural character is a tag's closing `>` — not `=>`, `=`, `(`, `)`, `;` or an open `{`. */
function isJsxChild(text, index) {
  let depth = 0;
  for (let p = index - 1; p >= 0; p -= 1) {
    const ch = text[p];
    if (ch === '}') {
      depth += 1;
      continue;
    }
    if (ch === '{') {
      if (depth === 0) return false;
      depth -= 1;
      continue;
    }
    if (depth > 0) continue;
    if (ch === '>') {
      if (text[p - 1] === '=' || text[p - 1] === '-') return false; // => or ->
      // A generic's closing `>` (Record<string, X> {) is code: its `<` follows an identifier.
      const open = text.lastIndexOf('<', p);
      if (open > 0 && /[\w$]/.test(text[open - 1]) && !text.slice(open, p).includes('\n')) return false;
      return true;
    }
    if (ch === '<' || ch === '=' || ch === '(' || ch === ')' || ch === ';' || ch === '`') return false;
  }
  return false;
}

/** JSX expression containers `{…}` that are children (not attributes or code blocks), with their offsets. */
function* jsxChildExpressions(text) {
  for (let i = 0; i < text.length; i += 1) {
    if (text[i] !== '{' || text[i - 1] === '$') continue;
    let depth = 0;
    let k = i;
    for (; k < text.length; k += 1) {
      if (text[k] === '{') depth += 1;
      else if (text[k] === '}') {
        depth -= 1;
        if (depth === 0) break;
      }
    }
    const body = text.slice(i + 1, k);
    // Leaf expressions only: a container holding JSX is descended into, so its own children are checked
    // and nested attributes (status={row.status}) are never mistaken for rendered text.
    if (!/<[A-Za-z/>]/.test(body) && isJsxChild(text, i)) {
      yield { start: i, end: k, body };
      i = k;
    }
  }
}

function insideSafeWrapper(body, index) {
  const stack = [];
  for (let p = 0; p < index; p += 1) {
    const ch = body[p];
    if (ch === '(' || ch === '[') {
      const name = /([\w$.]+)\s*$/.exec(body.slice(0, p))?.[1] ?? '';
      stack.push(name.split('.').pop() ?? '');
    } else if (ch === ')' || ch === ']') {
      stack.pop();
    }
  }
  return stack.some((name) => SAFE_WRAPPER.test(name));
}

/** Returns one entry per raw enum rendered as JSX text in `text`. */
export function findRawEnums(text) {
  const hits = [];
  for (const { start, body } of jsxChildExpressions(text)) {
    if (body.includes('check-enums: allow') || body.trim().startsWith('/*')) continue;
    for (const match of body.matchAll(FIELD_ACCESS)) {
      const at = match.index + match[0].indexOf('.');
      const tail = body.slice(match.index + match[0].length);
      const head = body.slice(0, match.index + 1);
      // Deeper access or a call (row.status.length), a comparison, or a key lookup are not renders.
      if (/^\s*(\.|\(|\[|===|!==|==|!=|<|>|&&|\|\|=?|\?(?!\.|\?))/.test(tail)) continue;
      if (/(===|!==|==|!=|\bin\s)\s*[\w$.?]*$/.test(head.slice(0, -1))) continue;
      if (insideSafeWrapper(body, at)) continue;
      const line = text.slice(0, start).split('\n').length + body.slice(0, at).split('\n').length - 1;
      hits.push({ line, snippet: `{${body.trim()}}`.replace(/\s+/g, ' ').slice(0, 120) });
      break;
    }
  }
  return hits;
}

function* files(dir) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) yield* files(path);
    else if (path.endsWith('.tsx')) yield path;
  }
}

function main() {
  const root = fileURLToPath(new URL('../src', import.meta.url));
  const hits = [];
  for (const file of files(root)) {
    for (const hit of findRawEnums(readFileSync(file, 'utf8'))) {
      hits.push(`${relative(process.cwd(), file)}:${hit.line}  ${hit.snippet}`);
    }
  }
  if (hits.length) {
    console.error(
      `Raw enum rendered in JSX (${hits.length}). Use enumLabel()/humanize()/StatusBadge:\n${hits.join('\n')}`,
    );
    process.exit(1);
  }
  console.log('check-enums: ok');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
