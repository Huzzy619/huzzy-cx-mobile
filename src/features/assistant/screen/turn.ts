/**
 * Whose turn is it (AK21, ASK-ACT-21)? The API says which question a run is
 * answering (`kora.turn`); the app remembers which questions it sent itself,
 * typed or spoken. Kora may save on the user's behalf only inside a turn that
 * answers one of those. A run started by anything else, and text read from a
 * page, a transcript or an image, never counts.
 */
export const TURN_EVENT = 'kora.turn';

const KEEP = 50;
const sent: string[] = [];
let current: string | null = null;

/** The user sent this question from the app. */
export function markSent(questionId: string) {
  sent.push(questionId);
  if (sent.length > KEEP) sent.shift();
}

/** The run now answering `questionId` (from the API's `kora.turn` event). */
export function setCurrentQuestion(questionId: string | null) {
  current = questionId;
}

export function readTurnEvent(value: unknown): string | null {
  const id = (value as { question_id?: unknown } | undefined)?.question_id;
  return typeof id === 'string' && id ? id : null;
}

export function inUserTurn(): boolean {
  return current !== null && sent.includes(current);
}

/** For tests. */
export function resetTurn() {
  sent.length = 0;
  current = null;
}
