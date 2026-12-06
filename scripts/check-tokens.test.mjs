// node --test scripts/check-tokens.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { findTokenViolations, isConsoleFile } from './check-tokens.mjs';

const bad = [
  ['hex colour', `const s = { color: '#b42318' };`],
  ['short hex', `backgroundColor: "#fff",`],
  ['hex with alpha', `borderColor: '#17232b80'`],
  ['rgba literal', `shadowColor: 'rgba(0, 0, 0, 0.4)'`],
  ['rgb literal', `color: \`rgb(12, 4, 5)\``],
  ['font size in a style', `{ fontSize: 13, lineHeight: 18 }`],
  ['font size prop', `<Svg fontSize={11} />`],
];
const good = [
  ['theme role', `{ color: t.colors.critical }`],
  ['text variant', `<Text variant="footnote" color="verified">x</Text>`],
  ['hex-looking id', `testID="#row-12"`],
  ['font size from scale', `{ fontSize: typeScale.body.fontSize }`],
  ['colour from props', `tintColor={rawColor ?? theme.colors[color]}`],
];

for (const [name, src] of bad) test(`flags: ${name}`, () => assert.equal(findTokenViolations(src).length, 1, src));
for (const [name, src] of good) test(`allows: ${name}`, () => assert.equal(findTokenViolations(src).length, 0, src));

test('mobile scope covers src except theme, generated API types and tests', () => {
  assert.equal(isConsoleFile('src/app/index.tsx'), true);
  assert.equal(isConsoleFile('src/features/desk/screens/desk.tsx'), true);
  assert.equal(isConsoleFile('src/ui/Button.tsx'), true);
  assert.equal(isConsoleFile('src/theme/tokens.ts'), false);
  assert.equal(isConsoleFile('src/api/schema.d.ts'), false);
  assert.equal(isConsoleFile('src/ui/__tests__/Button.test.tsx'), false);
  assert.equal(isConsoleFile('scripts/sync-tokens.mjs'), false);
});
