import { View } from 'react-native';

import { makeStyles } from '@/theme';
import { Icon, Text, type IconName } from '@/ui';

import { MODEL_ROLE_LABEL, modelUsageRows, type ModelRole } from '../usage';

const ROLE_ICON: Record<ModelRole, IconName> = {
  llm: 'brain',
  tts: 'speaker',
  stt: 'waveform',
  other: 'cpu',
};

/** "Models used": which language model, voice and transcription the call ran on. */
export function ModelsUsed({ usage }: { usage: Record<string, unknown> | null | undefined }) {
  const styles = useStyles();
  const rows = modelUsageRows(usage);
  if (rows.length === 0) return null;
  return (
    <View style={styles.card} testID="models-used">
      <Text variant="footnote" weight="semibold" color="textMuted" accessibilityRole="header">
        MODELS USED
      </Text>
      {rows.map((row, index) => (
        <View key={index} style={styles.row}>
          <Icon name={ROLE_ICON[row.role]} size={18} color="textMuted" />
          <View style={styles.flex}>
            <Text variant="caption" color="textMuted">
              {MODEL_ROLE_LABEL[row.role]}
            </Text>
            <Text variant="body" weight="medium">
              {row.provider ? `${row.model} · ${row.provider}` : row.model}
            </Text>
            {row.detail ? (
              <Text variant="caption" color="textMuted" tabular>
                {row.detail}
              </Text>
            ) : null}
          </View>
        </View>
      ))}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  card: { gap: t.space.md, padding: t.space.lg, borderRadius: t.radius.card, backgroundColor: t.colors.surface },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: t.space.md },
  flex: { flex: 1, gap: t.space.xxs },
}));
