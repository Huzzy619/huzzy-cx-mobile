/**
 * The entry's polyfill order (index.ts): a secure random source wins over the assistant SDK's Math.random
 * fallback, and Expo's streaming fetch is kept.
 */
describe('assistant polyfills', () => {
  const realFetch = globalThis.fetch;
  afterEach(() => {
    globalThis.fetch = realFetch;
    jest.resetModules();
  });

  it('installs a secure getRandomValues only when none exists', () => {
    const secure = jest.fn((array: Uint8Array) => array);
    jest.doMock('expo-crypto', () => ({ getRandomValues: secure }));
    const scope = globalThis as unknown as { crypto?: { getRandomValues?: unknown } };
    const saved = scope.crypto;
    scope.crypto = {};
    try {
      jest.isolateModules(() => require('@/lib/polyfills/secure-random'));
      expect(scope.crypto.getRandomValues).toBe(secure);
    } finally {
      scope.crypto = saved;
    }
  });

  it('puts back the fetch that the XHR shim replaced', () => {
    const expoFetch = jest.fn() as unknown as typeof fetch;
    const shim = Object.assign(jest.fn(), { __originalFetch: expoFetch }) as unknown as typeof fetch;
    globalThis.fetch = shim;
    jest.isolateModules(() => require('@/lib/polyfills/keep-expo-fetch'));
    expect(globalThis.fetch).toBe(expoFetch);
  });

  it('leaves a fetch alone when nothing replaced it', () => {
    const plain = jest.fn() as unknown as typeof fetch;
    globalThis.fetch = plain;
    jest.isolateModules(() => require('@/lib/polyfills/keep-expo-fetch'));
    expect(globalThis.fetch).toBe(plain);
  });
});
