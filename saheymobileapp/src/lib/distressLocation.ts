import * as Location from 'expo-location';
import { isLocationSharingEnabled, loadLocationSharing, subscribeLocationSharing } from './locationPreference';
export type PhoneLocation = { latitude: number; longitude: number; acquiredAt: string; accuracyMeters: number | null; source?: 'recent' };
export type LocationUnavailableReason = 'sharing-disabled' | 'permission-denied' | 'services-disabled' | 'timeout' | 'unavailable' | 'stale-location';
export type DistressLocationSnapshot = { location: PhoneLocation | null; locationUnavailableReason?: LocationUnavailableReason };

export async function getDistressLocation(options: { purpose?: 'sharing' | 'distress' } = {}): Promise<DistressLocationSnapshot> {
  const sharing = options.purpose === 'sharing';
  let expired = false;
  let revoked = false;
  let watchEnded = false;
  let subscription: Location.LocationSubscription | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let fixTimer: ReturnType<typeof setTimeout> | undefined;
  let lastFixFailure: LocationUnavailableReason = 'timeout';
  const unavailable = (reason: LocationUnavailableReason): DistressLocationSnapshot => ({ location: null, locationUnavailableReason: reason });
  const expiredResult = () => unavailable(revoked ? 'sharing-disabled' : 'timeout');
  function stopWatching() {
    watchEnded = true;
    const current = subscription;
    subscription = undefined;
    try { current?.remove(); } catch { /* The provider may already have stopped it. */ }
  }
  function snapshot(position: Location.LocationObject): DistressLocationSnapshot {
    if (!position || !position.coords) return unavailable('unavailable');
    const { latitude, longitude, accuracy } = position.coords;
    if (!Number.isFinite(latitude) || Math.abs(latitude) > 90 || !Number.isFinite(longitude) || Math.abs(longitude) > 180) return unavailable('unavailable');
    if (!Number.isFinite(position.timestamp) || Date.now() - position.timestamp > 60_000 || position.timestamp > Date.now() + 10_000) return unavailable('stale-location');
    return { location: { latitude, longitude, acquiredAt: new Date(position.timestamp).toISOString(),
      accuracyMeters: typeof accuracy === 'number' && Number.isFinite(accuracy) && accuracy >= 0 ? accuracy : null } };
  }
  let unsubscribe = () => {};
  const stopped = new Promise<DistressLocationSnapshot>(resolve => {
    unsubscribe = subscribeLocationSharing(() => {
      if (!isLocationSharingEnabled()) { revoked = true; expired = true; stopWatching(); resolve(unavailable('sharing-disabled')); }
    });
  });
  async function capture(): Promise<DistressLocationSnapshot> {
    try {
      let allowed = false;
      try { allowed = await loadLocationSharing(); } catch { /* Fail closed if the preference cannot be read. */ }
      if (!allowed || revoked) return unavailable('sharing-disabled');
      if (expired) return expiredResult();
      const permission = await Location.getForegroundPermissionsAsync();
      if (expired) return expiredResult();
      // Permission is requested only from the setting's explicit enable action.
      if (!permission.granted) return unavailable('permission-denied');
      const services = await Location.hasServicesEnabledAsync();
      if (expired) return expiredResult();
      if (!services) return unavailable('services-disabled');
      const fresh = await Promise.race([
        new Promise<DistressLocationSnapshot>(resolve => {
          Location.watchPositionAsync({ accuracy: sharing ? Location.Accuracy.High : Location.Accuracy.Balanced, timeInterval: 1000, distanceInterval: 0, mayShowUserSettingsDialog: false },
            position => { if (expired || watchEnded) return; const result = snapshot(position); if (result.location) { stopWatching(); resolve(result); } else lastFixFailure = result.locationUnavailableReason || 'unavailable'; },
            () => { /* A temporary provider error can recover before the bounded deadline. */ },
          ).then(handle => { if (expired || watchEnded) handle.remove(); else subscription = handle; })
            .catch(() => resolve(unavailable('unavailable')));
        }),
        new Promise<DistressLocationSnapshot>(resolve => { fixTimer = setTimeout(() => resolve(unavailable(lastFixFailure)), sharing ? 45_000 : 8_000); }),
      ]);
      stopWatching();
      if (fixTimer !== undefined) clearTimeout(fixTimer);
      if (expired) return expiredResult();
      if (fresh.location) return fresh;
      try {
        const recent = await Location.getLastKnownPositionAsync({ maxAge: 60_000, requiredAccuracy: 1000 });
        if (expired) return expiredResult();
        if (recent) {
          const result = snapshot(recent);
          if (result.location && result.location.accuracyMeters !== null && result.location.accuracyMeters <= 1000) { result.location.source = 'recent'; return result; }
        }
      } catch { /* Retain the original failure reason. */ }
      return fresh;
    } catch { return revoked ? unavailable('sharing-disabled') : unavailable('unavailable'); }
  }
  try {
    return await Promise.race([capture(), stopped, new Promise<DistressLocationSnapshot>(resolve => {
      timer = setTimeout(() => { expired = true; resolve(expiredResult()); }, sharing ? 60_000 : 12_000);
    })]);
  } finally {
    expired = true; stopWatching(); unsubscribe();
    if (timer !== undefined) clearTimeout(timer);
    if (fixTimer !== undefined) clearTimeout(fixTimer);
  }
}
