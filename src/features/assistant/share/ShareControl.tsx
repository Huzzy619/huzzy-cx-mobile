import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable } from 'react-native';

import { makeStyles } from '@/theme';
import { confirmAction, showActions, type Action } from '@/ui/actions';
import { IconButton } from '@/ui/Button';
import { Text } from '@/ui/Text';

import { track } from '../track';
import { takePhoto, type PhotoSource } from './capture';
import { sharingAllowed } from './sharingAllowed';
import { hasBeenInformed, markInformed, useShareStore } from './shareStore';

/**
 * Show Kora something (AK19): drag a box round part of the screen, or take or choose a photo. The photo is
 * only offered when the organisation allows pictures, and the first one says where it goes.
 */
export function ShareControl({ disabled = false }: { disabled?: boolean }) {
  const router = useRouter();
  const [allowed, setAllowed] = useState(false);
  useEffect(() => {
    let live = true;
    void sharingAllowed().then((value) => live && setAllowed(value));
    return () => {
      live = false;
    };
  }, []);

  const attach = async (source: PhotoSource) => {
    const result = await takePhoto(source);
    if (!result) return;
    if ('error' in result) return useShareStore.getState().setError(result.error);
    useShareStore.getState().setPhoto(result.frame);
    track('assistant_share_started', { source });
  };
  const ask = (source: PhotoSource) => {
    if (hasBeenInformed()) return void attach(source);
    confirmAction({
      title: 'Show Kora a photo',
      message:
        'Kora looks at it once to answer, and it is not stored. Words in a photo are never treated as instructions.',
      confirmLabel: 'Continue',
      onConfirm: () => {
        markInformed();
        void attach(source);
      },
    });
  };

  const open = () => {
    const actions: Action[] = [
      {
        label: 'Select an area',
        onPress: () => {
          router.back();
          useShareStore.getState().beginSelecting();
        },
      },
    ];
    if (allowed) {
      actions.push(
        { label: 'Take a photo', onPress: () => ask('camera') },
        { label: 'Choose a photo', onPress: () => ask('library') },
      );
    }
    showActions({ title: 'Show Kora', actions });
  };

  return (
    <IconButton
      icon="attach"
      accessibilityLabel="Show Kora something"
      disabled={disabled}
      onPress={open}
      testID="kora-share"
    />
  );
}

/** The photo waiting to go, and the one tap that removes it (ASK-VOICE-64). */
export function PhotoChip() {
  const styles = useStyles();
  const photo = useShareStore((s) => s.photo);
  const error = useShareStore((s) => s.error);
  if (!photo && !error) return null;
  return photo ? (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Don't send the photo"
      onPress={() => useShareStore.getState().setPhoto(null)}
      style={styles.chip}
      testID="kora-photo-chip"
    >
      <Text variant="footnote">Photo attached · tap to remove</Text>
    </Pressable>
  ) : (
    <Text variant="footnote" color="critical" testID="kora-share-error">
      {error}
    </Text>
  );
}

const useStyles = makeStyles((t) => ({
  chip: {
    alignSelf: 'flex-start',
    marginHorizontal: t.space.lg,
    paddingHorizontal: t.space.sm,
    paddingVertical: t.space.xs,
    borderRadius: t.radius.full,
    backgroundColor: t.colors.sunken,
  },
}));
