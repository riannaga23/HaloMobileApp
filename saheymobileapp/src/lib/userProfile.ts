import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const KEY = 'halo.user-profile.v1';
export type UserProfile = {
  setupComplete: boolean; storageConsent: boolean; shareInAlerts: boolean;
  name: string; phoneNumber: string;
};
export type AlertSender = { name: string; phoneNumber?: string; sharingConsent: true };
export const emptyUserProfile = (): UserProfile => ({ setupComplete: false, storageConsent: false, shareInAlerts: false, name: '', phoneNumber: '' });

function normalise(input: Omit<UserProfile, 'setupComplete'>): UserProfile {
  if (input.storageConsent !== true) return { ...emptyUserProfile(), setupComplete: true };
  if (typeof input.name !== 'string' || /[\u0000-\u001f\u007f\u2028\u2029]/u.test(input.name)) throw new Error('Enter a name without line breaks or control characters.');
  const name = input.name.trim().replace(/\s+/gu, ' ');
  if (!name || name.length > 80) throw new Error('Enter a name of up to 80 characters, or continue without a profile.');
  if (typeof input.phoneNumber !== 'string' || /[\u0000-\u001f\u007f\u2028\u2029]/u.test(input.phoneNumber)) throw new Error('Enter a valid phone number or leave it empty.');
  const phoneNumber = input.phoneNumber.trim();
  const digits = phoneNumber.replace(/\D/g, '');
  if (phoneNumber && (phoneNumber.length > 32 || !/^\+?[0-9() .-]+$/.test(phoneNumber) || digits.length < 7 || digits.length > 15)) {
    throw new Error('Enter a phone number with 7 to 15 digits, or leave it empty.');
  }
  return { setupComplete: true, storageConsent: true, shareInAlerts: input.shareInAlerts === true, name, phoneNumber };
}

export async function loadUserProfile(): Promise<UserProfile> {
  const raw = Platform.OS === 'web'
    ? typeof localStorage === 'undefined' ? null : localStorage.getItem(KEY)
    : await SecureStore.getItemAsync(KEY);
  if (!raw) return emptyUserProfile();
  const value = JSON.parse(raw);
  if (!value || value.version !== 1 || value.setupComplete !== true || typeof value.storageConsent !== 'boolean' || typeof value.shareInAlerts !== 'boolean') {
    throw new Error('Your saved profile could not be read. Please try again.');
  }
  return normalise(value);
}

export async function saveUserProfile(input: Omit<UserProfile, 'setupComplete'>): Promise<UserProfile> {
  const profile = normalise(input);
  const encoded = JSON.stringify({ version: 1, ...profile });
  if (Platform.OS === 'web') {
    if (typeof localStorage === 'undefined') throw new Error('Browser storage is unavailable.');
    localStorage.setItem(KEY, encoded);
  } else {
    await SecureStore.setItemAsync(KEY, encoded);
  }
  return profile;
}

export function clearUserProfile(): Promise<UserProfile> {
  return saveUserProfile({ ...emptyUserProfile(), storageConsent: false });
}

export function getAlertSender(profile: UserProfile): AlertSender | undefined {
  if (!profile.storageConsent || !profile.shareInAlerts) return undefined;
  const saved = normalise(profile);
  return { name: saved.name, ...(saved.phoneNumber ? { phoneNumber: saved.phoneNumber } : {}), sharingConsent: true };
}
