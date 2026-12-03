const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

const blank = () => ({ setupComplete: false, storageConsent: false, shareInAlerts: false, name: '', phoneNumber: '' });
function fixture(screen = 'profile', options = {}) {
  const slots = [], effects = [], routes = [], saved = [], alerts = [];
  let cursor = 0, tree, focusEffect, clears = 0;
  const same = (a, b) => a && b && a.length === b.length && a.every((value, index) => Object.is(value, b[index]));
  const react = {
    useState(initial) { const i = cursor++; slots[i] ??= { value: typeof initial === 'function' ? initial() : initial }; return [slots[i].value, value => { slots[i].value = typeof value === 'function' ? value(slots[i].value) : value; }]; },
    useRef(initial) { const i = cursor++; slots[i] ??= { current: initial }; return slots[i]; },
    useEffect(callback, deps) { const i = cursor++; if (!slots[i] || !same(slots[i].deps, deps)) { const previous = slots[i]; slots[i] = { deps }; effects.push(() => { previous?.cleanup?.(); slots[i].cleanup = callback(); }); } },
    useCallback(callback, deps) { const i = cursor++; if (!slots[i] || !same(slots[i].deps, deps)) slots[i] = { callback, deps }; return slots[i].callback; },
  };
  const router = { canGoBack: () => true, back: () => routes.push('back'), replace: route => routes.push(route), push: route => routes.push(route) };
  const element = (type, props) => ({ type, props: props || {} });
  const module = { exports: {} };
  const file = path.join(__dirname, `../src/app/${screen}.tsx`);
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX } }).outputText;
  vm.runInNewContext(code, { module, exports: module.exports, console, require: name => {
    if (name === 'react') return react;
    if (name === 'react/jsx-runtime') return { jsx: element, jsxs: element, Fragment: 'Fragment' };
    if (name === 'expo-router') return { Stack: { Screen: 'Screen' }, useRouter: () => router, useLocalSearchParams: () => options.params || {}, useFocusEffect: callback => { focusEffect = callback; react.useEffect(callback, [callback]); } };
    if (name === 'react-native') return { ActivityIndicator: 'ActivityIndicator', ScrollView: 'ScrollView', Switch: 'Switch', Text: 'Text', TextInput: 'TextInput', View: 'View',
      Platform: { OS: 'android', select: value => value.android }, StyleSheet: { create: value => value }, Alert: { alert: (...args) => alerts.push(args) } };
    if (name === '../components/ui/app-layout') return { AppButton: 'AppButton', ui: {} };
    if (name === '../components/wearable-message') return { WearableMessage: 'WearableMessage' };
    if (name === '../hooks/use-wearable') return { useWearable: () => ({ connected: null, messageStatus: 'Not connected' }) };
    if (name === '../lib/wearableStorage') return { loadWearableSetup: async () => ({ completed: options.wearableComplete ?? true }) };
    if (name === '../lib/userProfile') return {
      emptyUserProfile: blank,
      loadUserProfile: async () => { if (options.failLoad) throw new Error('Storage unavailable'); return options.profile || blank(); },
      saveUserProfile: async input => { saved.push(input); if (options.failSave) throw new Error('Could not save'); options.profile = { ...input, setupComplete: true }; return options.profile; },
      clearUserProfile: async () => { clears++; options.profile = { ...blank(), setupComplete: true }; return options.profile; },
    };
    throw new Error(`Unexpected import ${name}`);
  } }, { filename: file });
  function render() { cursor = 0; tree = module.exports.default(); while (effects.length) effects.shift()(); }
  function all(node) {
    if (node == null || typeof node === 'boolean') return [];
    if (Array.isArray(node)) return node.flatMap(all);
    if (typeof node !== 'object') return [node];
    return [node, ...all(node.props.children)];
  }
  function find(type, label) { render(); return all(tree).find(node => node?.type === type && (node.props.title === label || node.props.accessibilityLabel === label)); }
  async function settle() { await new Promise(resolve => setImmediate(resolve)); render(); }
  render();
  return { routes, saved, alerts, options, settle, clears: () => clears,
    text: () => { render(); return all(tree).filter(node => typeof node === 'string').join(' '); },
    input: label => find('TextInput', label),
    press: label => { const button = find('AppButton', label); assert.ok(button, `Missing ${label}`); assert.equal(button.props.disabled === true, false); button.props.onPress(); },
    toggle: (label, value) => { const control = find('Switch', label); assert.ok(control); control.props.onValueChange(value); render(); },
    focus: () => { focusEffect(); },
  };
}
const storeLabel = 'Allow Halo to save my profile on this device';
const emailLabel = 'Allow my name and phone number in distress emails';

test('first-run profile asks consent before displaying personal fields and allows skipping', async () => {
  const f = fixture('profile', { params: { onboarding: '1' } });
  await f.settle();
  assert.equal(f.input('Your name'), undefined);
  assert.equal(f.input('Your phone number, optional'), undefined);
  assert.equal(f.saved.length, 0);
  f.press('Skip for now'); await f.settle();
  assert.equal(f.clears(), 1);
  assert.equal(f.options.profile.storageConsent, false);
  assert.equal(f.options.profile.shareInAlerts, false);
  assert.equal(f.routes[0], '/');
});

test('saving a local profile leaves email sharing off unless explicitly selected', async () => {
  for (const share of [false, true]) {
    const f = fixture(); await f.settle();
    f.toggle(storeLabel, true);
    f.input('Your name').props.onChangeText('Alex Example');
    f.input('Your phone number, optional').props.onChangeText('+1 202 555 0123');
    if (share) f.toggle(emailLabel, true);
    f.press('Save changes'); await f.settle();
    assert.equal(f.saved[0].storageConsent, true);
    assert.equal(f.saved[0].shareInAlerts, share);
    assert.equal(f.saved[0].name, 'Alex Example');
  }
});

test('turning off profile storage clears details and email consent from the saved draft', async () => {
  const f = fixture('profile', { profile: { setupComplete: true, storageConsent: true, shareInAlerts: true, name: 'Alex Example', phoneNumber: '+1 202 555 0123' } });
  await f.settle(); f.toggle(storeLabel, false); f.press('Save changes'); await f.settle();
  assert.equal(f.saved[0].name, '');
  assert.equal(f.saved[0].phoneNumber, '');
  assert.equal(f.saved[0].shareInAlerts, false);
});

test('removing profile details requires an explicit app confirmation', async () => {
  const f = fixture(); await f.settle(); f.press('Remove my saved details');
  assert.equal(f.clears(), 0);
  f.alerts[0][2].find(button => button.text === 'Remove details').onPress(); await f.settle();
  assert.equal(f.clears(), 1);
});

test('profile setup precedes wearable setup, while skipped profiles remain optional', async () => {
  const first = fixture('index', { wearableComplete: false }); await first.settle();
  assert.equal(first.routes[0].pathname, '/profile');
  assert.equal(first.routes[0].params.onboarding, '1');
  const skipped = fixture('index', { wearableComplete: false, profile: { ...blank(), setupComplete: true } }); await skipped.settle();
  assert.equal(skipped.routes[0], '/wearable-setup');
});

test('home greets the saved name, refreshes on return, and removes the test-mode footer', async () => {
  const f = fixture('index', { profile: { ...blank(), setupComplete: true, storageConsent: true, name: 'Alex' } }); await f.settle();
  assert.match(f.text(), /Hi, Alex/);
  assert.doesNotMatch(f.text(), /Email alerts are currently in test mode/);
  f.options.profile = { ...f.options.profile, name: 'Sam' }; f.focus(); await f.settle();
  assert.match(f.text(), /Hi, Sam/);
});

test('unreadable profiles neither trap the home screen nor overwrite unknown data', async () => {
  const home = fixture('index', { failLoad: true }); await home.settle();
  assert.match(home.text(), /Hi there/);
  assert.equal(home.routes.length, 0);
  const profile = fixture('profile', { failLoad: true, params: { onboarding: '1' } }); await profile.settle();
  assert.match(profile.text(), /profile could not be loaded/);
  assert.equal(profile.saved.length, 0);
  profile.press('Continue without a profile');
  assert.equal(profile.routes[0].params.skipProfile, '1');
});
