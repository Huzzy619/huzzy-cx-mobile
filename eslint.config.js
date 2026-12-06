// Flat config: Expo's rules, Prettier for formatting, and the feature boundary (MOB-ARCH-02).
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');
const prettier = require('eslint-config-prettier');

module.exports = defineConfig([
  expoConfig,
  prettier,
  {
    ignores: ['dist/*', 'tools/*', 'coverage/*', 'src/api/schema.d.ts', 'ios/*', 'android/*', '.expo/*'],
  },
  {
    files: ['src/**/*.{ts,tsx}'],
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
    },
  },
  {
    // A feature may import ui/, lib/, core/, api/, stores/ — never another feature's internals.
    files: ['src/features/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['@/features/*/*', '../../*'],
              message: 'Features must not import other features. Share through src/lib, src/stores or src/ui.',
            },
          ],
        },
      ],
    },
  },
  {
    // Routes stay thin: they render feature screens (MOB-ARCH-01).
    files: ['src/app/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        { patterns: [{ group: ['@/features/*/*/**'], message: 'Import a feature screen, not its internals.' }] },
      ],
    },
  },
]);
