import * as Location from 'expo-location';
import { Platform } from 'react-native';

import { supabase } from './supabase';

/** Asks for location once and saves an approximate (~1 km) position. Returns false if denied. */
export async function shareApproxLocation(uid: string): Promise<boolean> {
  let lat: number;
  let lng: number;
  if (Platform.OS === 'web') {
    if (typeof navigator === 'undefined' || !navigator.geolocation) throw new Error('This browser has no location support.');
    const pos = await new Promise<GeolocationPosition>((resolve, reject) =>
      navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: false, timeout: 15000, maximumAge: 600000 }),
    ).catch(() => null);
    if (!pos) return false;
    lat = pos.coords.latitude;
    lng = pos.coords.longitude;
  } else {
    const perm = await Location.requestForegroundPermissionsAsync();
    if (!perm.granted) return false;
    const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Low });
    lat = pos.coords.latitude;
    lng = pos.coords.longitude;
  }
  const { error } = await supabase.from('vl_locations').upsert({ user_id: uid, lat, lng });
  if (error) throw error;
  return true;
}

export async function clearLocation(uid: string) {
  const { error } = await supabase.from('vl_locations').delete().eq('user_id', uid);
  if (error) throw error;
}

export async function hasLocation(uid: string) {
  const { data } = await supabase.from('vl_locations').select('updated_at').eq('user_id', uid).maybeSingle();
  return (data as { updated_at: string } | null)?.updated_at ?? null;
}
