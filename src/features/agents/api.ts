import { useQuery } from '@tanstack/react-query';

import { api, unwrap } from '@/api';
import { qk } from '@/api/query-keys';
import type { components } from '@/api/schema';
import { useSession } from '@/stores/session';

export type VoiceAgent = components['schemas']['VoiceAgentRead'];

/** `/analytics/agents/{id}` is an untyped dict in the API; these are the fields the phone reads. */
export type AgentPerformance = {
  summary: {
    conversations: number;
    ai_resolved_rate: number | null;
    escalated_rate: number | null;
    avg_handle_seconds: number | null;
  };
  versions: { version_id: string; version: number; conversations: number; ai_resolved_rate: number | null }[];
  escalation_reasons: { key: string; label: string; count: number }[];
};

/** Fleet rows from `/analytics/agents` (also untyped): one per agent that handled something. */
export type AgentRow = { agent_id: string; conversations: number; ai_resolved_rate: number | null };

const WEEK_MS = 7 * 24 * 3600 * 1000;

function useOrg() {
  return useSession((s) => s.principal?.organisationId ?? '');
}

export function useVoiceAgents() {
  const org = useOrg();
  return useQuery({
    queryKey: qk.voiceAgents(org),
    queryFn: async () => {
      const from = new Date(Date.now() - WEEK_MS).toISOString();
      const [agents, fleet] = await Promise.all([
        api.GET('/api/v1/{organisation_id}/voice-agents', { params: { query: { page_size: 100 } } }),
        api.GET('/api/v1/{organisation_id}/analytics/agents', { params: { query: { from } as never } }),
      ]);
      const rows = ((unwrap(fleet) as { items?: AgentRow[] }).items ?? []) as AgentRow[];
      return { agents: unwrap(agents).items, week: new Map(rows.map((row) => [row.agent_id, row])) };
    },
    enabled: Boolean(org),
  });
}

export function useVoiceAgent(id: string) {
  const org = useOrg();
  return useQuery({
    queryKey: qk.voiceAgent(org, id),
    queryFn: async () => {
      const from = new Date(Date.now() - WEEK_MS).toISOString();
      const [agent, performance] = await Promise.all([
        api.GET('/api/v1/{organisation_id}/voice-agents/{agent_id}', { params: { path: { agent_id: id } } }),
        api.GET('/api/v1/{organisation_id}/analytics/agents/{agent_id}', {
          params: { path: { agent_id: id }, query: { from } as never },
        }),
      ]);
      return { agent: unwrap(agent), performance: unwrap(performance) as unknown as AgentPerformance };
    },
    enabled: Boolean(org && id),
  });
}
