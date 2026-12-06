# kora-ring

Kora's own native code for ringing a phone with a voice offer (M08, `MOB-DEC-44`).
Everything else about calls lives in `src/features/calling/`.

## iOS: PushKit to CallKit

Apple requires every VoIP push to show a call before the push handler returns, or it stops
delivering them. JavaScript may not even be running, so this happens in native code:

1. `KoraRingAppDelegate` starts `VoipPushRegistry` when the app launches (also when a VoIP push
   launches it in the background).
2. `VoipPushRegistry` receives the push and calls `KoraCallKeepBridge`, which reports the call to
   CallKit through `react-native-callkeep` (one `CXProvider` for the whole app). The ring id is the
   CallKit call UUID; the push payload rides along.
3. JavaScript then gets CallKeep's `didDisplayIncomingCall` event (or `getInitialEvents()` after a
   cold start) and takes over: acknowledge the ring, answer, decline, or end a stale ring at once.

The module also exposes the VoIP token (`getVoipToken`, `onVoipToken`) for registration, and
`isCallKitAvailable` (false in mainland China, where the server rings with a notification instead).

## Android: the incoming-call notification

Android rings arrive as high-priority FCM data messages, handled by the app's background
notification task. `IncomingCallNotification` shows a `CallStyle` notification on its own
`incoming_calls` channel (phone ringtone, keeps ringing), with a full-screen intent for the lock
screen. Answer opens the app (`onRingAction` / `takeLaunchAction`), Decline is handled by
`RingActionReceiver` without opening it. Once answered, the call is reported to Android's
ConnectionService by CallKeep as in M07.

It also has the checks for "Make sure calls ring": full-screen intent permission (Android 14+)
and battery optimisation, with shortcuts into the matching settings screens.

## Testing

None of this runs in Jest, Expo Go or the iOS Simulator (no PushKit or CallKit there).
`index.ts` falls back to no-ops so the app still runs; real checks need a dev build on a device.
