import { View } from 'react-native';

import { makeStyles, toneColors, useTheme } from '@/theme';
import { Text } from '@/ui';

import { offsetLabel } from '../api';
import {
  checkSeconds,
  checksOf,
  checksTimed,
  decidedByLabel,
  decisionConfidence,
  decisionLabel,
  peakSignals,
  percent,
  riskSignals,
  signalTone,
  type HandoverCheck,
  type Signal,
} from '../handover';
import { plainWords } from '../plain-words';

function Fact({ label, value }: { label: string; value: string }) {
  const styles = useStyles();
  return (
    <View style={styles.fact}>
      <Text variant="footnote" color="textMuted" style={styles.factLabel}>
        {label}
      </Text>
      <Text variant="footnote" weight="medium" tabular style={styles.factValue}>
        {value}
      </Text>
    </View>
  );
}

function SectionTitle({ children }: { children: string }) {
  return (
    <Text variant="caption" weight="semibold" color="textMuted">
      {children.toUpperCase()}
    </Text>
  );
}

/** One bar per risk signal; red from 60%, amber from 30%, else green. Never colour-only: % shown. */
function SignalBars({ signals }: { signals: Signal[] }) {
  const styles = useStyles();
  const theme = useTheme();
  if (signals.length === 0) {
    return (
      <Text variant="footnote" color="textMuted">
        No signals recorded.
      </Text>
    );
  }
  return (
    <View style={styles.bars} testID="handover-signals">
      {signals.map(([key, score]) => (
        <View key={key} style={styles.bar}>
          <View style={styles.barHead}>
            <Text variant="caption" color="textSecondary" numberOfLines={1} style={styles.flex}>
              {plainWords(key)}
            </Text>
            <Text variant="caption" tabular>
              {percent(score)}
            </Text>
          </View>
          <View style={styles.track}>
            <View
              style={[
                styles.fill,
                {
                  width: percent(score) as `${number}%`,
                  backgroundColor: toneColors(theme.colors, signalTone(score)).fg,
                },
              ]}
            />
          </View>
        </View>
      ))}
    </View>
  );
}

/** Each folded check on one line: when it ran (or #n), its top signal and that signal's score. */
function EachCheck({ checks, callStartMs }: { checks: HandoverCheck[]; callStartMs: number | null }) {
  const styles = useStyles();
  const timed = checksTimed(checks);
  return (
    <View style={styles.section}>
      <SectionTitle>Each check</SectionTitle>
      {timed ? null : (
        <Text variant="footnote" color="textMuted">
          Times were not recorded for checks on this call.
        </Text>
      )}
      <View style={styles.list}>
        {checks.map((check, index) => {
          const [top] = riskSignals(check);
          const seconds = checkSeconds(check, callStartMs);
          const when = timed ? (seconds != null ? offsetLabel(seconds * 1000) : '—') : `#${index + 1}`;
          return (
            <View key={index} style={[styles.checkRow, index > 0 && styles.checkDivider]}>
              <Text variant="caption" color="textMuted" mono tabular style={styles.when}>
                {when}
              </Text>
              <Text variant="caption" numberOfLines={1} style={styles.flex}>
                {top ? plainWords(top[0]) : 'No signals'}
              </Text>
              <Text variant="caption" tabular>
                {top ? percent(top[1]) : ''}
              </Text>
            </View>
          );
        })}
      </View>
    </View>
  );
}

/**
 * Why the AI kept (or handed over) the call: the decision, how sure it was, what decided it and
 * the risk signals behind it. A folded group shows each signal's peak and a line per check.
 */
export function HandoverCheckDetails({
  payload,
  callStartMs,
}: {
  payload: Record<string, unknown>;
  /** When the call started (ms since epoch), to time each check. */
  callStartMs: number | null;
}) {
  const styles = useStyles();
  const checks = checksOf(payload);
  const single = checks.length === 1 ? checks[0] : null;
  const confidence = single ? decisionConfidence(single) : null;

  return (
    <View style={styles.wrap} testID="handover-check">
      <View>
        <Fact label="Decision" value={decisionLabel(checks)} />
        {single ? (
          <Fact label="Confidence" value={confidence != null ? percent(confidence) : '—'} />
        ) : (
          <Fact label="Checks" value={`${checks.length}, one after each caller turn`} />
        )}
        <Fact label="Decided by" value={decidedByLabel(checks)} />
      </View>
      <View style={styles.section}>
        <SectionTitle>{single ? 'Risk signals' : 'Highest each signal reached'}</SectionTitle>
        <SignalBars signals={single ? riskSignals(single) : peakSignals(checks)} />
      </View>
      {single ? null : <EachCheck checks={checks} callStartMs={callStartMs} />}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  wrap: { gap: t.space.lg, padding: t.space.md, borderRadius: t.radius.card, backgroundColor: t.colors.surface },
  fact: { flexDirection: 'row', gap: t.space.md, paddingVertical: t.space.xxs },
  factLabel: { width: 96 },
  factValue: { flex: 1 },
  section: { gap: t.space.sm },
  bars: { gap: t.space.sm },
  bar: { gap: t.space.xxs },
  barHead: { flexDirection: 'row', gap: t.space.sm },
  flex: { flex: 1 },
  track: { height: 6, borderRadius: 3, backgroundColor: t.colors.sunken, overflow: 'hidden' },
  fill: { height: 6, borderRadius: 3 },
  list: { borderRadius: t.radius.control, borderWidth: 1, borderColor: t.colors.borderSoft },
  checkRow: { flexDirection: 'row', alignItems: 'center', gap: t.space.md, padding: t.space.sm },
  checkDivider: { borderTopWidth: 1, borderTopColor: t.colors.borderSoft },
  when: { width: 44 },
}));
