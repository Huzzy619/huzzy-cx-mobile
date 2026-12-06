import { greeting, homeActions, hrefFor } from '../actions';

describe('homeActions', () => {
  it('matches the web labels per persona', () => {
    expect(homeActions('owner')?.primary.label).toBe('New voice agent');
    expect(homeActions('admin')?.primary).toEqual({ label: 'Invite team', target: { kind: 'app', path: '/team' } });
    expect(homeActions('developer')?.secondary?.label).toBe('Open webhooks');
  });

  it('carries the approvals count for owners', () => {
    expect(homeActions('owner', { approvals: 3 })?.secondary?.count).toBe(3);
  });

  it('agents, supervisors and finance have no Home', () => {
    expect(homeActions('agent')).toBeNull();
    expect(homeActions('supervisor')).toBeNull();
    expect(homeActions('finance')).toBeNull();
  });

  it('builds app and web hrefs', () => {
    expect(hrefFor({ kind: 'app', path: '/team' }, 'https://app.kora.cx')).toBe('/team');
    expect(hrefFor({ kind: 'web', path: '/app/developer/webhooks' }, 'https://app.kora.cx')).toBe(
      '/open-on-web?url=https%3A%2F%2Fapp.kora.cx%2Fapp%2Fdeveloper%2Fwebhooks',
    );
  });

  it('greets by time of day', () => {
    expect(greeting(8)).toBe('Good morning');
    expect(greeting(13)).toBe('Good afternoon');
    expect(greeting(20)).toBe('Good evening');
  });
});
