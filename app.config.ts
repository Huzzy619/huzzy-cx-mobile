import type { ConfigContext, ExpoConfig } from 'expo/config';

/**
 * One config, three installable variants (research/mobile/00-decisions.md §7).
 * APP_ENV selects the variant; EXPO_PUBLIC_API_BASE_URL overrides the API for local work
 * (a phone can't reach "localhost" — use the Mac's LAN IP or a tunnel).
 *
 * Bundle identifiers are provisional until confirmed against the developer accounts (M14).
 */
type AppEnv = 'development' | 'staging' | 'production';

const APP_ENV = (process.env.APP_ENV ?? 'development') as AppEnv;

const VARIANTS: Record<
  AppEnv,
  { name: string; bundleId: string; scheme: string; apiBaseUrl: string; webBaseUrl: string }
> = {
  development: {
    name: 'Kora Dev',
    bundleId: 'cx.kora.app.dev',
    scheme: 'kora-dev',
    apiBaseUrl: 'http://localhost:8000',
    webBaseUrl: 'http://localhost:3000',
  },
  staging: {
    name: 'Kora Staging',
    bundleId: 'cx.kora.app.staging',
    scheme: 'kora-staging',
    apiBaseUrl: 'https://staging-api.kora.cx',
    webBaseUrl: 'https://staging.kora.cx',
  },
  production: {
    name: 'Kora',
    bundleId: 'cx.kora.app',
    scheme: 'kora',
    apiBaseUrl: 'https://api.kora.cx',
    webBaseUrl: 'https://app.kora.cx',
  },
};

if (!(APP_ENV in VARIANTS)) {
  throw new Error(`APP_ENV must be one of ${Object.keys(VARIANTS).join(', ')}; got "${APP_ENV}".`);
}

const variant = VARIANTS[APP_ENV];
const webBaseUrl = process.env.EXPO_PUBLIC_WEB_BASE_URL ?? variant.webBaseUrl;
// Universal links / App Links need an https host that serves the .well-known files (MOB-WEB-01).
const linkHost = webBaseUrl.startsWith('https://') ? new URL(webBaseUrl).host : null;
const LINK_PATHS = ['/accept-invite', '/reset-password', '/verify-email', '/app'];

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: variant.name,
  slug: 'kora-cx',
  version: '0.1.0',
  orientation: 'portrait',
  icon: './assets/images/icon.png',
  scheme: variant.scheme,
  userInterfaceStyle: 'automatic',
  runtimeVersion: { policy: 'fingerprint' },
  ios: {
    bundleIdentifier: variant.bundleId,
    // Signs the widget extension (M12). Set APPLE_TEAM_ID once the developer account is confirmed (M14).
    ...(process.env.APPLE_TEAM_ID ? { appleTeamId: process.env.APPLE_TEAM_ID } : {}),
    icon: './assets/expo.icon',
    supportsTablet: true,
    config: { usesNonExemptEncryption: false },
    infoPlist: {
      // Calls (M07): keep audio running with the screen locked, and CallKit's VoIP mode.
      // Ask Kora voice mode (AK20) relies on the same 'audio' mode to keep its room open when locked.
      UIBackgroundModes: ['audio', 'voip'],
      NSMicrophoneUsageDescription:
        'Kora uses the microphone during calls you accept and when you dictate a question to Ask Kora.',
      // Live Activities (M12): the call in progress and a queue past its target.
      NSSupportsLiveActivities: true,
    },
    // Widgets read the app's snapshot from this app group (M12); targets/widgets mirrors it.
    entitlements: {
      'com.apple.security.application-groups': [`group.${variant.bundleId}`],
      // App Attest (M13): development builds attest against Apple's development environment.
      'com.apple.developer.devicecheck.appattest-environment': APP_ENV === 'development' ? 'development' : 'production',
    },
    ...(linkHost ? { associatedDomains: [`applinks:${linkHost}`, `webcredentials:${linkHost}`] } : {}),
  },
  android: {
    package: variant.bundleId,
    adaptiveIcon: {
      backgroundColor: '#17232B',
      foregroundImage: './assets/images/android-icon-foreground.png',
      backgroundImage: './assets/images/android-icon-background.png',
      monochromeImage: './assets/images/android-icon-monochrome.png',
    },
    predictiveBackGestureEnabled: true,
    // Calls (M07): self-managed ConnectionService + foreground service while the mic is open.
    permissions: [
      'android.permission.RECORD_AUDIO',
      'android.permission.MANAGE_OWN_CALLS',
      'android.permission.FOREGROUND_SERVICE',
      'android.permission.FOREGROUND_SERVICE_PHONE_CALL',
      'android.permission.FOREGROUND_SERVICE_MICROPHONE',
      'android.permission.POST_NOTIFICATIONS',
      'android.permission.BLUETOOTH_CONNECT',
      'android.permission.WAKE_LOCK',
    ],
    // FCM needs google-services.json; local builds without it still run (push just stays off).
    ...(process.env.GOOGLE_SERVICES_JSON ? { googleServicesFile: process.env.GOOGLE_SERVICES_JSON } : {}),
    ...(linkHost
      ? {
          intentFilters: [
            {
              action: 'VIEW',
              autoVerify: true,
              data: LINK_PATHS.map((pathPrefix) => ({ scheme: 'https', host: linkHost, pathPrefix })),
              category: ['BROWSABLE', 'DEFAULT'],
            },
          ],
        }
      : {}),
  },
  plugins: [
    'expo-router',
    // Calls (M07): LiveKit WebRTC, CallKit / ConnectionService.
    // Mods run last-listed first, so the microphone fix is listed before CallKeep's plugin.
    './plugins/withCallKeepMicrophone',
    '@livekit/react-native-expo-plugin',
    [
      '@config-plugins/react-native-webrtc',
      {
        microphonePermission:
          'Kora uses the microphone during calls you accept and when you dictate a question to Ask Kora.',
        cameraPermission: false,
      },
    ],
    '@config-plugins/react-native-callkeep',
    'expo-secure-store',
    // Ask Kora dictation (AK03, ASK-MOB-20): the composer's microphone button.
    [
      'expo-speech-recognition',
      {
        microphonePermission:
          'Kora uses the microphone during calls you accept and when you dictate a question to Ask Kora.',
        speechRecognitionPermission: 'Kora turns your speech into text when you dictate a question to Ask Kora.',
      },
    ],
    // Widgets and Live Activities (M12): builds the targets/ extensions; background refresh;
    // quick actions on the app icon.
    '@bacons/apple-targets',
    'expo-background-task',
    'expo-quick-actions',
    [
      'expo-notifications',
      {
        // Silent pushes (session.revoked) wake the app in the background.
        enableBackgroundRemoteNotifications: true,
        defaultChannel: 'updates',
        color: '#17232B',
      },
    ],
    [
      'expo-image-picker',
      {
        // Asked only when the agent attaches a photo in a conversation (M06).
        photosPermission: 'Kora uses your photos only when you choose one to send to a customer or to show Ask Kora.',
        cameraPermission: 'Kora uses the camera only when you take a photo to send to a customer or to show Ask Kora.',
        microphonePermission: false,
      },
    ],
    [
      'expo-splash-screen',
      {
        backgroundColor: '#17232B',
        image: './assets/images/splash-icon.png',
        imageWidth: 76,
      },
    ],
    [
      '@sentry/react-native/expo',
      {
        organization: process.env.SENTRY_ORG,
        project: process.env.SENTRY_PROJECT,
        url: 'https://sentry.io/',
      },
    ],
  ],
  experiments: {
    typedRoutes: true,
    reactCompiler: true,
  },
  extra: {
    appEnv: APP_ENV,
    apiBaseUrl: process.env.EXPO_PUBLIC_API_BASE_URL ?? variant.apiBaseUrl,
    webBaseUrl,
    sentryDsn: process.env.EXPO_PUBLIC_SENTRY_DSN ?? '',
    playCloudProjectNumber: process.env.EXPO_PUBLIC_PLAY_CLOUD_PROJECT_NUMBER ?? '',
  },
});
