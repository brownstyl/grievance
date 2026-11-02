import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';

import { shortId } from './links';
import type { MediaItem, MediaKind } from './types';

/**
 * Photo and video selection.
 *
 * Web and native both return a local URI. That is enough to compose and
 * preview a post; making those files available to another person is a storage
 * job (Supabase Storage), which is why sharing uses a short link instead.
 */
export async function pickMedia(kind: MediaKind, limit = 4): Promise<MediaItem[]> {
  if (Platform.OS !== 'web') {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) return [];
  }

  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: kind === 'image' ? ['images'] : ['videos'],
    allowsMultipleSelection: kind === 'image',
    selectionLimit: kind === 'image' ? limit : 1,
    quality: 0.85,
    videoMaxDuration: 120,
  });

  if (result.canceled) return [];

  return result.assets.map((asset) => ({
    id: shortId('md'),
    kind,
    uri: asset.uri,
    width: asset.width,
    height: asset.height,
    duration: asset.duration ? Math.round(asset.duration / 1000) : undefined,
  }));
}

/**
 * One square photo for a face. The crop happens in the picker itself, so a
 * profile picture can be changed in a single gesture at any time.
 */
export async function pickAvatar(): Promise<string | undefined> {
  if (Platform.OS !== 'web') {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) return undefined;
  }

  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsMultipleSelection: false,
    allowsEditing: true,
    aspect: [1, 1],
    quality: 0.85,
  });

  if (result.canceled) return undefined;
  return result.assets[0]?.uri;
}

export function durationLabel(seconds?: number): string | undefined {
  if (!seconds) return undefined;
  const mins = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return `${mins}:${rest.toString().padStart(2, '0')}`;
}

/** Tall images are clamped so one portrait photo cannot own the whole feed. */
export function mediaAspect(item: MediaItem): number {
  if (!item.width || !item.height) return 4 / 3;
  const ratio = item.width / item.height;
  return Math.min(Math.max(ratio, 0.75), 1.9);
}
