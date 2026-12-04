import * as Location from 'expo-location';
import { useEffect, useRef, useState } from 'react';
import { AppState, Linking, ScrollView, Switch, Text, View } from 'react-native';
import { AppButton, ui } from '../components/ui/app-layout';
import { GuidedSetupStep, useHelpAvailability } from '../components/halo-help';
import { isLocationSharingEnabled, loadLocationSharing, setLocationSharing, subscribeLocationSharing } from '../lib/locationPreference';

type Access = 'checking' | 'ready' | 'permission-needed' | 'services-off' | 'unavailable';
export default function LocationSharingScreen() {
  const [enabled, setEnabled] = useState(false);
  const [loading, setLoading] = useState(true);
  const [enabling, setEnabling] = useState(false);
  const [access, setAccess] = useState<Access>('checking');
  const [error, setError] = useState('');
  const mounted = useRef(true);
  const version = useRef(0);

  async function checkAccess() {
    try {
      const [permission, services] = await Promise.all([Location.getForegroundPermissionsAsync(), Location.hasServicesEnabledAsync()]);
      if (mounted.current) setAccess(!permission.granted ? 'permission-needed' : services ? 'ready' : 'services-off');
    } catch { if (mounted.current) setAccess('unavailable'); }
  }
  useEffect(() => {
    mounted.current = true;
    const unsubscribe = subscribeLocationSharing(() => { if (mounted.current) setEnabled(isLocationSharingEnabled()); });
    loadLocationSharing().then(value => { if (mounted.current) setEnabled(value); })
      .catch(() => { if (mounted.current) setError('Your preference could not be read. Location sharing is off.'); })
      .finally(() => { if (mounted.current) setLoading(false); });
    void checkAccess();
    const appState = AppState.addEventListener('change', state => { if (state === 'active') void checkAccess(); });
    return () => { mounted.current = false; version.current++; unsubscribe(); appState.remove(); };
  }, []);

  async function changeSharing(allowed: boolean) {
    const attempt = ++version.current;
    setError('');
    if (!allowed) {
      setEnabled(false); setEnabling(false);
      try { await setLocationSharing(false); }
      catch { if (mounted.current && attempt === version.current) setError('Sharing is off for this session, but the choice could not be saved. Try turning it off again before closing Halo.'); }
      return;
    }
    setEnabling(true); // Keep the switch available so an enable request can be cancelled.
    try {
      let permission = await Location.getForegroundPermissionsAsync();
      if (!mounted.current || attempt !== version.current) return;
      if (!permission.granted && permission.canAskAgain) permission = await Location.requestForegroundPermissionsAsync();
      if (!mounted.current || attempt !== version.current) return;
      if (!permission.granted) {
        setAccess('permission-needed'); setError('Allow location access for Halo in your phone settings to enable sharing.');
        return;
      }
      await setLocationSharing(true);
      if (!mounted.current || attempt !== version.current) return;
      setEnabled(isLocationSharingEnabled());
      void checkAccess();
    } catch { if (mounted.current && attempt === version.current) setError('Location sharing could not be enabled. Please try again.'); }
    finally { if (mounted.current && attempt === version.current) setEnabling(false); }
  }
  const ready = enabled && access === 'ready';
  useHelpAvailability(enabling);
  return <ScrollView style={ui.screen} contentContainerStyle={ui.content}>
    <View style={ui.pageHeader}>
      <Text style={ui.heading}>Location sharing</Text>
      <Text style={ui.body}>You control when Halo can use your phone location.</Text>
    </View>
    <GuidedSetupStep id="location" complete={!loading && ready} disabled={loading || enabling} />
    <View style={ui.card}>
      <Text style={ui.title} accessibilityRole="header">Share my location with Halo</Text>
      <Text style={ui.body}>Allow Halo to request your location for confirmed distress alerts and include a Maps link in emails to your saved emergency contacts.</Text>
      <View style={ui.row}>
        <Text style={[ui.label, { flex: 1 }]}>Share my location with app</Text>
        <Switch accessibilityLabel="Share my location with Halo" value={enabled || enabling} disabled={loading}
          trackColor={{ false: '#CCD2E0', true: '#A99BD4' }} thumbColor="#173B70" onValueChange={value => { void changeSharing(value); }} />
      </View>
      <View style={[ui.inset, ready ? ui.statusReady : ui.statusChecking]} accessibilityLiveRegion="polite">
        <Text style={ui.title}>{loading ? 'Loading your preference...' : enabling ? 'Enabling location sharing...' : enabled ? 'Location sharing is on' : 'Location sharing is off'}</Text>
        <Text style={ui.body}>{enabled ? access === 'permission-needed' ? 'Phone permission is disabled. Allow location access in settings.'
          : access === 'services-off' ? 'Phone location services are off. Turn them on to include location in alerts.'
          : 'Halo can request a position when a confirmed distress signal arrives.'
          : 'Halo will send distress alerts without requesting or including your location.'}</Text>
      </View>
      {access === 'permission-needed' && <AppButton secondary title="Open app settings" onPress={() => { void Linking.openSettings().catch(() => { if (mounted.current) setError('Open your phone settings and allow location access for Halo.'); }); }} />}
      {!!error && <Text style={ui.error} accessibilityRole="alert">{error}</Text>}
    </View>
    <View style={ui.card}>
      <Text style={ui.title} accessibilityRole="header">Your choice, at any time</Text>
      <Text style={ui.body}>Turn this off whenever you want. Halo stops an active lookup and leaves location out of alerts that have not been submitted.</Text>
      <Text style={ui.body}>Alerts already submitted cannot be changed. Halo does not continuously track your location.</Text>
    </View>
  </ScrollView>;
}
