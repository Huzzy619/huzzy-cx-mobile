import { useLocalSearchParams } from 'expo-router';

import { WrapUpScreen } from '@/features/desk';

export default function WrapUp() {
  const { interactionId } = useLocalSearchParams<{ interactionId: string }>();
  return <WrapUpScreen interactionId={interactionId} />;
}
