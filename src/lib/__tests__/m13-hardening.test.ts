import { isPersistable, PERSISTED_ROOTS, qk } from '@/api/query-keys';
import { callAudioPublishing, pollEvery } from '@/lib/data-saver';
import { pseudoLocalize } from '@/lib/pseudo-locale';
import { sizeClassFor } from '@/ui/TwoPane';

describe('data saver (MOB-SCOPE-10)', () => {
  it('waits three times longer between polls, and leaves "no polling" alone', () => {
    expect(pollEvery(15_000, false)).toBe(15_000);
    expect(pollEvery(15_000, true)).toBe(45_000);
    expect(pollEvery(false, true)).toBe(false);
  });

  it('caps call audio lower and drops redundant packets', () => {
    expect(callAudioPublishing(false)).toEqual({ dtx: true, red: true, audioPreset: { maxBitrate: 32_000 } });
    expect(callAudioPublishing(true)).toEqual({ dtx: true, red: false, audioPreset: { maxBitrate: 16_000 } });
  });
});

describe('pseudo-locale', () => {
  it('accents, brackets and lengthens by at least 40%', () => {
    for (const text of ['Accept', 'Go available', 'Customers waiting, longest wait and time in target.']) {
      const pseudo = pseudoLocalize(text);
      expect(pseudo.startsWith('[') && pseudo.endsWith(']')).toBe(true);
      expect(pseudo.length).toBeGreaterThanOrEqual(Math.ceil(text.length * 1.4));
    }
    expect(pseudoLocalize('Accept')).toBe('[Áççépt ~]');
  });

  it('leaves blank strings and digits readable', () => {
    expect(pseudoLocalize(' ')).toBe(' ');
    expect(pseudoLocalize('12 waiting')).toContain('12 wáítíñg');
  });
});

describe('size classes (tablet two-pane)', () => {
  it('is regular from 768pt', () => {
    expect(sizeClassFor(390)).toBe('compact');
    expect(sizeClassFor(767)).toBe('compact');
    expect(sizeClassFor(768)).toBe('regular');
    expect(sizeClassFor(1024)).toBe('regular');
  });
});

describe('persisted cache allow-list (MOB-SEC-40)', () => {
  // A change here is a privacy decision: update privacy-inventory.md with it.
  it('persists only the allow-listed roots', () => {
    expect([...PERSISTED_ROOTS].sort()).toEqual([
      // Ask Kora: the thread list and each thread's last 20 messages (ASK-MOB-50).
      'assistant-thread',
      'assistant-threads',
      'campaigns',
      'customers',
      'interactions',
      'mobile-config',
      'notifications',
    ]);
  });

  it('never persists transcripts, threads, customer detail, approvals or live data', () => {
    const org = 'o1';
    const never = [
      qk.replay(org, 'i1', 'transcripts'),
      qk.replay(org, 'i1', 'recordings'),
      qk.replay(org, 'i1', 'tools'),
      ['org', org, 'desk', 'thread', 'i1'],
      qk.customer(org, 'c1'),
      qk.approvals(org, 'pending'),
      qk.approval(org, 'a1'),
      qk.offers(org),
      qk.interventions(org),
      qk.floor(org),
      qk.home(org, 'today'),
      qk.devices('u1'),
      qk.mfa('u1'),
    ];
    for (const key of never) expect({ key, persisted: isPersistable(key) }).toEqual({ key, persisted: false });
    expect(isPersistable(qk.notifications(org))).toBe(true);
  });
});
