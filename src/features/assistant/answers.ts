/**
 * Each question's final answer: the last assistant text before the next question, by answer id. "How I got
 * this" goes under it, with what was looked up for that question.
 */
export function finalAnswers(
  messages: readonly { id: string; role: string; content?: unknown }[],
): Map<string, string> {
  const lastAnswer = new Map<string, string>();
  let question: string | null = null;
  for (const message of messages) {
    if (message.role === 'user') question = message.id;
    else if (question && message.role === 'assistant' && typeof message.content === 'string' && message.content) {
      lastAnswer.set(question, message.id);
    }
  }
  return new Map([...lastAnswer].map(([asked, answer]) => [answer, asked]));
}

/** Answers whose turn showed a table, chart or card: only those can be saved to Reports (AK09). */
export function answersWithSurfaces(messages: readonly { id: string; role: string; content?: unknown }[]): Set<string> {
  const ids = new Set<string>();
  let shown = false;
  for (const message of messages) {
    if (message.role === 'user') shown = false;
    else if (message.role === 'activity') shown = true;
    else if (shown && message.role === 'assistant' && typeof message.content === 'string' && message.content) {
      ids.add(message.id);
    }
  }
  return ids;
}
