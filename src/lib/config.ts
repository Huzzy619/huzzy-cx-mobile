import Constants from 'expo-constants';

type Extra = {
  appEnv?: string;
  apiBaseUrl?: string;
  webBaseUrl?: string;
  sentryDsn?: string;
  playCloudProjectNumber?: string;
};

const extra = (Constants.expoConfig?.extra ?? {}) as Extra;

/** Runtime config from app.config.ts `extra` (set per APP_ENV at build time). */
export const config = {
  appEnv: (extra.appEnv ?? 'development') as 'development' | 'staging' | 'production',
  apiBaseUrl: (extra.apiBaseUrl ?? 'http://localhost:8000').replace(/\/$/, ''),
  webBaseUrl: (extra.webBaseUrl ?? 'http://localhost:3000').replace(/\/$/, ''),
  sentryDsn: extra.sentryDsn ?? '',
  /** Google Cloud project for Play Integrity (M13); empty skips the Android device check. */
  playCloudProjectNumber: extra.playCloudProjectNumber ?? '',
};
