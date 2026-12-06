#!/usr/bin/env node
// The typed API contract (research/mobile/00-decisions.md MOB-DEC-20…22).
//
//   node scripts/api-contract.mjs sync [path]  copy the API repo's openapi.json into api/openapi.json
//                                              (default path: ../huzzy-cx-api/openapi.json)
//   node scripts/api-contract.mjs gen          regenerate src/api/schema.d.ts from api/openapi.json
//   node scripts/api-contract.mjs check        fail if schema.d.ts is stale against api/openapi.json,
//                                              and warn if the pinned copy lags a sibling API checkout
//
// openapi-typescript runs from tools/codegen (its own TypeScript 5), because it does not support
// TypeScript 6 yet. The generated .d.ts is plain types and compiles under the app's TypeScript.
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const PINNED = join(root, 'api', 'openapi.json');
const OUTPUT = join(root, 'src', 'api', 'schema.d.ts');
const CODEGEN = join(root, 'tools', 'codegen');
const UPSTREAM_DEFAULT = resolve(root, '..', 'huzzy-cx-api', 'openapi.json');

function ensureCodegen() {
  if (!existsSync(join(CODEGEN, 'node_modules', '.bin', 'openapi-typescript'))) {
    execFileSync('npm', ['ci', '--no-audit', '--no-fund'], { cwd: CODEGEN, stdio: 'inherit' });
  }
}

function generate(target) {
  ensureCodegen();
  execFileSync(join(CODEGEN, 'node_modules', '.bin', 'openapi-typescript'), [PINNED, '-o', target], {
    cwd: root,
    stdio: ['ignore', 'ignore', 'inherit'],
  });
}

const [command, arg] = process.argv.slice(2);

switch (command) {
  case 'sync': {
    const source = resolve(arg ?? UPSTREAM_DEFAULT);
    if (!existsSync(source)) {
      console.error(`No openapi.json at ${source}. Run "python manage.py export_openapi" in huzzy-cx-api first.`);
      process.exit(1);
    }
    copyFileSync(source, PINNED);
    generate(OUTPUT);
    console.log(`api-contract: synced from ${source} and regenerated src/api/schema.d.ts`);
    break;
  }
  case 'gen': {
    generate(OUTPUT);
    console.log('api-contract: regenerated src/api/schema.d.ts');
    break;
  }
  case 'check': {
    const dir = mkdtempSync(join(tmpdir(), 'kora-api-'));
    try {
      const fresh = join(dir, 'schema.d.ts');
      generate(fresh);
      const current = existsSync(OUTPUT) ? readFileSync(OUTPUT, 'utf8') : '';
      if (current !== readFileSync(fresh, 'utf8')) {
        console.error('api-contract: src/api/schema.d.ts is stale. Run "npm run api:gen".');
        process.exit(1);
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
    if (existsSync(UPSTREAM_DEFAULT) && readFileSync(UPSTREAM_DEFAULT, 'utf8') !== readFileSync(PINNED, 'utf8')) {
      console.warn(
        'api-contract: api/openapi.json differs from ../huzzy-cx-api/openapi.json. Run "npm run api:sync" if the API change is intended.',
      );
    }
    console.log('api-contract: ok');
    break;
  }
  default:
    console.error('Usage: api-contract.mjs <sync [path] | gen | check>');
    process.exit(2);
}
