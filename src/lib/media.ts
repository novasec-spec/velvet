import * as ImagePicker from 'expo-image-picker';
import { useEffect, useState } from 'react';

import { MEDIA_BUCKET, supabase } from './supabase';

export interface PickedImage {
  uri: string;
  mimeType: string;
  width: number;
  height: number;
}

export async function pickImages(opts: { multiple?: boolean; camera?: boolean; max?: number } = {}): Promise<PickedImage[]> {
  if (opts.camera) {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) throw new Error('Camera permission is needed.');
    const res = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.8, cameraType: ImagePicker.CameraType.front });
    if (res.canceled) return [];
    return res.assets.map(toPicked);
  }
  const res = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    quality: 0.8,
    allowsMultipleSelection: !!opts.multiple,
    selectionLimit: opts.max ?? (opts.multiple ? 6 : 1),
  });
  if (res.canceled) return [];
  return res.assets.map(toPicked);
}

function toPicked(a: ImagePicker.ImagePickerAsset): PickedImage {
  return { uri: a.uri, mimeType: a.mimeType ?? 'image/jpeg', width: a.width, height: a.height };
}

function extFor(mime: string) {
  if (mime.includes('png')) return 'png';
  if (mime.includes('webp')) return 'webp';
  if (mime.includes('gif')) return 'gif';
  if (mime.includes('heic')) return 'heic';
  return 'jpg';
}

function randomId() {
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}

/** Uploads a picked image to `${folder}/${random}.ext` and returns the storage path. */
export async function uploadImage(img: PickedImage, folder: string, bucket = MEDIA_BUCKET): Promise<string> {
  const body = await (await fetch(img.uri)).arrayBuffer();
  const path = `${folder}/${randomId()}.${extFor(img.mimeType)}`;
  const { error } = await supabase.storage.from(bucket).upload(path, body, { contentType: img.mimeType, upsert: false });
  if (error) throw error;
  return path;
}

// ---------- Signed URL cache (all media is private) ----------
const cache = new Map<string, { url: string; exp: number }>();
const inflight = new Map<string, Promise<string | null>>();

export async function signedUrl(path: string, bucket = MEDIA_BUCKET): Promise<string | null> {
  const key = bucket + ':' + path;
  const hit = cache.get(key);
  if (hit && hit.exp > Date.now()) return hit.url;
  if (inflight.has(key)) return inflight.get(key)!;
  const p = supabase.storage
    .from(bucket)
    .createSignedUrl(path, 60 * 60)
    .then(({ data }) => {
      inflight.delete(key);
      if (!data?.signedUrl) return null;
      cache.set(key, { url: data.signedUrl, exp: Date.now() + 55 * 60 * 1000 });
      return data.signedUrl;
    });
  inflight.set(key, p);
  return p;
}

export function useSignedUrl(path?: string | null, bucket = MEDIA_BUCKET) {
  const [url, setUrl] = useState<string | null>(() => {
    if (!path) return null;
    const hit = cache.get(bucket + ':' + path);
    return hit && hit.exp > Date.now() ? hit.url : null;
  });
  useEffect(() => {
    let alive = true;
    if (!path) {
      setUrl(null);
      return;
    }
    signedUrl(path, bucket).then((u) => alive && setUrl(u));
    return () => {
      alive = false;
    };
  }, [path, bucket]);
  return url;
}
