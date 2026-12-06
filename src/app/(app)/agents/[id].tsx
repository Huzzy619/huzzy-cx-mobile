import { useLocalSearchParams } from 'expo-router';

import { VoiceAgentScreen } from '@/features/agents';

export default function VoiceAgent() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <VoiceAgentScreen id={id} />;
}
