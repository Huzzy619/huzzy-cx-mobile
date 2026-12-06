import { useState } from 'react';
import { ScrollView, View } from 'react-native';

import { ApiError } from '@/api/errors';
import { haptic } from '@/lib/haptics';
import { makeStyles, useTheme } from '@/theme';
import {
  Avatar,
  Badge,
  Button,
  Card,
  confirmAction,
  Countdown,
  ErrorPanel,
  FloatingBar,
  ForbiddenState,
  IconButton,
  Input,
  ListRow,
  MaskedValue,
  MetricTile,
  OtpInput,
  PasswordInput,
  PresenceDot,
  ProvenanceLabel,
  SearchField,
  Section,
  SegmentedControl,
  Sheet,
  SkeletonRow,
  StatusBadge,
  Text,
  toast,
  EmptyState,
} from '@/ui';
import { glassAvailable } from '@/ui/material';

/**
 * Dev-only gallery (M01 gate): every primitive and variant. Review it in light/dark and at 200% text size;
 * the striped backdrop behind the floating bars checks glass legibility over busy content (MOB-TOK-56).
 */
export function GalleryScreen() {
  const styles = useStyles();
  const theme = useTheme();
  const [segment, setSegment] = useState<'all' | 'mine' | 'open'>('all');
  const [otp, setOtp] = useState('');
  const [sheet, setSheet] = useState(false);
  const [expiresAt] = useState(() => Date.now() + 25_000);

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={styles.fill}
      contentContainerStyle={styles.content}
      testID="gallery"
    >
      <Section title="Typography">
        {(['display', 'metric', 'headline', 'title', 'bodyLg', 'body', 'footnote', 'caption'] as const).map((v) => (
          <Text key={v} variant={v}>{`${v} — Kora 0123`}</Text>
        ))}
        <Text variant="body" mono tabular>
          +234 801 234 5678 · 00:42
        </Text>
      </Section>

      <Section title="Buttons">
        <View style={styles.stack}>
          <Button title="Primary" />
          <Button title="Accept" variant="brand" size="lg" confirm icon="voice" />
          <Button title="Secondary" variant="secondary" />
          <Button title="Approve" variant="verified" icon="check" />
          <Button title="End call" variant="critical" icon="endCall" />
          <Button title="Ghost" variant="ghost" />
          <Button title="Loading" loading />
          <Button title="Disabled" disabled />
          <View style={styles.row}>
            <IconButton icon="more" accessibilityLabel="More" />
            <IconButton icon="search" accessibilityLabel="Search" />
            <IconButton icon="settings" accessibilityLabel="Settings" color="textMuted" />
          </View>
        </View>
      </Section>

      <Section title="Badges and provenance">
        <View style={styles.wrap}>
          {['active', 'in_progress', 'pending', 'failed', 'draft', 'something_new'].map((s) => (
            <StatusBadge key={s} status={s} />
          ))}
          <Badge label="Brand" tone="brand" />
          <ProvenanceLabel kind="ai" />
          <ProvenanceLabel kind="verified" />
          <ProvenanceLabel kind="unverified" />
          <ProvenanceLabel kind="customer" />
        </View>
      </Section>

      <Section title="Rows">
        <View style={styles.group}>
          <ListRow
            title="Chidi Okafor"
            subtitle="WhatsApp · Card not delivered"
            leading={<Avatar name="Chidi Okafor" />}
            trailing={<StatusBadge status="waiting" />}
            chevron
            onPress={() => haptic.selection()}
          />
          <ListRow
            title="Amaka Eze"
            subtitle="Voice · 4m 12s"
            leading={
              <View>
                <Avatar name="Amaka Eze" />
                <View style={styles.presence}>
                  <PresenceDot presence="available" />
                </View>
              </View>
            }
            trailing={<Countdown expiresAt={expiresAt} total={30} size={32} />}
          />
          <SkeletonRow />
        </View>
      </Section>

      <Section title="Metrics">
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.hscroll}>
          <MetricTile label="Resolution rate" value="78%" change={4} trend={[60, 64, 63, 70, 72, 78]} />
          <MetricTile label="Escalation rate" value="12%" change={-3} betterWhen="down" trend={[18, 16, 15, 14, 12]} />
          <MetricTile label="AI handled" value="1,284" change={0} ai trend={[900, 1000, 1100, 1284]} />
        </ScrollView>
      </Section>

      <Section title="Inputs">
        <View style={styles.stack}>
          <SearchField placeholder="Search conversations" />
          <Input label="Email" placeholder="you@company.com" keyboardType="email-address" autoCapitalize="none" />
          <Input label="With error" value="nope" error="Enter a valid email address." />
          <PasswordInput label="Password" />
          <OtpInput value={otp} onChange={setOtp} autoFocus={false} />
          <SegmentedControl
            segments={[
              { value: 'all', label: 'All' },
              { value: 'mine', label: 'Mine', count: 3 },
              { value: 'open', label: 'Open' },
            ]}
            value={segment}
            onChange={setSegment}
          />
          <MaskedValue masked="+234 •••• ••• 678" onReveal={async () => '+234 801 234 5678'} />
          <MaskedValue masked="•••• 4821" />
        </View>
      </Section>

      <Section title={`Floating material · ${glassAvailable() ? 'Liquid Glass' : 'fallback'}`}>
        <View style={styles.backdrop}>
          {[theme.colors.brand, theme.colors.info, theme.colors.verified, theme.colors.ai, theme.colors.degraded].map(
            (c) => (
              <View key={c} style={[styles.stripe, { backgroundColor: c }]} />
            ),
          )}
          <View style={styles.floating}>
            <FloatingBar>
              <IconButton icon="mic" accessibilityLabel="Mute" />
              <IconButton icon="speaker" accessibilityLabel="Speaker" />
              <IconButton icon="keypad" accessibilityLabel="Keypad" />
              <IconButton icon="hold" accessibilityLabel="Hold" />
            </FloatingBar>
            <FloatingBar tone="verified">
              <Text variant="body" weight="semibold" style={styles.flex}>
                Amaka Eze · 04:12
              </Text>
              <IconButton icon="micOff" accessibilityLabel="Unmute" />
            </FloatingBar>
          </View>
        </View>
      </Section>

      <Section title="Feedback">
        <View style={styles.stack}>
          <Button
            title="Show toast"
            variant="secondary"
            onPress={() =>
              toast({ kind: 'success', message: 'Offer accepted', action: { label: 'Undo', onPress: () => {} } })
            }
          />
          <Button
            title="Show error toast"
            variant="secondary"
            onPress={() => toast({ kind: 'error', message: "Couldn't send. Check your connection." })}
          />
          <Button
            title="Confirm destructive"
            variant="secondary"
            onPress={() =>
              confirmAction({
                title: 'End this call?',
                confirmLabel: 'End call',
                onConfirm: () => toast({ message: 'Call ended' }),
              })
            }
          />
          <Button title="Open sheet" variant="secondary" onPress={() => setSheet(true)} />
        </View>
      </Section>

      <Section title="Page states">
        <Card>
          <EmptyState
            icon="conversations"
            title="No conversations yet"
            body="New conversations appear here as they start."
          />
        </Card>
        <Card>
          <ErrorPanel error={new ApiError(500, 'The server had a problem.', null, 'm-4f2a9c')} onRetry={() => {}} />
        </Card>
        <Card>
          <ForbiddenState />
        </Card>
      </Section>

      <Sheet visible={sheet} onClose={() => setSheet(false)} title="Set your status">
        {(['available', 'away', 'oversight', 'offline'] as const).map((p) => (
          <ListRow
            key={p}
            title={p[0].toUpperCase() + p.slice(1)}
            leading={<PresenceDot presence={p} size={12} />}
            onPress={() => setSheet(false)}
          />
        ))}
      </Sheet>
    </ScrollView>
  );
}

const useStyles = makeStyles((t) => ({
  fill: { flex: 1, backgroundColor: t.colors.canvas },
  content: { padding: t.sizes.gutter, gap: t.space.xxxl, paddingBottom: 120 },
  stack: { gap: t.space.sm },
  row: { flexDirection: 'row', gap: t.space.lg },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space.sm },
  group: { borderRadius: t.radius.card, overflow: 'hidden' },
  presence: { position: 'absolute', right: -2, bottom: -2 },
  hscroll: { gap: t.space.md },
  backdrop: { borderRadius: t.radius.card, overflow: 'hidden', height: 200, justifyContent: 'center' },
  stripe: { flex: 1 },
  floating: { position: 'absolute', left: t.space.md, right: t.space.md, gap: t.space.md },
  flex: { flex: 1, paddingHorizontal: t.space.sm },
}));
