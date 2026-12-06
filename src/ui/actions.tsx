import { create } from 'zustand';
import { ActionSheetIOS, Platform, View } from 'react-native';

import { t } from '@/i18n';
import { useTheme } from '@/theme';
import { Button } from '@/ui/Button';
import { Sheet } from '@/ui/Sheet';
import { Text } from '@/ui/Text';

export type Action = { label: string; onPress: () => void; destructive?: boolean };

type ActionRequest = { title?: string; message?: string; actions: Action[] };

const useActionSheet = create<{ request: ActionRequest | null; set: (r: ActionRequest | null) => void }>((set) => ({
  request: null,
  set: (request) => set({ request }),
}));

/**
 * MOB-CMP-08 / MOB-CMP-18: row context menus and destructive confirmations. iOS uses the system action sheet
 * (glass on iOS 26); Android uses a Material bottom sheet rendered by <ActionSheetHost/>.
 */
export function showActions(request: ActionRequest) {
  if (Platform.OS === 'ios') {
    const labels = [...request.actions.map((a) => a.label), t('common.cancel')];
    const destructive = request.actions.map((a, i) => (a.destructive ? i : -1)).filter((i) => i >= 0);
    ActionSheetIOS.showActionSheetWithOptions(
      {
        title: request.title,
        message: request.message,
        options: labels,
        cancelButtonIndex: labels.length - 1,
        destructiveButtonIndex: destructive,
      },
      (index) => request.actions[index]?.onPress(),
    );
    return;
  }
  useActionSheet.getState().set(request);
}

/** Confirm an irreversible action (never a bare alert dialog). */
export function confirmAction(options: {
  title: string;
  message?: string;
  confirmLabel: string;
  destructive?: boolean;
  onConfirm: () => void;
}) {
  showActions({
    title: options.title,
    message: options.message,
    actions: [{ label: options.confirmLabel, destructive: options.destructive ?? true, onPress: options.onConfirm }],
  });
}

/** Mounted once at the root; renders Android action sheets. */
export function ActionSheetHost() {
  const { request, set } = useActionSheet();
  const theme = useTheme();
  if (Platform.OS === 'ios') return null;
  const close = () => set(null);
  return (
    <Sheet visible={request !== null} onClose={close} title={request?.title}>
      {request?.message ? (
        <Text variant="body" color="textSecondary">
          {request.message}
        </Text>
      ) : null}
      <View style={{ gap: theme.space.sm }}>
        {request?.actions.map((action) => (
          <Button
            key={action.label}
            title={action.label}
            variant={action.destructive ? 'critical' : 'secondary'}
            onPress={() => {
              close();
              action.onPress();
            }}
          />
        ))}
        <Button title={t('common.cancel')} variant="ghost" onPress={close} />
      </View>
    </Sheet>
  );
}
