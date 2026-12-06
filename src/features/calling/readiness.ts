/**
 * "Make sure calls ring" (M08, MOB-CMP-29): what has to be true on this phone for a voice offer
 * to ring, and how to fix each thing. Pure, so it is unit-tested; the screen gathers the facts.
 */
export type ReadinessFacts = {
  platform: 'ios' | 'android';
  notifications: boolean;
  microphone: boolean;
  /** iOS: CallKit is allowed in this region, and iOS gave us a VoIP token. */
  callKit: boolean;
  voipRegistered: boolean;
  /** Android 14+: allowed to show the call over the lock screen. */
  fullScreen: boolean;
  /** Android: battery optimisation won't delay rings. */
  batteryUnrestricted: boolean;
};

export type Fix = 'notifications' | 'microphone' | 'fullScreen' | 'battery';

export type ReadinessCheck = {
  id: string;
  title: string;
  ok: boolean;
  /** Shown under the title: what is fine, or what goes wrong. */
  detail: string;
  fix: Fix | null;
};

export function readinessChecks(facts: ReadinessFacts): ReadinessCheck[] {
  const checks: ReadinessCheck[] = [
    {
      id: 'notifications',
      title: 'Notifications',
      ok: facts.notifications,
      detail: facts.notifications ? 'On' : 'Off: offers and stopped rings can’t reach this phone.',
      fix: 'notifications',
    },
    {
      id: 'microphone',
      title: 'Microphone',
      ok: facts.microphone,
      detail: facts.microphone ? 'Allowed' : 'Not allowed: the customer won’t hear you.',
      fix: 'microphone',
    },
  ];

  if (facts.platform === 'ios') {
    checks.push({
      id: 'callkit',
      title: 'Rings like a phone call',
      ok: facts.callKit && facts.voipRegistered,
      detail: !facts.callKit
        ? 'Not available in this region. Calls arrive as notifications instead.'
        : facts.voipRegistered
          ? 'Ready, even when the phone is locked'
          : 'Not set up yet. Open Kora once while online.',
      fix: null,
    });
  } else {
    checks.push(
      {
        id: 'fullScreen',
        title: 'Show calls on the lock screen',
        ok: facts.fullScreen,
        detail: facts.fullScreen ? 'Allowed' : 'Not allowed: a locked phone only shows a small notification.',
        fix: 'fullScreen',
      },
      {
        id: 'battery',
        title: 'Battery optimisation',
        ok: facts.batteryUnrestricted,
        detail: facts.batteryUnrestricted
          ? 'Unrestricted'
          : 'On: the phone may delay rings while asleep. Set Kora to “Unrestricted”.',
        fix: 'battery',
      },
    );
  }
  return checks;
}

/** Extra steps for phone makers whose battery savers are known to stop calls (Android). */
const MAKER_TIPS: { maker: RegExp; tips: string[] }[] = [
  {
    maker: /tecno|infinix|itel/i,
    tips: [
      'Phone Master → Auto-start management: allow Kora.',
      'Settings → Battery → App battery management: set Kora to “No restrictions”.',
      'In Recent apps, pull Kora’s card down to lock it.',
    ],
  },
  {
    maker: /xiaomi|redmi|poco/i,
    tips: [
      'Settings → Apps → Kora → Autostart: on.',
      'Settings → Apps → Kora → Battery saver: “No restrictions”.',
      'In Recent apps, long-press Kora and tap the lock.',
    ],
  },
  {
    maker: /samsung/i,
    tips: ['Settings → Battery → Background usage limits → Never sleeping apps: add Kora.'],
  },
];

export function makerTips(manufacturer: string | null): string[] {
  if (!manufacturer) return [];
  return MAKER_TIPS.find((entry) => entry.maker.test(manufacturer))?.tips ?? [];
}
