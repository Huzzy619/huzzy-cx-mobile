# Kora CX Mobile

The Kora CX app for iOS and Android: escalations (WhatsApp and in-app voice), the supervisor floor and
interventions, approvals, and fleet health — built with Expo and React Native.

- Plan, design and sprints: [`../research/mobile/`](../research/mobile/README.md)
- How to run, test and regenerate the API types: [`AGENTS.md`](AGENTS.md)

## Status

**M00 — repo, toolchain and typed API contract.** The app currently shows a contract-check screen (environment,
API health, a typed `GET /api/v1/auth/me`). The design system and shell arrive in M01.

## Test devices (M00 device matrix — fill in the actual models)

| Tier                                   | Device      | OS            |
| -------------------------------------- | ----------- | ------------- |
| Reference low-end Android (2–3 GB RAM) | _to choose_ | Android 11–13 |
| Mid Android                            | _to choose_ | Android 14–15 |
| iPhone on iOS 26 (Liquid Glass)        | _to choose_ | iOS 26        |
| iPhone on iOS 17/18 (fallback)         | _to choose_ | iOS 17/18     |
