import { useRouter } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { Platform, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { agentAudienceCopy, MODE_TONE } from '@/core/interventions';
import { maskPII } from '@/core/pii';
import { haptic } from '@/lib/haptics';
import { usePrivateScreen } from '@/lib/privacy';
import { makeStyles, toneColors, useTheme } from '@/theme';
import { Badge, Button, Icon, Text, toast } from '@/ui';
import type { IconName } from '@/ui';

import { Keypad } from '../components/Keypad';
import { TranscriptView } from '../components/TranscriptView';
import {
  answerRing,
  hangUp,
  rejectRing,
  resetCall,
  sendDigit,
  showRoutePicker,
  toggleHold,
  toggleMute,
  toggleSpeaker,
  useCall,
} from '../manager';
import { elapsedLabel, END_LABEL, isLive, STATUS_LABEL, type InterventionMode } from '../machine';
import { useTranscript } from '../transcript';

const QUALITY_LABEL = {
  excellent: 'Good line',
  good: 'Good line',
  poor: 'Weak line',
  lost: 'No connection',
  unknown: '',
};

/**
 * MOB-SCR-12 call screen. Controls mirror the system call UI (mute and hold go through CallKit /
 * ConnectionService so headset buttons stay in sync). `locked` = shown over the app lock: no
 * customer context, just the controls and an unlock button.
 */
export function CallScreen({
  locked = false,
  onUnlock,
  renderTransfer,
}: {
  locked?: boolean;
  onUnlock?: () => void;
  /** The desk's transfer sheet, passed in by the route (features don't import each other). */
  renderTransfer?: (props: {
    visible: boolean;
    interactionId: string;
    onClose: () => void;
    onDone: () => void;
  }) => ReactNode;
}) {
  // The live transcript is customer data: no screenshots, blurred in the app switcher (M13).
  usePrivateScreen('call');
  const styles = useStyles();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const call = useCall();
  const [now, setNow] = useState(() => Date.now());
  const [keypad, setKeypad] = useState(false);
  const [transfer, setTransfer] = useState(false);
  const hasTranscript = useTranscript((s) => s.lines.length > 0);
  useSupervisorHaptic(call.supervisorMode);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const live = isLive(call);
  const status =
    call.phase === 'active'
      ? call.onHold
        ? 'On hold'
        : call.interrupted
          ? 'Held for another call'
          : elapsedLabel(call.connectedAt, now)
      : STATUS_LABEL[call.phase];
  const label = locked ? 'Kora call' : call.call?.label ? maskPII(call.call.label) : 'Customer';

  if (locked && call.call?.intervention && call.phase !== 'ended') {
    // A supervisor's call over the app lock: no customer context, just leave or unlock (M09).
    return (
      <View style={[styles.screen, styles.center, { paddingTop: insets.top }]} testID="call-screen-locked">
        <Text variant="headline">Supervising a call</Text>
        <Button title="Leave call" variant="critical" onPress={() => void hangUp()} />
        {onUnlock ? <Button title="Unlock Kora" variant="ghost" onPress={onUnlock} /> : null}
      </View>
    );
  }

  if (!call.call || call.phase === 'idle') {
    return (
      <View style={[styles.screen, styles.center, { paddingTop: insets.top }]}>
        <Text variant="body" color="textMuted">
          No call in progress.
        </Text>
        <Button title="Back" variant="secondary" onPress={() => router.back()} />
      </View>
    );
  }

  async function hold() {
    haptic.confirm();
    const result = await toggleHold();
    if (!result.ok) toast({ kind: 'error', message: 'Hold did not change. Try again.' });
    else if (result.holdAudio === false && !call.onHold)
      toast({ kind: 'info', message: 'On hold. The customer hears silence: hold music is unavailable.' });
  }

  return (
    <View
      style={[styles.screen, { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 16 }]}
      testID="call-screen"
    >
      <View style={styles.head}>
        <Text variant="headline" numberOfLines={1} testID="call-label">
          {label}
        </Text>
        {!locked && call.call.queueName ? (
          <Text variant="footnote" color="textSecondary">
            {call.call.queueName}
          </Text>
        ) : null}
        <Text
          variant="bodyLg"
          mono
          color={call.phase === 'reconnecting' ? 'degraded' : 'textSecondary'}
          testID="call-status"
        >
          {status}
        </Text>
        {live && QUALITY_LABEL[call.quality] ? (
          <Badge
            label={QUALITY_LABEL[call.quality]}
            tone={call.quality === 'poor' || call.quality === 'lost' ? 'degraded' : 'neutral'}
          />
        ) : null}
      </View>

      {call.supervisorMode && live ? <SupervisorBanner mode={call.supervisorMode} /> : null}

      {call.phase === 'ringing' ? (
        <RingingControls />
      ) : call.phase === 'ended' ? (
        <View style={styles.center}>
          <Text variant="body" color="textSecondary" style={styles.endText} testID="call-ended">
            {call.error ?? (call.endReason ? END_LABEL[call.endReason] : 'Call ended')}
          </Text>
          <Button
            title="Close"
            variant="secondary"
            onPress={() => {
              resetCall();
              if (router.canGoBack()) router.back();
            }}
          />
        </View>
      ) : keypad ? (
        <View style={styles.center}>
          <Keypad onKey={(key) => void sendDigit(key)} />
          <Button title="Hide keypad" variant="ghost" onPress={() => setKeypad(false)} />
        </View>
      ) : (
        <View style={styles.grid}>
          <Control
            icon={call.muted ? 'micOff' : 'mic'}
            label={call.muted ? 'Unmute' : 'Mute'}
            on={call.muted}
            onPress={toggleMute}
            testID="call-mute"
          />
          <Control
            icon="keypad"
            label="Keypad"
            onPress={() => setKeypad(true)}
            disabled={call.phase !== 'active'}
            testID="call-keypad-open"
          />
          <Control
            icon="speaker"
            label={Platform.OS === 'ios' ? 'Audio' : call.speaker ? 'Speaker on' : 'Speaker'}
            on={call.speaker}
            // iOS: the system picker covers speaker, Bluetooth and AirPlay (MOB-CALL-22).
            onPress={Platform.OS === 'ios' ? showRoutePicker : () => void toggleSpeaker()}
            onLongPress={() => void toggleSpeaker()}
            testID="call-speaker"
          />
          <Control
            icon="hold"
            label={call.onHold ? 'Resume' : 'Hold'}
            on={call.onHold}
            onPress={() => void hold()}
            disabled={call.busy || call.phase === 'connecting'}
            testID="call-hold"
          />
          {!locked && renderTransfer ? (
            <Control
              icon="transfer"
              label="Transfer"
              onPress={() => setTransfer(true)}
              disabled={call.phase !== 'active'}
              testID="call-transfer"
            />
          ) : null}
        </View>
      )}

      {!locked && live && !keypad && hasTranscript ? (
        <View style={styles.transcript}>
          <TranscriptView testID="call-transcript" />
        </View>
      ) : null}

      {call.phase !== 'ended' && call.phase !== 'ringing' ? (
        <View style={styles.footer}>
          <Pressable
            onPress={() => {
              haptic.warning();
              void hangUp();
            }}
            style={styles.end}
            accessibilityRole="button"
            accessibilityLabel="End call"
            testID="call-end"
          >
            <Icon name="endCall" size={30} color="onCritical" />
          </Pressable>
          {locked && onUnlock ? <Button title="Unlock Kora" variant="ghost" onPress={onUnlock} /> : null}
          {!locked && live ? (
            <Button
              title="Minimise"
              variant="ghost"
              onPress={() => (router.canGoBack() ? router.back() : router.replace('/desk'))}
              testID="call-minimise"
            />
          ) : null}
        </View>
      ) : null}

      {renderTransfer && call.call
        ? renderTransfer({
            visible: transfer,
            interactionId: call.call.interactionId,
            onClose: () => setTransfer(false),
            onDone: () => {
              setTransfer(false);
              void hangUp();
            },
          })
        : null}
    </View>
  );
}

function Control({
  icon,
  label,
  on = false,
  disabled = false,
  onPress,
  onLongPress,
  testID,
}: {
  icon: IconName;
  label: string;
  on?: boolean;
  disabled?: boolean;
  onPress: () => void;
  onLongPress?: () => void;
  testID?: string;
}) {
  const styles = useStyles();
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      disabled={disabled}
      style={[styles.control, disabled && styles.disabled]}
      accessibilityRole="button"
      accessibilityState={{ selected: on, disabled }}
      accessibilityLabel={label}
      testID={testID}
    >
      <View style={[styles.circle, on && styles.circleOn]}>
        <Icon name={icon} size={26} color={on ? 'onBrand' : 'textPrimary'} />
      </View>
      <Text variant="footnote">{label}</Text>
    </Pressable>
  );
}

/** M09: what a supervisor is doing on this call, in the mode's tint. */
function SupervisorBanner({ mode }: { mode: InterventionMode }) {
  const styles = useStyles();
  const theme = useTheme();
  const tone = toneColors(theme.colors, MODE_TONE[mode]);
  return (
    <View style={[styles.banner, { backgroundColor: tone.bg }]} testID="supervisor-banner">
      <Text variant="footnote" weight="semibold" style={{ color: tone.fg }}>
        {agentAudienceCopy(mode)}
      </Text>
    </View>
  );
}

/** A buzz whenever a supervisor joins or changes mode, so the agent notices without looking. */
function useSupervisorHaptic(mode: InterventionMode | null) {
  useEffect(() => {
    if (mode) haptic.warning();
  }, [mode]);
}

/** M08: a ring shown in the app (Android lock screen, or a ring while Kora is open). */
function RingingControls() {
  const styles = useStyles();
  return (
    <View style={styles.ringing} testID="call-ringing">
      <RoundAction
        icon="endCall"
        label="Decline"
        style={styles.end}
        onPress={() => void rejectRing()}
        testID="ring-decline"
      />
      <RoundAction
        icon="voice"
        label="Answer"
        style={styles.answer}
        onPress={() => void answerRing()}
        testID="ring-answer"
      />
    </View>
  );
}

function RoundAction({
  icon,
  label,
  style,
  onPress,
  testID,
}: {
  icon: IconName;
  label: string;
  style: object;
  onPress: () => void;
  testID: string;
}) {
  const styles = useStyles();
  return (
    <View style={styles.control}>
      <Pressable
        onPress={() => {
          haptic.confirm();
          onPress();
        }}
        style={style}
        accessibilityRole="button"
        accessibilityLabel={label}
        testID={testID}
      >
        <Icon name={icon} size={30} color="onCritical" />
      </Pressable>
      <Text variant="footnote">{label}</Text>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  screen: {
    flex: 1,
    backgroundColor: t.colors.canvas,
    paddingHorizontal: t.sizes.gutter,
    justifyContent: 'space-between',
  },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: t.space.lg },
  banner: { borderRadius: t.radius.card, padding: t.space.md, marginTop: t.space.md },
  transcript: {
    height: 180,
    marginVertical: t.space.md,
    borderRadius: t.radius.card,
    backgroundColor: t.colors.surface,
    overflow: 'hidden',
  },
  head: { alignItems: 'center', gap: t.space.xs },
  endText: { textAlign: 'center' },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: t.space.xl,
    paddingHorizontal: t.space.lg,
  },
  control: { alignItems: 'center', gap: t.space.xs, width: 84 },
  disabled: { opacity: 0.4 },
  circle: {
    width: 68,
    height: 68,
    borderRadius: 34,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: t.colors.sunken,
  },
  circleOn: { backgroundColor: t.colors.brand },
  footer: { alignItems: 'center', gap: t.space.md },
  ringing: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-around',
    paddingBottom: t.space.xxl,
  },
  answer: {
    width: 76,
    height: 76,
    borderRadius: 38,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: t.colors.verified,
  },
  end: {
    width: 76,
    height: 76,
    borderRadius: 38,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: t.colors.critical,
  },
}));
