/**
 * What Kora says on its own while voice mode is open (AK20): a plan the user
 * approved has finished, or has failed. Each plan is announced once, and never
 * over Kora's own answer: a notice that arrives mid-answer waits for the end.
 */
export type NoticePlan = {
  id: string;
  title: string;
  status: string;
  steps: { included: boolean; status: string }[];
};

/** Statuses after which a plan will not change again, and are worth saying. */
const SAID = new Set(['succeeded', 'partially_succeeded', 'failed']);
const SETTLED = new Set(['succeeded', 'partially_succeeded', 'failed', 'rejected', 'cancelled', 'undone']);

export function isSettled(status: string): boolean {
  return SETTLED.has(status);
}

function trimmed(title: string): string {
  return title.replace(/[.!?]+$/, '');
}

/** The words for a plan that just settled, or null when there is nothing to say. */
export function settledNotice(plan: NoticePlan): string | null {
  if (!SAID.has(plan.status)) return null;
  const ran = plan.steps.filter((step) => step.included);
  const done = ran.filter((step) => step.status === 'succeeded').length;
  const title = trimmed(plan.title);
  if (plan.status === 'succeeded') return `That's done. ${title}.`;
  if (plan.status === 'partially_succeeded') {
    return `${title} is partly done: ${done} of ${ran.length} steps. Have a look at it on your screen.`;
  }
  return `${title} didn't finish: ${done} of ${ran.length} steps done. Have a look at it on your screen.`;
}

export class NoticeBook {
  private said = new Set<string>();
  private waiting: string[] = [];

  /**
   * A plan changed. Returns what to say now, or null: it was already said,
   * it has not settled, it was not seen waiting before, or Kora is busy (then
   * it is kept for `drain`).
   */
  settle(before: NoticePlan | undefined, plan: NoticePlan, busy: boolean): string | null {
    if (!before || isSettled(before.status) || !isSettled(plan.status)) {
      return null;
    }
    const text = settledNotice(plan);
    if (!text || this.said.has(plan.id)) return null;
    this.said.add(plan.id);
    if (busy) {
      this.waiting.push(text);
      return null;
    }
    return text;
  }

  /** What was kept while Kora was busy. Empties the queue. */
  drain(): string[] {
    const notices = this.waiting;
    this.waiting = [];
    return notices;
  }
}
