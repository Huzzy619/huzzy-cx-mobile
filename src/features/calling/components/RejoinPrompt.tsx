import { useEffect } from 'react';
import { View } from 'react-native';

import { maskPII } from '@/core/pii';
import { makeStyles } from '@/theme';
import { Button, Sheet, Text } from '@/ui';
import { useSession } from '@/stores/session';

import { checkForRejoin, dismissRejoin, rejoin, useCall } from '../manager';

/** MOB-CALL-31: after a crash or kill, offer to rejoin the call still waiting on the server. */
export function RejoinPrompt() {
  const styles = useStyles();
  const offered = useCall((s) => s.rejoin);
  const signedIn = useSession((s) => s.status === 'signedIn' && !s.preview);

  useEffect(() => {
    if (signedIn) void checkForRejoin();
  }, [signedIn]);

  return (
    <Sheet visible={!!offered} onClose={dismissRejoin} title="Call still connected" testID="rejoin-prompt">
      <View style={styles.body}>
        <Text variant="body">
          {offered?.label
            ? `Your call with ${maskPII(offered.label)} is still connected. Rejoin before it goes back to the queue.`
            : 'Your call is still connected. Rejoin before it goes back to the queue.'}
        </Text>
        <Button title="Rejoin call" variant="verified" onPress={() => void rejoin()} testID="rejoin-call" />
        <Button title="Not now" variant="ghost" onPress={dismissRejoin} />
      </View>
    </Sheet>
  );
}

const useStyles = makeStyles((t) => ({
  body: { gap: t.space.md, padding: t.sizes.gutter, paddingBottom: t.space.xxl },
}));
