import * as DocumentPicker from 'expo-document-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';

import type { LocalFile } from './api';

export type AttachSource = 'camera' | 'library' | 'pdf';

const MAX_EDGE = 1600;
export const PDF_LIMIT_BYTES = 16 * 1024 * 1024;

/** Longest edge capped at 1600 px; JPEG at 0.7 keeps WhatsApp photos well under 5 MB. */
export function resizeFor(width: number, height: number): { width: number } | { height: number } | null {
  if (Math.max(width, height) <= MAX_EDGE) return null;
  return width >= height ? { width: MAX_EDGE } : { height: MAX_EDGE };
}

async function compress(asset: ImagePicker.ImagePickerAsset): Promise<LocalFile> {
  const context = ImageManipulator.manipulate(asset.uri);
  const size = resizeFor(asset.width, asset.height);
  if (size) context.resize(size);
  const image = await context.renderAsync();
  const saved = await image.saveAsync({ compress: 0.7, format: SaveFormat.JPEG });
  return { uri: saved.uri, name: 'photo.jpg', mimeType: 'image/jpeg' };
}

/**
 * Asks for camera/photos permission only now, when the agent chooses to attach (M06). Returns
 * null when cancelled or refused. Files stay in the app's cache, never the photo library.
 */
export async function pickAttachment(source: AttachSource): Promise<LocalFile | { error: string } | null> {
  if (source === 'pdf') {
    const result = await DocumentPicker.getDocumentAsync({ type: 'application/pdf', copyToCacheDirectory: true });
    const file = result.canceled ? null : result.assets[0];
    if (!file) return null;
    if (file.size && file.size > PDF_LIMIT_BYTES) return { error: 'That PDF is over 16 MB.' };
    return { uri: file.uri, name: file.name || 'document.pdf', mimeType: 'application/pdf' };
  }
  const permission =
    source === 'camera'
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) {
    return { error: source === 'camera' ? 'Camera access is off for Kora.' : 'Photo access is off for Kora.' };
  }
  const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 1, exif: false };
  const result =
    source === 'camera'
      ? await ImagePicker.launchCameraAsync(options)
      : await ImagePicker.launchImageLibraryAsync(options);
  const asset = result.canceled ? null : result.assets[0];
  return asset ? compress(asset) : null;
}
