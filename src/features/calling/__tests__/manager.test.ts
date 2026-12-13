import { router } from 'expo-router';

import { ApiError } from '@/api';

import * as callApi from '../api';
import {
  acceptVoiceOffer,
  answerRing,
  changeMode,
  joinAsSupervisor,
  noteSupervisor,
  checkForRejoin,
  hangUp,
  receiveRing,
  rejectRing,
  rejoin,
  resetCall,
  setCallDeps,
  stopRinging,
  toggleHold,
  toggleMute,
  useCall,
} from '../manager';
import type { MediaHandlers } from '../media';

jest.mock('expo-router', () => ({ router: { push: jest.fn(), replace: jest.fn() } }));
jest.mock('expo-crypto', () => ({ randomUUID: () => 'uuid-1' }));
jest.mock('../api');
jest.mock('@/lib/auth', () => ({ ensureBackgroundSession: jest.fn(async () => true) }));
jest.mock('@/lib/telemetry/sentry', () => ({
  Sentry: { startInactiveSpan: () => ({ end: jest.fn() }), addBreadcrumb: jest.fn() },
}));

const api = jest.mocked(callApi);
let handlers: MediaHandlers;
const media = {
  configureAudio: jest.fn(async () => undefined),
  connect: jest.fn(async (_url: string, _token: string, h: MediaHandlers, _options?: { publishMic: boolean }) => {
    handlers = h;
    h.onConnected();
  }),
  setMic: jest.fn(async () => undefined),
  setRemoteAudible: jest.fn(),
  sendDtmf: jest.fn(async () => undefined),
  setSpeaker: jest.fn(async () => undefined),
  showRoutePicker: jest.fn(async () => undefined),
  disconnect: jest.fn(async () => undefined),
  stopAudio: jest.fn(async () => undefined),
};
const system = {
  setup: jest.fn(async () => undefined),
  start: jest.fn(),
  showIncoming: jest.fn(),
  answered: jest.fn(),
  connected: jest.fn(),
  end: jest.fn(),
  setMuted: jest.fn(),
  setOnHold: jest.fn(),
};
const flush = () => new Promise<void>((r) => setImmediate(() => r()));
const offer = { id: 'a1', interaction_id: 'i1', label: 'Ada' };

beforeEach(async () => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  setCallDeps({ media: media as any, system, now: () => 1000 });
  const { phase } = useCall.getState();
  if (phase === 'ringing') stopRinging({ assignmentId: useCall.getState().call?.assignmentId, reason: 'expired' });
  if (phase !== 'idle' && phase !== 'ringing') handlers?.onDisconnected('remote');
  await flush();
  resetCall();
  useCall.setState({ rejoin: null });
  // Cleared after ending the previous test's call, so its wrap-up navigation doesn't leak in.
  jest.clearAllMocks();
  api.acceptVoice.mockResolvedValue({ token: 't', media_url: 'wss://lk', room_name: 'r' } as never);
  api.endCall.mockResolvedValue({} as never);
  api.setHold.mockResolvedValue({ hold_audio: true } as never);
  api.ackRing.mockResolvedValue(undefined);
  api.declineRing.mockResolvedValue({} as never);
});

it('accepting a voice offer reports the system call, joins LiveKit and goes active', async () => {
  await expect(acceptVoiceOffer(offer)).resolves.toBe(true);
  expect(system.start).toHaveBeenCalledWith('uuid-1', 'Ada');
  expect(media.connect).toHaveBeenCalledWith('wss://lk', 't', expect.any(Object), { publishMic: true });
  expect(system.connected).toHaveBeenCalledWith('uuid-1', false);
  expect(useCall.getState()).toMatchObject({ phase: 'active', connectedAt: 1000 });
  expect(router.push).toHaveBeenCalledWith('/call/i1');
});

it('a failed accept ends the call with the server message and no wrap-up', async () => {
  api.acceptVoice.mockRejectedValue(new Error('boom'));
  await expect(acceptVoiceOffer(offer)).resolves.toBe(false);
  await flush();
  expect(useCall.getState()).toMatchObject({ phase: 'ended', endReason: 'failed' });
  expect(system.end).toHaveBeenCalledWith('uuid-1', 'failed');
  expect(router.replace).not.toHaveBeenCalled();
});

it('hanging up tells the server first, then leaves and opens wrap-up', async () => {
  await acceptVoiceOffer(offer);
  await hangUp();
  await flush();
  expect(api.endCall).toHaveBeenCalledWith('i1');
  expect(media.disconnect).toHaveBeenCalled();
  expect(system.end).toHaveBeenCalledWith('uuid-1', 'local');
  expect(router.replace).toHaveBeenCalledWith('/wrap-up/i1');
});

it('the customer hanging up ends the call and opens wrap-up', async () => {
  await acceptVoiceOffer(offer);
  handlers.onDisconnected('remote');
  await flush();
  expect(useCall.getState().endReason).toBe('remote');
  expect(system.end).toHaveBeenCalledWith('uuid-1', 'remote');
  expect(router.replace).toHaveBeenCalledWith('/wrap-up/i1');
});

it('being replaced by a rejoin elsewhere ends without wrap-up', async () => {
  await acceptVoiceOffer(offer);
  handlers.onDisconnected('replaced');
  await flush();
  expect(useCall.getState().endReason).toBe('answered_elsewhere');
  expect(router.replace).not.toHaveBeenCalled();
});

it('mute closes the mic and syncs the system UI', async () => {
  await acceptVoiceOffer(offer);
  toggleMute();
  expect(media.setMic).toHaveBeenLastCalledWith(false);
  expect(system.setMuted).toHaveBeenCalledWith('uuid-1', true);
});

it('hold calls the API, silences the customer locally and syncs the system UI', async () => {
  await acceptVoiceOffer(offer);
  await expect(toggleHold()).resolves.toEqual({ ok: true, holdAudio: true });
  expect(api.setHold).toHaveBeenCalledWith('i1', true);
  expect(media.setRemoteAudible).toHaveBeenLastCalledWith(false);
  expect(system.setOnHold).toHaveBeenCalledWith('uuid-1', true);
  expect(useCall.getState().onHold).toBe(true);
});

it('a failed hold leaves the call as it was', async () => {
  await acceptVoiceOffer(offer);
  api.setHold.mockRejectedValue(new Error('no'));
  await expect(toggleHold()).resolves.toEqual({ ok: false });
  expect(useCall.getState()).toMatchObject({ onHold: false, busy: false });
});

it('offers and performs a rejoin after a relaunch', async () => {
  api.activeCalls.mockResolvedValue([
    { interaction_id: 'i9', assignment_id: 'a9', customer_label: 'Bo', queue_name: 'Q', rejoin_until: 50 } as never,
  ]);
  api.rejoinCall.mockResolvedValue({ token: 't2', media_url: 'wss://lk', room_name: 'r', on_hold: true } as never);
  await checkForRejoin();
  expect(useCall.getState().rejoin).toMatchObject({ interactionId: 'i9', until: 50_000 });
  await expect(rejoin()).resolves.toBe(true);
  expect(api.rejoinCall).toHaveBeenCalledWith('i9');
  expect(useCall.getState()).toMatchObject({ phase: 'active', onHold: true, rejoin: null });
});

// --- Interventions (M09) ----------------------------------------------------------

const intervention = {
  id: 'iv1',
  interaction_id: 'i9',
  mode: 'monitor' as const,
  mode_history: [],
  room_name: 'r',
  identity: 'supervisor-u1',
  agent_name: 'Ada Obi',
  started_at: null,
  ended_at: null,
  ended_reason: '',
  token: 't',
  media_url: 'wss://lk',
  can_publish: false,
};

describe('supervisor interventions', () => {
  beforeEach(() => {
    api.startIntervention.mockResolvedValue(intervention);
    api.changeInterventionMode.mockResolvedValue({ ...intervention, mode: 'whisper' });
    api.syncIntervention.mockResolvedValue(intervention);
    api.stopIntervention.mockResolvedValue(intervention);
  });

  it('Monitor joins without a microphone and opens the intervention screen', async () => {
    await expect(joinAsSupervisor({ interactionId: 'i9', label: 'Ada' }, 'monitor')).resolves.toEqual({ ok: true });
    expect(media.connect.mock.calls[0][3]).toEqual({ publishMic: false });
    expect(router.push).toHaveBeenCalledWith('/intervention/i9');
    expect(useCall.getState()).toMatchObject({ phase: 'active', mode: 'monitor' });
    expect(api.syncIntervention).not.toHaveBeenCalled();
  });

  it('switching to Whisper opens the mic, then has the server apply the audience', async () => {
    await joinAsSupervisor({ interactionId: 'i9', label: 'Ada' }, 'monitor');
    media.setMic.mockClear();
    await expect(changeMode('whisper')).resolves.toEqual({ ok: true });
    expect(api.changeInterventionMode).toHaveBeenCalledWith('iv1', 'whisper');
    expect(media.setMic).toHaveBeenLastCalledWith(true);
    expect(api.syncIntervention).toHaveBeenCalledWith('iv1');
  });

  it('a refused mode change rolls back and says why', async () => {
    await joinAsSupervisor({ interactionId: 'i9', label: 'Ada' }, 'monitor');
    api.changeInterventionMode.mockRejectedValue(new ApiError(422, 'Whisper needs a person on the call.'));
    const result = await changeMode('whisper');
    expect(result).toEqual({ ok: false, error: 'Whisper needs a person on the call.' });
    expect(useCall.getState().mode).toBe('monitor');
  });

  it('leaving stops the intervention and never opens wrap-up', async () => {
    await joinAsSupervisor({ interactionId: 'i9', label: 'Ada' }, 'barge');
    await hangUp();
    await flush();
    expect(api.endCall).not.toHaveBeenCalled();
    expect(api.stopIntervention).toHaveBeenCalledWith('iv1');
    expect(router.replace).not.toHaveBeenCalled();
  });

  it('an agent’s call learns what a supervisor is doing on it', async () => {
    await acceptVoiceOffer(offer);
    noteSupervisor('i1', 'whisper');
    expect(useCall.getState().supervisorMode).toBe('whisper');
    noteSupervisor('other-call', 'barge');
    expect(useCall.getState().supervisorMode).toBe('whisper');
  });
});

// End whatever the last test left ringing, so the manager's clock stops.
afterAll(async () => {
  stopRinging({ assignmentId: useCall.getState().call?.assignmentId, reason: 'expired' });
  await new Promise((r) => setTimeout(r, 1100));
});

// --- Rings (M08) -------------------------------------------------------------------

const ring = {
  ringId: 'ring-1',
  org: 'org-1',
  assignmentId: 'a1',
  interactionId: 'i1',
  caller: 'Kora · Tier 2',
  expiresAt: 31_000,
};

describe('rings', () => {
  it('a pushed ring shows the incoming call and tells the server', async () => {
    receiveRing(ring, { shownBySystem: false });
    await flush();
    expect(useCall.getState()).toMatchObject({ phase: 'ringing', uuid: 'ring-1' });
    expect(system.showIncoming).toHaveBeenCalledWith('ring-1', 'Kora · Tier 2', 31_000);
    expect(api.ackRing).toHaveBeenCalledWith('ring-1');
  });

  it('a ring CallKit already shows is not shown twice', () => {
    receiveRing(ring, { shownBySystem: true });
    expect(useCall.getState().phase).toBe('ringing');
    expect(system.showIncoming).not.toHaveBeenCalled();
  });

  it('a late ring is ended straight away (iOS must still have shown it)', () => {
    receiveRing({ ...ring, expiresAt: 500 }, { shownBySystem: true });
    expect(useCall.getState().phase).toBe('idle');
    expect(system.end).toHaveBeenCalledWith('ring-1', 'missed');
    expect(api.ackRing).not.toHaveBeenCalled();
  });

  it('a ring during another call is turned away', async () => {
    await acceptVoiceOffer({ id: 'a2', interaction_id: 'i2', label: 'Bo' });
    receiveRing(ring, { shownBySystem: true });
    expect(useCall.getState().call?.interactionId).toBe('i2');
    expect(system.end).toHaveBeenCalledWith('ring-1', 'missed');
  });

  it('answering accepts the offer and connects as an incoming call', async () => {
    receiveRing(ring, { shownBySystem: true });
    await expect(answerRing()).resolves.toBe(true);
    expect(api.acceptVoice).toHaveBeenCalledWith('a1', { assignmentId: 'a1' });
    expect(system.answered).toHaveBeenCalledWith('ring-1', 'Kora · Tier 2');
    expect(system.start).not.toHaveBeenCalled();
    expect(system.connected).toHaveBeenCalledWith('ring-1', true);
    expect(useCall.getState().phase).toBe('active');
  });

  it('Accept on the Desk card answers the ring for that offer', async () => {
    receiveRing(ring, { shownBySystem: true });
    await acceptVoiceOffer(offer);
    expect(system.answered).toHaveBeenCalled();
    expect(useCall.getState().uuid).toBe('ring-1');
  });

  it('declining stops the ring, tells the server, and opens no wrap-up', async () => {
    receiveRing(ring, { shownBySystem: true });
    await rejectRing();
    await flush();
    expect(api.declineRing).toHaveBeenCalledWith('a1');
    expect(system.end).toHaveBeenCalledWith('ring-1', 'declined');
    expect(router.replace).not.toHaveBeenCalled();
  });

  it('answered elsewhere ends the ring with that reason', async () => {
    receiveRing(ring, { shownBySystem: true });
    stopRinging({ ringId: 'ring-1', reason: 'accepted' });
    await flush();
    expect(useCall.getState().endReason).toBe('answered_elsewhere');
    expect(system.end).toHaveBeenCalledWith('ring-1', 'answered_elsewhere');
  });

  it('a stop for another offer leaves the ring alone', () => {
    receiveRing(ring, { shownBySystem: true });
    stopRinging({ assignmentId: 'someone-else', reason: 'accepted' });
    expect(useCall.getState().phase).toBe('ringing');
  });
});

// --- Hanging up while still connecting ---------------------------------------------

/** A promise the test settles by hand, to stop `join` at one of its awaits. */
function held<T>() {
  let release!: (value: T) => void;
  const promise = new Promise<T>((resolve) => (release = resolve));
  return { promise, release };
}

describe('hanging up while connecting', () => {
  const accepted = { token: 't', media_url: 'wss://lk', room_name: 'r' } as never;

  async function hangUpDuring(release: () => void, joining: Promise<boolean>) {
    await flush();
    await hangUp();
    await flush();
    jest.clearAllMocks();
    release();
    await expect(joining).resolves.toBe(false);
    expect(useCall.getState().phase).toBe('ended');
  }

  it('before the token arrives: never joins the room', async () => {
    const token = held<never>();
    api.acceptVoice.mockReturnValueOnce(token.promise);
    await hangUpDuring(() => token.release(accepted), acceptVoiceOffer(offer));
    expect(media.connect).not.toHaveBeenCalled();
  });

  it('while audio starts: stops the audio again and never joins', async () => {
    const audio = held<undefined>();
    media.configureAudio.mockReturnValueOnce(audio.promise);
    await hangUpDuring(() => audio.release(undefined), acceptVoiceOffer(offer));
    expect(media.connect).not.toHaveBeenCalled();
    expect(media.stopAudio).toHaveBeenCalled();
  });

  it('while the room connects: leaves the room that connected late', async () => {
    const room = held<undefined>();
    media.connect.mockImplementationOnce(async (_url, _token, h) => {
      await room.promise;
      h.onConnected();
    });
    await hangUpDuring(() => room.release(undefined), acceptVoiceOffer(offer));
    expect(media.disconnect).toHaveBeenCalled();
    expect(media.stopAudio).toHaveBeenCalled();
    expect(system.connected).not.toHaveBeenCalled();
  });
});
