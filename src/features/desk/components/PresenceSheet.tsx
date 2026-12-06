import { Pressable, View } from 'react-native';

import { haptic } from '@/lib/haptics';
import { openNotificationSettings, usePermissionStep, usePushState } from '@/lib/push';
import { makeStyles } from '@/theme';
import { Icon, PresenceDot, Sheet, Text } from '@/ui';
import type { Presence as Dot } from '@/ui';

import type { Presence } from '../api';
import { needsPushFix, PRESENCE_OPTIONS, ringingLine, type PresenceStatus } from '../model';

const DOT: Record<string, Dot> = { available: 'available', away: 'away', offline: 'offline', busy: 'busy' };

/** MOB-SCR-10 presence: Available / Away / Offline, where it rings, and fix-it rows. */
export function PresenceSheet({
  visible,
  presence,
  onClose,
  onChoose,
}: {
  visible: boolean;
  presence: Presence | undefined;
  onClose: () => void;
  onChoose: (status: PresenceStatus) => void;
}) {
  const styles = useStyles();
  const step = usePermissionStep();
  const registered = usePushState((s) => s.registered);
  const status = presence?.status ?? 'offline';
  const ringing = status === 'offline' ? null : ringingLine(presence?.surfaces);
  const noPush = status === 'available' && (step === 'fix' || needsPushFix(presence?.surfaces, status) || !registered);

  return (
    <Sheet visible={visible} onClose={onClose} title="Your status" testID="presence-sheet">
      <View style={styles.body}>
        <View style={styles.group}>
          {PRESENCE_OPTIONS.map((option) => {
            const on = status === option.value;
            return (
              <Pressable
                key={option.value}
                onPress={() => {
                  haptic.selection();
                  onChoose(option.value);
                  onClose();
                }}
                style={styles.option}
                accessibilityRole="radio"
                accessibilityState={{ selected: on }}
                testID={`presence-${option.value}`}
              >
                <PresenceDot presence={DOT[option.value] ?? 'offline'} />
                <View style={styles.flex}>
                  <Text variant="body" weight="medium">
                    {option.label}
                  </Text>
                  <Text variant="footnote" color="textMuted">
                    {option.hint}
                  </Text>
                </View>
                {on ? <Icon name="check" size={18} color="brand" /> : null}
              </Pressable>
            );
          })}
        </View>
        {ringing ? (
          <Text variant="footnote" color="textSecondary" testID="presence-ringing">
            {ringing}
          </Text>
        ) : null}
        {noPush ? (
          <Pressable
            onPress={openNotificationSettings}
            style={styles.fix}
            accessibilityRole="button"
            testID="presence-fix-push"
          >
            <Icon name="warning" size={18} color="degraded" />
            <Text variant="footnote" style={styles.flex}>
              Notifications are off, so escalations ring only while Kora is open. Turn them on in Settings.
            </Text>
            <Icon name="chevronRight" size={14} color="textMuted" />
          </Pressable>
        ) : null}
      </View>
    </Sheet>
  );
}

const useStyles = makeStyles((t) => ({
  body: { gap: t.space.lg, padding: t.sizes.gutter, paddingBottom: t.space.xxl },
  group: { borderRadius: t.radius.card, overflow: 'hidden', backgroundColor: t.colors.surface },
  option: { flexDirection: 'row', alignItems: 'center', gap: t.space.md, padding: t.space.lg, minHeight: 56 },
  flex: { flex: 1 },
  fix: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space.sm,
    padding: t.space.md,
    borderRadius: t.radius.card,
    backgroundColor: t.colors.degradedBg,
  },
}));
