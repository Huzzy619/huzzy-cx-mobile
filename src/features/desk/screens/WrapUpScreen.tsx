import { useQueryClient } from '@tanstack/react-query';
import { Stack, useNavigation, usePreventRemove, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, TextInput, View } from 'react-native';

import { ApiError } from '@/api';
import { qk } from '@/api/query-keys';
import { usePrivateScreen } from '@/lib/privacy';
import { haptic } from '@/lib/haptics';
import { makeStyles, textStyle, useTheme } from '@/theme';
import { Button, confirmAction, Icon, ProvenanceLabel, Section, SkeletonRow, Text, toast } from '@/ui';
import { useSession } from '@/stores/session';

import { useDispositions, useWrapUpSuggestion, wrapUp } from '../api';
import { useDraft, type WrapUpDraft } from '../drafts';
import { suggestedDisposition } from '../model';

const EMPTY: WrapUpDraft = { code: null, notes: '', aiNotes: false };

/**
 * MOB-SCR-13 wrap-up: the outcome (AI suggestion preselected and marked), notes (AI draft marked
 * until edited), saved as an encrypted draft so a kill loses nothing; leaving asks first.
 */
export function WrapUpScreen({ interactionId }: { interactionId: string }) {
  usePrivateScreen(`wrapup-${interactionId}`);
  const styles = useStyles();
  const theme = useTheme();
  const router = useRouter();
  const navigation = useNavigation();
  const client = useQueryClient();
  const org = useSession((s) => s.principal?.organisationId ?? '');
  const dispositions = useDispositions();
  const suggestion = useWrapUpSuggestion(interactionId);
  const draft = useDraft<WrapUpDraft>('wrapup', interactionId, EMPTY);
  const [saving, setSaving] = useState(false);
  // Set after a successful save: lifts the leave guard, then an effect navigates away.
  const [done, setDone] = useState(false);

  const options = dispositions.data ?? [];
  const aiCode = suggestedDisposition(suggestion.data?.disposition_draft, options);
  const aiNotes = suggestion.data?.summary || suggestion.data?.executive_summary || '';
  const value = draft.value;

  // First visit with no saved draft: preselect the AI outcome and offer its notes.
  const seeded = useRef(false);
  useEffect(() => {
    if (seeded.current || !draft.ready || draft.restored || suggestion.isPending || dispositions.isPending) return;
    seeded.current = true;
    if (aiCode || aiNotes) draft.update({ code: aiCode, notes: aiNotes, aiNotes: !!aiNotes });
  }, [draft, aiCode, aiNotes, suggestion.isPending, dispositions.isPending]);

  const dirty = !!value.code || !!value.notes.trim();
  usePreventRemove(dirty && !done, ({ data }) => {
    confirmAction({
      title: 'Leave wrap-up?',
      message: 'Your outcome and notes are kept as a draft on this phone.',
      confirmLabel: 'Leave',
      destructive: false,
      onConfirm: () => navigation.dispatch(data.action),
    });
  });

  useEffect(() => {
    if (done) router.dismissTo('/desk');
  }, [done, router]);

  async function submit() {
    if (!value.code) return;
    setSaving(true);
    try {
      await wrapUp({ interactionId, code: value.code, notes: value.notes.trim() });
      haptic.confirm();
      await draft.clear();
      void client.invalidateQueries({ queryKey: qk.interactions(org) });
      toast({ kind: 'success', message: 'Wrapped up' });
      setDone(true);
    } catch (error) {
      toast({
        kind: 'error',
        message: error instanceof ApiError ? error.message : 'Wrap-up was not saved. Try again.',
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <Stack.Screen options={{ title: 'Wrap up' }} />
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          {draft.restored ? (
            <Text variant="footnote" color="textMuted" testID="wrapup-restored">
              Draft restored
            </Text>
          ) : null}
          <Section title="Outcome">
            {dispositions.isPending ? (
              <SkeletonRow />
            ) : (
              <View style={styles.group}>
                {options.map((option) => {
                  const on = value.code === option.code;
                  return (
                    <Pressable
                      key={option.code}
                      onPress={() => {
                        haptic.selection();
                        draft.update({ ...value, code: option.code });
                      }}
                      style={styles.option}
                      accessibilityRole="radio"
                      accessibilityState={{ selected: on }}
                      testID={`wrapup-code-${option.code}`}
                    >
                      <Text variant="body" style={styles.flex}>
                        {option.label}
                      </Text>
                      {option.code === aiCode ? <ProvenanceLabel kind="ai" /> : null}
                      {on ? <Icon name="check" size={18} color="brand" /> : null}
                    </Pressable>
                  );
                })}
              </View>
            )}
          </Section>
          <Section title="Notes">
            <View style={styles.notesHead}>
              {value.aiNotes ? <ProvenanceLabel kind="ai" /> : null}
              {value.aiNotes ? (
                <Text variant="caption" color="textMuted">
                  Drafted by AI. Edit before saving.
                </Text>
              ) : null}
            </View>
            <TextInput
              value={value.notes}
              onChangeText={(notes) => draft.update({ ...value, notes, aiNotes: false })}
              multiline
              placeholder="What happened and what's next"
              placeholderTextColor={theme.colors.textMuted}
              style={styles.notes}
              accessibilityLabel="Wrap-up notes"
              testID="wrapup-notes"
            />
          </Section>
          <Button
            title="Save wrap-up"
            onPress={() => void submit()}
            disabled={!value.code}
            loading={saving}
            testID="wrapup-save"
          />
        </ScrollView>
      </KeyboardAvoidingView>
    </>
  );
}

const useStyles = makeStyles((t) => ({
  flex: { flex: 1 },
  content: { padding: t.sizes.gutter, gap: t.space.xl, paddingBottom: t.space.huge },
  group: { borderRadius: t.radius.card, overflow: 'hidden', backgroundColor: t.colors.surface },
  option: { flexDirection: 'row', alignItems: 'center', gap: t.space.sm, padding: t.space.lg, minHeight: 52 },
  notesHead: { flexDirection: 'row', alignItems: 'center', gap: t.space.xs, marginBottom: t.space.xs },
  notes: {
    minHeight: 140,
    padding: t.space.md,
    borderRadius: t.radius.control,
    backgroundColor: t.colors.sunken,
    color: t.colors.textPrimary,
    ...textStyle('body'),
    textAlignVertical: 'top',
  },
}));
