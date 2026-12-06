# kora-widgets

Kora's own native code for widgets and Live Activities (M12, MOB-DEC-29).

## How it fits together

1. `src/lib/widgets` fetches `GET /{org}/mobile/widgets/summary` for each widget the person may
   see. It words every card in TypeScript (`model.ts`, unit-tested) and calls `writeSnapshot(json)`.
2. iOS stores the JSON in the app group `group.<bundle id>` and reloads the widgets. The widget
   extension in `targets/widgets/` (built by `@bacons/apple-targets`) reads and lays it out.
   Android stores it in private preferences and redraws the three RemoteViews widgets
   (`QueueWidget`, `FleetWidget`, `DayWidget`).
3. Sign-out and switching organisation write a "Sign in to Kora" snapshot.

## Live Activities (iOS)

- **Call:** started, updated and ended by `src/features/calling/lock-screen.ts` through
  `startCallActivity` / `updateCallActivity` / `endCallActivity`. The End button opens
  `kora://app/call/end`. Android shows an ongoing CallStyle notification instead (`kora-ring`).
- **Queue past target:** started by the API with the phone's push-to-start token (iOS 17.2+),
  updated with each activity's own token, and ended when the queue recovers or after 8 hours.
  This module passes the tokens to JavaScript (`onPushToStartToken`, `onQueueActivityToken`), which
  sends them to the API, along with swipe-aways (`onQueueActivityDismissed`).

`ios/KoraActivityAttributes.swift` and `targets/widgets/KoraActivityAttributes.swift` must be
identical: ActivityKit matches them by name. `npm run typecheck` checks this
(`scripts/check-activity-types.mjs`).

Without a native build (Jest, Expo Go) every function is a safe no-op.
