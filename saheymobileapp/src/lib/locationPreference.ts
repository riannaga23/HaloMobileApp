import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const KEY = 'halo.location-sharing.v1';
let enabled = false;
let loaded = false;
let revision = 0;
let revocations = 0;
let sessionDisabled = false;
let writes: Promise<void> = Promise.resolve();
const listeners = new Set<() => void>();
export const isLocationSharingEnabled = () => loaded && enabled;
export const getLocationRevocationVersion = () => revocations;
export function subscribeLocationSharing(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
function publish(value: boolean) {
  enabled = value; loaded = true;
  listeners.forEach(listener => listener());
}

export async function loadLocationSharing(): Promise<boolean> {
  if (sessionDisabled) return false;
  const attempt = revision;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const raw = await Promise.race([
      Platform.OS === 'web' ? Promise.resolve(typeof localStorage === 'undefined' ? null : localStorage.getItem(KEY)) : SecureStore.getItemAsync(KEY),
      new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error('Location preference could not be read.')), 2_000); }),
    ]);
    let allowed = false;
    if (raw !== null) {
      const value = JSON.parse(raw);
      if (!value || value.version !== 1 || typeof value.enabled !== 'boolean') throw new Error('Location preference could not be read.');
      allowed = value.enabled;
    }
    if (attempt === revision) {
      if (enabled && !allowed) revocations++;
      publish(allowed);
    }
    return isLocationSharingEnabled();
  } catch (error) {
    if (attempt === revision) { if (enabled) revocations++; publish(false); }
    throw error;
  } finally { if (timer !== undefined) clearTimeout(timer); }
}

export async function setLocationSharing(allowed: boolean): Promise<void> {
  const attempt = ++revision;
  if (!allowed) {
    revocations++;
    sessionDisabled = true;
    publish(false); // Revoke immediately, before any storage write can finish.
  }
  const write = writes.catch(() => undefined).then(async () => {
    const value = JSON.stringify({ version: 1, enabled: allowed });
    if (Platform.OS === 'web') {
      if (typeof localStorage === 'undefined') throw new Error('Browser storage is unavailable.');
      localStorage.setItem(KEY, value);
    } else await SecureStore.setItemAsync(KEY, value);
  });
  writes = write;
  await write;
  if (attempt === revision) { sessionDisabled = false; publish(allowed); }
}
