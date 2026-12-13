import {
  callReducer,
  dtmfCode,
  callStatusLabel,
  elapsedLabel,
  initialCall,
  micOpen,
  RECONNECT_LIMIT_MS,
  remoteAudible,
  type CallEvent,
  type CallState,
} from '../machine';

const info = { interactionId: 'i1', assignmentId: 'a1', label: 'Ada', queueName: 'Billing' };
const run = (events: CallEvent[], from: CallState = initialCall) => events.reduce(callReducer, from);
const active = run([
  { type: 'START', call: info, uuid: 'u1' },
  { type: 'MEDIA_CONNECTED', at: 1000 },
]);

describe('call machine', () => {
  it('starts, connects and records the connect time', () => {
    expect(active.phase).toBe('active');
    expect(active.connectedAt).toBe(1000);
    expect(active.uuid).toBe('u1');
  });

  it('ignores a second call while one is live', () => {
    const other = callReducer(active, { type: 'START', call: { ...info, interactionId: 'i2' }, uuid: 'u2' });
    expect(other).toBe(active);
  });

  it('reconnects and keeps the original connect time', () => {
    const s = run([{ type: 'NETWORK_LOST', at: 5000 }, { type: 'NETWORK_REGAINED' }], active);
    expect(s.phase).toBe('active');
    expect(s.connectedAt).toBe(1000);
    expect(s.reconnectingSince).toBeNull();
  });

  it('gives up after the reconnect limit', () => {
    const lost = callReducer(active, { type: 'NETWORK_LOST', at: 5000 });
    expect(callReducer(lost, { type: 'TICK', at: 5000 + RECONNECT_LIMIT_MS - 1 }).phase).toBe('reconnecting');
    const ended = callReducer(lost, { type: 'TICK', at: 5000 + RECONNECT_LIMIT_MS });
    expect(ended.phase).toBe('ended');
    expect(ended.endReason).toBe('network');
  });

  it('closes the mic while muted, held or interrupted', () => {
    expect(micOpen(active)).toBe(true);
    expect(micOpen(callReducer(active, { type: 'MUTE', muted: true }))).toBe(false);
    const held = callReducer(active, { type: 'HOLD', onHold: true });
    expect(micOpen(held)).toBe(false);
    expect(remoteAudible(held)).toBe(false);
    expect(micOpen(callReducer(active, { type: 'INTERRUPTED', interrupted: true }))).toBe(false);
  });

  it('does not hold before the call connects', () => {
    const connecting = callReducer(initialCall, { type: 'START', call: info, uuid: 'u1' });
    expect(callReducer(connecting, { type: 'HOLD', onHold: true })).toBe(connecting);
    expect(micOpen(connecting)).toBe(false);
  });

  it('ends once, with the reason, and clears hold', () => {
    const held = callReducer(active, { type: 'HOLD', onHold: true });
    const ended = callReducer(held, { type: 'END', reason: 'remote', at: 9000 });
    expect(ended).toMatchObject({ phase: 'ended', endReason: 'remote', onHold: false, endedAt: 9000 });
    expect(callReducer(ended, { type: 'END', reason: 'local', at: 9500 })).toBe(ended);
  });

  it('a failed connect carries its message', () => {
    const s = run([
      { type: 'START', call: info, uuid: 'u1' },
      { type: 'END', reason: 'failed', at: 2000, error: 'Gone' },
    ]);
    expect(s).toMatchObject({ phase: 'ended', endReason: 'failed', error: 'Gone' });
  });

  it('reset clears an ended call but never a live one', () => {
    expect(callReducer(active, { type: 'RESET' })).toBe(active);
    const ended = callReducer(active, { type: 'END', reason: 'local', at: 3000 });
    expect(callReducer(ended, { type: 'RESET' })).toEqual(initialCall);
  });

  it('offers rejoin only when no call is live', () => {
    expect(callReducer(active, { type: 'REJOIN_OFFERED', call: info, until: null })).toBe(active);
    const offered = callReducer(initialCall, { type: 'REJOIN_OFFERED', call: info, until: 42 });
    expect(offered.rejoin).toMatchObject({ interactionId: 'i1', until: 42 });
    expect(callReducer(offered, { type: 'REJOIN_DISMISSED' }).rejoin).toBeNull();
  });

  it('formats elapsed time and DTMF codes', () => {
    expect(elapsedLabel(null, 5)).toBe('00:00');
    expect(elapsedLabel(0 + 1, 65_001)).toBe('01:05');
    expect(elapsedLabel(1, 3_725_001)).toBe('1:02:05');
    expect(dtmfCode('5')).toBe(5);
    expect(dtmfCode('*')).toBe(10);
    expect(dtmfCode('#')).toBe(11);
  });
});

describe('ringing (M08)', () => {
  const ringing = callReducer(initialCall, { type: 'RING', call: info, ring: { ringId: 'r1', expiresAt: 30_000 } });

  it('rings with the ring id as the call uuid', () => {
    expect(ringing).toMatchObject({ phase: 'ringing', uuid: 'r1', ring: { ringId: 'r1' } });
    expect(micOpen(ringing)).toBe(false);
  });

  it('answering moves to connecting, then active like any call', () => {
    const answered = run([{ type: 'ANSWER' }, { type: 'MEDIA_CONNECTED', at: 2000 }], ringing);
    expect(answered).toMatchObject({ phase: 'active', connectedAt: 2000, uuid: 'r1' });
  });

  it('a ring nobody answers is missed at its expiry', () => {
    expect(callReducer(ringing, { type: 'TICK', at: 29_999 }).phase).toBe('ringing');
    expect(callReducer(ringing, { type: 'TICK', at: 30_000 })).toMatchObject({ phase: 'ended', endReason: 'missed' });
  });

  it('a ring can be declined or stopped, and never interrupts a call', () => {
    expect(callReducer(ringing, { type: 'END', reason: 'declined', at: 1 }).endReason).toBe('declined');
    expect(callReducer(active, { type: 'RING', call: info, ring: { ringId: 'r2', expiresAt: 9 } })).toBe(active);
    expect(callReducer(ringing, { type: 'START', call: info, uuid: 'u9' })).toBe(ringing);
    expect(callReducer(ringing, { type: 'RESET' })).toBe(ringing);
  });
});

describe('interventions (M09)', () => {
  const supervising = run([
    { type: 'START', call: { ...info, intervention: { id: 'iv1', agentName: 'Ada' } }, uuid: 'u1', mode: 'monitor' },
    { type: 'MEDIA_CONNECTED', at: 1000 },
  ]);

  it('Monitor keeps the microphone closed', () => {
    expect(supervising.mode).toBe('monitor');
    expect(micOpen(supervising)).toBe(false);
  });

  it('a speaking mode opens it, in place', () => {
    const whisper = callReducer(supervising, { type: 'MODE', mode: 'whisper' });
    expect(whisper).toMatchObject({ phase: 'active', mode: 'whisper', uuid: 'u1' });
    expect(micOpen(whisper)).toBe(true);
  });

  it('only an intervention has a mode to change', () => {
    expect(callReducer(active, { type: 'MODE', mode: 'barge' })).toBe(active);
  });

  it('an agent’s call shows what a supervisor is doing, until they leave', () => {
    const watched = callReducer(active, { type: 'SUPERVISOR', mode: 'whisper' });
    expect(watched.supervisorMode).toBe('whisper');
    expect(callReducer(watched, { type: 'SUPERVISOR', mode: null }).supervisorMode).toBeNull();
    // A supervisor's own call ignores other supervisors.
    expect(callReducer(supervising, { type: 'SUPERVISOR', mode: 'barge' })).toBe(supervising);
  });
});

describe('call status label', () => {
  const active: CallState = { ...initialCall, phase: 'active', connectedAt: 1_000 };

  it('counts the call, or says why audio is held', () => {
    expect(callStatusLabel(active, 66_000)).toBe('01:05');
    expect(callStatusLabel({ ...active, onHold: true }, 66_000)).toBe('On hold');
    expect(callStatusLabel({ ...active, interrupted: true }, 66_000)).toBe('Held for another call');
    expect(callStatusLabel({ ...active, onHold: true, interrupted: true }, 66_000)).toBe('On hold');
  });

  it('names the phase when the call is not active', () => {
    expect(callStatusLabel({ ...active, phase: 'connecting' }, 0)).toBe('Connecting…');
    expect(callStatusLabel({ ...active, phase: 'reconnecting', onHold: true }, 0)).toBe('Reconnecting…');
    expect(callStatusLabel({ ...active, phase: 'ended' }, 0)).toBe('Call ended');
  });
});
