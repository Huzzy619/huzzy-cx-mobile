import { useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { useRouter } from 'expo-router';
import Svg, { Polyline, Rect } from 'react-native-svg';

import { formatDate, formatDateTime, formatDuration, humanize } from '@/core/format';
import { haptic } from '@/lib/haptics';
import { makeStyles, useTheme, type Theme } from '@/theme';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { Icon } from '@/ui/Icon';
import type { IconName } from '@/ui/icons';
import { ListRow } from '@/ui/ListRow';
import { Badge, StatusBadge } from '@/ui/Badge';
import { Text } from '@/ui/Text';

import type {
  AgentCardProps,
  BillingSummaryProps,
  CalloutProps,
  ChartProps,
  ChoiceChipsProps,
  ConfirmCardProps,
  DataTableProps,
  InteractionCardProps,
  TranscriptExcerptProps,
  InteractionListProps,
  MarkdownProps,
  MetricCardProps,
  QueueStatusProps,
  StackProps,
  StatRowProps,
} from '../catalog/schema';
import { useProvenanceStore } from '../provenance';
import { conversationsHref, recordHref, replayHref } from '../records';
import { useLiveQueue } from './LiveCallCard';

export { LiveCallCard } from './LiveCallCard';

/**
 * Native versions of the Ask Kora catalog components (ASK-UI, AK04). Their props come from the shared
 * catalog schema; the web has the same set in kora-components.tsx. On a phone, rows replace tables
 * (MOB-CMP-05) and every record opens its own screen.
 */

export function Stack({ gap = 'md', children }: StackProps & { children?: ReactNode }) {
  const theme = useTheme();
  const size = { sm: theme.space.sm, md: theme.space.md, lg: theme.space.lg }[gap];
  return <View style={{ gap: size }}>{children}</View>;
}

/** Opens "How I got this" under the answer with this figure's lookup marked (ASK-UI-05). */
export function SourceLink({ source }: { source?: string }) {
  const setFocus = useProvenanceStore((state) => state.setFocus);
  if (!source) return null;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => setFocus(source)}
      hitSlop={8}
      style={{ alignSelf: 'flex-start' }}
      testID="kora-source-link"
    >
      <Text variant="caption" color="textMuted">
        How I got this
      </Text>
    </Pressable>
  );
}

// Figures -------------------------------------------------------------------

const TREND_WORD = { up: 'up', down: 'down', flat: 'no change' } as const;

function deltaColor(trend?: MetricCardProps['trend'], good?: boolean) {
  if (good === true) return 'verified';
  if (good === false) return 'critical';
  if (trend === 'up') return 'verified';
  if (trend === 'down') return 'critical';
  return 'textMuted';
}

function describeMetric({ label, value, delta, trend, caption }: Omit<MetricCardProps, 'source'>) {
  const change = delta ? `${delta}${trend ? ` (${TREND_WORD[trend]})` : ''}` : null;
  return [label, value, change, caption].filter(Boolean).join(', ');
}

function Metric(metric: Omit<MetricCardProps, 'source'>) {
  const styles = useStyles();
  const { label, value, delta, trend, good, caption } = metric;
  return (
    <View style={styles.metric} accessible accessibilityLabel={describeMetric(metric)}>
      <Text variant="footnote" color="textMuted" numberOfLines={1}>
        {label}
      </Text>
      <Text variant="title" tabular numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      {delta ? (
        <Text variant="caption" weight="semibold" color={deltaColor(trend, good)} tabular>
          {delta}
        </Text>
      ) : null}
      {caption ? (
        <Text variant="caption" color="textMuted" numberOfLines={2}>
          {caption}
        </Text>
      ) : null}
    </View>
  );
}

export function MetricCard({ source, ...metric }: MetricCardProps) {
  const styles = useStyles();
  return (
    <Card style={styles.card} testID="kora-metric-card">
      <Metric {...metric} />
      <SourceLink source={source} />
    </Card>
  );
}

/** Two figures a line, so they stay readable on a phone. */
export function StatRow({ items, source }: StatRowProps) {
  const styles = useStyles();
  return (
    <Card style={styles.card} testID="kora-stat-row">
      <View style={styles.grid}>
        {items.map((item) => (
          <View key={item.label} style={styles.half}>
            <Metric {...item} />
          </View>
        ))}
      </View>
      <SourceLink source={source} />
    </Card>
  );
}

// Charts ------------------------------------------------------------------------

const CHART_WIDTH = 300;
const CHART_HEIGHT = 120;
const PAD = 4;

function seriesColors(theme: Theme): string[] {
  return [theme.colors.brand, theme.colors.info, theme.colors.ai, theme.colors.verified];
}

export function formatValue(value: number | null | undefined, unit?: string) {
  if (value == null) return '—';
  const text = Number.isInteger(value) ? value.toLocaleString() : value.toFixed(1);
  return unit === '%' ? `${text}%` : text;
}

/** A screen reader hears the values, not the drawing. */
function describeChart({ title, unit, series }: ChartProps): string {
  const values = series.map(
    (line) => `${line.name}: ${line.points.map((point) => `${point.x} ${formatValue(point.y, unit)}`).join(', ')}`,
  );
  return [title, ...values].join('. ');
}

/** Runs of indexes with a value: a line has a gap where a value is missing. */
export function segments(values: (number | null)[]): number[][] {
  const runs: number[][] = [];
  let run: number[] = [];
  values.forEach((value, index) => {
    if (value == null) {
      if (run.length) runs.push(run);
      run = [];
    } else {
      run.push(index);
    }
  });
  if (run.length) runs.push(run);
  return runs;
}

/** One row per category, so long labels stay readable. */
function CategoryBars({ series, unit }: Pick<ChartProps, 'series' | 'unit'>) {
  const theme = useTheme();
  const styles = useStyles();
  const colors = seriesColors(theme);
  const labels = series[0]?.points.map((point) => point.x) ?? [];
  const max = Math.max(1, ...series.flatMap((line) => line.points.map((point) => point.y ?? 0)));
  return (
    <View style={styles.bars}>
      {labels.map((label, index) => (
        <View key={label} style={styles.barRow}>
          {series.map((line, lineIndex) => {
            const value = line.points[index]?.y ?? null;
            return (
              <View key={line.name} style={styles.barGroup}>
                <View style={styles.barHead}>
                  <Text variant="footnote" numberOfLines={1} style={styles.flex}>
                    {lineIndex === 0 ? label : ''}
                  </Text>
                  <Text variant="footnote" weight="semibold" tabular>
                    {formatValue(value, unit)}
                  </Text>
                </View>
                <View style={styles.track}>
                  <View
                    style={[
                      styles.fill,
                      {
                        width: `${value == null ? 0 : Math.max((value / max) * 100, 2)}%`,
                        backgroundColor: colors[lineIndex % colors.length],
                      },
                    ]}
                  />
                </View>
              </View>
            );
          })}
        </View>
      ))}
    </View>
  );
}

/** Lines over time, with gaps for missing values, or stacked columns for parts of a whole. */
function PlotOverTime({ kind, series }: Pick<ChartProps, 'kind' | 'series'>) {
  const theme = useTheme();
  const colors = seriesColors(theme);
  const count = Math.max(1, ...series.map((line) => line.points.length));
  const slot = CHART_WIDTH / count;
  const totals = Array.from({ length: count }, (_, index) =>
    series.reduce((sum, line) => sum + (line.points[index]?.y ?? 0), 0),
  );
  const max = Math.max(
    1,
    ...(kind === 'stacked' ? totals : series.flatMap((line) => line.points.map((point) => point.y ?? 0))),
  );
  const y = (value: number) => CHART_HEIGHT - PAD - (value / max) * (CHART_HEIGHT - 2 * PAD);

  return (
    <Svg width="100%" height={CHART_HEIGHT} viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`}>
      {kind === 'stacked'
        ? totals.map((_, index) => {
            let base = 0;
            return series.map((line, lineIndex) => {
              const value = line.points[index]?.y ?? 0;
              const top = base + value;
              const rect = (
                <Rect
                  key={`${line.name}-${index}`}
                  x={slot * index + slot * 0.15}
                  y={y(top)}
                  width={slot * 0.7}
                  height={y(base) - y(top)}
                  fill={colors[lineIndex % colors.length]}
                />
              );
              base = top;
              return rect;
            });
          })
        : series.flatMap((line, lineIndex) =>
            segments(line.points.map((point) => point.y)).map((run) => (
              <Polyline
                key={`${line.name}-${run[0]}`}
                points={run.map((index) => `${slot * index + slot / 2},${y(line.points[index].y ?? 0)}`).join(' ')}
                fill="none"
                stroke={colors[lineIndex % colors.length]}
                strokeWidth={run.length === 1 ? 4 : 2}
                strokeLinecap="round"
              />
            )),
          )}
    </Svg>
  );
}

/** The chart's values as rows: the same numbers, readable and copyable. */
function ChartTable({ unit, series }: Pick<ChartProps, 'unit' | 'series'>) {
  const styles = useStyles();
  const labels = series[0]?.points.map((point) => point.x) ?? [];
  return (
    <View testID="kora-chart-table">
      <View style={styles.tableRow}>
        <Text variant="caption" weight="semibold" color="textMuted" style={styles.flex}>
          {' '}
        </Text>
        {series.map((line) => (
          <Text key={line.name} variant="caption" weight="semibold" color="textMuted" align="right" style={styles.flex}>
            {line.name}
          </Text>
        ))}
      </View>
      {labels.map((label, index) => (
        <View key={label} style={styles.tableRow}>
          <Text variant="footnote" numberOfLines={1} style={styles.flex}>
            {label}
          </Text>
          {series.map((line) => (
            <Text key={line.name} variant="footnote" tabular align="right" style={styles.flex}>
              {formatValue(line.points[index]?.y, unit)}
            </Text>
          ))}
        </View>
      ))}
    </View>
  );
}

export function Chart(props: ChartProps) {
  const { title, kind, unit, series, source } = props;
  const theme = useTheme();
  const styles = useStyles();
  const colors = seriesColors(theme);
  const [asTable, setAsTable] = useState(false);

  return (
    <Card style={styles.card} testID="kora-chart">
      <View style={styles.row}>
        <Text variant="bodyLg" weight="semibold" style={styles.flex}>
          {title}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ selected: asTable }}
          onPress={() => {
            haptic.selection();
            setAsTable((value) => !value);
          }}
          hitSlop={8}
          testID="kora-chart-toggle"
        >
          <Text variant="footnote" color="brandText">
            {asTable ? 'Show chart' : 'Show table'}
          </Text>
        </Pressable>
      </View>
      {asTable ? (
        <ChartTable unit={unit} series={series} />
      ) : (
        <View accessible accessibilityLabel={describeChart(props)} testID={`kora-chart-${kind}`}>
          {kind === 'bar' ? <CategoryBars series={series} unit={unit} /> : <PlotOverTime kind={kind} series={series} />}
        </View>
      )}
      {series.length > 1 && !asTable ? (
        <View style={styles.row}>
          {series.map((line, index) => (
            <View key={line.name} style={styles.legend}>
              <View style={[styles.swatch, { backgroundColor: colors[index % colors.length] }]} />
              <Text variant="caption">{line.name}</Text>
            </View>
          ))}
        </View>
      ) : null}
      <SourceLink source={source} />
    </Card>
  );
}

// Tables -------------------------------------------------------------------------

function cellText(value: string | number | null | undefined) {
  if (value == null) return '—';
  return typeof value === 'number' ? value.toLocaleString() : value;
}

/** A row per record: the first column is the title, the rest read "Label value" beneath it. */
export function DataTable({ title, columns, rows, rowLink, totalCount, source }: DataTableProps) {
  const styles = useStyles();
  const router = useRouter();
  const [first, ...rest] = columns;
  return (
    <Card style={styles.card} testID="kora-data-table">
      {title ? (
        <Text variant="bodyLg" weight="semibold">
          {title}
        </Text>
      ) : null}
      <View>
        {rows.map((row, index) => {
          const id = rowLink ? row[rowLink.key] : null;
          const opens = rowLink && id != null ? recordHref(rowLink.type, String(id)) : null;
          return (
            <ListRow
              key={index}
              title={String(cellText(row[first.key]))}
              subtitle={rest.map((column) => `${column.label} ${cellText(row[column.key])}`).join(' · ')}
              chevron={Boolean(opens)}
              onPress={opens ? () => router.push(opens) : undefined}
              separator={index < rows.length - 1}
              testID="kora-table-row"
            />
          );
        })}
      </View>
      {totalCount != null && totalCount > rows.length ? (
        <Text variant="caption" color="textMuted">
          Showing {rows.length.toLocaleString()} of {totalCount.toLocaleString()}
        </Text>
      ) : null}
      <SourceLink source={source} />
    </Card>
  );
}

// Text ------------------------------------------------------------------------------

/** Paragraphs, **bold** and "- " bullets. Anything else stays plain text. */
export function Markdown({ text }: MarkdownProps) {
  const styles = useStyles();
  const blocks = text.split(/\n{2,}/).map((block) => block.split('\n'));
  return (
    <View style={styles.markdown} testID="kora-markdown">
      {blocks.map((lines, index) =>
        lines.every((line) => line.startsWith('- ')) ? (
          <View key={index} style={styles.markdown}>
            {lines.map((line, i) => (
              <Text key={i} variant="body">
                {'•  '}
                {inline(line.slice(2))}
              </Text>
            ))}
          </View>
        ) : (
          <Text key={index} variant="body">
            {inline(lines.join('\n'))}
          </Text>
        ),
      )}
    </View>
  );
}

function inline(text: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, index) =>
    part.startsWith('**') && part.endsWith('**') && part.length > 4 ? (
      <Text key={index} variant="body" weight="semibold">
        {part.slice(2, -2)}
      </Text>
    ) : (
      part
    ),
  );
}

const CALLOUT: Record<CalloutProps['tone'], { icon: IconName; background: 'infoBg' | 'degradedBg' | 'sunken' }> = {
  info: { icon: 'info', background: 'infoBg' },
  warning: { icon: 'warning', background: 'degradedBg' },
  limit: { icon: 'lock', background: 'sunken' },
};

export function Callout({ tone, text }: CalloutProps) {
  const theme = useTheme();
  const styles = useStyles();
  const { icon, background } = CALLOUT[tone];
  return (
    <View
      style={[styles.callout, { backgroundColor: theme.colors[background] }]}
      accessible
      accessibilityRole={tone === 'warning' ? 'alert' : 'text'}
      testID="kora-callout"
    >
      <Icon name={icon} size={16} color={tone === 'warning' ? 'degraded' : 'textSecondary'} />
      <Text variant="footnote" style={styles.flex}>
        {text}
      </Text>
    </View>
  );
}

// Records ---------------------------------------------------------------------------

function interactionTitle({ customer, channel, direction }: InteractionCardProps) {
  const who = customer || 'Unknown customer';
  return `${who} · ${humanize(channel)}${direction ? ` ${direction}` : ''}`;
}

function InteractionRow({ separator, ...props }: InteractionCardProps & { separator?: boolean }) {
  const router = useRouter();
  const { interactionId, status, queue, startedAt, disposition } = props;
  return (
    <ListRow
      title={interactionTitle(props)}
      subtitle={[formatDateTime(startedAt), queue, disposition ? humanize(disposition) : null]
        .filter(Boolean)
        .join(' · ')}
      trailing={<StatusBadge status={status} />}
      chevron
      onPress={() => router.push(recordHref('interaction', interactionId))}
      separator={separator}
      testID="kora-interaction"
    />
  );
}

export function InteractionCard(props: InteractionCardProps) {
  const styles = useStyles();
  return (
    <Card style={styles.card} testID="kora-interaction-card">
      <InteractionRow {...props} separator={false} />
      {props.summary ? (
        <Text variant="footnote" color="textMuted">
          {props.summary}
        </Text>
      ) : null}
    </Card>
  );
}

export function InteractionList({ title, items, totalCount, view, source }: InteractionListProps) {
  const styles = useStyles();
  const router = useRouter();
  const total = totalCount ?? items.length;
  return (
    <Card style={styles.card} testID="kora-interaction-list">
      {title ? (
        <Text variant="bodyLg" weight="semibold">
          {title}
        </Text>
      ) : null}
      <View>
        {items.map((item, index) => (
          <InteractionRow key={item.interactionId} {...item} separator={index < items.length - 1} />
        ))}
      </View>
      <View style={styles.row}>
        <Pressable
          accessibilityRole="link"
          onPress={() => router.push(conversationsHref(view ?? 'all'))}
          hitSlop={8}
          style={styles.flex}
          testID="kora-interaction-all"
        >
          <Text variant="footnote" color="brandText">
            {total > items.length ? `Show all ${total.toLocaleString()} in Conversations` : 'Open Conversations'}
          </Text>
        </Pressable>
        <SourceLink source={source} />
      </View>
    </Card>
  );
}

/** "1:05" for a time into a call. */
function clock(seconds: number) {
  const whole = Math.floor(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}

/** Lines of what was said, cited as [n]; a call plays from where it starts (ASK-CI-40). */
export function TranscriptExcerpt({
  interactionId,
  customer,
  channel,
  startedAt,
  lines,
  highlight,
  startSeconds,
  citation,
  source,
}: TranscriptExcerptProps) {
  const styles = useStyles();
  const router = useRouter();
  const playable = channel === 'voice' && startSeconds != null;
  return (
    <Card style={styles.card} testID="kora-transcript-excerpt">
      <Pressable
        accessibilityRole="link"
        onPress={() => router.push(recordHref('interaction', interactionId))}
        style={styles.row}
      >
        {citation != null ? (
          <Text variant="caption" weight="semibold" color="textMuted" testID="kora-citation">
            [{citation}]
          </Text>
        ) : null}
        <Text variant="footnote" weight="semibold" numberOfLines={1} style={styles.flex}>
          {[customer || 'Unknown customer', humanize(channel), startedAt ? formatDateTime(startedAt) : null]
            .filter(Boolean)
            .join(' · ')}
        </Text>
      </Pressable>
      <View style={styles.quote}>
        {lines.map((line, index) => (
          <Text key={index} variant="footnote" style={index === highlight ? styles.matched : undefined}>
            {line.speaker ? (
              <Text variant="footnote" weight="semibold" color="textMuted">
                {line.speaker}:{' '}
              </Text>
            ) : null}
            {line.text}
          </Text>
        ))}
      </View>
      <View style={styles.row}>
        {playable ? (
          <Pressable
            accessibilityRole="link"
            accessibilityLabel={`Play from ${clock(startSeconds)}`}
            onPress={() => {
              haptic.selection();
              router.push(replayHref(interactionId, startSeconds));
            }}
            hitSlop={8}
            style={[styles.row, styles.flex]}
            testID="kora-play-from-here"
          >
            <Icon name="play" size={12} color="brandText" />
            <Text variant="footnote" color="brandText">
              Play from {clock(startSeconds)}
            </Text>
          </Pressable>
        ) : (
          <View style={styles.flex} />
        )}
        <SourceLink source={source} />
      </View>
    </Card>
  );
}

export function AgentCard({ agentId, name, team, status, languages, source }: AgentCardProps) {
  const styles = useStyles();
  const router = useRouter();
  return (
    <Card style={styles.card} testID="kora-agent-card">
      <ListRow
        title={name}
        subtitle={[team, status ? humanize(status) : null, languages?.length ? languages.join(', ') : null]
          .filter(Boolean)
          .join(' · ')}
        chevron
        onPress={() => router.push(recordHref('agent', agentId))}
        separator={false}
      />
      <SourceLink source={source} />
    </Card>
  );
}

function Facts({ facts }: { facts: [string, string][] }) {
  const styles = useStyles();
  return (
    <View>
      {facts.map(([term, value]) => (
        <View key={term} style={styles.fact}>
          <Text variant="footnote" color="textMuted" style={styles.flex}>
            {term}
          </Text>
          <Text variant="footnote" tabular>
            {value}
          </Text>
        </View>
      ))}
    </View>
  );
}

export function QueueStatus(props: QueueStatusProps) {
  const styles = useStyles();
  const router = useRouter();
  const { queueId, name, contactCentre, routing, maxWaitSeconds, overflow, active, source } = props;
  const now = useLiveQueue(props);
  const facts: [string, string][] = [];
  if (now.waiting != null) facts.push(['Waiting', now.waiting.toLocaleString()]);
  if (now.longestWaitSeconds != null) facts.push(['Longest wait', formatDuration(now.longestWaitSeconds)]);
  if (now.slaPct != null) facts.push(['Service level', `${now.slaPct}%`]);
  if (now.abandonedToday != null) facts.push(['Abandoned today', now.abandonedToday.toLocaleString()]);
  if (props.agentsAvailable != null) facts.push(['Agents available', props.agentsAvailable.toLocaleString()]);
  if (contactCentre) facts.push(['Contact centre', contactCentre]);
  if (routing) facts.push(['Routing', humanize(routing)]);
  if (maxWaitSeconds != null) facts.push(['Max wait', formatDuration(maxWaitSeconds)]);
  if (overflow) facts.push(['Overflow to', overflow]);
  return (
    <Card style={styles.card} testID="kora-queue-status">
      <ListRow
        title={name}
        trailing={
          active === false ? (
            <StatusBadge status="paused" label="Paused" />
          ) : props.live ? (
            <View testID="kora-queue-live">
              <Badge tone="critical" label="Live" />
            </View>
          ) : undefined
        }
        chevron
        onPress={() => router.push(recordHref('queue', queueId))}
        separator={false}
      />
      <Facts facts={facts} />
      <SourceLink source={source} />
    </Card>
  );
}

export function BillingSummary({ balance, burnPerDay, runOutDate, topUsers, source }: BillingSummaryProps) {
  const styles = useStyles();
  return (
    <Card style={styles.card} testID="kora-billing-summary">
      <Text variant="footnote" color="textMuted">
        Wallet balance
      </Text>
      <Text variant="metric" tabular numberOfLines={1} adjustsFontSizeToFit>
        {balance}
      </Text>
      {burnPerDay ? (
        <Text variant="footnote" color="textMuted">
          Spending about {burnPerDay} a day
        </Text>
      ) : null}
      {runOutDate ? <Text variant="footnote">Runs out around {formatDate(runOutDate)}</Text> : null}
      {topUsers?.length ? <Facts facts={topUsers.map((user) => [user.label, user.value])} /> : null}
      <SourceLink source={source} />
    </Card>
  );
}

// Clarifying questions -------------------------------------------------------------

/** Options to pick from. Live when Ask Kora asked through the `choose` tool; afterwards it shows the pick. */
export function ChoiceChips({
  question,
  options,
  multi,
  onChoose,
  chosen,
}: ChoiceChipsProps & { onChoose?: (values: string[]) => void; chosen?: string[] }) {
  const styles = useStyles();
  const [picked, setPicked] = useState<string[]>([]);
  const done = chosen !== undefined || !onChoose;
  const selected = chosen ?? picked;
  const toggle = (value: string) => {
    haptic.selection();
    if (!multi) return onChoose?.([value]);
    setPicked((current) => (current.includes(value) ? current.filter((item) => item !== value) : [...current, value]));
  };
  return (
    <View style={styles.choices} accessibilityLabel={question ?? 'Choose an option'} testID="kora-choice-chips">
      {question ? <Text variant="body">{question}</Text> : null}
      <View style={styles.chips}>
        {options.map((option) => {
          const on = selected.includes(option.value);
          return (
            <Pressable
              key={option.value}
              accessibilityRole={multi ? 'checkbox' : 'button'}
              accessibilityState={{ selected: on, checked: multi ? on : undefined, disabled: done }}
              disabled={done}
              onPress={() => toggle(option.value)}
              style={[styles.chip, on && styles.chipOn, done && !on && styles.chipDone]}
              testID={`kora-choice-${option.value}`}
            >
              <Text variant="footnote" weight={on ? 'semibold' : undefined} color={on ? 'brandText' : 'textPrimary'}>
                {option.label}
              </Text>
            </Pressable>
          );
        })}
        {multi && !done ? (
          <Button title="Done" disabled={!picked.length} onPress={() => onChoose?.(picked)} testID="kora-choice-done" />
        ) : null}
      </View>
    </View>
  );
}

/** A yes or no question, asked through the `confirm` tool. */
export function ConfirmCard({
  question,
  confirmLabel,
  danger,
  onAnswer,
  answer,
}: ConfirmCardProps & { onAnswer?: (yes: boolean) => void; answer?: boolean }) {
  const styles = useStyles();
  const done = answer !== undefined || !onAnswer;
  return (
    <Card style={styles.card} testID="kora-confirm-card">
      <Text variant="body">{question}</Text>
      {answer !== undefined ? (
        <Text variant="footnote" color="textMuted">
          {answer ? (confirmLabel ?? 'Yes') : 'No'}
        </Text>
      ) : (
        <View style={styles.row}>
          <Button
            title={confirmLabel ?? 'Yes'}
            variant={danger ? 'critical' : 'primary'}
            confirm
            disabled={done}
            onPress={() => onAnswer?.(true)}
            testID="kora-confirm-yes"
          />
          <Button
            title="No"
            variant="secondary"
            disabled={done}
            onPress={() => {
              haptic.dismiss();
              onAnswer?.(false);
            }}
            testID="kora-confirm-no"
          />
        </View>
      )}
    </Card>
  );
}

const useStyles = makeStyles((t) => ({
  card: { gap: t.space.sm, padding: t.space.md },
  row: { flexDirection: 'row', gap: t.space.sm, alignItems: 'center', flexWrap: 'wrap' },
  flex: { flex: 1 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: t.space.md },
  half: { width: '50%', paddingRight: t.space.sm },
  metric: { gap: 2 },
  bars: { gap: t.space.sm },
  barRow: { gap: 4 },
  barGroup: { gap: 2 },
  barHead: { flexDirection: 'row', gap: t.space.sm },
  track: { height: 6, borderRadius: 3, backgroundColor: t.colors.sunken, overflow: 'hidden' },
  fill: { height: 6, borderRadius: 3 },
  legend: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  swatch: { width: 8, height: 8, borderRadius: 4 },
  tableRow: {
    flexDirection: 'row',
    gap: t.space.sm,
    paddingVertical: t.space.xs,
    borderBottomWidth: 1,
    borderBottomColor: t.colors.border,
  },
  markdown: { gap: t.space.xs },
  callout: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: t.space.sm,
    padding: t.space.sm,
    borderRadius: t.radius.control,
  },
  fact: { flexDirection: 'row', gap: t.space.sm, paddingVertical: 2 },
  quote: { gap: t.space.xs, borderLeftWidth: 2, borderLeftColor: t.colors.border, paddingLeft: t.space.sm },
  matched: { backgroundColor: t.colors.selection },
  choices: { gap: t.space.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space.sm, alignItems: 'center' },
  chip: {
    borderRadius: t.radius.full,
    borderWidth: 1,
    borderColor: t.colors.border,
    paddingHorizontal: t.space.md,
    paddingVertical: t.space.xs,
    minHeight: 36,
    justifyContent: 'center',
  },
  chipOn: { borderColor: t.colors.brand, backgroundColor: t.colors.sunken },
  chipDone: { opacity: 0.5 },
}));
