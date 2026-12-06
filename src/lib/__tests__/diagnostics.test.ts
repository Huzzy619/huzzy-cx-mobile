import { clearDiagnostics, diagnosticsReport, noteDiagnostic, recentDiagnostics } from '@/lib/diagnostics';
import { destinationOf } from '@/lib/web';

jest.mock('expo-web-browser', () => ({ openBrowserAsync: jest.fn() }));
jest.mock('@/lib/telemetry/sentry', () => ({ Sentry: { addBreadcrumb: jest.fn() } }));

const NOW = new Date('2026-12-05T10:00:00Z');

describe('diagnostics export (MOB-QA-43)', () => {
  beforeEach(clearDiagnostics);

  it('keeps the last 200 lines, scrubbed', () => {
    for (let i = 0; i < 205; i += 1) noteDiagnostic(`event ${i}`, NOW);
    noteDiagnostic('push failed for ada@example.com on +234 803 123 4567', NOW);
    const lines = recentDiagnostics();
    expect(lines).toHaveLength(200);
    expect(lines.at(-1)).toBe('2026-12-05T10:00:00.000Z push failed for [email] on [number]');
  });

  it('builds a plain report with versions, permissions and events', () => {
    noteDiagnostic('realtime: live', NOW);
    const report = diagnosticsReport(
      {
        appVersion: '1.2.0',
        build: '42',
        environment: 'staging',
        runtime: 'Expo 58',
        os: 'ios 26.1',
        device: 'iPhone 16',
        apiHost: 'api.kora.test',
        connection: 'live',
        permissions: { notifications: 'allowed', microphone: 'blocked' },
      },
      recentDiagnostics(),
      NOW,
    );
    expect(report).toContain('App: 1.2.0 (42) · staging');
    expect(report).toContain('  microphone: blocked');
    expect(report).toContain('Recent events (1):');
    expect(report).toContain('realtime: live');
  });
});

describe('open on web counts destinations, not records', () => {
  it('drops ids and query strings', () => {
    expect(destinationOf('/app/designer/voice-agents/3c1d2e4f-5a6b-4c7d-8e9f-0a1b2c3d4e5f?tab=x')).toBe(
      '/app/designer/voice-agents/:id',
    );
    expect(destinationOf('/app/settings/billing')).toBe('/app/settings/billing');
  });
});
