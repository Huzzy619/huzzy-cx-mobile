import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { makeStyles } from '@/theme';
import { Text } from '@/ui/Text';

export type SheetProps = {
  visible: boolean;
  onClose: () => void;
  title?: string;
  children: ReactNode;
  testID?: string;
};

/**
 * MOB-CMP-07 in-screen sheet. iOS presents a native page sheet (system glass on iOS 26, swipe to dismiss).
 * Android draws a Material bottom sheet over a scrim. Route-level sheets use the Stack's `formSheet`
 * presentation instead.
 */
export function Sheet({ visible, onClose, title, children, testID }: SheetProps) {
  const styles = useStyles();
  const insets = useSafeAreaInsets();

  if (Platform.OS === 'ios') {
    return (
      <Modal
        visible={visible}
        onRequestClose={onClose}
        presentationStyle="pageSheet"
        animationType="slide"
        testID={testID}
      >
        <View style={styles.iosBody}>
          {title ? (
            <Text variant="title" style={styles.title} accessibilityRole="header">
              {title}
            </Text>
          ) : null}
          {children}
        </View>
      </Modal>
    );
  }

  return (
    <Modal
      visible={visible}
      onRequestClose={onClose}
      transparent
      animationType="slide"
      statusBarTranslucent
      navigationBarTranslucent
      testID={testID}
    >
      <Pressable style={styles.scrim} onPress={onClose} accessibilityLabel="Close" />
      <KeyboardAvoidingView behavior="height" style={styles.androidWrap} pointerEvents="box-none">
        <View style={[styles.androidSheet, { paddingBottom: insets.bottom + 16 }]}>
          <View style={styles.handle} />
          {title ? (
            <Text variant="title" style={styles.title} accessibilityRole="header">
              {title}
            </Text>
          ) : null}
          {children}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const useStyles = makeStyles((t) => ({
  iosBody: { flex: 1, backgroundColor: t.colors.overlay, padding: t.sizes.gutter, gap: t.space.md },
  title: { marginBottom: t.space.xs },
  scrim: { ...StyleSheet.absoluteFill, backgroundColor: t.colors.scrim },
  androidWrap: { flex: 1, justifyContent: 'flex-end' },
  androidSheet: {
    backgroundColor: t.colors.overlay,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: t.sizes.gutter,
    paddingTop: t.space.sm,
    gap: t.space.md,
    maxHeight: '90%',
  },
  handle: {
    alignSelf: 'center',
    width: 32,
    height: 4,
    borderRadius: 2,
    backgroundColor: t.colors.textMuted,
    opacity: 0.4,
    marginBottom: t.space.sm,
  },
}));
