import { Pressable, StyleSheet, Text, type StyleProp, type ViewStyle } from 'react-native';

export function AppButton({ title, onPress, disabled = false, secondary = false, destructive = false, style, accessibilityLabel }: {
  title: string; onPress: () => void; disabled?: boolean; secondary?: boolean; destructive?: boolean;
  style?: StyleProp<ViewStyle>; accessibilityLabel?: string;
}) {
  return <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel || title} accessibilityState={{ disabled }} onPress={onPress} disabled={disabled}
    style={({ pressed }) => [ui.button, secondary && ui.secondaryButton, destructive && ui.destructiveButton, style, disabled && ui.disabled, pressed && ui.pressed]}>
    <Text style={[ui.buttonText, secondary && ui.secondaryButtonText, destructive && ui.destructiveButtonText]}>{title}</Text>
  </Pressable>;
}

export const ui = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#F7F8FC' },
  content: { flexGrow: 1, width: '100%', maxWidth: 640, alignSelf: 'center', padding: 24, paddingBottom: 40, gap: 20 },
  pageHeader: { gap: 8, paddingVertical: 4 },
  sectionHeader: { gap: 6 },
  eyebrow: { color: '#173B70', fontSize: 12, fontWeight: '700', letterSpacing: 1.2, textTransform: 'uppercase' },
  heading: { color: '#172B4D', fontSize: 28, lineHeight: 34, fontWeight: '700' },
  body: { color: '#172B4D', fontSize: 15, lineHeight: 23 },
  title: { color: '#172B4D', fontSize: 18, fontWeight: '600', lineHeight: 25 },
  card: { padding: 20, gap: 12, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E9E5F5', borderRadius: 16 },
  inset: { padding: 16, gap: 10, backgroundColor: '#F7F8FC', borderWidth: 1, borderColor: '#E9E5F5', borderRadius: 12 },
  divider: { borderTopWidth: 1, borderColor: '#E9E5F5', paddingTop: 16, gap: 12, marginTop: 4 },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  actionRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  actionButton: { flexGrow: 1, flexBasis: 120 },
  statusReady: { backgroundColor: '#E8F5ED', borderColor: '#BCDCC8' },
  statusBlocked: { backgroundColor: '#FDEDEC', borderColor: '#EDC5C2' },
  statusChecking: { backgroundColor: '#E9E5F5', borderColor: '#A99BD4' },
  readyText: { color: '#20603C' },
  blockedText: { color: '#8F3434' },
  button: { minHeight: 50, paddingHorizontal: 18, paddingVertical: 14, borderRadius: 12, backgroundColor: '#173B70', borderColor: '#173B70', borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  buttonText: { color: '#FFFFFF', fontSize: 16, fontWeight: '600', textAlign: 'center' },
  secondaryButton: { backgroundColor: '#E9E5F5', borderColor: '#A99BD4', borderWidth: 1 },
  secondaryButtonText: { color: '#173B70' },
  destructiveButton: { backgroundColor: '#FFF4F2', borderColor: '#EDC5C2', borderWidth: 1 },
  destructiveButtonText: { color: '#C62828' },
  input: { minHeight: 52, borderWidth: 1, borderColor: '#A99BD4', backgroundColor: '#FFFFFF', borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, fontSize: 16, color: '#172B4D' },
  label: { fontSize: 14, fontWeight: '600', color: '#173B70' },
  link: { color: '#173B70', fontSize: 15, fontWeight: '600' },
  error: { color: '#C62828', fontSize: 15, lineHeight: 22 },
  disabled: { opacity: 0.45 },
  pressed: { opacity: 0.7 },
});
