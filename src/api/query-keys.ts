/**
 * Query keys (MOB-ARCH-10). Tenant data starts with `['org', organisationId, …]` so switching
 * organisation never shows another tenant's cache; user-level data starts with `['user', userId, …]`.
 * Frame routes (lib/realtime/frame-routes.ts) invalidate by these prefixes.
 */
export const qk = {
  // user-level
  devices: (userId: string) => ['user', userId, 'devices'] as const,
  mfa: (userId: string) => ['user', userId, 'mfa'] as const,
  organisations: (userId: string) => ['user', userId, 'organisations'] as const,

  // organisation-level
  org: (orgId: string) => ['org', orgId] as const,
  notifications: (orgId: string) => ['org', orgId, 'notifications'] as const,
  // Not under 'notifications': inbox frames shouldn't refetch preferences.
  notificationPrefs: (orgId: string) => ['org', orgId, 'notification-prefs'] as const,
  interactions: (orgId: string) => ['org', orgId, 'interactions'] as const,
  interaction: (orgId: string, id: string) => ['org', orgId, 'interactions', id] as const,
  // Replay data is a separate root so it is never persisted (transcripts stay off the device).
  replay: (
    orgId: string,
    id: string,
    part: 'timeline' | 'transcripts' | 'recordings' | 'summary' | 'tools' | 'quality',
  ) => ['org', orgId, 'replay', id, part] as const,
  customers: (orgId: string, q = '') => ['org', orgId, 'customers', q] as const,
  // Customer detail is not persisted (identifiers, even masked, stay in memory).
  customer: (orgId: string, id: string) => ['org', orgId, 'customer', id] as const,
  offers: (orgId: string) => ['org', orgId, 'offers'] as const,
  interventions: (orgId: string) => ['org', orgId, 'interventions'] as const,
  floor: (orgId: string) => ['org', orgId, 'floor'] as const,
  // Ask Kora conversations of the signed-in user, persisted so they read offline (ASK-MOB-50).
  assistantThreads: (orgId: string) => ['org', orgId, 'assistant-threads'] as const,
  assistantThread: (orgId: string, id: string) => ['org', orgId, 'assistant-thread', id] as const,
  savedAnswers: (orgId: string) => ['org', orgId, 'saved-answers'] as const,
  // Search results and memories (AK11) aren't kept on the device.
  assistantThreadSearch: (orgId: string, q: string) => ['org', orgId, 'assistant-thread-search', q] as const,
  assistantMemories: (orgId: string) => ['org', orgId, 'assistant-memories'] as const,
  // Daily insights (AK10): the latest digest, or one day's.
  insights: (orgId: string, date = 'latest') => ['org', orgId, 'insights', date] as const,
  // Approvals are never persisted: amounts and customers stay in memory (M10).
  approvals: (orgId: string, filter: 'pending' | 'decided') => ['org', orgId, 'approvals', filter] as const,
  approval: (orgId: string, id: string) => ['org', orgId, 'approvals', 'detail', id] as const,
  // Home and Reports figures refresh on focus; they aren't worth a cold-start cache (M11).
  home: (orgId: string, period: string) => ['org', orgId, 'home', period] as const,
  reports: (orgId: string, period: string) => ['org', orgId, 'reports', period] as const,
  team: (orgId: string) => ['org', orgId, 'team'] as const,
  billing: (orgId: string) => ['org', orgId, 'billing'] as const,
  invoices: (orgId: string) => ['org', orgId, 'billing', 'invoices'] as const,
  voiceAgents: (orgId: string) => ['org', orgId, 'voice-agents'] as const,
  voiceAgent: (orgId: string, id: string) => ['org', orgId, 'voice-agents', id] as const,
  quality: (orgId: string) => ['org', orgId, 'quality'] as const,
  qualityItem: (orgId: string, id: string) => ['org', orgId, 'quality', id] as const,
  campaigns: (orgId: string) => ['org', orgId, 'campaigns'] as const,
  campaign: (orgId: string, id: string) => ['org', orgId, 'campaigns', id] as const,
  workflowRuns: (orgId: string) => ['org', orgId, 'workflow-runs'] as const,
  suiteRuns: (orgId: string) => ['org', orgId, 'suite-runs'] as const,
  mobileConfig: () => ['public', 'mobile-config'] as const,
};

export type QueryKey = readonly unknown[];

/**
 * Persisted to the encrypted cache (MOB-ARCH-13): only what makes a cold start useful offline.
 * Live-only data (offers, interventions, metrics) is never persisted.
 */
export const PERSISTED_ROOTS = new Set([
  'notifications',
  'interactions',
  'customers',
  'campaigns',
  'mobile-config',
  'assistant-threads',
  'assistant-thread',
]);

export function isPersistable(key: QueryKey): boolean {
  const scope = key[0];
  const root = scope === 'org' || scope === 'user' ? key[2] : key[1];
  return typeof root === 'string' && PERSISTED_ROOTS.has(root);
}
