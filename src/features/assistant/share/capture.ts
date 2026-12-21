import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';

import { fitsLimit, QUALITY_STEPS, resizeTo, type Frame } from './frameMath';

export type PhotoSource = 'camera' | 'library';

/** Shrinks a photo to 1024 px on its long side and 500 KB, trying lower qualities until it fits. */
export async function frameOf(asset: { uri: string; width: number; height: number }): Promise<Frame | null> {
  const context = ImageManipulator.manipulate(asset.uri);
  const size = resizeTo(asset);
  if (size) context.resize(size);
  const image = await context.renderAsync();
  for (const quality of QUALITY_STEPS) {
    const saved = await image.saveAsync({ compress: quality, format: SaveFormat.JPEG, base64: true });
    if (saved.base64 && fitsLimit(saved.base64)) return { mimeType: 'image/jpeg', value: saved.base64 };
  }
  return null;
}

export type Taken = { frame: Frame } | { error: string } | null;

/**
 * A photo to show Kora. Permission is asked only now. The photo is read into memory and sent with the next
 * message; nothing is saved to the photo library (ASK-VOICE-62, -63).
 */
export async function takePhoto(source: PhotoSource): Promise<Taken> {
  const permission =
    source === 'camera'
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) {
    return { error: source === 'camera' ? 'Camera access is off for Kora.' : 'Photo access is off for Kora.' };
  }
  const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 1 };
  const result =
    source === 'camera'
      ? await ImagePicker.launchCameraAsync(options)
      : await ImagePicker.launchImageLibraryAsync(options);
  const asset = result.canceled ? null : result.assets[0];
  if (!asset) return null;
  const frame = await frameOf(asset);
  return frame ? { frame } : { error: "Kora couldn't use that photo. Try another." };
}
