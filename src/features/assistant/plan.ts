/**
 * The plan the agent proposes through a graph interrupt (ASK-AGUI-23, -30). Static in AK00: approve or
 * reject only. Mirrors huzzy-cx/src/features/assistant/components/plan-card.tsx.
 */
export type PlanInterrupt = {
  kind: 'plan';
  plan_id: string;
  revision: number;
  title: string;
  steps: string[];
};

export type PlanDecision = {
  decision: 'approve' | 'reject';
  plan_id: string;
  revision: number;
};

/** The adapter sends the interrupt value as a JSON string. */
export function readPlanInterrupt(value: unknown): PlanInterrupt | null {
  const parsed = typeof value === 'string' ? safeParse(value) : value;
  if (!parsed || typeof parsed !== 'object') return null;
  const plan = parsed as Partial<PlanInterrupt>;
  return plan.kind === 'plan' && Array.isArray(plan.steps) ? (plan as PlanInterrupt) : null;
}

function safeParse(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}
