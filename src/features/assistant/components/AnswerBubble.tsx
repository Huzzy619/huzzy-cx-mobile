import { Linking, View } from 'react-native';

import { makeStyles } from '@/theme';
import { Text } from '@/ui/Text';

import { closeOpenMarks, parseMarkdown, type Span } from '../markdown';

function Inline({ items }: { items: Span[] }) {
  return items.map((span, index) => (
    <Text
      key={index}
      variant="body"
      weight={span.bold ? 'semibold' : undefined}
      mono={span.code}
      color={span.href ? 'brandText' : undefined}
      style={span.italic ? { fontStyle: 'italic' } : undefined}
      onPress={span.href ? () => void Linking.openURL(span.href!) : undefined}
    >
      {span.text}
    </Text>
  ));
}

/** Kora's text answer in a bubble, with its markdown drawn. */
export function AnswerBubble({ text, streaming = false }: { text: string; streaming?: boolean }) {
  const styles = useStyles();
  const blocks = parseMarkdown(streaming ? closeOpenMarks(text) : text);
  return (
    <View style={styles.bubble} testID="kora-answer">
      {blocks.map((block, index) => {
        if (block.kind === 'heading') {
          return (
            <Text key={index} variant="body" weight="semibold">
              <Inline items={block.spans} />
            </Text>
          );
        }
        if (block.kind === 'paragraph') {
          return (
            <Text key={index} variant="body">
              <Inline items={block.spans} />
            </Text>
          );
        }
        return (
          <View key={index} style={styles.list}>
            {block.items.map((item, i) => (
              <View key={i} style={styles.item}>
                <Text variant="body" color="textMuted" style={styles.marker}>
                  {block.kind === 'numbers' ? `${block.start + i}.` : '•'}
                </Text>
                <Text variant="body" style={styles.itemText}>
                  <Inline items={item} />
                </Text>
              </View>
            ))}
          </View>
        );
      })}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  bubble: {
    alignSelf: 'flex-start',
    maxWidth: '94%',
    gap: t.space.sm,
    backgroundColor: t.colors.surface,
    borderColor: t.colors.sunken,
    borderWidth: 1,
    borderRadius: t.radius.card,
    paddingHorizontal: t.space.md,
    paddingVertical: t.space.sm,
  },
  list: { gap: t.space.xs },
  item: { flexDirection: 'row', gap: t.space.xs },
  marker: { minWidth: 18 },
  itemText: { flex: 1 },
}));
