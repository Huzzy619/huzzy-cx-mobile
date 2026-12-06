import { useLocalSearchParams } from 'expo-router';

import { ReviewScreen } from '@/features/quality';

export default function QualityReview() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <ReviewScreen id={id} />;
}
