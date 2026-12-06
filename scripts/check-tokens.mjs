#!/usr/bin/env node
// Token guard (research/mobile/design/visual-system.md MOB-TOK-02).
// Mobile styles are typed StyleSheet objects (no NativeWind, 00-decisions.md MOB-DEC-24), so the web rules
// (raw Tailwind palettes, arbitrary text-[Npx]) become: no colour literals and no font sizes outside src/theme.
// Use theme colour roles (t.colors.critical, <Text color="verified">) and the type scale (<Text variant>).
// Tests: node --test scripts/check-tokens.test.mjs
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

// Quoted hex colours ('#fff', "#17232b80") and rgb()/rgba()/hsl() literals.
const COLOR_LITERAL = /['"`]#(?:[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})['"`]|\b(?:rgba?|hsla?)\(\s*\d/g;
// A numeric font size anywhere: fontSize: 13 / fontSize={13}.
const FONT_SIZE = /\bfontSize\s*[:=]\s*\{?\s*\d/g;

/**
 * Mobile scope: every app source file except generated code and the theme folder (which defines the tokens).
 * Ported from huzzy-cx/scripts/check-tokens.mjs @ 8429c77; only this scope differs from web.
 */
export function isConsoleFile(path) {
  const p = path.split(sep).join('/');
  if (!p.includes('src/')) return false;
  if (p.includes('src/theme/') || p.endsWith('src/api/schema.d.ts') || p.includes('/__tests__/')) return false;
  return true;
}

export function findTokenViolations(text) {
  const hits = [];
  for (const pattern of [COLOR_LITERAL, FONT_SIZE]) {
    for (const match of text.matchAll(pattern)) {
      const line = text.slice(0, match.index).split('\n').length;
      hits.push({ line, token: match[0] });
    }
  }
  return hits;
}

function* files(dir) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) yield* files(path);
    else if (path.endsWith('.tsx') || path.endsWith('.ts')) yield path;
  }
}

function main() {
  const root = fileURLToPath(new URL('../src', import.meta.url));
  const hits = [];
  for (const file of files(root)) {
    const rel = relative(process.cwd(), file);
    if (!isConsoleFile(rel)) continue;
    for (const hit of findTokenViolations(readFileSync(file, 'utf8'))) hits.push(`${rel}:${hit.line}  ${hit.token}`);
  }
  if (hits.length) {
    console.error(
      `Colour literal or raw font size outside src/theme (${hits.length}). Use theme roles / the type scale:\n${hits.join('\n')}`,
    );
    process.exit(1);
  }
  console.log('check-tokens: ok');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
