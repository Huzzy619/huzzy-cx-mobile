import { Platform, Pressable, View } from 'react-native';

import { haptic } from '@/lib/haptics';
import { makeStyles } from '@/theme';
import { Icon, Text, toast } from '@/ui';
import type { IconName } from '@/ui';

import { showRoutePicker, toggleHold, toggleMute, toggleSpeaker, useCall } from '../manager';

/** The in-call buttons. Transfer is offered only when the screen passes `onTransfer`. */
export function CallControls({ onOpenKeypad, onTransfer }: { onOpenKeypad: () => void; onTransfer?: () => void }) {
  const styles = useStyles();
  const call = useCall();

  async function hold() {
    haptic.confirm();
    const result = await toggleHold();
    if (!result.ok) toast({ kind: 'error', message: 'Hold did not change. Try again.' });
    else if (result.holdAudio === false && !call.onHold)
      toast({ kind: 'info', message: 'On hold. The customer hears silence: hold music is unavailable.' });
  }

  return (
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
        onPress={onOpenKeypad}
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
      {onTransfer ? (
        <Control
          icon="transfer"
          label="Transfer"
          onPress={onTransfer}
          disabled={call.phase !== 'active'}
          testID="call-transfer"
        />
      ) : null}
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

const useStyles = makeStyles((t) => ({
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
}));
