import { useFocusEffect, usePathname, useRouter } from 'expo-router';
import { createContext, type ReactNode, useCallback, useContext, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getDistressEmailStatus, subscribeDistressEmail } from '../lib/distressEmail';
import { isWearableSetupRecording } from '../lib/wearable';
import { emptyGuideState, guideSteps, loadGuideState, pageHelp, saveGuideState, type GuideState, type GuideStep } from '../lib/setupGuide';
import { AppButton, ui } from './ui/app-layout';

type Sheet = 'welcome' | 'help' | 'guide' | 'complete' | null;
type HelpContext = {
  state: GuideState;
  available: boolean;
  offerSetupOnce: (isCurrent?: () => boolean) => Promise<boolean>;
  openHelp: () => void;
  openGuide: () => void;
  advance: (step: GuideStep, skipLocation?: boolean) => void;
  setBlocked: (token: symbol, blocked: boolean) => void;
};
const Context = createContext<HelpContext | null>(null);
export function useHaloHelp() {
  const value = useContext(Context);
  if (!value) throw new Error('Halo help must be inside HaloHelpProvider');
  return value;
}

export function HaloHelpProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const [state, setState] = useState(emptyGuideState);
  const current = useRef(state);
  const loadTask = useRef<Promise<void> | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [storageError, setStorageError] = useState('');
  const [sheet, setSheet] = useState<Sheet>(null);
  const automaticOffer = useRef(false);
  const blockers = useRef(new Set<symbol>());
  const [blocked, setIsBlocked] = useState(false);
  const sending = useSyncExternalStore(subscribeDistressEmail, getDistressEmailStatus, getDistressEmailStatus).phase === 'sending';
  const mounted = useRef(true);

  const ensureLoaded = useCallback(() => {
    if (!loadTask.current) loadTask.current = loadGuideState().then(saved => {
      current.current = saved;
      if (mounted.current) setState(saved);
    }).catch(() => {
      // Do not repeatedly interrupt onboarding when the stored preference cannot be read.
      current.current = { ...emptyGuideState(), offered: true };
      if (mounted.current) {
        setState(current.current);
        setStorageError('Halo could not read your guide progress. You can still open the guide here.');
      }
    }).finally(() => { if (mounted.current) setLoaded(true); });
    return loadTask.current;
  }, []);
  useEffect(() => {
    mounted.current = true;
    void ensureLoaded();
    return () => { mounted.current = false; };
  }, [ensureLoaded]);

  const persist = useCallback((patch: Partial<GuideState>) => {
    const next = { ...current.current, ...patch };
    current.current = next;
    setState(next);
    return saveGuideState(next).then(() => {
      if (mounted.current) setStorageError('');
    }).catch(() => {
      if (mounted.current) setStorageError('Halo could not save your guide progress. It will be remembered for this session only.');
    });
  }, []);

  const setBlocked = useCallback((token: symbol, value: boolean) => {
    if (value) blockers.current.add(token);
    else blockers.current.delete(token);
    setIsBlocked(blockers.current.size > 0);
  }, []);
  const canOpen = useCallback(() => !blockers.current.size && !isWearableSetupRecording() && getDistressEmailStatus().phase !== 'sending', []);
  const offerSetupOnce = useCallback(async (isCurrent: () => boolean = () => true) => {
    await ensureLoaded();
    if (!mounted.current || !isCurrent() || automaticOffer.current || current.current.offered || !canOpen()) return false;
    automaticOffer.current = true;
    await persist({ offered: true });
    if (!mounted.current || !isCurrent() || !canOpen()) return false;
    setSheet('welcome');
    return true;
  }, [canOpen, ensureLoaded, persist]);

  useEffect(() => { if (blocked || sending) setSheet(null); }, [blocked, sending]);
  const available = loaded && !blocked && !sending;
  const openHelp = () => { if (available && canOpen()) setSheet('help'); };
  const openGuide = () => { if (available && canOpen()) setSheet('guide'); };
  const stepIndex = guideSteps.findIndex(item => item.id === state.step);
  const step = guideSteps[stepIndex];
  const page = pageHelp[pathname] ?? pageHelp['/'];

  function openStep(index: number) {
    if (!canOpen()) return;
    const next = guideSteps[index];
    void persist({ offered: true, active: true, step: next.id });
    setSheet(null);
    if (pathname !== next.route) router.push(next.route);
  }
  function dismiss() {
    const firstOffer = sheet === 'welcome';
    setSheet(null);
    if (firstOffer) router.replace('/wearable-setup');
  }
  function advance(id: GuideStep, skipLocation = false) {
    if (!canOpen() || !current.current.active || current.current.step !== id) return;
    const index = guideSteps.findIndex(item => item.id === id);
    if (index === guideSteps.length - 1) {
      void persist({ active: false });
      router.replace('/');
      setSheet('complete');
    } else {
      void persist({ step: guideSteps[index + 1].id, ...(id === 'location' ? { locationSkipped: skipLocation } : {}) });
      router.push(guideSteps[index + 1].route);
    }
  }

  return <Context.Provider value={{ state, available, offerSetupOnce, openHelp, openGuide, advance, setBlocked }}>
    {children}
    <Modal visible={sheet !== null && !blocked && !sending} transparent animationType="fade" onRequestClose={dismiss}>
      <View style={[styles.backdrop, { paddingTop: insets.top + 20, paddingBottom: insets.bottom + 20 }]}>
        <View style={styles.panel} accessibilityViewIsModal importantForAccessibility="yes">
          <ScrollView contentContainerStyle={styles.panelContent} bounces={false}>
            <View style={ui.row}>
              <Text style={ui.eyebrow}>HALO · HELP</Text>
              <Pressable accessibilityRole="button" accessibilityLabel="Close help" hitSlop={8} onPress={dismiss} style={styles.close}>
                <Text style={styles.closeText}>×</Text>
              </Pressable>
            </View>
            {sheet === 'welcome' && <>
              <Text style={ui.heading} accessibilityRole="header">Let’s set up your Halo</Text>
              <Text style={ui.body}>A little guidance for your first setup. Start with your bracelet, then choose how Halo helps you stay connected.</Text>
              {guideSteps.map((item, index) => <View key={item.id} style={styles.stepRow}>
                <Text style={styles.number}>{index + 1}</Text><Text style={[ui.label, styles.flex]}>{item.title}{item.id === 'location' ? ' (recommended)' : ''}</Text>
              </View>)}
              <Text style={ui.body}>You can close the guide at any time and reopen it with ? Help.</Text>
              <AppButton title="Start setup guide" onPress={() => openStep(0)} />
              <AppButton secondary title="Not now" onPress={dismiss} />
            </>}
            {sheet === 'help' && <>
              <Text style={ui.heading} accessibilityRole="header">About this page</Text>
              <View style={ui.inset}><Text style={ui.title}>{page.title}</Text><Text style={ui.body}>{page.description}</Text></View>
              <Text style={ui.body}>Need the full flow? Follow the guide from wearable connection to emergency contacts.</Text>
              <AppButton title={state.active ? 'Resume setup guide' : 'Open setup guide'} onPress={() => setSheet('guide')} />
              <AppButton secondary title="Back to app" onPress={dismiss} />
            </>}
            {sheet === 'guide' && <>
              <Text style={ui.heading} accessibilityRole="header">Your setup guide</Text>
              <Text style={ui.body}>Choose a step for a refresher, or continue where you left off. These steps guide you; they do not test alert delivery.</Text>
              {guideSteps.map((item, index) => <Pressable key={item.id} style={[ui.inset, styles.stepRow]}
                accessibilityRole="button" accessibilityLabel={`Step ${index + 1}: ${item.title}`} onPress={() => openStep(index)}>
                <Text style={styles.number}>{index + 1}</Text>
                <View style={styles.flex}><Text style={ui.label}>{item.title}</Text><Text style={ui.body}>{state.active && index === stepIndex ? 'Continue here' : item.id === 'location' ? 'Recommended · optional' : 'View step'}</Text></View>
                <Text style={styles.arrow}>›</Text>
              </Pressable>)}
              <AppButton title={state.active ? `Continue: ${step.title}` : 'Start with wearable connection'} onPress={() => openStep(state.active ? stepIndex : 0)} />
            </>}
            {sheet === 'complete' && <>
              <Text style={ui.heading} accessibilityRole="header">Guide complete</Text>
              <Text style={ui.body}>You’ve reached the end of the setup guide. You can manage your connection and change your settings from Home.</Text>
              {state.locationSkipped && <Text style={ui.body}>You continued without location during this guide. You can review Location sharing whenever you’re ready.</Text>}
              <Text style={ui.body}>Distress emails also need an internet connection and a configured email service. Finishing the guide does not send or test an alert.</Text>
              <Text style={ui.body}>Need a refresher? Tap ? Help on Home or a setup page.</Text>
              <AppButton title="Back to Halo" onPress={dismiss} />
            </>}
            {!!storageError && <Text style={ui.error} accessibilityRole="alert">{storageError}</Text>}
          </ScrollView>
        </View>
      </View>
    </Modal>
  </Context.Provider>;
}

export function HelpButton() {
  const { available, openHelp } = useHaloHelp();
  return <Pressable onPress={openHelp} disabled={!available} style={[styles.helpButton, !available && styles.disabled]}
    accessibilityRole="button" accessibilityLabel="Help: about this page and setup guide" accessibilityState={{ disabled: !available }}>
    <Text style={styles.helpText}>? Help</Text>
  </Pressable>;
}

/** Register only the focused screen, since stack screens can remain mounted. */
export function useHelpAvailability(blocked: boolean) {
  const { setBlocked } = useHaloHelp();
  const token = useRef(Symbol('help-blocker'));
  useFocusEffect(useCallback(() => {
    const id = token.current;
    setBlocked(id, blocked);
    return () => setBlocked(id, false);
  }, [blocked, setBlocked]));
}

export function GuidedSetupStep({ id, complete, disabled = false }: { id: GuideStep; complete: boolean; disabled?: boolean }) {
  const { state, advance, available } = useHaloHelp();
  if (!state.active || state.step !== id) return null;
  const index = guideSteps.findIndex(item => item.id === id);
  const step = guideSteps[index];
  return <View style={[ui.card, styles.guideCard]}>
    <Text style={ui.eyebrow}>SETUP GUIDE · STEP {index + 1} OF {guideSteps.length}</Text>
    <Text style={ui.title} accessibilityRole="header">{step.title}</Text>
    <Text style={ui.body}>{step.description}</Text>
    <Text style={ui.body} accessibilityLiveRegion="polite">{complete ? 'You can continue to the next step.' : step.waiting}</Text>
    <AppButton title={index === guideSteps.length - 1 ? 'Finish setup guide' : `Next: ${guideSteps[index + 1].title}`}
      disabled={!complete || disabled || !available} onPress={() => advance(id)} />
    {id === 'location' && !complete && <AppButton secondary title="Continue without location"
      disabled={disabled || !available} onPress={() => advance(id, true)} />}
    <Text style={styles.caption}>Take a break whenever you need. Reopen the guide with ? Help.</Text>
  </View>;
}

export function ResumeSetupGuide() {
  const { state, openGuide, available } = useHaloHelp();
  if (!state.active) return null;
  return <View style={[ui.card, styles.guideCard]}>
    <Text style={ui.eyebrow}>YOUR SETUP GUIDE</Text>
    <Text style={ui.title}>Pick up where you left off</Text>
    <Text style={ui.body}>{guideSteps.find(step => step.id === state.step)?.title}. Your guide is here whenever you need it.</Text>
    <AppButton secondary title="Resume setup guide" onPress={openGuide} disabled={!available} />
  </View>;
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(23,43,77,0.42)', paddingHorizontal: 20, justifyContent: 'center', alignItems: 'center' },
  panel: { width: '100%', maxWidth: 480, maxHeight: '100%', backgroundColor: '#FFFFFF', borderRadius: 20, overflow: 'hidden' },
  panelContent: { padding: 24, gap: 16 },
  guideCard: { width: '100%', backgroundColor: '#F0EDF8', borderColor: '#A99BD4' },
  helpButton: { minWidth: 64, minHeight: 44, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 8 },
  helpText: { color: '#173B70', fontSize: 15, fontWeight: '600' },
  disabled: { opacity: 0.4 },
  close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', backgroundColor: '#F0EDF8', borderRadius: 22 },
  closeText: { color: '#173B70', fontSize: 28 },
  stepRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  number: { color: '#173B70', backgroundColor: '#E9E5F5', fontSize: 16, fontWeight: '700', textAlign: 'center', textAlignVertical: 'center', width: 32, lineHeight: 32, borderRadius: 16, overflow: 'hidden' },
  flex: { flex: 1, gap: 4 },
  arrow: { color: '#173B70', fontSize: 26 },
  caption: { color: '#57657B', fontSize: 13, lineHeight: 20 },
});
