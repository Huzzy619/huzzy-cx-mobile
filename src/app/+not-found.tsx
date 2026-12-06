import { Link, Stack } from 'expo-router';
import { View } from 'react-native';

import { EmptyState, Text } from '@/ui';

export default function NotFound() {
  return (
    <View style={{ flex: 1 }}>
      <Stack.Screen options={{ headerShown: true, title: 'Not found' }} />
      <EmptyState
        icon="info"
        title="This screen doesn't exist"
        action={
          <Link href="/">
            <Text color="brandText" weight="semibold">
              Go home
            </Text>
          </Link>
        }
      />
    </View>
  );
}
