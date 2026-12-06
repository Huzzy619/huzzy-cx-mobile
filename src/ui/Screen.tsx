import { useEffect, useState, type ReactNode } from 'react';
import { RefreshControl, ScrollView, View, type ScrollViewProps } from 'react-native';

import { ApiError } from '@/api/errors';
import { timeAgo, formatTime } from '@/core/format';
import { t } from '@/i18n';
import { useRealtimeState } from '@/lib/realtime';
import { makeStyles, useTheme } from '@/theme';
import { ConnectionStrip } from '@/ui/ConnectionStrip';
import { SkeletonRow } from '@/ui/Skeleton';
import { EmptyState, ErrorPanel, ForbiddenState } from '@/ui/states';
import { Text } from '@/ui/Text';

/** The subset of a TanStack Query result the screen needs (wired to real queries in M03). */
export type ScreenQuery<T> = {
  data: T | undefined;
  error: unknown;
  isPending: boolean;
  isFetching?: boolean;
  dataUpdatedAt?: number;
  refetch?: () => unknown;
};

export type ScreenProps<T> = {
  query: ScreenQuery<T>;
  /** Whether loaded data counts as empty (e.g. `(d) => d.items.length === 0`). */
  isEmpty?: (data: T) => boolean;
  empty?: { title: string; body?: string; action?: ReactNode };
  offline?: boolean;
  /** Skeleton to show while loading with no cache; defaults to rows. */
  skeleton?: ReactNode;
  children: (data: T) => ReactNode;
  /** Render children inside a ScrollView with pull-to-refresh (default true). Lists pass false and own scrolling. */
  scroll?: boolean;
  scrollProps?: ScrollViewProps;
  onForbiddenBack?: () => void;
};

/** Skeletons appear only after 150ms so fast responses don't flash (MOB-CMP-40). */
function useDelayed(active: boolean, ms = 150) {
  const [elapsed, setElapsed] = useState(false);
  useEffect(() => {
    if (!active) return;
    const timer = setTimeout(() => setElapsed(true), ms);
    return () => {
      clearTimeout(timer);
      setElapsed(false);
    };
  }, [active, ms]);
  return active && elapsed;
}

/**
 * Implements the five page states (MOB-CMP-40…45) so every data screen gets them by default:
 * loading (no cache) → skeleton; cached + refreshing → data, freshness label only if slow or failed;
 * empty → explanation + next action; error → panel with retry and support code; forbidden → gate;
 * offline → cached data with "Offline · as of".
 */
export function Screen<T>({
  query,
  isEmpty,
  empty,
  offline: offlineProp,
  skeleton,
  children,
  scroll = true,
  scrollProps,
  onForbiddenBack,
}: ScreenProps<T>) {
  const theme = useTheme();
  const styles = useStyles();
  const { data, error, isPending, isFetching, dataUpdatedAt, refetch } = query;
  const connection = useRealtimeState((s) => s.state);
  const offline = offlineProp ?? connection === 'offline';
  const showSkeleton = useDelayed(isPending && data === undefined);
  const slowRefresh = useDelayed(Boolean(isFetching) && data !== undefined, 3000);

  let body: ReactNode;
  if (data === undefined) {
    if (error instanceof ApiError && error.status === 403) body = <ForbiddenState onBack={onForbiddenBack} />;
    else if (error) body = <ErrorPanel error={error} onRetry={refetch ? () => refetch() : undefined} />;
    else
      body = showSkeleton
        ? (skeleton ?? (
            <View testID="state-loading">
              {[0, 1, 2, 3, 4].map((i) => (
                <SkeletonRow key={i} />
              ))}
            </View>
          ))
        : null;
  } else if (isEmpty?.(data) && empty) {
    body = <EmptyState title={empty.title} body={empty.body} action={empty.action} />;
  } else {
    body = children(data);
  }

  const freshness =
    data !== undefined && dataUpdatedAt
      ? offline
        ? t('state.offlineAsOf', { time: formatTime(dataUpdatedAt) })
        : error || slowRefresh
          ? t('common.updated', { ago: timeAgo(dataUpdatedAt) })
          : null
      : null;

  const content = (
    <>
      <ConnectionStrip />
      {freshness ? (
        <Text
          variant="caption"
          color={offline || error ? 'degraded' : 'textMuted'}
          style={styles.freshness}
          testID="freshness"
        >
          {freshness}
        </Text>
      ) : null}
      {body}
    </>
  );

  if (!scroll) return <View style={styles.fill}>{content}</View>;

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={styles.fill}
      contentContainerStyle={styles.scrollContent}
      refreshControl={
        refetch ? (
          <RefreshControl
            refreshing={Boolean(isFetching) && data !== undefined}
            onRefresh={() => {
              void refetch();
            }}
            tintColor={theme.colors.textMuted}
          />
        ) : undefined
      }
      {...scrollProps}
    >
      {content}
    </ScrollView>
  );
}

const useStyles = makeStyles((t) => ({
  fill: { flex: 1, backgroundColor: t.colors.canvas },
  scrollContent: { flexGrow: 1, paddingBottom: t.space.huge },
  freshness: { paddingHorizontal: t.sizes.gutter, paddingVertical: t.space.xs },
}));
