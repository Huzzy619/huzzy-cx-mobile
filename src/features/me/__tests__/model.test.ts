import type { Conversation } from '@/features/conversations';

import { myDay } from '../model';

const now = new Date(2026, 11, 4, 15, 0, 0);
const at = (h: number, m = 0) => new Date(2026, 11, 4, h, m).toISOString();
const row = (started: string, ended: string | null, status: string) =>
  ({ id: started, started_at: started, ended_at: ended, status }) as Conversation;

describe('myDay', () => {
  it('counts finished conversations that started today and averages their length', () => {
    const rows = [
      row(at(9), at(9, 4), 'completed'),
      row(at(10), at(10, 6), 'ended'),
      row(at(14), null, 'in_progress'),
      row(new Date(2026, 11, 3, 16).toISOString(), new Date(2026, 11, 3, 16, 5).toISOString(), 'completed'),
    ];
    expect(myDay(rows, now)).toEqual({ handled: 2, averageHandleSeconds: 300 });
  });

  it('is empty with nothing today', () => {
    expect(myDay([], now)).toEqual({ handled: 0, averageHandleSeconds: null });
  });
});
