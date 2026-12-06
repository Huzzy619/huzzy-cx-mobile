/**
 * Chart maths, kept pure so it is unit-tested (M11). Charts are drawn with react-native-svg, which
 * the app already ships; see 00-decisions.md for why no chart library.
 */

/** Points a sparkline can draw: buckets with no figure (null) are skipped, not drawn as zero. */
export function plottable(series: readonly (number | null | undefined)[] | undefined): number[] {
  return (series ?? []).filter((value): value is number => typeof value === 'number');
}

/** Each value as a share of the largest, 0–1. All zero → all zero. */
export function shares(values: readonly number[]): number[] {
  const max = Math.max(0, ...values);
  return values.map((value) => (max > 0 ? Math.max(0, value) / max : 0));
}

export type Arc = { start: number; end: number };

/**
 * Donut segments as fractions of the circle (0–1), in order. Parts that are zero get no arc;
 * an all-zero donut has no arcs and the caller shows its empty state.
 */
export function donutArcs(values: readonly number[]): Arc[] {
  const total = values.reduce((sum, value) => sum + Math.max(0, value), 0);
  if (total <= 0) return values.map(() => ({ start: 0, end: 0 }));
  let at = 0;
  return values.map((value) => {
    const start = at;
    at += Math.max(0, value) / total;
    return { start, end: at };
  });
}

/** An SVG arc path for a ring segment, angles as fractions of the circle from 12 o'clock. */
export function arcPath(cx: number, cy: number, r: number, arc: Arc): string {
  const sweep = arc.end - arc.start;
  if (sweep <= 0) return '';
  // A full circle can't be one arc; stop just short so it still draws.
  const end = sweep >= 1 ? arc.start + 0.9999 : arc.end;
  const point = (fraction: number) => {
    const angle = fraction * 2 * Math.PI - Math.PI / 2;
    return `${(cx + r * Math.cos(angle)).toFixed(2)} ${(cy + r * Math.sin(angle)).toFixed(2)}`;
  };
  const large = end - arc.start > 0.5 ? 1 : 0;
  return `M ${point(arc.start)} A ${r} ${r} 0 ${large} 1 ${point(end)}`;
}

/** What a screen reader hears for a list of labelled values: "Voice 12, WhatsApp 3". */
export function describeValues(items: readonly { label: string; value: number | string }[]): string {
  return items.map((item) => `${item.label} ${item.value}`).join(', ');
}

/** What a screen reader hears for a trend: first, last and the highest point. */
export function describeTrend(label: string, points: readonly number[], unit = ''): string {
  if (points.length === 0) return `${label}: no data yet`;
  const first = points[0];
  const last = points[points.length - 1];
  const peak = Math.max(...points);
  const way = last > first ? 'up' : last < first ? 'down' : 'flat';
  return `${label}: ${way}, from ${first}${unit} to ${last}${unit}, peak ${peak}${unit}`;
}
