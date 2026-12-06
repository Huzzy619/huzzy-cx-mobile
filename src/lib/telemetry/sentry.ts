import * as Sentry from '@sentry/react-native';

import { config } from '@/lib/config';
import { scrubText, scrubValue } from '@/lib/telemetry/scrub';

let started = false;

/** Boot step 1 (MOB-ARCH-30). No-op without a DSN, so local development needs no Sentry project. */
export function initSentry() {
  if (started || !config.sentryDsn) return;
  started = true;
  Sentry.init({
    dsn: config.sentryDsn,
    environment: config.appEnv,
    sendDefaultPii: false,
    tracesSampleRate: config.appEnv === 'production' ? 0.2 : 1.0,
    beforeSend(event) {
      if (event.message) event.message = scrubText(event.message);
      event.exception?.values?.forEach((value) => {
        if (value.value) value.value = scrubText(value.value);
      });
      if (event.extra) event.extra = scrubValue(event.extra) as typeof event.extra;
      if (event.request) event.request = scrubValue(event.request) as typeof event.request;
      if (event.user) event.user = { id: event.user.id };
      return event;
    },
    beforeBreadcrumb(breadcrumb) {
      if (breadcrumb.message) breadcrumb.message = scrubText(breadcrumb.message);
      if (breadcrumb.data) breadcrumb.data = scrubValue(breadcrumb.data) as typeof breadcrumb.data;
      return breadcrumb;
    },
  });
}

export { Sentry };
