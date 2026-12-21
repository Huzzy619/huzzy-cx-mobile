import { api, unwrap } from '@/api';

import { operator, useScreenStore } from './store';

/**
 * Something the user said (typed or spoken) while "Save these changes?" waits (ASK-ACT-10, 22). Read by the same
 * fail-closed check as a spoken plan approval. While a screen or camera is shared, a yes needs a tap
 * (`frameAttached`, ASK-VOICE-44). The message still goes to Kora afterwards.
 */
export function answerWaitingQuestion(utterance: string, frameAttached = false): Promise<void> {
  const pending = operator.pendingConfirm();
  if (!pending) return Promise.resolve();
  return operator.reply(async () => {
    const reading = unwrap(
      await api.POST('/api/v1/{organisation_id}/assistant/screen-actions/decision', {
        body: { utterance, summary: pending.summary, frame_attached: frameAttached },
      }),
    );
    if (reading.decision === 'approve' && !reading.allowed) return 'other';
    return reading.decision as 'approve' | 'reject' | 'other';
  });
}

/** The user tapped Save or Not now on the strip. Tell Kora, so it reports the result. */
export async function tapAnswer(approved: boolean) {
  const result = await operator.answer(approved);
  if (!result) return;
  useScreenStore.getState().sender?.(approved ? 'Yes, save it.' : "No, don't save it.");
}
