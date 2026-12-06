import { useState } from 'react';
import { ActivityIndicator, Pressable, TextInput, View } from 'react-native';

import { haptic } from '@/lib/haptics';
import { makeStyles, textStyle, useTheme } from '@/theme';
import { Icon, IconButton, Sheet, showActions, Text, toast } from '@/ui';

import type { LocalFile, Template } from '../api';
import { pickAttachment, type AttachSource } from '../attachments';

export type Outgoing = { body: string; templateName?: string | null; file?: LocalFile | null };

/**
 * MOB-CMP-21 composer. Inside the 24-hour window: text, quick replies, a photo or PDF. Outside it:
 * templates only, and the text box says why (S21). The draft is owned by the screen (encrypted).
 */
export function Composer({
  mode,
  draft,
  onDraft,
  templates,
  quickReplies,
  sending,
  onSend,
}: {
  mode: 'free' | 'template';
  draft: string;
  onDraft: (text: string) => void;
  templates: Template[];
  quickReplies: string[];
  sending: boolean;
  onSend: (outgoing: Outgoing) => void;
}) {
  const styles = useStyles();
  const theme = useTheme();
  const [file, setFile] = useState<LocalFile | null>(null);
  const [picking, setPicking] = useState(false);
  const [templateSheet, setTemplateSheet] = useState(false);
  const free = mode === 'free';
  const canSend = free && !sending && (draft.trim().length > 0 || !!file);

  async function attach(source: AttachSource) {
    setPicking(true);
    try {
      const picked = await pickAttachment(source);
      if (picked && 'error' in picked) toast({ kind: 'error', message: picked.error });
      else if (picked) setFile(picked);
    } finally {
      setPicking(false);
    }
  }

  function chooseAttachment() {
    showActions({
      title: 'Attach',
      actions: [
        { label: 'Take photo', onPress: () => void attach('camera') },
        { label: 'Choose photo', onPress: () => void attach('library') },
        { label: 'PDF document', onPress: () => void attach('pdf') },
      ],
    });
  }

  function send() {
    if (!canSend) return;
    haptic.confirm();
    onSend({ body: draft.trim(), file });
    setFile(null);
  }

  return (
    <View style={styles.wrap}>
      {free && quickReplies.length > 0 && !draft ? (
        <View style={styles.quick}>
          {quickReplies.map((reply) => (
            <Pressable key={reply} onPress={() => onDraft(reply)} style={styles.quickChip} accessibilityRole="button">
              <Text variant="footnote">{reply}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
      {file ? (
        <View style={styles.file} testID="composer-file">
          <Icon name={file.mimeType === 'application/pdf' ? 'document' : 'image'} size={16} color="textSecondary" />
          <Text variant="footnote" numberOfLines={1} style={styles.flex}>
            {file.name}
          </Text>
          <IconButton icon="close" accessibilityLabel="Remove attachment" onPress={() => setFile(null)} size={32} />
        </View>
      ) : null}
      <View style={styles.row}>
        {free ? (
          <IconButton
            icon="attach"
            accessibilityLabel="Attach a photo or PDF"
            onPress={chooseAttachment}
            disabled={picking || sending}
            testID="composer-attach"
          />
        ) : null}
        <IconButton
          icon="template"
          accessibilityLabel="Send a template"
          onPress={() => setTemplateSheet(true)}
          disabled={!templates.length || sending}
          testID="composer-template"
        />
        <TextInput
          value={draft}
          onChangeText={onDraft}
          editable={free}
          multiline
          placeholder={free ? 'Message' : 'Window closed · send a template'}
          placeholderTextColor={theme.colors.textMuted}
          selectionColor={theme.colors.brand}
          style={[styles.input, !free && styles.inputOff]}
          accessibilityLabel="Message"
          testID="composer-input"
        />
        {picking || sending ? (
          <ActivityIndicator style={styles.send} color={theme.colors.textMuted} />
        ) : (
          <IconButton icon="send" accessibilityLabel="Send" onPress={send} disabled={!canSend} testID="composer-send" />
        )}
      </View>
      <Sheet visible={templateSheet} onClose={() => setTemplateSheet(false)} title="Templates" testID="template-picker">
        <View style={styles.templates}>
          <Text variant="footnote" color="textMuted">
            Approved WhatsApp templates. They can be sent at any time, including outside the 24-hour window.
          </Text>
          {templates.map((template) => (
            <Pressable
              key={template.id}
              onPress={() => {
                setTemplateSheet(false);
                onSend({ body: '', templateName: template.name });
              }}
              style={styles.template}
              accessibilityRole="button"
              testID={`template-${template.name}`}
            >
              <Text variant="body" style={styles.flex}>
                {template.name.replace(/_/g, ' ')}
              </Text>
              <Text variant="caption" color="textMuted">
                {template.locale}
              </Text>
            </Pressable>
          ))}
        </View>
      </Sheet>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  wrap: {
    borderTopWidth: 1,
    borderTopColor: t.colors.borderSoft,
    backgroundColor: t.colors.surface,
    paddingHorizontal: t.space.sm,
    paddingVertical: t.space.sm,
    gap: t.space.sm,
  },
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: t.space.xs },
  input: {
    flex: 1,
    minHeight: 40,
    maxHeight: 140,
    paddingHorizontal: t.space.md,
    paddingVertical: t.space.sm,
    borderRadius: t.radius.control,
    backgroundColor: t.colors.sunken,
    color: t.colors.textPrimary,
    ...textStyle('body'),
  },
  inputOff: { opacity: 0.6 },
  send: { width: 44, height: 44 },
  quick: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space.xs },
  quickChip: {
    paddingHorizontal: t.space.md,
    paddingVertical: t.space.xs,
    borderRadius: t.radius.full,
    borderWidth: 1,
    borderColor: t.colors.border,
    minHeight: 32,
    justifyContent: 'center',
  },
  file: { flexDirection: 'row', alignItems: 'center', gap: t.space.sm, paddingHorizontal: t.space.sm },
  flex: { flex: 1 },
  templates: { gap: t.space.sm, padding: t.sizes.gutter, paddingBottom: t.space.xxl },
  template: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space.sm,
    padding: t.space.lg,
    borderRadius: t.radius.card,
    backgroundColor: t.colors.sunken,
    minHeight: 52,
  },
}));
