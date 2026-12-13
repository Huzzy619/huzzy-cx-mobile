import { EmptyState, ErrorPanel } from '@/ui';

import type { BlockRow } from '../replay-rows';
import { ModelsUsed } from './ModelsUsed';
import { QualityCard } from './QualityCard';
import { ReplayLoading } from './ReplayLoading';
import { SummaryCard } from './SummaryCard';

/** The component for each one-off row of the replay list. */
export function ReplayBlock({ row }: { row: BlockRow }) {
  switch (row.key) {
    case 'forbidden':
      return (
        <EmptyState
          icon="lock"
          title="Not available to your role"
          body="Ask a supervisor if you need this part of the conversation."
        />
      );
    case 'offline':
      return <EmptyState title="You're offline" body="Replays need a connection; they aren't stored on this phone." />;
    case 'loading':
      return <ReplayLoading />;
    case 'error':
      return <ErrorPanel error={row.error} onRetry={row.retry} />;
    case 'empty':
      return <EmptyState title={row.title} body={row.body} />;
    case 'no-match':
      return <EmptyState title={`No turns match "${row.query}"`} />;
    case 'summary':
      return <SummaryCard summary={row.summary} />;
    case 'models':
      return <ModelsUsed usage={row.usage} />;
    case 'quality':
      return <QualityCard evaluation={row.evaluation} />;
  }
}
