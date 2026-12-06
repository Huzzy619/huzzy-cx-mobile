import NetInfo from '@react-native-community/netinfo';
import { AppState } from 'react-native';
import { create } from 'zustand';

import { authSession, onSignOutWipe } from '@/lib/auth';
import { deviceSessionIdOf } from '@/lib/auth/claims';
import { config } from '@/lib/config';
import { noteDiagnostic } from '@/lib/diagnostics';
import { clientHeaderValue } from '@/lib/device/client-header';
import { queryClient } from '@/lib/query/client';
import { useSession } from '@/stores/session';

import { RealtimeClient, type ConnectionState, type Frame } from './client';
import { gapWork, routeFrame, type FrameEffect } from './frame-routes';

export type { ConnectionState, Frame } from './client';

/** Drives ConnectionStrip and freshness labels (MOB-CMP-28). `since` = when the state began. */
export const useRealtimeState = create<{ state: ConnectionState; since: number }>(() => ({
  state: 'idle',
  since: Date.now(),
}));

let effectHandler: (effect: FrameEffect) => void = () => undefined;
/** The UI registers how to show toasts; lib code stays free of UI imports. */
export function setFrameEffectHandler(handler: (effect: FrameEffect) => void) {
  effectHandler = handler;
}

export const realtime = new RealtimeClient({
  url: `${config.apiBaseUrl.replace(/^http/, 'ws')}/ws/v1/workspace`,
  headers: () => ({ 'X-Kora-Client': clientHeaderValue() }),
  getToken: () => authSession.accessToken,
  refresh: async () => (await authSession.refresh()) === 'ok',
  onState: (state) => {
    useRealtimeState.setState({ state, since: Date.now() });
    noteDiagnostic(`realtime: ${state}`);
  },
  onGap: () => {
    const organisationId = useSession.getState().principal?.organisationId;
    if (organisationId)
      gapWork({ organisationId }).invalidate.forEach((queryKey) => void queryClient.invalidateQueries({ queryKey }));
  },
});

function handleFrame(frame: Frame) {
  const organisationId = useSession.getState().principal?.organisationId;
  if (!organisationId) return;
  const work = routeFrame(frame, { organisationId, deviceSessionId: deviceSessionIdOf(authSession.accessToken) });
  work.invalidate.forEach((queryKey) => void queryClient.invalidateQueries({ queryKey }));
  work.effects.forEach((effect) => {
    if (effect.kind === 'checkSession') void authSession.refresh();
    else effectHandler(effect);
  });
}

let installed = false;

/** Mount once: follows the session (live only when really signed in) and the phone's state. */
export function installRealtime() {
  if (installed) return;
  installed = true;
  realtime.subscribe('*', handleFrame);
  authSession.onAccessTokenChange((token) => realtime.tokenChanged(token));
  AppState.addEventListener('change', (status) => realtime.setBackground(status === 'background'));
  NetInfo.addEventListener((state) => realtime.setOnline(state.isConnected !== false));
  const follow = (s: ReturnType<typeof useSession.getState>) => {
    if (s.status === 'signedIn' && !s.preview && !s.locked) realtime.start();
    else if (s.status !== 'signedIn' || s.preview) realtime.stop();
  };
  useSession.subscribe(follow);
  follow(useSession.getState());
  onSignOutWipe(() => realtime.stop());
}
