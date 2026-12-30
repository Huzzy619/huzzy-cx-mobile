/**
 * The native catalog components render the shared fixtures (the same JSON the web and the API check), the
 * catalog registers every component of the shared schema, and the parts of a rich answer behave: the chart
 * turns into a table, rows and cards open their records, figures open "How I got this", and clarifying
 * questions send one answer (AK00, AK04).
 */
import { exportA2UICatalog } from '@copilotkit/react-native/generative-ui';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { realtime } from '@/lib/realtime';

import { finalAnswers } from '../answers';
import * as fixtures from '../catalog/fixtures';
import { koraUI } from '../catalog/native-catalog';
import { KORA_CATALOG_ID, koraComponentSchemas } from '../catalog/schema';
import { HowIGotThis, details } from '../components/HowIGotThis';
import * as kora from '../components/KoraComponents';
import { scale, segments } from '../components/TimePlot';
import { PlanCard, fromLocalText, toLocalText } from '../components/PlanCard';
import { readPlanInterrupt, settledNotice, usePlanStore, type Plan, type PlanInterrupt } from '../plan';
import { readProvenance, useProvenanceStore, type ProvenanceEntry } from '../provenance';

const mockPush = jest.fn();
jest.mock('../plan', () => ({
  ...jest.requireActual('../plan'),
  // The card loads the latest revision; the tests give it the plan directly.
  loadPlan: jest.fn(() => new Promise(() => undefined)),
}));
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(),
  notificationAsync: jest.fn(),
  selectionAsync: jest.fn(),
  ImpactFeedbackStyle: { Medium: 'medium', Light: 'light' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning', Error: 'error' },
}));

// The workspace socket, driven by hand: live cards follow frames emitted here (AK06).
jest.mock('@/lib/realtime', () => {
  const handlers = new Map<string, Set<(frame: { type: string; payload: Record<string, unknown> }) => void>>();
  const watched: string[] = [];
  return {
    realtime: {
      watch: (id: string) => {
        watched.push(id);
        return () => watched.splice(watched.indexOf(id), 1);
      },
      watched: () => [...watched],
      subscribe: (type: string, handler: (frame: { type: string; payload: Record<string, unknown> }) => void) => {
        const set = handlers.get(type) ?? new Set();
        set.add(handler);
        handlers.set(type, set);
        return () => set.delete(handler);
      },
      emit: (type: string, payload: Record<string, unknown>) =>
        handlers.get(type)?.forEach((handler) => handler({ type, payload })),
    },
  };
});
const socket = realtime as unknown as {
  watched: () => string[];
  emit: (type: string, payload: Record<string, unknown>) => void;
};

beforeEach(() => {
  mockPush.mockClear();
  useProvenanceStore.setState({ byQuestion: {}, focus: null });
});

describe('every catalog component renders its shared fixture', () => {
  const cases: [string, () => React.ReactElement, string][] = [
    ['MetricCard', () => <kora.MetricCard {...fixtures.metricFixture} />, 'kora-metric-card'],
    ['StatRow', () => <kora.StatRow {...fixtures.statRowFixture} />, 'kora-stat-row'],
    ['Chart (line)', () => <kora.Chart {...fixtures.chartFixture} />, 'kora-chart-line'],
    ['Chart (bar)', () => <kora.Chart {...fixtures.barChartFixture} />, 'kora-chart-bar'],
    ['Chart (stacked)', () => <kora.Chart {...fixtures.stackedChartFixture} />, 'kora-chart-stacked'],
    ['DataTable', () => <kora.DataTable {...fixtures.tableFixture} />, 'kora-data-table'],
    ['Markdown', () => <kora.Markdown {...fixtures.markdownFixture} />, 'kora-markdown'],
    ['Callout', () => <kora.Callout {...fixtures.calloutFixture} />, 'kora-callout'],
    ['InteractionCard', () => <kora.InteractionCard {...fixtures.interactionCardFixture} />, 'kora-interaction-card'],
    ['InteractionList', () => <kora.InteractionList {...fixtures.interactionListFixture} />, 'kora-interaction-list'],
    [
      'TranscriptExcerpt',
      () => <kora.TranscriptExcerpt {...fixtures.transcriptExcerptFixture} />,
      'kora-transcript-excerpt',
    ],
    ['AgentCard', () => <kora.AgentCard {...fixtures.agentCardFixture} />, 'kora-agent-card'],
    ['LiveCallCard', () => <kora.LiveCallCard {...fixtures.liveCallCardFixture} />, 'kora-live-call'],
    ['QueueStatus', () => <kora.QueueStatus {...fixtures.queueStatusFixture} />, 'kora-queue-status'],
    ['QueueStatus (live)', () => <kora.QueueStatus {...fixtures.liveQueueStatusFixture} />, 'kora-queue-live'],
    ['BillingSummary', () => <kora.BillingSummary {...fixtures.billingSummaryFixture} />, 'kora-billing-summary'],
    ['ChoiceChips', () => <kora.ChoiceChips {...fixtures.choiceChipsFixture} />, 'kora-choice-chips'],
    ['ConfirmCard', () => <kora.ConfirmCard {...fixtures.confirmCardFixture} />, 'kora-confirm-card'],
  ];

  it.each(cases)('%s', async (_name, element, testID) => {
    await render(element());
    expect(screen.getByTestId(testID)).toBeTruthy();
  });

  it('covers every component but Stack', () => {
    const covered = new Set(cases.map(([name]) => name.split(' ')[0]));
    const all = Object.keys(koraComponentSchemas).filter((name) => name !== 'Stack');
    expect(all.filter((name) => !covered.has(name))).toEqual([]);
  });
});

describe('figures', () => {
  it('reads a metric out with its change in words', async () => {
    await render(<kora.MetricCard {...fixtures.metricFixture} />);
    expect(screen.getByLabelText('Answered calls, 1,284, +4.1% (up), Demo data')).toBeTruthy();
  });

  it('opens "How I got this" from a figure', async () => {
    await render(<kora.MetricCard {...fixtures.metricFixture} />);
    await fireEvent.press(screen.getByTestId('kora-source-link'));
    expect(useProvenanceStore.getState().focus).toBe('call-summary');
  });
});

describe('charts', () => {
  it('turns into a table of the same values, with a dash for a missing one', async () => {
    await render(<kora.Chart {...fixtures.barChartFixture} />);
    expect(screen.getByLabelText(/Billing agent 24.5%, Support agent 12%, Sales agent —/)).toBeTruthy();

    await fireEvent.press(screen.getByTestId('kora-chart-toggle'));

    expect(screen.getByTestId('kora-chart-table')).toBeTruthy();
    expect(screen.getByText('24.5%')).toBeTruthy();
    expect(screen.getByText('—')).toBeTruthy();
    expect(screen.getByText('Show chart')).toBeTruthy();
  });

  it('breaks a line where a value is missing', () => {
    expect(segments([1, 2, null, 4, null, null, 7])).toEqual([[0, 1], [3], [6]]);
  });

  it('has a scale of round numbers that covers the highest value', () => {
    expect(scale(16)).toEqual([0, 5, 10, 15, 20]);
    expect(scale(0)).toEqual([0, 1]);
    expect(scale(100)).toEqual([0, 50, 100]);
  });

  it('shows the highest value, then the figures of the day you touch', async () => {
    const points = [3, 0, 16, 2].map((y, index) => ({ x: `${index + 6} Dec`, y }));
    await render(<kora.Chart title="Conversations" kind="line" series={[{ name: 'Conversations', points }]} />);
    expect(screen.getByText('Highest: 8 Dec · Conversations 16')).toBeTruthy();

    const plot = screen.getByTestId('kora-chart-plot');
    await fireEvent(plot, 'layout', { nativeEvent: { layout: { width: 200 } } });
    await fireEvent(plot, 'responderGrant', { nativeEvent: { locationX: 10 } });

    expect(screen.getByText('6 Dec · Conversations 3')).toBeTruthy();
  });

  it('names each series of a stacked chart', async () => {
    await render(<kora.Chart {...fixtures.stackedChartFixture} />);
    expect(screen.getByText('AI resolved')).toBeTruthy();
    expect(screen.getByText('Escalated')).toBeTruthy();
  });
});

describe('records', () => {
  it('shows table rows as rows that open their record, and how many there are in all', async () => {
    await render(<kora.DataTable {...fixtures.tableFixture} />);
    expect(screen.getByText('Waiting 7 · Service level 81%')).toBeTruthy();
    expect(screen.getByText('Waiting 1 · Service level —')).toBeTruthy();
    expect(screen.getByText('Showing 3 of 12')).toBeTruthy();

    await fireEvent.press(screen.getByText('Support'));

    expect(mockPush).toHaveBeenCalledWith('/floor/queues/q-2');
  });

  it('opens a conversation in replay, and the rest in Conversations on the same view', async () => {
    await render(<kora.InteractionList {...fixtures.interactionListFixture} />);
    await fireEvent.press(screen.getAllByTestId('kora-interaction')[0]);
    expect(mockPush).toHaveBeenLastCalledWith('/conversations/00000000-0000-4000-8000-000000000001');

    await fireEvent.press(screen.getByText('Show all 14 in Conversations'));
    expect(mockPush).toHaveBeenLastCalledWith('/conversations?view=escalated');
  });

  it('plays a cited excerpt from where it starts; a chat excerpt has nothing to play (ASK-CI-40)', async () => {
    const { rerender } = await render(<kora.TranscriptExcerpt {...fixtures.transcriptExcerptFixture} />);
    expect(screen.getByText('[1]')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('kora-play-from-here'));
    expect(mockPush).toHaveBeenLastCalledWith('/conversations/00000000-0000-4000-8000-000000000001?t=42');

    await rerender(<kora.TranscriptExcerpt {...fixtures.transcriptExcerptFixture} channel="chat" />);
    expect(screen.queryByTestId('kora-play-from-here')).toBeNull();
  });

  it('opens an agent and a queue', async () => {
    await render(<kora.AgentCard {...fixtures.agentCardFixture} />);
    await fireEvent.press(screen.getByText('Tobi Adeyemi'));
    expect(mockPush).toHaveBeenLastCalledWith('/floor/agents/00000000-0000-4000-8000-000000000010');

    await render(<kora.QueueStatus {...fixtures.queueStatusFixture} />);
    expect(screen.getByText('Longest idle')).toBeTruthy();
    expect(screen.getByText('5m 00s')).toBeTruthy();
  });
});

describe('text', () => {
  it('shows bold and bullets, nothing else', async () => {
    await render(<kora.Markdown text={'A **big** day.\n\n- one\n- two\n\n<b>raw</b>'} />);
    expect(screen.getByText('big')).toBeTruthy();
    expect(screen.getByText(/one/)).toBeTruthy();
    expect(screen.getByText('<b>raw</b>')).toBeTruthy();
  });
});

describe('clarifying questions', () => {
  it('sends one pick, then shows it and locks the chips', async () => {
    const onChoose = jest.fn();
    const { rerender } = await render(<kora.ChoiceChips {...fixtures.choiceChipsFixture} onChoose={onChoose} />);

    await fireEvent.press(screen.getByTestId('kora-choice-this_week'));
    expect(onChoose).toHaveBeenCalledWith(['this_week']);

    await rerender(<kora.ChoiceChips {...fixtures.choiceChipsFixture} onChoose={onChoose} chosen={['this_week']} />);
    expect(screen.getByTestId('kora-choice-this_week').props.accessibilityState).toMatchObject({
      selected: true,
      disabled: true,
    });
    expect(screen.getByTestId('kora-choice-today').props.accessibilityState).toMatchObject({ disabled: true });
  });

  it('collects several picks before Done when more than one is allowed', async () => {
    const onChoose = jest.fn();
    await render(<kora.ChoiceChips {...fixtures.choiceChipsFixture} multi onChoose={onChoose} />);
    await fireEvent.press(screen.getByTestId('kora-choice-today'));
    await fireEvent.press(screen.getByTestId('kora-choice-last_30_days'));
    expect(onChoose).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByTestId('kora-choice-done'));
    expect(onChoose).toHaveBeenCalledWith(['today', 'last_30_days']);
  });

  it('answers a yes-or-no question and then shows the answer', async () => {
    const onAnswer = jest.fn();
    const { rerender } = await render(<kora.ConfirmCard {...fixtures.confirmCardFixture} onAnswer={onAnswer} />);
    await fireEvent.press(screen.getByTestId('kora-confirm-yes'));
    expect(onAnswer).toHaveBeenCalledWith(true);

    await rerender(<kora.ConfirmCard {...fixtures.confirmCardFixture} answer />);
    expect(screen.getByText('Include them')).toBeTruthy();
    expect(screen.queryByTestId('kora-confirm-no')).toBeNull();
  });
});

const lookup: ProvenanceEntry = {
  id: 'call-agents',
  tool: 'analytics_by_agent',
  label: 'Compared AI agents',
  start: '2026-11-14T00:00:00+01:00',
  end: '2026-12-14T00:00:00+01:00',
  filters: { channel: 'voice' },
  count: 3,
  read_at: '2026-12-14T10:00:00+01:00',
  excludes_simulations: true,
  own_only: false,
};

describe('How I got this', () => {
  it('says what was looked up, over which days, and what was left out', () => {
    const text = details(lookup).join(' · ');
    // The window's end is exclusive: the last day shown is the day before.
    // The order of day and month follows the device's locale.
    expect(text).toMatch(
      /^(14 Nov|Nov 14) – (13 Dec|Dec 13) · channel: voice · 3 records · simulated conversations left out · read /,
    );
  });

  it('opens with the lookup a figure came from marked', async () => {
    const other = { ...lookup, id: 'call-summary', label: 'Looked up headline figures' };
    await render(<HowIGotThis entries={[other, lookup]} />);
    expect(screen.queryByTestId('kora-how-entry')).toBeNull();

    await act(() => useProvenanceStore.getState().setFocus('call-agents'));

    expect(screen.getByTestId('kora-how-entry-focused')).toBeTruthy();
    expect(screen.getByText('Compared AI agents')).toBeTruthy();
    expect(screen.getByTestId('kora-how-toggle').props.accessibilityState).toEqual({ expanded: true });
  });

  it('reads provenance events and ignores anything else', () => {
    expect(readProvenance(lookup)).toEqual(lookup);
    expect(readProvenance({ id: 'x' })).toBeNull();
    expect(readProvenance('nope')).toBeNull();
  });

  it('goes under the last answer to each question', () => {
    const messages = [
      { id: 'q1', role: 'user', content: 'Compare agents' },
      { id: 'a1', role: 'assistant', content: '' },
      { id: 't1', role: 'tool', content: '{}' },
      { id: 'a2', role: 'assistant', content: 'Billing escalates most.' },
      { id: 'q2', role: 'user', content: 'Why?' },
      { id: 'a3', role: 'assistant', content: 'Disputes.' },
    ];
    expect([...finalAnswers(messages)]).toEqual([
      ['a2', 'q1'],
      ['a3', 'q2'],
    ]);
  });
});

describe('the native catalog', () => {
  it('registers every component of the shared schema under the shared id', () => {
    expect(koraUI.id).toBe(KORA_CATALOG_ID);
    const exported = exportA2UICatalog(koraUI, { title: 'Ask Kora', description: 'Ask Kora components' });
    expect(Object.keys(exported.components).sort()).toEqual(Object.keys(koraComponentSchemas).sort());
  });
});

const draft: Plan = {
  id: 'plan-1',
  thread_id: 'thread-1',
  source_call_id: 'call-1',
  title: 'Message Ada and Tunde',
  rationale: 'Billing is busy.',
  status: 'awaiting_user',
  revision: 2,
  created_at: '2026-12-14T10:00:00Z',
  expires_at: '2026-12-14T10:30:00Z',
  expired: false,
  finished_at: null,
  origin: 'chat',
  needs_step_up: false,
  can_retry: false,
  can_undo: false,
  steps: [
    {
      index: 0,
      tool: 'notify_user',
      label: 'Messaging your teammates',
      description: 'Message Ada and Tunde',
      before: '',
      after: "You're covering Billing.",
      risk: 'low',
      included: true,
      status: 'draft',
      blocked_reason: '',
      details: [],
      error_text: '',
      depends_on: [],
      editable: [{ name: 'message', label: 'Message', type: 'longtext', value: "You're covering Billing." }],
      waiting_for: [],
      undoable: false,
      irreversible: false,
      reverted: false,
    },
  ],
};
const pause: PlanInterrupt = { kind: 'plan', plan_id: 'plan-1', revision: 2, title: draft.title, plan: draft };

describe('plan interrupt (AK07)', () => {
  beforeEach(() => usePlanStore.setState({ plans: {} }));

  it('reads the JSON string the adapter sends', () => {
    expect(readPlanInterrupt(JSON.stringify(pause))).toEqual(pause);
    expect(readPlanInterrupt(pause)).toEqual(pause);
  });

  it('ignores other interrupts and bad JSON', () => {
    expect(readPlanInterrupt('{"kind":"question"}')).toBeNull();
    expect(readPlanInterrupt('not json')).toBeNull();
    expect(readPlanInterrupt(null)).toBeNull();
  });

  it('sends one decision, naming the revision shown', async () => {
    const onDecide = jest.fn();
    await render(<PlanCard planId="plan-1" initial={draft} onDecide={onDecide} />);
    expect(screen.getByText('1. Message Ada and Tunde')).toBeTruthy();

    // Two taps before the next render: only the first counts.
    await fireEvent.press(screen.getByTestId('kora-plan-approve'));
    await fireEvent.press(screen.getByTestId('kora-plan-reject'));

    expect(onDecide).toHaveBeenCalledTimes(1);
    expect(onDecide).toHaveBeenCalledWith({ decision: 'approve', plan_id: 'plan-1', revision: 2 });
  });

  it('ticks live and offers Stop while steps wait', async () => {
    await render(<PlanCard planId="plan-1" initial={draft} />);
    await act(async () => {
      usePlanStore.getState().put({
        ...draft,
        revision: 3,
        status: 'running',
        steps: [{ ...draft.steps[0], status: 'pending' }],
      });
    });
    expect(screen.getByTestId('kora-plan-stop')).toBeTruthy();
    expect(screen.queryByTestId('kora-plan-approve')).toBeNull();
  });

  it('a late frame never undoes a newer one', () => {
    usePlanStore.getState().put({ ...draft, revision: 5 });
    usePlanStore.getState().put({ ...draft, revision: 4, title: 'old' });
    expect(usePlanStore.getState().plans['plan-1'].title).toBe(draft.title);
  });

  it('says when a plan settles, once', () => {
    const running = { ...draft, status: 'running' };
    const done = { ...draft, status: 'succeeded', steps: [{ ...draft.steps[0], status: 'succeeded' }] };
    expect(settledNotice(running, done)).toEqual({ ok: true, message: 'Message Ada and Tunde: 1 of 1 steps done.' });
    expect(settledNotice(done, done)).toBeNull();
    expect(settledNotice(running, { ...draft, status: 'rejected' })).toBeNull();
  });

  it('reads and writes times in the phone time zone', () => {
    const iso = fromLocalText('2026-12-14 15:00');
    expect(iso).not.toBeNull();
    expect(toLocalText(iso)).toBe('2026-12-14 15:00');
    expect(fromLocalText('3pm')).toBeNull();
  });
});

describe('live answers (AK06)', () => {
  const call = fixtures.liveCallCardFixture;

  it('follows the call: new lines and summaries arrive, the end freezes the card', async () => {
    const following = () => socket.watched().filter((id) => id === call.interactionId).length;
    const view = await render(<kora.LiveCallCard {...call} />);
    const watching = following();
    expect(watching).toBeGreaterThan(0);
    expect(screen.getByText('Customer asked for a person')).toBeTruthy();

    await act(async () => {
      socket.emit('transcript.delta', {
        interaction_id: call.interactionId,
        line: { speaker: 'Agent', text: 'Let me get a supervisor.' },
      });
      socket.emit('transcript.delta', { interaction_id: 'another-call', line: { text: 'Not this one' } });
      socket.emit('assistant.live.summary', {
        interaction_id: call.interactionId,
        summary: { lines: ['A supervisor is joining.'], sentiment: 'neutral', trend: 'improving' },
      });
    });
    expect(screen.getByText(/Let me get a supervisor/)).toBeTruthy();
    expect(screen.queryByText(/Not this one/)).toBeNull();
    expect(screen.getByText('A supervisor is joining.')).toBeTruthy();
    expect(screen.getByText('AI-judged sentiment: Neutral, improving')).toBeTruthy();

    await act(async () => {
      socket.emit('interaction.updated', { interaction_id: call.interactionId, status: 'completed' });
    });
    expect(screen.getByTestId('kora-live-ended')).toBeTruthy();
    expect(screen.getByText('Ended 0 min ago')).toBeTruthy();
    expect(following()).toBe(watching - 1); // the ended card stopped following
    await view.unmount();
  });

  it('stops following when the card goes away', async () => {
    const following = () => socket.watched().filter((id) => id === call.interactionId).length;
    const before = following();
    const view = await render(<kora.LiveCallCard {...call} />);
    expect(following()).toBe(before + 1);
    await view.unmount();
    expect(following()).toBe(before);
  });

  it('opens the Floor to join, never joins itself', async () => {
    await render(<kora.LiveCallCard {...call} />);
    fireEvent.press(screen.getByText('Join or help from the Floor'));
    expect(mockPush).toHaveBeenCalledWith('/floor');
  });

  it('a live queue card keeps its figures current from queue.metrics', async () => {
    const queue = fixtures.liveQueueStatusFixture;
    await render(<kora.QueueStatus {...queue} />);
    expect(screen.getByText('4')).toBeTruthy();
    await act(async () => {
      socket.emit('queue.metrics', {
        queues: [{ id: queue.queueId, waiting: 9, oldest_wait_seconds: 30, service_level: 90, abandoned_today: 3 }],
      });
    });
    expect(screen.getByText('9')).toBeTruthy();
    expect(screen.getByText('90%')).toBeTruthy();
  });
});
