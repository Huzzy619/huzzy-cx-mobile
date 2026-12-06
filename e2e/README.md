# End-to-end flows (Maestro)

One folder per area (`e2e/<area>/<flow>.yaml`), named in each sprint's "New tests".
Flows run against a development build and, from M03 on, a local API with seeded data.

```bash
brew install maestro            # or: curl -fsSL "https://get.maestro.mobile.dev" | bash
npm run ios                     # or: npm run android
maestro test e2e/smoke/launch.yaml
```

During a sprint run only the flows it touches; the full suite runs at the end of each phase.
