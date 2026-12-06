import {
  formatClock,
  formatDate,
  formatDateTime,
  formatDuration,
  formatMoney,
  formatWait,
  humanize,
  setWorkspaceTimeZone,
  getWorkspaceTimeZone,
  timeAgo,
} from '@/core/format';
import { enumLabel } from '@/core/labels';

describe('durations and clocks', () => {
  it('formats clocks, waits and durations', () => {
    expect(formatClock(125)).toBe('02:05');
    expect(formatWait(45)).toBe('45s');
    expect(formatWait(125)).toBe('2m 5s');
    expect(formatDuration(45)).toBe('45s');
    expect(formatDuration(291)).toBe('4m 51s');
    expect(formatDuration(3720)).toBe('1h 02m');
    expect(formatDuration(null)).toBe('—');
  });
});

describe('humanize and enum labels', () => {
  it('turns raw codes into words', () => {
    expect(humanize('in_progress')).toBe('In progress');
    expect(humanize(undefined)).toBe('—');
    expect(enumLabel('delivery', 'sip_device')).toBe('SIP deskphone');
    expect(enumLabel('routingStrategy', 'skills_based')).toBe('Skills based');
  });
});

describe('money', () => {
  it('formats naira without decimals for whole amounts', () => {
    expect(formatMoney('5000.00')).toBe('₦5,000');
    expect(formatMoney(12.5)).toBe('₦12.50');
    expect(formatMoney(null)).toBe('—');
  });
});

describe('workspace time zone', () => {
  afterEach(() => setWorkspaceTimeZone(null));

  it('accepts a valid zone and ignores an unknown one', () => {
    setWorkspaceTimeZone('Africa/Lagos');
    expect(getWorkspaceTimeZone()).toBe('Africa/Lagos');
    setWorkspaceTimeZone('Mars/Olympus');
    expect(getWorkspaceTimeZone()).toBeUndefined();
  });

  it('renders dates in the workspace zone', () => {
    setWorkspaceTimeZone('Africa/Lagos'); // UTC+1, no DST
    // 13:05 UTC is 14:05 in Lagos; the clock style follows the device locale (12h or 24h).
    expect(formatDateTime('2026-11-27T13:05:00Z')).toMatch(/14:05|02:05\s?PM/);
    expect(formatDate('2026-11-27T23:30:00Z')).toMatch(/28/);
    expect(formatDate('not a date')).toBe('—');
  });

  it('describes elapsed time', () => {
    const now = Date.now();
    expect(timeAgo(now - 10_000)).toBe('just now');
    expect(timeAgo(now - 5 * 60_000)).toBe('5 min ago');
    expect(timeAgo(now - 3 * 3_600_000)).toBe('3 h ago');
    expect(timeAgo(null)).toBe('—');
  });
});
