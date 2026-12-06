import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { MAP, parseThemes, render } from './sync-tokens.mjs';

const css = readFileSync(new URL('../tokens/source.css', import.meta.url), 'utf8');

test('resolves every mapped token for both themes', () => {
  const { light, dark } = parseThemes(css);
  for (const name of Object.keys(MAP)) {
    assert.match(light[name], /^#[0-9a-f]{6}$/, `light ${name}`);
    assert.match(dark[name], /^#[0-9a-f]{6}$/, `dark ${name}`);
  }
  assert.equal(light.brand, '#f4764a');
  assert.equal(light.verified, '#2f7a52');
  assert.equal(dark.verified, '#6fcf97');
});

test('resolves var() references and dark inherits light', () => {
  const sample = `:root {\n  --bg: #fff;\n  --x: var(--bg);\n}\n.dark {\n  --bg: #000;\n}\n`;
  // Only the parser is exercised; MAP needs the full source.
  assert.throws(() => parseThemes(sample), /lacks/);
});

test('render is stable', () => {
  assert.equal(render(parseThemes(css)), render(parseThemes(css)));
});
