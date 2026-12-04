import { useEffect, useState } from 'react';
import { Stack, useRouter } from 'expo-router';
import { ActivityIndicator, AppState, Linking, ScrollView, Text, View } from 'react-native';
import { AppButton, ui } from '../components/ui/app-layout';
import { useWearable } from '../hooks/use-wearable';
import { WearableMessage } from '../components/wearable-message';
import { GuidedSetupStep, useHelpAvailability } from '../components/halo-help';
import { bluetoothUnavailableReason, connectWearable, disconnectWearable, refreshRememberedWearable,
  refreshWearableReadiness, scanForWearables, skipWearableSetup, stopWearableScan, matchesWearableName } from '../lib/wearable';
import { connectionPresentation } from '../lib/wearablePresentation';

function connectionError(message: string | null) {
  if (!message) return '';
  if (/permission|Nearby devices/i.test(message)) return 'Allow Bluetooth access in your phone app settings, then try again.';
  if (/Turn on Bluetooth|Bluetooth is unavailable/i.test(message)) return 'Turn on Bluetooth and try again.';
  if (/disconnected/i.test(message)) return 'Keep your wearable powered on and nearby, then reconnect.';
  if (/timed out/i.test(message)) return 'The connection timed out. Keep your wearable nearby and try again.';
  return 'Unable to connect to your wearable. Keep it nearby and try again.';
}

export default function WearableSetupScreen() {
  const router = useRouter();
  const state = useWearable();
  const [pageError, setPageError] = useState('');
  const [leaving, setLeaving] = useState(false);
  const unavailable = bluetoothUnavailableReason();
  const busy = leaving || state.phase === 'permission' || state.phase === 'connecting';
  useHelpAvailability(busy);
  const guideReady = state.phase === 'connected' && !!state.connected && state.readiness === 'ready'
    && /^Listening for/.test(state.messageStatus);
  const devices = state.devices.filter(device => matchesWearableName(device.name) || device.id === state.remembered?.id);
  const error = pageError || connectionError(state.error);
  const presentation = connectionPresentation(state, !!unavailable);
  useEffect(() => {
    void refreshRememberedWearable();
    void refreshWearableReadiness();
    const subscription = AppState.addEventListener('change', next => { if (next === 'active') void refreshWearableReadiness(); });
    return () => { subscription.remove(); void stopWearableScan().catch(() => undefined); };
  }, []);

  async function continueSetup() {
    setLeaving(true); setPageError('');
    try { await skipWearableSetup(); router.replace('/'); }
    catch { setPageError('Could not finish setup. Please try again.'); }
    finally { setLeaving(false); }
  }
  async function search() {
    setPageError('');
    try { if (state.phase === 'scanning') await stopWearableScan(); else await scanForWearables(); }
    catch { setPageError('Unable to search right now. Please try again.'); }
  }

  return <>
    <Stack.Screen options={{ headerBackVisible: router.canGoBack() && !busy, gestureEnabled: router.canGoBack() && !busy }} />
    <ScrollView style={ui.screen} contentContainerStyle={ui.content}>
    <View style={ui.pageHeader}>
      <Text style={ui.heading}>Connect your wearable</Text>
      <Text style={ui.body}>Power on your Halo wearable and keep it close to your phone.</Text>
    </View>
    <GuidedSetupStep id="wearable" complete={guideReady} disabled={busy} />
    <View style={[ui.card, presentation.tone === 'ready' ? ui.statusReady : presentation.tone === 'blocked' ? ui.statusBlocked : ui.statusChecking]} accessibilityLiveRegion="polite">
      <Text style={ui.eyebrow}>Connection status</Text>
      <Text style={[ui.title, presentation.tone === 'ready' ? ui.readyText : presentation.tone === 'blocked' ? ui.blockedText : null]}>{presentation.title}</Text>
      <Text style={ui.body}>{presentation.description}</Text>
      {(busy || state.phase === 'scanning' || presentation.tone === 'checking') && <ActivityIndicator color="#173B70" />}
      {state.connected && <Text style={ui.label}>{state.connected.name}</Text>}
      {!!error && <Text style={ui.error} accessibilityRole="alert">{error}</Text>}
    </View>
    <WearableMessage />
    {!unavailable && !state.connected && <View style={ui.card}>
      <Text style={ui.title} accessibilityRole="header">Find and connect</Text>
      <Text style={ui.body}>Search for a nearby wearable, then use its Connect button.</Text>
      <AppButton title={state.phase === 'scanning' ? 'Stop searching' : 'Find my wearable'} disabled={busy} onPress={() => void search()} />
      {state.remembered && <View style={ui.inset}>
        <Text style={ui.label}>Saved wearable</Text>
        <Text style={ui.title}>{state.remembered.name}</Text>
        <AppButton secondary title="Reconnect saved wearable" disabled={busy} onPress={() => { void connectWearable(state.remembered!); }} />
      </View>}
      <View style={ui.divider}>
        <Text style={ui.label}>Nearby wearables</Text>
        {!devices.length && <Text style={ui.body}>{state.phase === 'scanning' ? 'Keep your wearable nearby while we look for it.' : 'Tap Find my wearable to see available devices here.'}</Text>}
        {devices.map(device => <View key={device.id} style={ui.inset}>
          <Text style={ui.title}>{device.name}</Text>
          <AppButton secondary title={device.connectable ? 'Connect' : 'Currently unavailable'} accessibilityLabel={`Connect to ${device.name}`}
            disabled={busy || !device.connectable} onPress={() => { void connectWearable(device); }} />
        </View>)}
      </View>
    </View>}
    {(!unavailable || state.remembered || state.connected) && <View style={ui.card}>
      <Text style={ui.title} accessibilityRole="header">Connection settings</Text>
      <Text style={ui.body}>Manage Bluetooth access or change your connected wearable.</Text>
      {!unavailable && <AppButton secondary title="Bluetooth permissions" disabled={busy} onPress={() => { void Linking.openSettings().catch(() => setPageError('Open your phone app settings to allow Bluetooth access.')); }} />}
      {state.connected && <AppButton secondary title="Disconnect wearable" disabled={busy} onPress={() => { void disconnectWearable(); }} />}
      {state.remembered && <AppButton destructive title="Forget saved wearable" disabled={busy} onPress={() => { void disconnectWearable(true); }} />}
    </View>}
    <View style={ui.card}>
      <Text style={ui.title} accessibilityRole="header">Return to Halo</Text>
      <Text style={ui.body}>{state.connected ? 'Your connection stays active as you use your safety tools.' : 'You can return here from the home screen whenever you are ready.'}</Text>
      <AppButton title={state.connected ? 'Done' : 'Set up later'} disabled={busy} onPress={() => void continueSetup()} />
    </View>
    </ScrollView>
  </>;
}
