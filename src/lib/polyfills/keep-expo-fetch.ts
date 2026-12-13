/**
 * The assistant SDK's polyfill checks for streaming with `new Response('').body`, which React Native's
 * Response lacks, so it replaces the global fetch with an XHR shim that cannot clone responses. Expo's own
 * fetch (installed by `expo` before the entry runs) already streams response bodies, so put it back.
 * The shim keeps the fetch it replaced on `__originalFetch`.
 */
type ShimmedFetch = typeof globalThis.fetch & { __originalFetch?: typeof globalThis.fetch };

const current = globalThis.fetch as ShimmedFetch;
if (current.__originalFetch) {
  globalThis.fetch = current.__originalFetch;
}
