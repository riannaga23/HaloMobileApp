const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

function fixture(options = {}) {
  const slots = [], effects = [], writes = [], listeners = new Set();
  let cursor = 0, tree, enabled = false, permissionChecks = 0, permissionRequests = 0, onAppState;
  const react = {
    useState(initial) { const i = cursor++; slots[i] ??= { value: initial }; return [slots[i].value, value => { slots[i].value = value; }]; },
    useRef(initial) { const i = cursor++; slots[i] ??= { current: initial }; return slots[i]; },
    useEffect(callback) { const i = cursor++; if (!slots[i]) { slots[i] = {}; effects.push(() => { slots[i].cleanup = callback(); }); } },
  };
  function publish(value) { enabled = value; listeners.forEach(listener => listener()); }
  const preferences = {
    isLocationSharingEnabled: () => enabled,
    subscribeLocationSharing: listener => { listeners.add(listener); return () => listeners.delete(listener); },
    loadLocationSharing: async () => { if (options.failLoad) throw new Error('Storage unavailable'); publish(options.saved ?? false); return enabled; },
    setLocationSharing: async value => { writes.push(value); if (!value) publish(false); if (options.failSave) throw new Error('Storage write failed'); if (options.save) await options.save(value); publish(value); },
  };
  const element = (type, props) => ({ type, props: props || {} });
  const module = { exports: {} };
  const file = path.join(__dirname, '../src/app/location-sharing.tsx');
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX } }).outputText;
  vm.runInNewContext(code, { module, exports: module.exports, console, require: name => {
    if (name === 'react') return react;
    if (name === 'react/jsx-runtime') return { jsx: element, jsxs: element };
    if (name === '../components/ui/app-layout') return { AppButton: 'AppButton', ui: {} };
    if (name === '../lib/locationPreference') return preferences;
    if (name === 'expo-location') return {
      getForegroundPermissionsAsync: async () => { permissionChecks++; return options.permissionCheck ? options.permissionCheck() : options.permission ?? { granted: true, canAskAgain: true }; },
      requestForegroundPermissionsAsync: async () => { permissionRequests++; return options.requestPermission ? options.requestPermission() : options.requestedPermission ?? { granted: true, canAskAgain: true }; },
      hasServicesEnabledAsync: async () => options.servicesEnabled ?? true,
    };
    if (name === 'react-native') return { AppState: { addEventListener: (_event, callback) => { onAppState = callback; return { remove() {} }; } },
      ScrollView: 'ScrollView', Switch: 'Switch', Text: 'Text', View: 'View', Linking: { openSettings: async () => {} } };
    throw new Error(`Unexpected import ${name}`);
  } }, { filename: file });
  function render() { cursor = 0; tree = module.exports.default(); while (effects.length) effects.shift()(); }
  function all(node) { if (node == null || typeof node === 'boolean') return []; if (Array.isArray(node)) return node.flatMap(all); if (typeof node !== 'object') return [node]; return [node, ...all(node.props.children)]; }
  async function settle() { await new Promise(resolve => setImmediate(resolve)); render(); }
  render();
  return { writes, settle, publish,
    toggle: value => { render(); const control = all(tree).find(node => node?.type === 'Switch'); assert.equal(control.props.disabled, false); control.props.onValueChange(value); render(); },
    text: () => { render(); return all(tree).filter(node => typeof node === 'string').join(' '); },
    value: () => { render(); return all(tree).find(node => node?.type === 'Switch').props.value; },
    buttons: () => { render(); return all(tree).filter(node => node?.type === 'AppButton').map(node => node.props.title); },
    requests: () => permissionRequests, checks: () => permissionChecks, foreground: () => onAppState('active'),
    unmount: () => slots.forEach(slot => slot.cleanup?.()),
  };
}

test('location page defaults off without requesting permission or collecting a position', async () => {
  const f = fixture(); await f.settle(); assert.equal(f.value(), false); assert.equal(f.requests(), 0); assert.equal(f.writes.length, 0);
  assert.match(f.text(), /Location sharing is off/); assert.match(f.text(), /without requesting or including your location/);
  assert.equal(f.buttons().includes('Share my location'), false); assert.equal(f.buttons().includes('Open Google Maps'), false);
});
test('explicit enabling asks for permission and the same control can disable sharing', async () => {
  const f = fixture({ permission: { granted: false, canAskAgain: true } }); await f.settle(); f.toggle(true); await f.settle();
  assert.equal(f.requests(), 1); assert.equal(f.value(), true); assert.deepEqual(f.writes, [true]);
  f.toggle(false); await f.settle(); assert.equal(f.value(), false); assert.deepEqual(f.writes, [true, false]);
});
test('denied or permanently denied OS permission never enables app sharing', async () => {
  for (const canAskAgain of [true, false]) {
    const f = fixture({ permission: { granted: false, canAskAgain }, requestedPermission: { granted: false, canAskAgain: false } });
    await f.settle(); f.toggle(true); await f.settle(); assert.equal(f.value(), false); assert.equal(f.writes.includes(true), false);
    assert.equal(f.requests(), canAskAgain ? 1 : 0); assert.ok(f.buttons().includes('Open app settings'));
  }
});
test('turning off during permission lookup prevents a late grant from enabling sharing', async () => {
  let release;
  const f = fixture({ permission: { granted: false, canAskAgain: true }, requestPermission: () => new Promise(resolve => { release = resolve; }) });
  await f.settle(); f.toggle(true); await f.settle(); assert.equal(f.value(), true); f.toggle(false); await f.settle();
  release({ granted: true }); await f.settle(); assert.equal(f.value(), false); assert.deepEqual(f.writes, [false]);
});
test('saved sharing remains switchable when phone services are off and refreshes on return', async () => {
  const options = { saved: true, servicesEnabled: false }; const f = fixture(options); await f.settle(); assert.equal(f.value(), true);
  assert.match(f.text(), /Phone location services are off/); const initial = f.checks(); options.servicesEnabled = true; f.foreground(); await f.settle();
  assert.ok(f.checks() > initial); f.toggle(false); await f.settle(); assert.equal(f.value(), false);
});
test('preference storage failures stay off and explain when revocation could not be persisted', async () => {
  const failedLoad = fixture({ failLoad: true }); await failedLoad.settle(); assert.equal(failedLoad.value(), false); assert.match(failedLoad.text(), /preference could not be read/);
  const f = fixture({ saved: true, failSave: true }); await f.settle(); f.toggle(false); await f.settle(); assert.equal(f.value(), false); assert.match(f.text(), /off for this session/);
});
