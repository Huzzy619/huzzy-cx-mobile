import { Redirect } from 'expo-router';

import { useSession } from '@/stores/session';

/** Entry: wait for boot (splash stays up), then sign-in or the persona's landing tab. */
export default function Index() {
  const status = useSession((s) => s.status);
  if (status === 'booting') return null;
  return <Redirect href={status === 'signedIn' ? '/start' : '/login'} />;
}
