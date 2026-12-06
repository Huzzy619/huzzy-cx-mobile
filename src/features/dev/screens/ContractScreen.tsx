import { useState } from 'react';
import { ScrollView, View } from 'react-native';

import { createApiClient, unwrap } from '@/api/client';
import { config } from '@/lib/config';
import { clientHeaderValue } from '@/lib/device/client-header';
import { makeStyles } from '@/theme';
import { Button, Card, Input, ListRow, Section, Text } from '@/ui';

/**
 * M00 contract check (dev builds): the config variant, API reachability and one typed call.
 * The token is held in memory only.
 */
type Check = { state: 'idle' | 'loading' | 'ok' | 'error'; detail: string };

const idle: Check = { state: 'idle', detail: '' };

export function ContractScreen() {
  const styles = useStyles();
  const [health, setHealth] = useState<Check>(idle);
  const [me, setMe] = useState<Check>(idle);
  const [token, setToken] = useState('');

  async function checkHealth() {
    setHealth({ state: 'loading', detail: '' });
    try {
      const response = await fetch(`${config.apiBaseUrl}/healthz`);
      setHealth({ state: response.ok ? 'ok' : 'error', detail: `HTTP ${response.status}` });
    } catch (error) {
      setHealth({ state: 'error', detail: error instanceof Error ? error.message : 'Network error' });
    }
  }

  async function checkMe() {
    setMe({ state: 'loading', detail: '' });
    const client = createApiClient({
      baseUrl: config.apiBaseUrl,
      clientHeader: clientHeaderValue(),
      getAccessToken: () => token.trim() || null,
    });
    try {
      const principal = unwrap(await client.GET('/api/v1/auth/me'));
      setMe({ state: 'ok', detail: `${principal.role ?? 'no role'} · org ${principal.organisation_id.slice(0, 8)}…` });
    } catch (error) {
      setMe({ state: 'error', detail: error instanceof Error ? error.message : 'Request failed' });
    }
  }

  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" style={styles.fill} contentContainerStyle={styles.content}>
      <Section title="Build">
        <View style={styles.group}>
          <ListRow title="Environment" trailing={<Value testID="env">{config.appEnv}</Value>} />
          <ListRow title="API" trailing={<Value testID="api-base-url">{config.apiBaseUrl}</Value>} />
          <ListRow
            title="Client"
            trailing={<Value testID="client-header">{clientHeaderValue()}</Value>}
            separator={false}
          />
        </View>
      </Section>
      <Section title="API">
        <Card style={styles.card}>
          <Button
            title="Check API health"
            variant="secondary"
            onPress={checkHealth}
            loading={health.state === 'loading'}
            testID="check-health"
          />
          <Result check={health} testID="health-result" />
          <Input
            label="Access token (dev only, not stored)"
            value={token}
            onChangeText={setToken}
            autoCapitalize="none"
            autoCorrect={false}
            secureTextEntry
            placeholder="Paste a token from the web console"
            testID="token-input"
          />
          <Button
            title="Call GET /api/v1/auth/me"
            onPress={checkMe}
            loading={me.state === 'loading'}
            testID="check-me"
          />
          <Result check={me} testID="me-result" />
        </Card>
      </Section>
    </ScrollView>
  );
}

function Value({ children, testID }: { children: string; testID: string }) {
  return (
    <Text
      variant="footnote"
      mono
      color="textSecondary"
      selectable
      testID={testID}
      numberOfLines={1}
      style={{ flexShrink: 1 }}
    >
      {children}
    </Text>
  );
}

function Result({ check, testID }: { check: Check; testID: string }) {
  if (check.state === 'idle' || check.state === 'loading') return null;
  return (
    <Text variant="footnote" color={check.state === 'ok' ? 'verified' : 'critical'} testID={testID}>
      {`${check.state === 'ok' ? 'OK' : 'Failed'} · ${check.detail}`}
    </Text>
  );
}

const useStyles = makeStyles((t) => ({
  fill: { flex: 1, backgroundColor: t.colors.canvas },
  content: { padding: t.sizes.gutter, gap: t.space.xxl },
  group: { borderRadius: t.radius.card, overflow: 'hidden' },
  card: { gap: t.space.md },
}));
