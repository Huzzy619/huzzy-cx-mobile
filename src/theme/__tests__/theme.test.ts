import { colorsFor, toneColors } from '@/theme/colors';
import { textStyle, typeScale } from '@/theme/typography';
import { webColors } from '@/theme/tokens';

/** WCAG relative luminance contrast for #rrggbb colours. */
function contrast(a: string, b: string) {
  const lum = (hex: string) => {
    const [r, g, bl] = [1, 3, 5].map((i) => {
      const c = parseInt(hex.slice(i, i + 2), 16) / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

describe('colours', () => {
  it.each(['light', 'dark'] as const)('%s keeps web values for shared roles', (scheme) => {
    const colors = colorsFor(scheme);
    for (const [name, value] of Object.entries(webColors[scheme])) {
      expect(colors[name as keyof typeof colors]).toBe(value);
    }
  });

  it.each(['light', 'dark'] as const)('%s semantic text passes AA (4.5:1) on surface and its tint', (scheme) => {
    const c = colorsFor(scheme);
    for (const tone of ['verified', 'ai', 'degraded', 'critical', 'info'] as const) {
      const { fg, bg } = toneColors(c, tone);
      expect(contrast(fg, c.surface)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(fg, bg)).toBeGreaterThanOrEqual(4.5);
    }
    expect(contrast(c.textMuted, c.surface)).toBeGreaterThanOrEqual(4.5);
  });

  it.each(['light', 'dark'] as const)('%s filled buttons pass AA', (scheme) => {
    const c = colorsFor(scheme);
    expect(contrast(c.onCritical, c.critical)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(c.onVerified, c.verified)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(c.onBrand, c.brand)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(c.onPrimary, c.primary)).toBeGreaterThanOrEqual(4.5);
  });
});

describe('type scale', () => {
  it('uses a font family per weight, never fontWeight', () => {
    const style = textStyle('title');
    expect(style.fontFamily).toBe('PlusJakartaSans_600SemiBold');
    expect(style).not.toHaveProperty('fontWeight');
    expect(textStyle('body', 'regular', true).fontFamily).toBe('GeistMono_400Regular');
  });

  it('caps large variants lower for Dynamic Type', () => {
    expect(typeScale.body.maxScale).toBe(2);
    expect(typeScale.display.maxScale).toBeLessThan(2);
  });
});
