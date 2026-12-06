import { useRouter } from 'expo-router';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MODE_LABEL, MODE_TONE, supervisorAudienceCopy, type InterventionMode } from '@/core/interventions';
import { maskPII } from '@/core/pii';
import { changeMode, hangUp, isLive, resetCall, speaks, toggleMute, TranscriptView, useCall } from '@/features/calling';
import { haptic } from '@/lib/haptics';
import { usePrivateScreen } from '@/lib/privacy';
import { makeStyles, toneColors, useTheme } from '@/theme';
import { Button, confirmAction, Text, toast } from '@/ui';

import { ModeSwitcher } from '../components/ModeSwitcher';

/**
 * MOB-SCR-21: a supervisor in a live call. The mode switcher changes who hears them in place,
 * the tinted line says exactly who that is, and the live transcript runs underneath.
 */
export function InterventionScreen() {
  // The live transcript is customer data: no screenshots, blurred in the app switcher (M13).
  usePrivateScreen('intervention');
  const styles = useStyles();
  const theme = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const call = useCall();
  const intervention = call.call?.intervention;

  const done = () => {
    resetCall();
    router.back();
  };

  if (!call.call || !intervention || !call.mode) {
    return (
      <View style={[styles.screen, styles.center, { paddingTop: insets.top }]}>
        <Text variant="body" color="textMuted">
          You’re not in a call.
        </Text>
        <Button title="Back" variant="secondary" onPress={() => router.back()} />
      </View>
    );
  }

  const mode = call.mode;
  const tone = toneColors(theme.colors, MODE_TONE[mode]);
  const live = isLive(call);

  const choose = (next: InterventionMode) => {
    const apply = async () => {
      haptic.confirm();
      const result = await changeMode(next);
      if (!result.ok) toast({ kind: 'error', message: result.error });
    };
    if (next === 'takeover') {
      confirmAction({
        title: 'Take over this call?',
        message: 'The agent leaves the call and it becomes yours.',
        confirmLabel: 'Take over',
        destructive: true,
        onConfirm: () => void apply(),
      });
    } else void apply();
  };

  const leave = () =>
    confirmAction({
      title: 'Leave the call?',
      message:
        mode === 'takeover'
          ? 'You own this call. Leaving takes you out; the customer stays on the line.'
          : 'The customer and the agent stay connected.',
      confirmLabel: 'Leave',
      destructive: true,
      onConfirm: () => void hangUp(),
    });

  return (
    <View
      style={[styles.screen, { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 16 }]}
      testID="intervention-screen"
    >
      <View style={styles.head}>
        <Text variant="headline" numberOfLines={1}>
          {maskPII(call.call.label || 'Customer')}
        </Text>
        <Text variant="footnote" color="textSecondary">
          {call.phase === 'ended'
            ? 'You left the call'
            : intervention.agentName
              ? `With ${intervention.agentName}`
              : 'With Kora AI'}
        </Text>
      </View>

      {live ? (
        <>
          <ModeSwitcher mode={mode} onChange={choose} />
          <View style={[styles.audience, { backgroundColor: tone.bg }]} testID="intervention-audience">
            <Text variant="footnote" weight="semibold" style={{ color: tone.fg }}>
              {MODE_LABEL[mode]}
            </Text>
            <Text variant="body" style={{ color: tone.fg }}>
              {supervisorAudienceCopy(mode, intervention.agentName)}
            </Text>
          </View>
        </>
      ) : null}

      <View style={styles.transcript}>
        <TranscriptView />
      </View>

      {live ? (
        <View style={styles.footer}>
          {speaks(mode) ? (
            <Button
              title={call.muted ? 'Unmute' : 'Mute'}
              variant="secondary"
              onPress={toggleMute}
              testID="intervention-mute"
            />
          ) : null}
          <Button title="Leave" variant="critical" onPress={leave} testID="intervention-leave" />
        </View>
      ) : (
        <Button title="Done" onPress={done} testID="intervention-done" />
      )}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  screen: { flex: 1, backgroundColor: t.colors.canvas, paddingHorizontal: t.sizes.gutter, gap: t.space.lg },
  center: { alignItems: 'center', justifyContent: 'center' },
  head: { alignItems: 'center', gap: t.space.xs },
  audience: { borderRadius: t.radius.card, padding: t.space.md, gap: t.space.xs },
  transcript: { flex: 1, borderRadius: t.radius.card, backgroundColor: t.colors.surface, overflow: 'hidden' },
  footer: { flexDirection: 'row', gap: t.space.md, justifyContent: 'center' },
}));
