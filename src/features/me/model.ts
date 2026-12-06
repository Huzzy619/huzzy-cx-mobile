import { durationSeconds, type Conversation } from '@/features/conversations';

const DONE = new Set(['ended', 'completed', 'wrap_up', 'processing']);

export type MyDay = { handled: number; averageHandleSeconds: number | null };

/**
 * "My day" from my conversations that started today (device local time). The API has no
 * per-agent day summary yet; wrap-up time and presence history wait for one (M05 §11).
 */
export function myDay(rows: Conversation[], now: Date = new Date()): MyDay {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const today = rows.filter((r) => r.started_at && Date.parse(r.started_at) >= start && DONE.has(r.status));
  const durations = today.map(durationSeconds).filter((s): s is number => s != null);
  return {
    handled: today.length,
    averageHandleSeconds: durations.length ? Math.round(durations.reduce((a, b) => a + b, 0) / durations.length) : null,
  };
}
