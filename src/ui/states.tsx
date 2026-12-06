import type { ReactNode } from 'react';
import { View } from 'react-native';

import { ApiError } from '@/api/errors';
import { t } from '@/i18n';
import { makeStyles } from '@/theme';
import { Button } from '@/ui/Button';
import { Icon } from '@/ui/Icon';
import type { IconName } from '@/ui/icons';
import { Text } from '@/ui/Text';

/** MOB-CMP-42. Says why it's empty and what to do next. */
export function EmptyState({
  icon,
  title,
  body,
  action,
}: {
  icon?: IconName;
  title: string;
  body?: string;
  action?: ReactNode;
}) {
  const styles = useStyles();
  return (
    <View style={styles.center} testID="state-empty">
      {icon ? <Icon name={icon} size={32} color="textMuted" /> : null}
      <Text variant="title" align="center">
        {title}
      </Text>
      {body ? (
        <Text variant="body" color="textMuted" align="center">
          {body}
        </Text>
      ) : null}
      {action}
    </View>
  );
}

/** MOB-CMP-43. What failed, Retry, and the support code. Never an empty state in place of an error. */
export function ErrorPanel({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const styles = useStyles();
  const message = error instanceof Error ? error.message : String(error ?? '');
  const code = error instanceof ApiError ? error.requestId : null;
  return (
    <View style={styles.center} testID="state-error" accessibilityRole="alert">
      <Icon name="error" size={28} color="critical" />
      <Text variant="title" align="center">
        {t('state.errorTitle')}
      </Text>
      {message ? (
        <Text variant="body" color="textSecondary" align="center">
          {message}
        </Text>
      ) : null}
      {code ? (
        <Text variant="caption" color="textMuted" mono selectable>
          {t('common.supportCode', { code })}
        </Text>
      ) : null}
      {onRetry ? <Button title={t('common.retry')} variant="secondary" onPress={onRetry} /> : null}
    </View>
  );
}

/** MOB-CMP-44 / IA-27. */
export function ForbiddenState({ onBack }: { onBack?: () => void }) {
  const styles = useStyles();
  return (
    <View style={styles.center} testID="state-forbidden">
      <Icon name="lock" size={28} color="textMuted" />
      <Text variant="title" align="center">
        {t('state.forbiddenTitle')}
      </Text>
      <Text variant="body" color="textMuted" align="center">
        {t('state.forbiddenBody')}
      </Text>
      {onBack ? <Button title={t('state.backHome')} variant="secondary" onPress={onBack} /> : null}
    </View>
  );
}

const useStyles = makeStyles((th) => ({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: th.space.md, padding: th.space.xxxl },
}));
