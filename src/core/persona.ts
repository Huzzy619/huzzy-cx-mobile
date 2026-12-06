/**
 * Ported from huzzy-cx/src/lib/persona.ts @ 8429c77 — the Persona type only.
 * Web's sidebar groups, landing URLs and route rules are console navigation and are NOT ported:
 * mobile tabs per persona are their own design (research/mobile/design/navigation.md §2, built in M01).
 */
export type Persona =
  | 'owner'
  | 'agent'
  | 'supervisor'
  | 'designer'
  | 'developer'
  | 'admin'
  | 'finance'
  /** A membership role the app doesn't know. Fails closed (IA-02, MOB-IA-06). */
  | 'unrecognised';
