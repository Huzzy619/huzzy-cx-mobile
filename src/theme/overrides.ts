/**
 * Mobile colour decisions on top of the web tokens (MOB-TOK-01). Every entry says why.
 * `tuned` replaces a web value (same semantic role); `mobileOnly` adds roles web doesn't have.
 */
export const tuned = {
  light: {},
  dark: {},
} as const;

export const mobileOnly = {
  light: {
    /** Call and intervention screens are dark in both themes (MOB-TOK-10): glare and battery. */
    callSurface: '#0d1418',
    callText: '#f1f3f2',
    callTextMuted: '#94a19d',
    /** Text on a critical fill (End call, Reject): white on #b42318 is 6.6:1. */
    onCritical: '#ffffff',
    /** Text on a verified fill (Answer, Accept on call UI): white on #2f7a52 is 5.3:1. */
    onVerified: '#ffffff',
    /** Dim layer behind sheets and modal content. */
    scrim: 'rgba(13, 20, 24, 0.40)',
    /** Skeleton shimmer base. */
    skeleton: '#e9ece9',
  },
  dark: {
    callSurface: '#0a1014',
    callText: '#f1f3f2',
    callTextMuted: '#94a19d',
    /** Dark critical (#f97066) needs ink text: 6.4:1 (white would be 2.9:1). */
    onCritical: '#17232b',
    /** Dark verified (#6fcf97) needs ink text: 8.6:1. */
    onVerified: '#17232b',
    scrim: 'rgba(0, 0, 0, 0.55)',
    skeleton: '#1e2a31',
  },
} as const;
