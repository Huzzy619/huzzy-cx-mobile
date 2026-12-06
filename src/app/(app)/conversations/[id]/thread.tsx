import { useLocalSearchParams } from 'expo-router';

import { ThreadScreen } from '@/features/desk';

export default function ConversationThread() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <ThreadScreen interactionId={id} />;
}
