/** 4pt grid, radii and sizes (MOB-TOK §4, MOB-PRIN §3). */
export const space = { xxs: 2, xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 24, xxxl: 32, huge: 48 } as const;

export const radius = { control: 10, card: 14, sheet: 20, full: 999 } as const;

export const sizes = {
  /** Minimum touch target: 44pt iOS / 48dp Android (MOB-PRIN-20). */
  touch: 48,
  button: 48,
  buttonLg: 52,
  callControl: 64,
  row: 56,
  rowTwoLine: 72,
  gutter: 16,
  icon: 20,
  iconLg: 24,
} as const;

export const motion = {
  press: 120,
  sheet: 200,
  arrival: 300,
  spring: { damping: 20, stiffness: 200 },
} as const;
