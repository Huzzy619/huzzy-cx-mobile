/**
 * Desk rules (M06), pure so they are unit-tested: presence wording, ring surfaces, offer countdown,
 * the WhatsApp 24-hour window, delivery states and the AI-suggested outcome.
 */

export type PresenceStatus = 'available' | 'busy' | 'away' | 'after_call_work' | 'offline';

export const PRESENCE_OPTIONS: { value: PresenceStatus; label: string; hint: string }[] = [
  { value: 'available', label: 'Available', hint: 'Escalations ring on this phone' },
  { value: 'away', label: 'Away', hint: 'Nothing rings until you come back' },
  { value: 'offline', label: 'Offline', hint: 'Signed off the desk on every device' },
];

export const PRESENCE_LABEL: Record<string, string> = {
  available: 'Available',
  busy: 'Busy',
  away: 'Away',
  after_call_work: 'After call',
  offline: 'Offline',
};

export type Surface = { id: string; kind: 'web' | 'mobile'; name: string; push: boolean; current: boolean };

/** "Ringing: this phone, Chrome on MacBook" (MOB-BE-40). Null when nothing rings. */
export function ringingLine(surfaces: Surface[] | undefined): string | null {
  const names = (surfaces ?? []).map((s) => (s.current ? 'this phone' : s.name));
  if (!names.length) return null;
  const ordered = names.includes('this phone') ? ['this phone', ...names.filter((n) => n !== 'this phone')] : names;
  return `Ringing: ${ordered.join(', ')}`;
}

/** A phone that is Available but can't get pushes rings only while the app is open. */
export function needsPushFix(surfaces: Surface[] | undefined, status: string): boolean {
  if (status !== 'available') return false;
  const me = (surfaces ?? []).find((s) => s.current);
  return !!me && !me.push;
}

/** Whole seconds until the offer expires (never negative). */
/** Spoken when offers arrive (M13): the channel only, never the customer. */
export function offerAnnouncement(fresh: { channel: string }[]): string | null {
  if (fresh.length === 0) return null;
  if (fresh.length > 1) return `${fresh.length} new offers`;
  return fresh[0].channel === 'voice' ? 'New call. Answer from the Desk.' : 'New conversation offer.';
}

export function secondsLeft(expiresAt: string | null | undefined, now: number): number {
  if (!expiresAt) return 0;
  const at = Date.parse(expiresAt);
  return Number.isFinite(at) ? Math.max(0, Math.ceil((at - now) / 1000)) : 0;
}

export type WindowState = { window_applies: boolean; window_open: boolean; window_expires_at?: string | null };

/** Outside WhatsApp's 24-hour window only an approved template may be sent (S21). */
export function composerMode(window: WindowState | undefined): 'free' | 'template' {
  if (!window) return 'free';
  return window.window_applies && !window.window_open ? 'template' : 'free';
}

/** "Window closes in 3h 20m" / "Window closed — templates only"; null when no window applies. */
export function windowLabel(window: WindowState | undefined, now: number): { text: string; urgent: boolean } | null {
  if (!window?.window_applies) return null;
  if (!window.window_open) return { text: '24-hour window closed · templates only', urgent: true };
  const at = window.window_expires_at ? Date.parse(window.window_expires_at) : NaN;
  if (!Number.isFinite(at)) return { text: '24-hour window open', urgent: false };
  const minutes = Math.max(0, Math.floor((at - now) / 60000));
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  const left = h ? `${h}h ${m}m` : `${m}m`;
  return { text: `Window closes in ${left}`, urgent: minutes < 60 };
}

export type Delivery = 'sending' | 'sent' | 'delivered' | 'read' | 'failed' | 'received';

export function deliveryOf(status: string): Delivery {
  switch (status) {
    case 'queued':
    case 'pending':
      return 'sending';
    case 'sent':
      return 'sent';
    case 'delivered':
      return 'delivered';
    case 'read':
      return 'read';
    case 'failed':
    case 'undelivered':
      return 'failed';
    default:
      return 'received';
  }
}

export const DELIVERY_LABEL: Record<Delivery, string> = {
  sending: 'Sending…',
  sent: 'Sent',
  delivered: 'Delivered',
  read: 'Read',
  failed: 'Not delivered',
  received: '',
};

export type Disposition = { code: string; label: string; counts_as_resolved: boolean };

/** The AI's suggested outcome, if it is one of this workspace's codes (preselected, marked AI). */
export function suggestedDisposition(draft: string | null | undefined, options: Disposition[]): string | null {
  if (!draft) return null;
  const wanted = draft
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_');
  return options.find((o) => o.code === wanted || o.label.toLowerCase() === draft.trim().toLowerCase())?.code ?? null;
}

/** Push action → what the app does (OFFER_DIGITAL category). */
export function offerAction(actionId: string): 'accept' | 'decline' | 'open' {
  if (actionId === 'accept') return 'accept';
  if (actionId === 'decline') return 'decline';
  return 'open';
}

/**
 * Notice when an offer closes on this agent's other screens. Frames are per agent: "accepted"
 * is this agent on another device, a timeout is expiry, and anything else is their own decline.
 * Another agent winning the race shows up as the accept call's 409 instead.
 */
export function closedNotice(reason: string | undefined, acceptedHere: boolean): string | null {
  if (reason === 'accepted') return acceptedHere ? null : 'Accepted on another device';
  if (reason === 'timeout' || reason === 'expired') return 'Offer expired and went back to the queue';
  return null;
}

/** `?go=available` / `?go=away` from a widget or quick action: the status to set, if valid. */
export function goTarget(go: string | undefined): 'available' | 'away' | null {
  return go === 'available' || go === 'away' ? go : null;
}
