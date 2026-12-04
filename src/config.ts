/**
 * Verified Backend Base URL Configuration for Quick Karya
 * In React Native Android / iOS, relative fetch paths (e.g. '/api/...') throw
 * 'MalformedURLException: no protocol' because native OkHttp requires an absolute URL.
 * In Web browsers, relative paths automatically resolve against window.location.origin.
 */

export const DEPLOYED_BACKEND_URL =
  'https://ais-dev-hpm4hugeyt2slmwiro2zk5-94418484178.asia-southeast1.run.app';

export const SHARED_BACKEND_URL =
  'https://ais-pre-hpm4hugeyt2slmwiro2zk5-94418484178.asia-southeast1.run.app';

export const BACKEND_BASE_URL: string = (() => {
  if (typeof process !== 'undefined' && process.env?.EXPO_PUBLIC_BACKEND_URL) {
    return process.env.EXPO_PUBLIC_BACKEND_URL.replace(/\/+$/, '');
  }
  if (typeof process !== 'undefined' && process.env?.VITE_APP_URL) {
    return process.env.VITE_APP_URL.replace(/\/+$/, '');
  }
  if (typeof window !== 'undefined' && window.location?.origin && window.location.origin !== 'null') {
    return window.location.origin.replace(/\/+$/, '');
  }
  return DEPLOYED_BACKEND_URL;
})();

/**
 * Ordered candidate URLs for Quick Karya's Web OAuth bridge used on Android APKs
 * without requiring native Android keystore SHA-1 registration.
 */
export function getMobileGoogleAuthCandidates(): string[] {
  const candidates: string[] = [];
  const pushUnique = (raw?: string) => {
    const clean = (raw || '').trim().replace(/\/+$/, '');
    if (clean && !candidates.includes(clean)) {
      candidates.push(clean);
    }
  };

  if (typeof process !== 'undefined' && process.env?.EXPO_PUBLIC_GOOGLE_MOBILE_AUTH_URL) {
    pushUnique(process.env.EXPO_PUBLIC_GOOGLE_MOBILE_AUTH_URL);
  }
  if (typeof process !== 'undefined' && process.env?.EXPO_PUBLIC_BACKEND_URL) {
    pushUnique(`${process.env.EXPO_PUBLIC_BACKEND_URL.replace(/\/+$/, '')}/api/auth/google-mobile`);
  }
  pushUnique(`${SHARED_BACKEND_URL}/api/auth/google-mobile`);
  pushUnique(`${DEPLOYED_BACKEND_URL}/api/auth/google-mobile`);

  return candidates;
}

/**
 * Returns a guaranteed absolute URL on native Android/iOS and standard URL on Web.
 */
export function getApiUrl(path: string): string {
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  // On web browser, relative path is safe and avoids any CORS mismatches
  const isWebBrowser =
    typeof window !== 'undefined' &&
    typeof document !== 'undefined' &&
    typeof window.location?.origin === 'string';

  if (isWebBrowser) {
    return cleanPath;
  }
  // On native Android/iOS, absolute URL with protocol is strictly required
  return `${BACKEND_BASE_URL}${cleanPath}`;
}

/**
 * Ordered candidate API URLs for resilient mobile push/registration requests
 * across the active backend origin, shared Cloud Run URL, and deployed dev URL.
 */
export function getApiCandidateUrls(path: string): string[] {
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  const isWebBrowser =
    typeof window !== 'undefined' &&
    typeof document !== 'undefined' &&
    typeof window.location?.origin === 'string';

  if (isWebBrowser) {
    return [cleanPath];
  }

  const urls: string[] = [];
  const pushUnique = (base?: string) => {
    const cleanBase = (base || '').trim().replace(/\/+$/, '');
    if (!cleanBase) return;
    const full = `${cleanBase}${cleanPath}`;
    if (!urls.includes(full)) urls.push(full);
  };

  pushUnique(BACKEND_BASE_URL);
  pushUnique(SHARED_BACKEND_URL);
  pushUnique(DEPLOYED_BACKEND_URL);
  return urls;
}
