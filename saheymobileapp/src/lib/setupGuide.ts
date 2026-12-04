import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

export const guideSteps = [
  {
    id: 'wearable', route: '/wearable-setup', title: 'Connect your wearable', action: 'Open wearable connection',
    description: 'Power on your Halo bracelet and keep it nearby. Tap Find my wearable, then Connect beside your device. Wait until Halo is listening for wearable messages.',
    waiting: 'Connect your bracelet and enable its message connection to continue.',
  },
  {
    id: 'location', route: '/location-sharing', title: 'Choose location sharing', action: 'Open location sharing',
    description: 'We recommend turning on Share my location with app and allowing phone location access. When a position is available, confirmed distress emails can include a Maps link. You can continue without location.',
    waiting: 'Enable sharing and phone location access, or continue without location. Your choice can be changed later.',
  },
  {
    id: 'pattern', route: '/tapping-pattern', title: 'Set your tapping pattern', action: 'Open tapping pattern',
    description: 'With your bracelet connected, tap Begin wearable setup. Record at least three taps on the bracelet and follow the page instructions until your pattern is saved.',
    waiting: 'Follow the recording instructions and wait for the saved-pattern screen before continuing.',
  },
  {
    id: 'contacts', route: '/emergency-contact', title: 'Add emergency contacts', action: 'Open emergency contacts',
    description: 'Add the name and email address of someone you trust, then tap Save contact. A confirmed distress alert emails every saved contact. You can save up to 10 contacts.',
    waiting: 'Save at least one contact to finish the guide. Finish or cancel any open contact form first.',
  },
] as const;

export type GuideStep = typeof guideSteps[number]['id'];
export type GuideState = { offered: boolean; active: boolean; step: GuideStep; locationSkipped: boolean };
export const emptyGuideState = (): GuideState => ({ offered: false, active: false, step: 'wearable', locationSkipped: false });
const KEY = 'halo.setup-guide.v1';

export function parseGuideState(raw: string | null): GuideState {
  if (!raw) return emptyGuideState();
  const value: unknown = JSON.parse(raw);
  if (!value || typeof value !== 'object') throw new Error('Invalid guide preference');
  const item = value as Record<string, unknown>;
  if (item.version !== 1 || typeof item.offered !== 'boolean' || typeof item.active !== 'boolean'
    || typeof item.locationSkipped !== 'boolean' || !guideSteps.some(step => step.id === item.step)) {
    throw new Error('Invalid guide preference');
  }
  return { offered: item.offered, active: item.active, step: item.step as GuideStep, locationSkipped: item.locationSkipped };
}

export async function loadGuideState(): Promise<GuideState> {
  const raw = Platform.OS === 'web'
    ? (typeof localStorage === 'undefined' ? null : localStorage.getItem(KEY))
    : await SecureStore.getItemAsync(KEY);
  return parseGuideState(raw);
}

let writes: Promise<void> = Promise.resolve();
export function saveGuideState(state: GuideState): Promise<void> {
  const raw = JSON.stringify({ version: 1, ...state });
  const write = writes.catch(() => undefined).then(async () => {
    if (Platform.OS === 'web') {
      if (typeof localStorage === 'undefined') throw new Error('Browser storage unavailable');
      localStorage.setItem(KEY, raw);
    } else await SecureStore.setItemAsync(KEY, raw);
  });
  writes = write;
  return write;
}

export const pageHelp: Record<string, { title: string; description: string }> = {
  '/': { title: 'Your Halo home', description: 'Check your bracelet connection and open your safety tools. Manage wearable reconnects your bracelet. Profile settings controls which personal details you save and share in alerts. Use the setup guide whenever you need a refresher.' },
  '/wearable-setup': { title: 'Wearable connection', description: 'Search for your nearby Halo bracelet, connect, and check that Halo is listening for messages. Allow Bluetooth access when asked. A saved device is not necessarily connected. Real Bluetooth testing requires a supported physical phone and bracelet.' },
  '/location-sharing': { title: 'Location sharing', description: 'Choose whether Halo can request your phone location for confirmed distress emails. Sharing is recommended but optional. Both Halo sharing and phone location access must be on. If a position is unavailable, the alert can still be sent without it.' },
  '/tapping-pattern': { title: 'Tapping pattern', description: 'Record your help signal on the connected bracelet using at least three taps. Follow the recording instructions and wait for saving to finish. Reset pattern starts replacement setup. Opening Help never records, resets, or tests a distress signal.' },
  '/emergency-contact': { title: 'Emergency contacts', description: 'Save, edit, or remove up to 10 names and email addresses. Confirmed distress alerts email all saved contacts. Location is included only when sharing is enabled and a position is available. Saving a contact does not send a test alert.' },
  '/profile': { title: 'Your optional profile', description: 'Choose whether to save your name and callback number on this phone, and separately whether to include them in alerts. You can skip Profile and still use Halo. Saving or skipping the first Profile screen leads to the setup guide offer.' },
};
