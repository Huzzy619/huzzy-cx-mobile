import { api, unwrap } from '@/api';
import { idempotencyHeaders } from '@/api/idempotency';
import type { components } from '@/api/schema';

export type ActiveCall = components['schemas']['ActiveCallOut'];
export type Rejoin = components['schemas']['RejoinOut'];

/** Accept a voice offer: the response carries the LiveKit room, token and URL (memory only). */
export async function acceptVoice(assignmentId: string, variables: object) {
  return unwrap(
    await api.POST('/api/v1/{organisation_id}/workspace/offers/{assignment_id}/accept', {
      params: { path: { assignment_id: assignmentId } },
      headers: idempotencyHeaders(variables),
    }),
  );
}

export async function activeCalls(): Promise<ActiveCall[]> {
  const { data } = await api.GET('/api/v1/{organisation_id}/workspace/calls/active');
  return data ?? [];
}

export async function rejoinCall(interactionId: string) {
  return unwrap(
    await api.POST('/api/v1/{organisation_id}/workspace/calls/{interaction_id}/rejoin', {
      params: { path: { interaction_id: interactionId } },
    }),
  );
}

export async function endCall(interactionId: string) {
  return unwrap(
    await api.POST('/api/v1/{organisation_id}/workspace/calls/{interaction_id}/end', {
      params: { path: { interaction_id: interactionId } },
    }),
  );
}

export async function setHold(interactionId: string, onHold: boolean) {
  const path = { params: { path: { interaction_id: interactionId } } };
  return onHold
    ? unwrap(await api.POST('/api/v1/{organisation_id}/interactions/{interaction_id}/hold', path))
    : unwrap(await api.POST('/api/v1/{organisation_id}/interactions/{interaction_id}/resume', path));
}

/** The phone is showing the ring (M08). Best effort: a missed ack only risks the 8 s fallback. */
export async function ackRing(ringId: string) {
  await api.POST('/api/v1/{organisation_id}/workspace/rings/{ring_id}/delivered', {
    params: { path: { ring_id: ringId } },
  });
}

/** Decline a ringing voice offer; the server offers the call to the next agent. */
export async function declineRing(assignmentId: string) {
  return unwrap(
    await api.POST('/api/v1/{organisation_id}/workspace/offers/{assignment_id}/reject', {
      params: { path: { assignment_id: assignmentId } },
      body: { reason: 'declined' },
      headers: idempotencyHeaders({ assignmentId, decision: 'decline' }),
    }),
  );
}

// --- Interventions (M09) -------------------------------------------------------------

export type Intervention = components['schemas']['InterventionOut'];
type Mode = Intervention['mode'];

/** Join a live call as a supervisor. The response carries the LiveKit token (memory only). */
export async function startIntervention(interactionId: string, mode: Mode) {
  return unwrap(
    await api.POST('/api/v1/{organisation_id}/interactions/{interaction_id}/interventions', {
      params: { path: { interaction_id: interactionId } },
      body: { mode },
    }),
  );
}

/** Switch mode in place; the server changes who hears the supervisor. */
export async function changeInterventionMode(interventionId: string, mode: Mode) {
  return unwrap(
    await api.PATCH('/api/v1/{organisation_id}/interventions/{intervention_id}', {
      params: { path: { intervention_id: interventionId } },
      body: { mode },
    }),
  );
}

/** After the mic is published, ask the server to apply the audience to the new track. */
export async function syncIntervention(interventionId: string) {
  return unwrap(
    await api.POST('/api/v1/{organisation_id}/interventions/{intervention_id}/sync', {
      params: { path: { intervention_id: interventionId } },
    }),
  );
}

export async function stopIntervention(interventionId: string) {
  return unwrap(
    await api.DELETE('/api/v1/{organisation_id}/interventions/{intervention_id}', {
      params: { path: { intervention_id: interventionId } },
    }),
  );
}
