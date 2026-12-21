import { Redirect, Stack } from 'expo-router';
import { useQuickActionRouting } from 'expo-quick-actions/router';
import { useEffect, useState } from 'react';

import { useApprovalsBadge } from '@/features/approvals';
import { AssistantProvider } from '@/features/assistant';
import { LockScreen } from '@/features/auth';
import { CallBar, CallScreen, isBusy, RejoinPrompt, useCall } from '@/features/calling';
import { PushPrompt, useInboxBadge } from '@/features/notifications';
import { headerOptions, PersonaGateScreen, useQuickActions } from '@/features/shell';
import { useAppLock } from '@/lib/auth/app-lock';
import { useCallBusy } from '@/stores/callBusy';
import { usePersona, useSession } from '@/stores/session';
import { useTheme } from '@/theme';

/**
 * Signed-in group: session gate, then the persona gate (MOB-IA-06), then the tab shell with detail routes
 * pushed over it and full-screen modals for call, intervention and wrap-up (MOB-IA-20).
 * Realtime, the connection strip and the call pill mount here from M03/M07.
 */
export default function AppLayout() {
  const theme = useTheme();
  const status = useSession((s) => s.status);
  const locked = useSession((s) => s.locked);
  const persona = usePersona();
  // A ringing or live call stays reachable over the app lock (M07, M08).
  const callLive = useCall((c) => isBusy(c));
  const [unlocking, setUnlocking] = useState(false);
  // Other features (voice mode) can't use the microphone during a call.
  useEffect(() => {
    useCallBusy.getState().set(callLive);
  }, [callLive]);
  useAppLock();
  useInboxBadge();
  useApprovalsBadge();
  // Long-press the app icon (M12): routing lives here, not in the root layout.
  useQuickActionRouting();
  useQuickActions();

  if (status !== 'signedIn') return <Redirect href="/login" />;
  // App lock never hides a live call: its controls stay reachable (M07).
  if (locked && callLive && !unlocking) return <CallScreen locked onUnlock={() => setUnlocking(true)} />;
  if (locked) return <LockScreen />;
  if (persona === 'unrecognised') return <PersonaGateScreen />;

  return (
    <AssistantProvider>
      {/* Back is a bare chevron: the screen behind is the tab group, whose route name isn't a title. */}
      <Stack
        screenOptions={{ ...headerOptions(theme), headerLargeTitle: false, headerBackButtonDisplayMode: 'minimal' }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="start" options={{ headerShown: false, animation: 'none' }} />
        <Stack.Screen name="settings/index" options={{ title: 'Account', headerLargeTitle: true }} />
        <Stack.Screen name="settings/security" options={{ title: 'Security' }} />
        <Stack.Screen name="settings/notifications" options={{ title: 'Notifications' }} />
        <Stack.Screen name="settings/calls" options={{ title: 'Make sure calls ring' }} />
        <Stack.Screen name="settings/team" options={{ title: 'Team' }} />
        <Stack.Screen name="settings/billing" options={{ title: 'Billing' }} />
        <Stack.Screen name="settings/about" options={{ title: 'About' }} />
        <Stack.Screen name="settings/ask-kora-voice" options={{ title: 'Ask Kora voice' }} />
        <Stack.Screen name="call/[sessionId]" options={{ presentation: 'fullScreenModal', headerShown: false }} />
        <Stack.Screen name="intervention/[id]" options={{ presentation: 'fullScreenModal', headerShown: false }} />
        <Stack.Screen name="wrap-up/[interactionId]" options={{ presentation: 'modal', title: 'Wrap-up' }} />
        {/* Ask Kora over any tab: a native sheet, medium and large (ASK-UX-05). */}
        <Stack.Screen
          name="ask-sheet"
          options={{
            presentation: 'formSheet',
            sheetAllowedDetents: [0.5, 1],
            sheetGrabberVisible: true,
            headerShown: false,
          }}
        />
      </Stack>
      <PushPrompt />
      <CallBar />
      <RejoinPrompt />
    </AssistantProvider>
  );
}
