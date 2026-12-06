import { Redirect, type Href } from 'expo-router';
import { useEffect } from 'react';

import { tabsFor } from '@/features/shell';
import { usePendingLink } from '@/lib/linking';
import { usePersona } from '@/stores/session';

/**
 * Landing = a link that waited for sign-in (MOB-IA-31), else the persona's first tab (MOB-IA-10).
 * An active call takes precedence from M07.
 */
export default function Start() {
  const persona = usePersona();
  const pending = usePendingLink((s) => s.path);
  useEffect(() => {
    // Cleared after the redirect renders, so a dev double-render can't drop it.
    if (pending) usePendingLink.setState({ path: null });
  }, [pending]);
  if (pending) return <Redirect href={pending as Href} />;
  const landing = tabsFor(persona)[0] ?? 'home';
  return <Redirect href={`/${landing}`} />;
}
