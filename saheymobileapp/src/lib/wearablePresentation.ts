import type { WearableSnapshot } from './wearable';

type ConnectionState = Pick<WearableSnapshot, 'phase' | 'readiness' | 'connected' | 'messageStatus'>;
export function connectionPresentation(state: ConnectionState, unavailable = false): { tone: 'ready' | 'blocked' | 'checking'; title: string; description: string } {
  if (unavailable) return { tone: 'blocked', title: 'Connection unavailable', description: 'Use the Halo Android app on a physical phone to connect your wearable.' };
  if (state.readiness === 'unavailable') return { tone: 'blocked', title: 'Connection unavailable', description: 'Check Bluetooth in your phone settings, then reopen Halo and try again.' };
  if (state.readiness === 'permission-required') return { tone: 'blocked', title: 'Bluetooth access needed', description: 'Tap Find my wearable to allow Bluetooth access, or review app permissions below.' };
  if (state.readiness === 'bluetooth-off') return { tone: 'blocked', title: 'Bluetooth is off', description: 'Turn on Bluetooth on your phone before connecting your wearable.' };
  if (state.readiness !== 'ready') return { tone: 'checking', title: 'Checking connection readiness', description: 'Checking Bluetooth and app permissions.' };
  if (state.connected) {
    if (/No message notifications|Could not enable messages/.test(state.messageStatus)) return { tone: 'blocked', title: 'Connected, alerts need attention', description: 'Disconnect and reconnect your wearable to enable alerts.' };
    return { tone: 'ready', title: 'Wearable connected', description: 'Your wearable is connected. Keep it nearby and powered on.' };
  }
  if (state.phase === 'scanning') return { tone: 'ready', title: 'Searching for your wearable', description: 'Select your wearable in the results below when it appears.' };
  if (state.phase === 'connecting' || state.phase === 'permission') return { tone: 'checking', title: state.phase === 'connecting' ? 'Connecting to your wearable' : 'Checking Bluetooth access', description: 'Keep your wearable close while Halo connects.' };
  return { tone: 'ready', title: 'Ready to connect', description: 'Bluetooth and permissions are ready. Find your wearable or reconnect a saved one below.' };
}
