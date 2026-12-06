/**
 * Workspace socket frame types. Ported from huzzy-cx/src/lib/realtime.ts @ 8429c77 (types only);
 * the mobile socket client is built in M03. Frames marked "mobile" are added by mobile sprints
 * (research/mobile/architecture/realtime-and-push.md MOB-RT-13).
 */
export type FrameType =
  | 'presence'
  | 'offer.created'
  | 'offer.cancelled'
  | 'offer.expired'
  | 'summary.ready'
  | 'notification.toast'
  | 'interaction.updated'
  | 'intervention.started'
  | 'intervention.changed'
  | 'intervention.ended'
  | 'workflow_run.updated'
  | 'campaign.updated'
  | 'suite_run.updated'
  // mobile
  | 'queue.metrics'
  | 'agent.presence'
  | 'transcript.delta'
  | 'approval.created'
  | 'approval.decided'
  | 'session.revoked'
  | 'call.ring_cancelled';

export type Frame = { type: FrameType | (string & {}); payload: Record<string, unknown> };

export type ConnectionState = 'idle' | 'connecting' | 'live' | 'reconnecting' | 'failed';
