import { t } from '@/i18n';
import { Badge } from '@/ui/Badge';

export type Provenance = 'ai' | 'verified' | 'unverified' | 'customer';

/**
 * PRIN-12 truth boundary (MOB-CMP-13): AI inference, enterprise truth and customer claims never look alike.
 * Violet is reserved for AI.
 */
export function ProvenanceLabel({ kind }: { kind: Provenance }) {
  switch (kind) {
    case 'ai':
      return <Badge label={t('provenance.ai')} tone="ai" icon="ai" />;
    case 'verified':
      return <Badge label={t('provenance.verified')} tone="verified" icon="verified" />;
    case 'unverified':
      return <Badge label={t('provenance.unverified')} tone="degraded" icon="unverified" />;
    default:
      return <Badge label={t('provenance.customerSaid')} tone="neutral" />;
  }
}
