/** The status line while Ask Kora looks something up (ASK-UX-20).
 *
 * The API sends a `kora.tool_status` custom event when a tool starts and
 * when it ends. The line shows the latest tool's plain label until the run
 * ends: a tool takes milliseconds, the answer after it seconds.
 */

export const TOOL_STATUS_EVENT = 'kora.tool_status';

export type ToolStatusEvent = {
  id: string;
  tool: string;
  label: string;
  status: 'running' | 'done' | 'failed';
};

/** The label to show after a custom event, or `current` if the event isn't
 * about tools. */
export function toolLabelAfter(
  current: string | null,
  event: { name: string; value?: unknown },
): string | null {
  if (event.name !== TOOL_STATUS_EVENT) return current;
  const value = event.value as Partial<ToolStatusEvent> | undefined;
  return value?.status === 'running' && value.label ? value.label : current;
}
