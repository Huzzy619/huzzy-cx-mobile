import { campaignStatus, reachLine, runAction } from '../model';

describe('campaign run controls', () => {
  it('pauses only while running and resumes only while paused', () => {
    expect(runAction('running')).toBe('pause');
    expect(runAction('paused')).toBe('resume');
    expect(runAction('draft')).toBeNull();
    expect(runAction('completed')).toBeNull();
  });

  it('words every status, and passes unknown ones through', () => {
    expect(campaignStatus('completed').label).toBe('Finished');
    expect(campaignStatus('weird').label).toBe('weird');
  });

  it('reports reach against the audience', () => {
    const row = {
      id: 'c',
      name: 'Renewals',
      status: 'running',
      agent_name: '',
      agent_version: null,
      audience_size: 400,
      dialled: 200,
      reached: 100,
      completed: 80,
      failed: 3,
      scheduled_start: null,
    };
    expect(reachLine(row)).toBe('100 of 400 reached (25%)');
    expect(reachLine({ ...row, audience_size: 0 })).toBe('No audience yet');
  });
});
