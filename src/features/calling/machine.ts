import type { InterventionMode } from '@/core/interventions';

/**
 * The call state machine (MOB-CALL-20), pure so every transition is unit-tested.
 * idle → (ringing) → connecting → active ⇄ (on hold) → reconnecting → ended. LiveKit, the system
 * call UI (CallKit / ConnectionService), pushes and the API all feed it events; the UI renders
 * from it. Accepting from the Desk skips ringing.
 */

export type Phase = 'idle' | 'ringing' | 'connecting' | 'active' | 'reconnecting' | 'ended';

export type EndReason =
  | 'local' // the agent hung up
  | 'remote' // the customer hung up or the call ended elsewhere
  | 'network' // no connection for RECONNECT_LIMIT_MS
  | 'failed' // accept or connect failed
  | 'answered_elsewhere'
  | 'declined' // the agent declined the ring
  | 'missed'; // the ring expired or was withdrawn

export type CallInfo = {
  interactionId: string;
  assignmentId: string;
  label: string;
  queueName: string;
  /** Set when this is a supervisor's intervention, not the agent's own call (M09). */
  intervention?: { id: string; agentName: string };
};

export type { InterventionMode };

/** A ring from a push (M08). Its id is also the CallKit / notification UUID. */
export type Ring = { ringId: string; expiresAt: number };

export type CallState = {
  phase: Phase;
  call: CallInfo | null;
  /** Local id for CallKit / ConnectionService. */
  uuid: string | null;
  /** Set while the call came in as a ring (answered from the system UI). */
  ring: Ring | null;
  muted: boolean;
  /** Agent-initiated hold (customer hears hold music). */
  onHold: boolean;
  /** The OS held our call for another one (cellular call answered). */
  interrupted: boolean;
  speaker: boolean;
  connectedAt: number | null;
  reconnectingSince: number | null;
  endedAt: number | null;
  endReason: EndReason | null;
  error: string | null;
  /** True after a crash relaunch, until the agent rejoins or declines. */
  rejoin: (CallInfo & { until: number | null }) | null;
  /** The supervisor's own mode, while intervening (M09). */
  mode: InterventionMode | null;
  /** On the agent's call: what a supervisor is doing on it, if anything (M09). */
  supervisorMode: InterventionMode | null;
};

export const RECONNECT_LIMIT_MS = 20_000;

export const initialCall: CallState = {
  phase: 'idle',
  call: null,
  uuid: null,
  ring: null,
  muted: false,
  onHold: false,
  interrupted: false,
  speaker: false,
  connectedAt: null,
  reconnectingSince: null,
  endedAt: null,
  endReason: null,
  error: null,
  rejoin: null,
  mode: null,
  supervisorMode: null,
};

export type CallEvent =
  | { type: 'RING'; call: CallInfo; ring: Ring }
  | { type: 'ANSWER' }
  | { type: 'START'; call: CallInfo; uuid: string; mode?: InterventionMode }
  | { type: 'MEDIA_CONNECTED'; at: number; onHold?: boolean }
  | { type: 'NETWORK_LOST'; at: number }
  | { type: 'NETWORK_REGAINED' }
  | { type: 'TICK'; at: number }
  | { type: 'MUTE'; muted: boolean }
  | { type: 'HOLD'; onHold: boolean }
  | { type: 'INTERRUPTED'; interrupted: boolean }
  | { type: 'SPEAKER'; speaker: boolean }
  | { type: 'END'; reason: EndReason; at: number; error?: string }
  | { type: 'REJOIN_OFFERED'; call: CallInfo; until: number | null }
  | { type: 'REJOIN_DISMISSED' }
  | { type: 'MODE'; mode: InterventionMode }
  | { type: 'SUPERVISOR'; mode: InterventionMode | null }
  | { type: 'RESET' };

const LIVE: Phase[] = ['connecting', 'active', 'reconnecting'];

export function isLive(state: Pick<CallState, 'phase'>): boolean {
  return LIVE.includes(state.phase);
}

/** Ringing, or a call in progress: either way a new ring or accept must wait. */
export function isBusy(state: Pick<CallState, 'phase'>): boolean {
  return state.phase === 'ringing' || isLive(state);
}

export function callReducer(state: CallState, event: CallEvent): CallState {
  switch (event.type) {
    case 'RING':
      if (isBusy(state)) return state;
      return { ...initialCall, phase: 'ringing', call: event.call, uuid: event.ring.ringId, ring: event.ring };
    case 'ANSWER':
      return state.phase === 'ringing' ? { ...state, phase: 'connecting' } : state;
    case 'START':
      // One call at a time: a start while ringing or live is ignored.
      if (isBusy(state)) return state;
      return { ...initialCall, phase: 'connecting', call: event.call, uuid: event.uuid, mode: event.mode ?? null };
    case 'MEDIA_CONNECTED':
      if (state.phase !== 'connecting' && state.phase !== 'reconnecting') return state;
      return {
        ...state,
        phase: 'active',
        connectedAt: state.connectedAt ?? event.at,
        reconnectingSince: null,
        onHold: event.onHold ?? state.onHold,
      };
    case 'NETWORK_LOST':
      if (state.phase !== 'active') return state;
      return { ...state, phase: 'reconnecting', reconnectingSince: event.at };
    case 'NETWORK_REGAINED':
      if (state.phase !== 'reconnecting') return state;
      return { ...state, phase: 'active', reconnectingSince: null };
    case 'TICK':
      // A ring nobody answered before the offer expired.
      if (state.phase === 'ringing' && state.ring && event.at >= state.ring.expiresAt) {
        return { ...state, phase: 'ended', endReason: 'missed', endedAt: event.at };
      }
      // MOB-CALL-24: give up after 20 s without a connection; the server decides the customer.
      if (state.phase === 'reconnecting' && state.reconnectingSince !== null) {
        if (event.at - state.reconnectingSince >= RECONNECT_LIMIT_MS) {
          return { ...state, phase: 'ended', endReason: 'network', endedAt: event.at, reconnectingSince: null };
        }
      }
      return state;
    case 'MUTE':
      return isLive(state) ? { ...state, muted: event.muted } : state;
    case 'HOLD':
      return state.phase === 'active' || state.phase === 'reconnecting' ? { ...state, onHold: event.onHold } : state;
    case 'INTERRUPTED':
      return isLive(state) ? { ...state, interrupted: event.interrupted } : state;
    case 'SPEAKER':
      return isLive(state) ? { ...state, speaker: event.speaker } : state;
    case 'END':
      if (!isBusy(state)) return state;
      return {
        ...state,
        phase: 'ended',
        endReason: event.reason,
        endedAt: event.at,
        error: event.error ?? null,
        reconnectingSince: null,
        onHold: false,
        interrupted: false,
      };
    case 'REJOIN_OFFERED':
      if (isBusy(state)) return state;
      return { ...state, rejoin: { ...event.call, until: event.until } };
    case 'REJOIN_DISMISSED':
      return { ...state, rejoin: null };
    case 'MODE':
      return isLive(state) && state.mode ? { ...state, mode: event.mode } : state;
    case 'SUPERVISOR':
      return isLive(state) && !state.mode ? { ...state, supervisorMode: event.mode } : state;
    case 'RESET':
      return isBusy(state) ? state : { ...initialCall };
    default:
      return state;
  }
}

export function isIntervention(state: Pick<CallState, 'mode'>): boolean {
  return state.mode !== null;
}

/** Monitor only listens; the other modes speak (to the agent, or to everyone). */
export function speaks(mode: InterventionMode | null): boolean {
  return mode !== null && mode !== 'monitor';
}

/** Is our audio flowing? Off while muted, on hold, held by the OS, or monitoring. */
export function micOpen(state: CallState): boolean {
  if (state.mode === 'monitor') return false;
  return state.phase === 'active' && !state.muted && !state.onHold && !state.interrupted;
}

/** Remote audio is silenced locally while we hold (the customer hears hold music). */
export function remoteAudible(state: CallState): boolean {
  return isLive(state) && !state.onHold && !state.interrupted;
}

export function elapsedLabel(connectedAt: number | null, now: number): string {
  if (!connectedAt) return '00:00';
  const total = Math.max(0, Math.floor((now - connectedAt) / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const mm = String(m).padStart(2, '0');
  const ss = String(s).padStart(2, '0');
  return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

export const STATUS_LABEL: Record<Phase, string> = {
  idle: '',
  ringing: 'Incoming call',
  connecting: 'Connecting…',
  active: '',
  reconnecting: 'Reconnecting…',
  ended: 'Call ended',
};

/** The line under the caller's name, shared by the call screen and the call bar. */
export function callStatusLabel(state: CallState, now: number): string {
  if (state.phase !== 'active') return STATUS_LABEL[state.phase];
  if (state.onHold) return 'On hold';
  if (state.interrupted) return 'Held for another call';
  return elapsedLabel(state.connectedAt, now);
}

export const END_LABEL: Record<EndReason, string> = {
  local: 'You ended the call',
  remote: 'The customer hung up',
  network: 'Connection lost. The call went back to the queue if the customer was still there.',
  failed: 'The call could not connect',
  answered_elsewhere: 'Answered on another device',
  declined: 'You declined the call',
  missed: 'Missed call',
};

/** DTMF digits LiveKit's SIP bridge forwards (RFC 4733 codes). */
export const DTMF_KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '*', '0', '#'] as const;
export type DtmfKey = (typeof DTMF_KEYS)[number];

export function dtmfCode(key: DtmfKey): number {
  if (key === '*') return 10;
  if (key === '#') return 11;
  return Number(key);
}
