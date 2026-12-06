# AGENTS.md — huzzy-cx-mobile

Kora CX for iOS and Android (Expo / React Native). The plan lives in `../research/mobile/`:
read `README.md` there, then the active sprint under `sprints/`. Decisions in `00-decisions.md` are binding.

## Run

```bash
npm install
npm install --prefix tools/codegen      # only needed for api:gen / api:check
cp .env.example .env.local              # set EXPO_PUBLIC_API_BASE_URL for a physical device
npm run ios                             # dev build on the iOS simulator (needs Xcode + CocoaPods)
npm run android                         # dev build on an emulator/device (needs Android Studio + JDK 17)
npm start                               # Metro only, for an already-installed dev build
```

This app uses **development builds**, never Expo Go (native modules: LiveKit, CallKit, passkeys, MMKV).
`ios/` and `android/` are generated (`expo prebuild`) and not committed; native config lives in `app.config.ts`
and config plugins.

### Local API from a phone

A phone can't reach `localhost`. Start the API bound to all interfaces and point the app at the Mac's LAN IP:

```bash
# in ../huzzy-cx-api
uv run python manage.py runserver 0.0.0.0:8000
# in this repo, .env.local
EXPO_PUBLIC_API_BASE_URL=http://<mac-lan-ip>:8000
```

Simulators and emulators can use `http://localhost:8000` (Android emulator: `http://10.0.2.2:8000`).

## Check

```bash
npm run typecheck      # tsc + raw-enum check + token check
npm run lint           # eslint + prettier --check
npm test               # Jest (src/**/__tests__)
npm run test:scripts   # node:test for the check scripts
npm run api:check      # generated API types match api/openapi.json
npm run ci             # all of the above
maestro test e2e/...   # end-to-end flows (see e2e/README.md)
```

During a sprint, run only the tests and flows the change touches; the full Maestro suite runs at the end of a phase.

## API contract

Types are generated, never hand-written (MOB-DEC-20).

1. Change the API in `../huzzy-cx-api`, then run `uv run python manage.py export_openapi` there.
2. Here: `npm run api:sync` (copies `openapi.json` into `api/` and regenerates `src/api/schema.d.ts`).
3. Commit `api/openapi.json` and `src/api/schema.d.ts` together.

`openapi-typescript` runs from `tools/codegen/` with its own TypeScript 5 because it doesn't support TypeScript 6 yet.

## Layout

```
src/app/          Expo Router routes — thin, render feature screens (MOB-ARCH-01)
src/features/     one folder per feature: api.ts, screens/, components/, store.ts, __tests__/
src/api/          generated schema, typed client, errors
src/core/         pure logic ported from web (each file names its source commit)
src/lib/          cross-cutting: config, device, telemetry, realtime, push, storage, linking
src/stores/       cross-feature zustand stores
src/ui/           design system (M01)
src/theme/        generated tokens (M01)
api/openapi.json  pinned copy of the API schema
e2e/              Maestro flows
tools/codegen/    isolated openapi-typescript toolchain
```

Features never import other features' internals (enforced by ESLint).

## Rules

- No raw palette classes or arbitrary text sizes (`check-tokens`); no raw enums rendered as text (`check-enums`).
- No PII in logs, Sentry or analytics — use `src/lib/telemetry/scrub.ts`.
- A new native dependency needs a row in `research/mobile/00-decisions.md` §3 first (MOB-DEC-10).
- Commits and PRs carry no AI attribution.
