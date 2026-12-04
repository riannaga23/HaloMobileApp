import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { AppButton, ui } from '../components/ui/app-layout';
import { WearableMessage } from '../components/wearable-message';
import { ResumeSetupGuide, useHaloHelp } from '../components/halo-help';
import { useWearable } from '../hooks/use-wearable';
import { loadWearableSetup } from '../lib/wearableStorage';
import { emptyUserProfile, loadUserProfile } from '../lib/userProfile';

export default function MenuScreen() {
  const router = useRouter();
  const { offerSetupOnce } = useHaloHelp();
  const { skipProfile } = useLocalSearchParams<{ skipProfile?: string }>();
  const wearable = useWearable();
  const messagesUnavailable = !!wearable.connected && /No message notifications|Could not enable messages/.test(wearable.messageStatus);
  const [checkingSetup, setCheckingSetup] = useState(true);
  const [profile, setProfile] = useState(emptyUserProfile);
  useFocusEffect(useCallback(() => {
    let active = true;
    setCheckingSetup(true);
    Promise.all([
      loadUserProfile().catch(() => ({ ...emptyUserProfile(), setupComplete: true })),
      loadWearableSetup(),
    ]).then(async ([savedProfile, setup]) => {
      if (!active) return;
      setProfile(savedProfile);
      if (!savedProfile.setupComplete && skipProfile !== '1') {
        router.replace({ pathname: '/profile', params: { onboarding: '1' } });
        return;
      }
      const offered = await offerSetupOnce(() => active);
      if (!active) return;
      if (!offered && !setup.completed) router.replace('/wearable-setup');
      else setCheckingSetup(false);
    }).catch(() => { if (active) router.replace('/wearable-setup'); });
    return () => { active = false; };
  }, [router, skipProfile, offerSetupOnce]));
  if (checkingSetup) return <View style={[ui.screen, styles.loading]}><ActivityIndicator color="#173B70" accessibilityLabel="Loading Halo setup" /></View>;
  return (
    <ScrollView style={ui.screen} contentContainerStyle={ui.content}>
      <View style={styles.intro}>
        <View style={styles.brandRow}>
          <View style={styles.haloMark} accessibilityElementsHidden importantForAccessibility="no" />
          <Text style={styles.brand}>halo</Text>
        </View>
        <Text style={styles.greeting}>{profile.name ? `Hi, ${profile.name}.` : 'Hi there.'}</Text>
        <Text style={ui.heading}>Your safety comes first.</Text>
        <Text style={ui.body}>Stay connected to your bracelet and your trusted circle.</Text>
      </View>
      <View style={[ui.card, wearable.connected && styles.connectionCard, messagesUnavailable && ui.statusBlocked]}>
        <View style={ui.row}>
          <Text style={ui.title}>{messagesUnavailable ? 'Check your Halo' : wearable.connected ? "You're connected" : 'Connect your Halo'}</Text>
          <Text style={[styles.badge, wearable.connected && styles.connected]}>{wearable.connected ? 'Connected' : 'Not connected'}</Text>
        </View>
        <Text style={ui.body}>{messagesUnavailable ? 'Your bracelet is connected, but alerts need attention. Open Manage wearable to reconnect.'
          : wearable.connected ? 'Your Halo bracelet is connected.' : 'Connect your Halo bracelet to receive distress signals.'}</Text>
        <AppButton secondary title="Manage wearable" onPress={() => router.push('/wearable-setup')} />
      </View>
      <WearableMessage />
      <ResumeSetupGuide />
      <View style={ui.card}>
        <View style={ui.sectionHeader}>
          <Text style={ui.eyebrow}>Your safety tools</Text>
          <Text style={ui.title}>What would you like to do?</Text>
        </View>
        {[
          { href: '/tapping-pattern', title: 'Tapping pattern', detail: 'Choose the taps that signal you need help.' },
          { href: '/emergency-contact', title: 'Emergency contacts', detail: 'Manage your trusted circle.' },
          { href: '/location-sharing', title: 'Location sharing', detail: 'Choose whether Halo can use your phone location.' },
          { href: '/profile', title: 'Profile settings', detail: 'Your name, phone number and privacy choices.' },
        ].map(item => <View key={item.href} style={ui.divider}>
          <Text style={ui.body}>{item.detail}</Text>
          <AppButton title={item.title} onPress={() => router.push(item.href as '/tapping-pattern' | '/emergency-contact' | '/location-sharing' | '/profile')} />
        </View>)}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  loading: { alignItems: 'center', justifyContent: 'center' },
  intro: { gap: 10, paddingVertical: 8 },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  haloMark: { width: 30, height: 30, borderRadius: 15, borderWidth: 4, borderColor: '#A99BD4' },
  brand: { color: '#173B70', fontSize: 36, lineHeight: 44, fontWeight: '700', letterSpacing: -1 },
  connectionCard: { backgroundColor: '#E9E5F5', borderColor: '#A99BD4' },
  badge: { color: '#172B4D', backgroundColor: '#E9E5F5', fontSize: 12, fontWeight: '600', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 20 },
  connected: { color: '#176144', backgroundColor: '#E5F4EC' },
  greeting: { color: '#173B70', fontFamily: Platform.select({ ios: 'Georgia', android: 'serif', default: 'Georgia, serif' }),
    fontStyle: 'italic', fontSize: 30, lineHeight: 40, paddingVertical: 4 },
});
