import { useLocalSearchParams } from 'expo-router';

import { CampaignScreen } from '@/features/campaigns';

export default function Campaign() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <CampaignScreen id={id} />;
}
