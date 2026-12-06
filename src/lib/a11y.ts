import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

type A11yEvent = 'reduceMotionChanged' | 'reduceTransparencyChanged';

function useA11ySetting(query: () => Promise<boolean>, event: A11yEvent) {
  const [value, setValue] = useState(false);
  useEffect(() => {
    let mounted = true;
    query().then((v) => mounted && setValue(v));
    const sub = AccessibilityInfo.addEventListener(event, (v) => setValue(Boolean(v)));
    return () => {
      mounted = false;
      sub.remove();
    };
  }, [query, event]);
  return value;
}

/**
 * Speak a short message to VoiceOver / TalkBack users without moving focus (M13). For arrivals
 * that matter: a new offer, a supervisor joining a call. Nothing personal: it can be overheard.
 */
export function announce(message: string) {
  AccessibilityInfo.announceForAccessibility(message);
}

/** MOB-PRIN-33: replace slides with fades, no offer pulse. */
export function useReduceMotion() {
  return useA11ySetting(AccessibilityInfo.isReduceMotionEnabled, 'reduceMotionChanged');
}

/** MOB-TOK-60: glass and blur become solid surfaces (iOS setting; false on Android). */
export function useReduceTransparency() {
  return useA11ySetting(AccessibilityInfo.isReduceTransparencyEnabled, 'reduceTransparencyChanged');
}
