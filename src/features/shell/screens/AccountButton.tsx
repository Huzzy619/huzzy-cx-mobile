import { useRouter } from 'expo-router';
import { Pressable } from 'react-native';

import { useSession } from '@/stores/session';
import { Avatar } from '@/ui';

/** Top-left avatar: the persistent Account entry (MOB-IA-01). */
export function AccountButton() {
  const router = useRouter();
  const name = useSession((s) => s.principal?.name ?? '');
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Account and settings"
      hitSlop={8}
      onPress={() => router.push('/settings')}
      testID="account-button"
    >
      <Avatar name={name} size={32} />
    </Pressable>
  );
}
