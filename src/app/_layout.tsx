import { GeistMono_400Regular, GeistMono_500Medium } from '@expo-google-fonts/geist-mono';
import {
  PlusJakartaSans_400Regular,
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
} from '@expo-google-fonts/plus-jakarta-sans';
import { QueryClientProvider } from '@tanstack/react-query';
import * as Application from 'expo-application';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { registerGlobals } from '@livekit/react-native';

import { UpdateRequiredScreen } from '@/features/auth';
import { installRinging, noteSupervisor, stopRinging } from '@/features/calling';
import { acceptedHere, closedNotice } from '@/features/desk';
import { applyAgentPresence, applyFloorMetrics } from '@/features/floor';
import { applyHomeFloor } from '@/features/home';
import { headerOptions } from '@/features/shell';
import { boot } from '@/lib/auth';
import '@/lib/auth/app-lock';
import { installQueryManagers } from '@/lib/query/managers';
import { installQueryPersistence } from '@/lib/query/persist';
import { installPush, setPushToastHandler } from '@/lib/push';
import { installRealtime, setFrameEffectHandler } from '@/lib/realtime';
import { queryClient } from '@/lib/query/client';
import { useSession } from '@/stores/session';
import { initSentry, Sentry } from '@/lib/telemetry/sentry';
import { installDeviceIntegrity } from '@/lib/device/integrity';
import { installWidgets } from '@/lib/widgets';
import { useTheme } from '@/theme';
import { ActionSheetHost, toast, ToastHost } from '@/ui';

// Boot order (MOB-ARCH-30): Sentry → theme (preferences rehydrate synchronously from MMKV) → fonts and
// session restore in parallel (refresh before any API call) → lock → landing.
initSentry();
// LiveKit's WebRTC globals for calls (M07); must run before any Room is created.
registerGlobals();
SplashScreen.preventAutoHideAsync();
installQueryManagers();
installQueryPersistence(Application.nativeApplicationVersion ?? '0');
installRealtime();
installPush();
// Widgets, Live Activities and their background refresh (M12). At module load, like push.
installWidgets();
installDeviceIntegrity();
// Rings for voice offers (M08). At module load, so a push that wakes the app finds it.
installRinging();
setPushToastHandler((_data, title, body) => toast({ kind: 'info', message: body ? `${title} — ${body}` : title }));
setFrameEffectHandler((effect) => {
  if (effect.kind === 'toast')
    toast({ kind: 'info', message: effect.body ? `${effect.title} — ${effect.body}` : effect.title });
  if (effect.kind === 'ringCancelled') stopRinging({ assignmentId: effect.assignmentId, reason: effect.reason });
  // Live floor numbers for supervisors (M09).
  if (effect.kind === 'floorMetrics') {
    applyFloorMetrics(effect.metrics);
    applyHomeFloor(effect.metrics);
  }
  if (effect.kind === 'agentPresence') applyAgentPresence(effect.person);
  // On the agent's own call: a supervisor joined, changed mode or left (M09).
  if (effect.kind === 'supervisor') noteSupervisor(effect.interactionId, effect.mode);
  if (effect.kind === 'takenOver') toast({ kind: 'info', message: 'Your supervisor took over this conversation.' });
  if (effect.kind === 'offerClosed') {
    const notice = closedNotice(effect.reason, acceptedHere.has(effect.assignmentId));
    if (notice) toast({ kind: 'info', message: notice });
  }
});
void boot();

function RootLayout() {
  const theme = useTheme();
  const [fontsLoaded, fontError] = useFonts({
    PlusJakartaSans_400Regular,
    PlusJakartaSans_500Medium,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
    GeistMono_400Regular,
    GeistMono_500Medium,
  });
  const booting = useSession((s) => s.status === 'booting');
  const upgrade = useSession((s) => s.upgrade);
  const ready = (fontsLoaded || Boolean(fontError)) && !booting;

  useEffect(() => {
    if (ready) SplashScreen.hideAsync();
  }, [ready]);

  if (!ready) return null;

  return (
    <QueryClientProvider client={queryClient}>
      <GestureHandlerRootView style={{ flex: 1, backgroundColor: theme.colors.canvas }}>
        <StatusBar style={theme.scheme === 'dark' ? 'light' : 'dark'} />
        {upgrade ? (
          <UpdateRequiredScreen />
        ) : (
          <Stack screenOptions={{ ...headerOptions(theme), headerShown: false }}>
            <Stack.Screen name="(app)" />
            <Stack.Screen name="(auth)" />
            <Stack.Screen name="mfa" />
            <Stack.Screen name="select-organisation" />
            <Stack.Screen name="switch-organisation" options={{ presentation: 'modal' }} />
            <Stack.Screen name="verify-email" />
            <Stack.Screen name="open-on-web" options={{ presentation: 'modal' }} />
            <Stack.Screen
              name="dev/gallery"
              options={{ headerShown: true, title: 'Gallery', headerLargeTitle: false }}
            />
            <Stack.Screen
              name="dev/contract"
              options={{ headerShown: true, title: 'API contract', headerLargeTitle: false }}
            />
            <Stack.Screen
              name="dev/ask"
              options={{ headerShown: true, title: 'Ask Kora (dev)', headerLargeTitle: false }}
            />
          </Stack>
        )}
        <ToastHost />
        <ActionSheetHost />
      </GestureHandlerRootView>
    </QueryClientProvider>
  );
}

export default Sentry.wrap(RootLayout);
