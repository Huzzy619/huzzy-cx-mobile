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
