/**
 * App entry. The order of these imports is load-bearing (ASK-MOB, AK00):
 * 1. a secure crypto.getRandomValues, before any assistant code can install
 *    its Math.random fallback (first writer wins);
 * 2. the assistant SDK's polyfills (streams, encoding, DOM bits);
 * 3. Expo's streaming fetch put back, in case step 2 swapped in its XHR shim;
 * 4. the router.
 */
import './src/lib/polyfills/secure-random';
import '@copilotkit/react-native/polyfills';
import './src/lib/polyfills/keep-expo-fetch';
import 'expo-router/entry';
