import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Platform, ScrollView, Switch, Text, TextInput, View } from 'react-native';
import { AppButton, ui } from '../components/ui/app-layout';
import { HelpButton, useHelpAvailability } from '../components/halo-help';
import { clearUserProfile, loadUserProfile, saveUserProfile } from '../lib/userProfile';

export default function ProfileScreen() {
  const router = useRouter();
  const { onboarding } = useLocalSearchParams<{ onboarding?: string }>();
  const firstRun = onboarding === '1';
  const [name, setName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [storageConsent, setStorageConsent] = useState(false);
  const [shareInAlerts, setShareInAlerts] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [error, setError] = useState('');
  const saving = useRef(false);
  const mounted = useRef(true);
  useHelpAvailability(busy);

  useEffect(() => {
    mounted.current = true;
    let active = true;
    setLoading(true); setLoadFailed(false); setError('');
    loadUserProfile().then(profile => {
      if (!active) return;
      setName(profile.name); setPhoneNumber(profile.phoneNumber);
      setStorageConsent(profile.storageConsent); setShareInAlerts(profile.shareInAlerts);
    }).catch(() => { if (active) { setLoadFailed(true); setError('Your profile could not be loaded. Try again before changing it.'); } })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; mounted.current = false; };
  }, [attempt]);

  function leave() {
    if (firstRun || !router.canGoBack()) router.replace('/');
    else router.back();
  }
  async function save(clear = false) {
    if (saving.current || loading || loadFailed) return;
    saving.current = true; setBusy(true); setError('');
    try {
      if (clear) await clearUserProfile();
      else await saveUserProfile({ name, phoneNumber, storageConsent, shareInAlerts });
      if (mounted.current) leave();
    } catch (cause) {
      if (mounted.current) setError(cause instanceof Error ? cause.message : 'Your profile could not be saved. Please try again.');
    } finally {
      saving.current = false;
      if (mounted.current) setBusy(false);
    }
  }

  return <>
    <Stack.Screen options={{ title: firstRun ? 'Welcome to Halo' : 'Profile settings', headerRight: firstRun ? () => null : () => <HelpButton />, headerBackVisible: !firstRun && !busy, gestureEnabled: !firstRun && !busy }} />
    <ScrollView style={ui.screen} contentContainerStyle={ui.content} keyboardShouldPersistTaps="handled">
      <View style={ui.pageHeader}>
        <Text style={ui.heading}>{firstRun ? 'Make Halo yours.' : 'Your profile'}</Text>
        <Text style={ui.body}>Choose what you want to share. Your profile is optional, and alerts work without it.</Text>
      </View>
      {loading ? <ActivityIndicator color="#173B70" accessibilityLabel="Loading your profile" /> : loadFailed ? <View style={ui.card}>
        <Text style={ui.error} accessibilityRole="alert">{error}</Text>
        <AppButton title="Try again" onPress={() => setAttempt(value => value + 1)} />
        {firstRun && <AppButton secondary title="Continue without a profile" onPress={() => router.replace({ pathname: '/', params: { skipProfile: '1' } })} />}
        {!firstRun && <AppButton secondary title="Back to Halo" onPress={leave} />}
      </View> : <>
        <View style={ui.card}>
          <Text style={ui.title} accessibilityRole="header">Your permission</Text>
          <Text style={ui.body}>Halo uses your name for a personal greeting. Your phone number is optional.</Text>
          <View style={ui.row}>
            <Text style={[ui.label, { flex: 1 }]}>Save my profile on this device</Text>
            <Switch accessibilityLabel="Allow Halo to save my profile on this device" value={storageConsent} disabled={busy}
              trackColor={{ false: '#CCD2E0', true: '#A99BD4' }} thumbColor="#173B70"
              onValueChange={allowed => { setStorageConsent(allowed); if (!allowed) { setName(''); setPhoneNumber(''); setShareInAlerts(false); } }} />
          </View>
          <Text style={ui.body}>{Platform.OS === 'web' ? 'If you agree, your details are saved in this browser.' : 'If you agree, your details are saved in protected storage on this phone.'}</Text>
        </View>
        {storageConsent && <View style={ui.card}>
          <Text style={ui.title} accessibilityRole="header">About you</Text>
          <Text style={ui.label}>What should we call you?</Text>
          <TextInput style={ui.input} accessibilityLabel="Your name" placeholder="Your name" placeholderTextColor="#69788D"
            value={name} onChangeText={setName} autoCapitalize="words" maxLength={80} editable={!busy} textContentType="name" />
          <Text style={ui.label}>Phone number (optional)</Text>
          <TextInput style={ui.input} accessibilityLabel="Your phone number, optional" placeholder="Include your country code" placeholderTextColor="#69788D"
            value={phoneNumber} onChangeText={setPhoneNumber} keyboardType="phone-pad" autoCorrect={false} maxLength={32} editable={!busy} textContentType="telephoneNumber" />
          <View style={ui.divider}>
            <View style={ui.row}>
              <Text style={[ui.label, { flex: 1 }]}>Include my details in distress emails</Text>
              <Switch accessibilityLabel="Allow my name and phone number in distress emails" value={shareInAlerts} onValueChange={setShareInAlerts} disabled={busy}
                trackColor={{ false: '#CCD2E0', true: '#A99BD4' }} thumbColor="#173B70" />
            </View>
            <Text style={ui.body}>If enabled, your name and any saved phone number are sent through Resend to all saved emergency contacts when a confirmed distress signal arrives.</Text>
            <Text style={ui.body}>Saved changes apply to future alerts. Details already emailed cannot be recalled.</Text>
          </View>
        </View>}
        <View style={ui.card}>
          {!!error && <Text style={ui.error} accessibilityRole="alert">{error}</Text>}
          <AppButton title={busy ? 'Saving...' : firstRun ? 'Continue' : 'Save changes'} onPress={() => void save()} disabled={busy} />
          {firstRun ? <AppButton secondary title="Skip for now" onPress={() => void save(true)} disabled={busy} />
            : <AppButton secondary title="Cancel" onPress={leave} disabled={busy} />}
          {!firstRun && <AppButton destructive title="Remove my saved details" disabled={busy} onPress={() => Alert.alert('Remove your profile details?', 'This clears your saved name and phone number and turns off profile sharing for future alerts.', [
            { text: 'Cancel', style: 'cancel' }, { text: 'Remove details', style: 'destructive', onPress: () => { void save(true); } },
          ])} />}
        </View>
      </>}
    </ScrollView>
  </>;
}
