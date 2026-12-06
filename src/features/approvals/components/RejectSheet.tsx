import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { makeStyles } from '@/theme';
import { Button, Input, Sheet, Text } from '@/ui';

import { REJECT_REASONS } from '../model';

/** Why it's rejected: a few common reasons, or the approver's own words. */
export function RejectSheet({
  visible,
  title,
  busy,
  onClose,
  onReject,
}: {
  visible: boolean;
  title: string;
  busy: boolean;
  onClose: () => void;
  onReject: (reason: string) => void;
}) {
  const styles = useStyles();
  const [choice, setChoice] = useState<string>(REJECT_REASONS[0]);
  const [note, setNote] = useState('');
  const reason = note.trim() || choice;

  return (
    <Sheet visible={visible} onClose={onClose} title={`Reject ${title}?`} testID="reject-sheet">
      <Text variant="footnote" color="textSecondary">
        It stops here and nothing is sent. The person who asked sees your reason.
      </Text>
      <View style={styles.chips}>
        {REJECT_REASONS.map((option) => {
          const selected = !note.trim() && option === choice;
          return (
            <Pressable
              key={option}
              onPress={() => setChoice(option)}
              style={[styles.chip, selected && styles.selected]}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
            >
              <Text variant="footnote" color={selected ? 'onBrand' : 'textPrimary'}>
                {option}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <Input label="Or say why" value={note} onChangeText={setNote} maxLength={500} placeholder="Optional" />
      <Button
        title="Reject"
        variant="critical"
        loading={busy}
        disabled={busy}
        onPress={() => onReject(reason)}
        testID="reject-confirm"
      />
    </Sheet>
  );
}

const useStyles = makeStyles((t) => ({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space.sm, marginVertical: t.space.md },
  chip: {
    paddingHorizontal: t.space.md,
    paddingVertical: t.space.sm,
    borderRadius: t.radius.full,
    backgroundColor: t.colors.sunken,
  },
  selected: { backgroundColor: t.colors.brand },
}));
