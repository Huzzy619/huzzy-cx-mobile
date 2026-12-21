import { api, unwrap } from '@/api';
import type { components } from '@/api/schema';

import { useShareStore } from '../share/shareStore';

export type SpokenDecision = components['schemas']['SpokenDecisionOut'];

/** What the user said after a plan was read out. A yes only counts for low-risk plans (ASK-VOICE-41). */
export async function spokenDecision(planId: string, utterance: string, revision: number): Promise<SpokenDecision> {
  return unwrap(
    await api.POST('/api/v1/{organisation_id}/assistant/plans/{plan_id}/spoken-decision', {
      params: { path: { plan_id: planId } },
      body: { utterance, revision, frame_attached: useShareStore.getState().hasFrame() },
    }),
  );
}
