import { arcPath, describeTrend, describeValues, donutArcs, plottable, shares } from '@/ui/chart-math';

describe('chart maths', () => {
  it('skips buckets with no figure instead of drawing zero', () => {
    expect(plottable([1, null, 3, undefined])).toEqual([1, 3]);
    expect(plottable(undefined)).toEqual([]);
  });

  it('scales bars to the largest value', () => {
    expect(shares([2, 4, 0])).toEqual([0.5, 1, 0]);
    expect(shares([0, 0])).toEqual([0, 0]);
  });

  it('splits a donut by share and handles all-zero', () => {
    expect(donutArcs([1, 3])).toEqual([
      { start: 0, end: 0.25 },
      { start: 0.25, end: 1 },
    ]);
    expect(donutArcs([0, 0])).toEqual([
      { start: 0, end: 0 },
      { start: 0, end: 0 },
    ]);
  });

  it('draws nothing for an empty arc and a near-full circle for a whole one', () => {
    expect(arcPath(50, 50, 40, { start: 0.2, end: 0.2 })).toBe('');
    expect(arcPath(50, 50, 40, { start: 0, end: 1 })).toMatch(/^M 50.00 10.00 A 40 40 0 1 1 /);
  });

  it('gives screen readers the numbers', () => {
    expect(
      describeValues([
        { label: 'Voice', value: 12 },
        { label: 'WhatsApp', value: 3 },
      ]),
    ).toBe('Voice 12, WhatsApp 3');
    expect(describeTrend('Conversations', [4, 9, 6])).toBe('Conversations: up, from 4 to 6, peak 9');
    expect(describeTrend('Conversations', [])).toBe('Conversations: no data yet');
  });
});
