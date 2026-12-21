import { api } from '@/api';
import { track } from '../track';

import type { Audit } from './operate';

/**
 * Every save, undo, decline and handover goes in the audit log "via Ask Kora", with its tier (ASK-ACT-23),
 * and in the product counts by tier and outcome.
 */
export function auditScreenAction(entry: Audit, page: string) {
  track('assistant_screen_action', { tier: entry.tier, outcome: entry.outcome, kind: entry.kind });
  void api
    .POST('/api/v1/{organisation_id}/assistant/screen-actions', { body: { ...entry, page } })
    // The save already happened or was refused; a missed log line must not undo it.
    .catch(() => undefined);
}
