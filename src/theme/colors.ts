import { mobileOnly, tuned } from '@/theme/overrides';
import { webColors } from '@/theme/tokens';

export type Scheme = 'light' | 'dark';

export function colorsFor(scheme: Scheme) {
  return { ...webColors[scheme], ...tuned[scheme], ...mobileOnly[scheme] };
}

export type Colors = ReturnType<typeof colorsFor>;

/** Semantic tones used by badges, banners and tinted controls (TOK §2; MOB-TOK-55). */
export type Tone = 'neutral' | 'brand' | 'verified' | 'ai' | 'degraded' | 'critical' | 'info';

export function toneColors(colors: Colors, tone: Tone): { fg: string; bg: string } {
  switch (tone) {
    case 'brand':
      return { fg: colors.brandText, bg: colors.selection };
    case 'verified':
      return { fg: colors.verified, bg: colors.verifiedBg };
    case 'ai':
      return { fg: colors.ai, bg: colors.aiBg };
    case 'degraded':
      return { fg: colors.degraded, bg: colors.degradedBg };
    case 'critical':
      return { fg: colors.critical, bg: colors.criticalBg };
    case 'info':
      return { fg: colors.info, bg: colors.infoBg };
    default:
      return { fg: colors.textMuted, bg: colors.sunken };
  }
}
