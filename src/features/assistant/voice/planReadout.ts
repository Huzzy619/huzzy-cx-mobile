/**
 * What Kora says when a plan waits (ASK-VOICE-40): its title, each step in a
 * few words, and the question. A plan that can't be approved by voice says so
 * up front, so "yes" isn't the answer the user reaches for.
 */
export type ReadablePlan = {
  title: string;
  needs_step_up?: boolean;
  steps: {
    description: string;
    included: boolean;
    risk: string;
  }[];
};

const MAX_STEPS_READ = 4;

export function planReadout(plan: ReadablePlan): string {
  const steps = plan.steps.filter((step) => step.included);
  const parts = [`I've drafted a plan: ${plan.title.replace(/[.!?]+$/, '')}.`];
  steps.slice(0, MAX_STEPS_READ).forEach((step, index) => {
    parts.push(`${steps.length > 1 ? `Step ${index + 1}: ` : ''}${step.description.replace(/[.!?]+$/, '')}.`);
  });
  if (steps.length > MAX_STEPS_READ) {
    parts.push(`And ${steps.length - MAX_STEPS_READ} more steps, which are on your screen.`);
  }
  const needsTap = plan.needs_step_up || steps.some((step) => step.risk !== 'low');
  parts.push(needsTap ? 'This one needs you to tap approve on your screen.' : 'Shall I do it?');
  return parts.join(' ');
}
