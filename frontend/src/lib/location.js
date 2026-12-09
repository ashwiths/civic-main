/**
 * Shared GPS helper with automatic high-accuracy -> balanced-accuracy fallback
 * so mobile WebViews and indoor browsers don't fail on GPS timeout.
 */
export function getCurrentCoordinates({ enableHighAccuracy = true, timeout = 12000 } = {}) {
  return new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      reject(Object.assign(new Error('Geolocation is not supported on this device.'), { code: 0 }));
      return;
    }

    const request = (highAccuracy, reqTimeout, maxAge) =>
      new Promise((res, rej) => {
        navigator.geolocation.getCurrentPosition(
          (pos) =>
            res({
              lat: pos.coords.latitude,
              lng: pos.coords.longitude,
              accuracy: pos.coords.accuracy ?? null,
            }),
          rej,
          { enableHighAccuracy: highAccuracy, timeout: reqTimeout, maximumAge: maxAge }
        );
      });

    request(enableHighAccuracy, timeout, enableHighAccuracy ? 0 : 60000)
      .then(resolve)
      .catch((err) => {
        // Retry once with balanced/cached accuracy if high-accuracy GPS timed out or failed
        if (enableHighAccuracy && err?.code !== 1) {
          request(false, 10000, 60000).then(resolve).catch(reject);
          return;
        }
        reject(err);
      });
  });
}

export function getLocationErrorMessage(err) {
  if (!err) return 'Unable to retrieve your location.';
  if (err.code === 1) return 'Location permission denied. Please enable location access in settings.';
  if (err.code === 2) return 'Location unavailable. Please turn on device GPS / Location services.';
  if (err.code === 3) return 'Location request timed out. Try moving near a window or selecting a district manually.';
  return err.message || 'Unable to retrieve your location.';
}
