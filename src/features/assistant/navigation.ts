/**
 * "Take me to…" (AK17, ASK-VOICE-50 to 55). Every screen of the app is in the registry the API exports
 * (`assistant-pages.json`, `navigation`), or excluded with a reason. Ask Kora is offered only the screens
 * the signed-in user may open, and the handler checks again before moving anyone.
 */
import type { Persona } from '@/core/persona';
import { tabsFor } from '@/core/tabs';

import registry from './assistant-pages.json';

export type NavigationPage = { key: string; title: string; about: string; mobileRoute: string };

const ALL: NavigationPage[] = registry.navigation
  .filter((page): page is typeof page & { mobile_route: string } => Boolean(page.mobile_route))
  .map((page) => ({ key: page.key, title: page.title, about: page.about, mobileRoute: page.mobile_route }));

const TAB_ROUTE = /^\/\(app\)\/\(tabs\)\/([a-z]+)$/;

/**
 * Whether a persona may open a screen. A tab opens only for personas that have it; finance has the
 * Billing screen alone; other screens are open to every recognised persona, and the API still decides
 * what each shows.
 */
export function mobileAllows(persona: Persona, route: string): boolean {
  if (persona === 'unrecognised') return false;
  const tab = TAB_ROUTE.exec(route)?.[1];
  if (tab) return (tabsFor(persona, { deskAvailable: true }) as string[]).includes(tab);
  return persona !== 'finance';
}

export function navigablePages(persona: Persona): NavigationPage[] {
  return ALL.filter((page) => mobileAllows(persona, page.mobileRoute));
}

/** One line per screen, for the tool's description, so the model finds a screen by the words people use. */
export function navigationCatalogue(pages: NavigationPage[]): string {
  return pages.map((page) => `${page.key}: ${page.title}. ${page.about}`).join('\n');
}

export type Navigation = { ok: true; route: string; title: string } | { ok: false; message: string };

export function resolveNavigation(key: string, persona: Persona): Navigation {
  const known = registry.navigation.find((page) => page.key === key);
  if (!known) return { ok: false, message: `There is no page called ${key}.` };
  if (!known.mobile_route) {
    return { ok: false, message: `${known.title} is on the web console, not the phone app.` };
  }
  if (!mobileAllows(persona, known.mobile_route)) {
    return { ok: false, message: `You don't have access to ${known.title}.` };
  }
  return { ok: true, route: known.mobile_route, title: known.title };
}
