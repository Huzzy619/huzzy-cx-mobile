import { toolLabelAfter } from '../toolStatus';

const status = (state: 'running' | 'done' | 'failed', label = 'Checking the figures') => ({
  name: 'kora.tool_status',
  value: { id: 'call-1', tool: 'analytics_summary', label, status: state },
});

describe('toolLabelAfter', () => {
  it('shows the label while a tool runs', () => {
    expect(toolLabelAfter(null, status('running'))).toBe('Checking the figures');
  });

  it('keeps the last label when the tool ends, until the run ends', () => {
    expect(toolLabelAfter('Checking the figures', status('done'))).toBe('Checking the figures');
    expect(toolLabelAfter('Checking the figures', status('failed'))).toBe('Checking the figures');
  });

  it('moves to the next tool when another starts', () => {
    expect(toolLabelAfter('Checking the figures', status('running', 'Searching conversations'))).toBe(
      'Searching conversations',
    );
  });

  it('ignores other custom events', () => {
    expect(toolLabelAfter('Searching conversations', { name: 'kora.notice', value: {} })).toBe(
      'Searching conversations',
    );
  });
});
