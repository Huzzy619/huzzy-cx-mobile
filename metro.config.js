// Sentry's Expo Metro config adds debug IDs so release stack traces symbolicate.
const { getSentryExpoConfig } = require('@sentry/react-native/metro');

const config = getSentryExpoConfig(__dirname);

// The assistant SDK pulls in `jose` (via its telemetry client). Its Node build imports `node:*` modules that
// Hermes cannot bundle, so resolve `jose` alone against its browser build. Asserting `browser` globally
// would switch every dual-build package.
const resolveRequest = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  const resolve = resolveRequest ?? context.resolveRequest;
  if (moduleName === 'jose' || moduleName.startsWith('jose/')) {
    return resolve({ ...context, unstable_conditionNames: ['browser'] }, moduleName, platform);
  }
  return resolve(context, moduleName, platform);
};

module.exports = config;
