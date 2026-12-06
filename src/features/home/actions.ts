import type { Persona } from '@/core/persona';

/** Where a CTA goes: an app route, or a console page opened via /open-on-web. */
export type HomeTarget = { kind: 'app'; path: string } | { kind: 'web'; path: string };
export type HomeAction = { label: string; target: HomeTarget; count?: number | null };

const app = (path: string): HomeTarget => ({ kind: 'app', path });
const web = (path: string): HomeTarget => ({ kind: 'web', path });

/**
 * Home CTAs per persona (persona_ia.md IA-50…56), same labels as web `overview-actions.ts`.
 * Builder pages stay on web (navigation.md §4). Agent and supervisor land on Desk / Floor, which
 * carry their CTAs (IA-52/53), so they have no Home.
 */
export function homeActions(
  persona: Persona,
  counts: { approvals?: number | null } = {},
): { primary: HomeAction; secondary?: HomeAction } | null {
  switch (persona) {
    case 'owner':
      return {
        primary: { label: 'New voice agent', target: web('/app/designer/voice-agents') },
        secondary: { label: 'Review approvals', target: app('/approvals'), count: counts.approvals ?? null },
      };
    case 'admin':
      return {
        primary: { label: 'Invite team', target: app('/team') },
        secondary: { label: 'Open settings', target: app('/settings') },
      };
    case 'designer':
      return {
        primary: { label: 'New voice agent', target: web('/app/designer/voice-agents') },
        secondary: { label: 'Open workflows', target: web('/app/designer/workflows') },
      };
    case 'developer':
      return {
        primary: { label: 'Create API key', target: web('/app/developer/api-keys') },
        secondary: { label: 'Open webhooks', target: web('/app/developer/webhooks') },
      };
    default:
      return null;
  }
}

/** The route to push for a target. */
export function hrefFor(target: HomeTarget, webBaseUrl: string): string {
  if (target.kind === 'app') return target.path;
  return `/open-on-web?url=${encodeURIComponent(`${webBaseUrl}${target.path}`)}`;
}

export function greeting(hour: number): string {
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}
