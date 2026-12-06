/**
 * Ported from huzzy-cx/src/lib/labels.ts @ 8429c77 (research/mobile/00-decisions.md §5).
 * Mobile owns this copy; diff against web during the quarterly SDK chore.
 */
import { humanize } from '@/core/format';

/**
 * Words for domain enums (CMP-66). Add a value here when the API gains one; anything missing
 * falls back to humanize() so a raw code like "round_robin" never reaches the screen.
 */
export const ENUM_LABELS = {
  routingStrategy: {
    round_robin: 'Round robin',
    longest_idle: 'Longest idle',
  },
  delivery: {
    webrtc: 'Browser softphone',
    sip_device: 'SIP deskphone',
    pstn_forward: 'Mobile forwarding',
  },
  agentStatus: {
    active: 'Active',
    disabled: 'Disabled',
  },
  // huzzy-cx/src/lib/interactions.ts CHANNEL_LABEL
  channel: {
    voice: 'Voice',
    whatsapp: 'WhatsApp',
    webchat: 'Web chat',
    instagram: 'Instagram',
    discord: 'Discord',
    tiktok: 'TikTok',
  },
  direction: {
    inbound: 'Inbound',
    outbound: 'Outbound',
  },
  // Escalation agent presence (huzzy-cx-api apps/agents/presence.py PresenceStatus)
  presence: {
    available: 'Available',
    busy: 'Busy',
    away: 'Away',
    offline: 'Offline',
    after_call_work: 'Wrapping up',
  },
} as const satisfies Record<string, Record<string, string>>;

export type EnumKind = keyof typeof ENUM_LABELS;

export function enumLabel(kind: EnumKind, value: string | null | undefined): string {
  if (!value) return '—';
  const map = ENUM_LABELS[kind] as Record<string, string>;
  return map[value] ?? humanize(value);
}
