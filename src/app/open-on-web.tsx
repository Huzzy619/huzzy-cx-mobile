import * as WebBrowser from 'expo-web-browser';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { View } from 'react-native';

import { config } from '@/lib/config';
import { makeStyles } from '@/theme';
import { Button, EmptyState } from '@/ui';

/** A console page with no app screen yet: never a dead end (navigation.md §4). */
export default function OpenOnWeb() {
  const styles = useStyles();
  const router = useRouter();
  const { url } = useLocalSearchParams<{ url?: string }>();
  const safe = url && url.startsWith(config.webBaseUrl) ? url : null;
  return (
    <View style={styles.fill} testID="open-on-web">
      <EmptyState
        icon="info"
        title="This page is on the web"
        body="It isn't in the app yet. Open it in your browser, signed in as you."
        action={
          <View style={styles.actions}>
            {safe ? <Button title="Open in browser" onPress={() => WebBrowser.openBrowserAsync(safe)} /> : null}
            <Button
              title="Back to Kora"
              variant="ghost"
              onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
            />
          </View>
        }
      />
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  fill: { flex: 1, backgroundColor: t.colors.canvas },
  actions: { gap: t.space.sm, alignSelf: 'stretch' },
}));
