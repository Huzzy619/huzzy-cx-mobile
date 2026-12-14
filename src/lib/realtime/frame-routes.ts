import { qk, type QueryKey } from '@/api/query-keys';
import { formatMoney, humanize } from '@/core/format';
import type { InterventionMode } from '@/core/interventions';

import type { Frame } from './client';

/**
 * Frame → cache work (MOB-RT-13). Frames carry ids and status only (RT-03); the app refetches the
 * record by invalidating its queries. Side effects that are not cache work are returned as named
 * effects for the caller to run. The live floor frames (M09) are the exception: they carry the
 * numbers themselves, so the floor feature writes them straight into its cache.
 */
export type FrameContext = { organisationId: string; deviceSessionId: string | null };
export type FrameEffect =
  | { kind: 'toast'; title: string; body: string }
  | { kind: 'checkSession' }
  | { kind: 'offerClosed'; assignmentId: string; reason: string }
  | { kind: 'ringCancelled'; assignmentId: string; reason: string }
  | { kind: 'floorMetrics'; metrics: Record<string, unknown> }
  | { kind: 'agentPresence'; person: Record<string, unknown> }
  | { kind: 'supervisor'; interactionId: string; mode: InterventionMode | null }
  | { kind: 'takenOver'; interactionId: string };
export type FrameWork = { invalidate: QueryKey[]; effects: FrameEffect[] };

const str = (value: unknown) => (typeof value === 'string' && value ? value : null);

export function routeFrame(frame: Frame, ctx: FrameContext): FrameWork {
  const org = ctx.organisationId;
  const p = frame.payload ?? {};
  const work: FrameWork = { invalidate: [], effects: [] };
  const interaction = str(p.interaction_id);

  switch (frame.type) {
    case 'assistant.insight.ready':
      // A new daily digest (AK10): Home's strip and the digest screen refetch.
      work.invalidate.push(['org', org, 'insights']);
      break;
    case 'notification.toast':
      work.invalidate.push(qk.notifications(org));
      work.effects.push({ kind: 'toast', title: String(p.title ?? ''), body: String(p.body ?? '') });
      break;
    case 'interaction.updated':
    case 'summary.ready':
      work.invalidate.push(interaction ? qk.interaction(org, interaction) : qk.interactions(org));
      // The open replay (timeline, summary…) and desk thread refetch too.
      if (interaction)
        work.invalidate.push(['org', org, 'replay', interaction], ['org', org, 'desk', 'thread', interaction]);
      if (frame.type === 'interaction.updated') work.invalidate.push(qk.interactions(org));
      break;
    case 'offer.created':
      work.invalidate.push(qk.offers(org));
      break;
    case 'offer.cancelled':
    case 'offer.expired': {
      work.invalidate.push(qk.offers(org));
      const assignment = str(p.assignment_id);
      const reason = frame.type === 'offer.expired' ? 'expired' : (str(p.reason) ?? 'cancelled');
      if (assignment) work.effects.push({ kind: 'offerClosed', assignmentId: assignment, reason });
      break;
    }
    case 'call.ring_cancelled': {
      // M08: a ringing voice offer stopped (answered elsewhere, declined, expired).
      const assignment = str(p.assignment_id);
      if (assignment)
        work.effects.push({ kind: 'ringCancelled', assignmentId: assignment, reason: str(p.reason) ?? '' });
      break;
    }
    case 'intervention.started':
    case 'intervention.changed':
    case 'intervention.ended': {
      work.invalidate.push(qk.interventions(org));
      if (!interaction) break;
      work.invalidate.push(qk.interaction(org, interaction));
      // The agent's call screen shows what the supervisor is doing (M09).
      const mode = frame.type === 'intervention.ended' ? null : (str(p.mode) as InterventionMode | null);
      work.effects.push({ kind: 'supervisor', interactionId: interaction, mode });
      break;
    }
    case 'interaction.taken_over':
      if (!interaction) break;
      work.invalidate.push(qk.offers(org), ['org', org, 'desk', 'thread', interaction]);
      work.effects.push({ kind: 'takenOver', interactionId: interaction });
      break;
    // Approvals (M10): lists, details and the tab badge refetch.
    case 'approval.created':
      work.invalidate.push(['org', org, 'approvals']);
      work.effects.push({
        kind: 'toast',
        title: 'Approval requested',
        body: `${humanize(str(p.code) ?? 'action')} of ${formatMoney(str(p.amount), str(p.currency) ?? 'NGN')}`,
      });
      break;
    case 'approval.decided':
      work.invalidate.push(['org', org, 'approvals']);
      break;
    case 'queue.metrics':
      work.effects.push({ kind: 'floorMetrics', metrics: p });
      break;
    case 'agent.presence':
      work.effects.push({ kind: 'agentPresence', person: p });
      break;
    case 'campaign.updated': {
      const campaign = str(p.campaign_id);
      work.invalidate.push(campaign ? qk.campaign(org, campaign) : qk.campaigns(org));
      work.invalidate.push(qk.campaigns(org));
      break;
    }
    case 'workflow_run.updated':
      work.invalidate.push(qk.workflowRuns(org));
      break;
    case 'suite_run.updated':
      work.invalidate.push(qk.suiteRuns(org));
      break;
    case 'session.revoked':
      // Another device was signed out from here, or this one was: refresh decides.
      if (!ctx.deviceSessionId || str(p.device_session_id) === ctx.deviceSessionId) {
        work.effects.push({ kind: 'checkSession' });
      }
      break;
    default:
      break;
  }
  return work;
}

/** After a gap (or a reconnect without resume) everything tenant-scoped is refetched. */
export function gapWork(ctx: Pick<FrameContext, 'organisationId'>): FrameWork {
  return { invalidate: [qk.org(ctx.organisationId)], effects: [] };
}
