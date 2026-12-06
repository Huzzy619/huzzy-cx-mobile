import { flagEnabled, pollingSeconds } from '@/lib/remote-config';

jest.mock('@/api', () => ({ api: {}, unwrap: jest.fn() }));

const config = {
  min_version: {},
  store_url: '',
  signed_in: true,
  flags: { calling: true, campaigns: true },
  kill_switches: ['campaigns'],
  polling_seconds: { inbox: 45 },
  support: {},
};

it('flags respect kill switches and fallbacks', () => {
  expect(flagEnabled(config, 'calling')).toBe(true);
  expect(flagEnabled(config, 'campaigns')).toBe(false);
  expect(flagEnabled(config, 'unknown')).toBe(false);
  expect(flagEnabled(config, 'unknown', true)).toBe(true);
  expect(flagEnabled(undefined, 'calling', true)).toBe(true);
});

it('polling falls back', () => {
  expect(pollingSeconds(config, 'inbox', 60)).toBe(45);
  expect(pollingSeconds(config, 'queue_metrics', 15)).toBe(15);
});
