import { Stack } from 'expo-router';
import DistressEmailListener from '../components/distress-email-listener';
import { HaloHelpProvider, HelpButton } from '../components/halo-help';

export default function RootLayout() {
  return (
    <HaloHelpProvider>
      <DistressEmailListener />
      <Stack screenOptions={{ headerRight: () => <HelpButton />, headerStyle: { backgroundColor: '#F7F8FC' }, headerTintColor: '#172B4D', headerTitleStyle: { fontWeight: '600' }, headerShadowVisible: false, contentStyle: { backgroundColor: '#F7F8FC' } }}>
        <Stack.Screen name="index" options={{ title: 'Halo' }} />
        <Stack.Screen name="wearable-setup" options={{ title: 'Wearable Connection', headerBackVisible: false, gestureEnabled: false }} />
        <Stack.Screen name="tapping-pattern" options={{ title: 'Tapping Pattern' }} />
        <Stack.Screen name="emergency-contact" options={{ title: 'Emergency Contacts' }} />
        <Stack.Screen name="location-sharing" options={{ title: 'Location Sharing' }} />
        <Stack.Screen name="profile" options={{ title: 'Profile settings' }} />
      </Stack>
    </HaloHelpProvider>
  );
}
