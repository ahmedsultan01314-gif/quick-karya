import * as WebBrowser from 'expo-web-browser';
import { Linking } from 'react-native';
import { GoogleAuthProvider, signInWithCredential } from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';
import { auth, type GoogleAuthResult } from '../firebase';

try {
  WebBrowser.maybeCompleteAuthSession();
} catch {
  // Ignore on runtimes where auth session completion is unnecessary
}

const GOOGLE_WEB_CLIENT_ID =
  '149463790904-u3gf07vile2kskuvad69fu7b18utm6pb.apps.googleusercontent.com';
const APP_RETURN_URL = 'quickkarya://auth';

export function getGoogleWebClientId(): string {
  return GOOGLE_WEB_CLIENT_ID;
}

export function getFirebaseCallbackScheme(webClientId: string): string {
  if (webClientId && webClientId.includes('.')) {
    return webClientId.split('.').reverse().join('.');
  }
  const appId = String(firebaseConfig.appId || '').trim();
  if (appId) {
    return `app-${appId.replace(/:/g, '-')}`;
  }
  return 'com.quickkarya.app';
}

export function configureNativeGoogleSignIn(): void {
  // Warm up Chrome Custom Tabs for Web OAuth flow; bypasses @react-native-google-signin SHA-1 checks.
  try {
    WebBrowser.warmUpAsync().catch(() => {});
  } catch {
    // ignore warm-up errors on unsupported environments
  }
}

export async function signOutNativeGoogle(): Promise<void> {
  try {
    await WebBrowser.coolDownAsync().catch(() => {});
  } catch {
    // ignore
  }
}

function createCancelledError(message = 'Google Sign-In was cancelled.'): Error & { isCancelled: boolean } {
  const cancelErr = new Error(message) as Error & { isCancelled: boolean };
  cancelErr.isCancelled = true;
  return cancelErr;
}

function randomToken(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
}

function parseCallbackParams(callbackUrl: string): Record<string, string> {
  const result: Record<string, string> = {};
  if (!callbackUrl) return result;

  const [beforeHash, hashPart = ''] = callbackUrl.split('#');
  const queryIdx = beforeHash.indexOf('?');
  const queryPart = queryIdx >= 0 ? beforeHash.slice(queryIdx + 1) : '';

  for (const segment of [queryPart, hashPart]) {
    if (!segment) continue;
    const params = new URLSearchParams(segment);
    params.forEach((value, key) => {
      if (value !== '') {
        result[key] = value;
      }
    });
  }
  return result;
}

function extractFirebaseHandlerPayload(rawUrl: string): {
  idToken?: string;
  accessToken?: string;
  linkUrl?: string;
  error?: string;
} {
  const outerParams = parseCallbackParams(rawUrl);

  const deepLinkUrl = outerParams.deep_link_id || rawUrl;
  const deepLinkParams = parseCallbackParams(deepLinkUrl);

  if (deepLinkParams.firebaseError) {
    try {
      const parsed = JSON.parse(deepLinkParams.firebaseError);
      return { error: parsed?.message || parsed?.code || 'Firebase Google Sign-In failed.' };
    } catch {
      return { error: deepLinkParams.firebaseError };
    }
  }

  const innerLinkUrl = deepLinkParams.link || deepLinkUrl;
  const innerParams = parseCallbackParams(innerLinkUrl);

  if (innerParams.error) {
    return { error: innerParams.error_description || innerParams.error };
  }

  return {
    idToken: innerParams.id_token || deepLinkParams.id_token || outerParams.id_token,
    accessToken: innerParams.access_token || deepLinkParams.access_token || outerParams.access_token,
    linkUrl: innerLinkUrl
  };
}

function decodeBase64UrlToUtf8(input: string): string {
  const base64 = input.replace(/-/g, '+').replace(/_/g, '/');
  const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const bytes: number[] = [];

  for (let i = 0; i < padded.length; i += 4) {
    const c1 = alphabet.indexOf(padded[i]);
    const c2 = alphabet.indexOf(padded[i + 1]);
    const c3 = padded[i + 2] === '=' ? -1 : alphabet.indexOf(padded[i + 2]);
    const c4 = padded[i + 3] === '=' ? -1 : alphabet.indexOf(padded[i + 3]);
    if (c1 < 0 || c2 < 0) break;

    bytes.push((c1 << 2) | (c2 >> 4));
    if (c3 >= 0) {
      bytes.push(((c2 & 15) << 4) | (c3 >> 2));
      if (c4 >= 0) {
        bytes.push(((c3 & 3) << 6) | c4);
      }
    }
  }

  let percentEncoded = '';
  for (let i = 0; i < bytes.length; i += 1) {
    percentEncoded += `%${bytes[i].toString(16).padStart(2, '0')}`;
  }
  return decodeURIComponent(percentEncoded);
}

function decodeIdTokenClaims(idToken?: string): {
  email?: string;
  name?: string;
  picture?: string;
  sub?: string;
} {
  if (!idToken) return {};
  try {
    const parts = idToken.split('.');
    if (parts.length < 2) return {};
    const json = decodeBase64UrlToUtf8(parts[1]);
    const payload = JSON.parse(json);
    return {
      email: typeof payload?.email === 'string' ? payload.email : undefined,
      name: typeof payload?.name === 'string' ? payload.name : undefined,
      picture: typeof payload?.picture === 'string' ? payload.picture : undefined,
      sub: typeof payload?.sub === 'string' ? payload.sub : undefined
    };
  } catch {
    return {};
  }
}

async function openAuthSessionWithLinkingFallback(
  authUrl: string,
  redirectUrl: string,
  extraPrefixes: string[] = []
): Promise<{ type: 'success' | 'cancel' | 'dismiss'; url?: string }> {
  let subscription: { remove?: () => void } | null = null;
  const acceptedPrefixes = [redirectUrl, ...extraPrefixes].filter(Boolean);

  try {
    const linkingPromise = new Promise<{ type: 'success'; url: string }>((resolve) => {
      subscription = Linking.addEventListener('url', (event: { url?: string }) => {
        const incoming = event?.url || '';
        if (acceptedPrefixes.some((prefix) => incoming.startsWith(prefix))) {
          try {
            WebBrowser.dismissAuthSession();
          } catch {
            // ignore
          }
          resolve({ type: 'success', url: incoming });
        }
      });
    });

    const browserPromise = WebBrowser.openAuthSessionAsync(authUrl, redirectUrl).then((res) => {
      if (res.type === 'success' && 'url' in res && res.url) {
        return { type: 'success' as const, url: res.url };
      }
      return { type: (res.type === 'dismiss' ? 'dismiss' : 'cancel') as 'cancel' | 'dismiss' };
    });

    return await Promise.race([browserPromise, linkingPromise]);
  } finally {
    try {
      subscription?.remove?.();
    } catch {
      // ignore cleanup error
    }
  }
}

async function signInFirebaseWithIdpRest(options: {
  idToken?: string;
  accessToken?: string;
  requestUri?: string;
  sessionId?: string;
}): Promise<{
  uid: string;
  email?: string;
  displayName?: string;
  photoUrl?: string;
  oauthIdToken?: string;
  oauthAccessToken?: string;
}> {
  const authDomain = firebaseConfig.authDomain || `${firebaseConfig.projectId}.firebaseapp.com`;
  const postBodyParts: string[] = [];
  if (options.idToken) postBodyParts.push(`id_token=${encodeURIComponent(options.idToken)}`);
  if (options.accessToken) postBodyParts.push(`access_token=${encodeURIComponent(options.accessToken)}`);
  postBodyParts.push('providerId=google.com');

  const payload: Record<string, unknown> = {
    requestUri: options.requestUri || `https://${authDomain}/__/auth/handler`,
    returnIdpCredential: true,
    returnSecureToken: true
  };
  if (options.sessionId) {
    payload.sessionId = options.sessionId;
  }
  if (options.idToken || options.accessToken) {
    payload.postBody = postBodyParts.join('&');
  }

  const res = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:signInWithIdp?key=${encodeURIComponent(firebaseConfig.apiKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(payload)
    }
  );
  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.localId) {
    const errMsg = String(data?.error?.message || 'Unable to verify Google credentials with Firebase.');
    if (errMsg.includes('OPERATION_NOT_ALLOWED')) {
      throw new Error(
        'Google Sign-In is disabled in Firebase Console. Enable Google under Authentication -> Sign-in method, or sign in with Email & Password below.'
      );
    }
    if (errMsg.includes('USER_DISABLED')) {
      throw new Error('This Google account has been disabled in Firebase Authentication.');
    }
    throw new Error(errMsg);
  }

  return {
    uid: String(data.localId),
    email: data.email ? String(data.email) : undefined,
    displayName: data.displayName || data.fullName ? String(data.displayName || data.fullName) : undefined,
    photoUrl: data.photoUrl ? String(data.photoUrl) : undefined,
    oauthIdToken: data.oauthIdToken ? String(data.oauthIdToken) : undefined,
    oauthAccessToken: data.oauthAccessToken ? String(data.oauthAccessToken) : undefined
  };
}

/**
 * Chrome Custom Tabs Web OAuth flow via Firebase Auth's hosted HTTPS handler
 * (`https://pacific-eye-42ts5.firebaseapp.com/__/auth/handler`).
 * Passes a deterministic `sessionId` so `accounts:signInWithIdp` exchanges the
 * returned OAuth code cleanly without requiring native Android SHA-1 verification
 * (completely bypassing @react-native-google-signin/google-signin Code 10).
 */
export async function performNativeGoogleSignIn(): Promise<GoogleAuthResult> {
  const webClientId = getGoogleWebClientId();
  const authDomain = firebaseConfig.authDomain || `${firebaseConfig.projectId}.firebaseapp.com`;
  const handlerUrl = `https://${authDomain}/__/auth/handler`;
  const callbackScheme = getFirebaseCallbackScheme(webClientId);
  const appCallbackUri = `${callbackScheme}://firebaseauth/link`;
  const eventId = randomToken('qkev');
  const sessionId = randomToken('qksid');

  const handlerParams = new URLSearchParams({
    apiKey: firebaseConfig.apiKey,
    appName: '[DEFAULT]',
    authType: 'signInViaRedirect',
    providerId: 'google.com',
    scopes: 'profile,email',
    customParameters: JSON.stringify({ prompt: 'select_account' }),
    eventId,
    sessionId,
    ibi: 'com.quickkarya.app',
    clientId: webClientId,
    appId: firebaseConfig.appId,
    v: '12.19.0'
  });

  const startUrl = `${handlerUrl}?${handlerParams.toString()}`;
  const authResult = await openAuthSessionWithLinkingFallback(startUrl, appCallbackUri, [
    `${callbackScheme}://`,
    APP_RETURN_URL,
    'com.quickkarya.app://auth'
  ]);

  if (authResult.type !== 'success' || !authResult.url) {
    throw createCancelledError('Google Sign-In was cancelled.');
  }

  const extracted = extractFirebaseHandlerPayload(authResult.url);
  if (extracted.error) {
    if (
      extracted.error === 'access_denied' ||
      extracted.error === 'cancelled' ||
      extracted.error === 'user-cancelled'
    ) {
      throw createCancelledError('Google Sign-In was cancelled.');
    }
    throw new Error(extracted.error);
  }

  let idToken = extracted.idToken;
  let accessToken = extracted.accessToken;
  const fallbackRequestUri = extracted.linkUrl;

  let firebaseUid = '';
  let email = '';
  let displayName = '';
  let photoUrl = '';

  if (!idToken && !accessToken && fallbackRequestUri) {
    const restUser = await signInFirebaseWithIdpRest({
      requestUri: fallbackRequestUri,
      sessionId
    });
    firebaseUid = restUser.uid;
    email = (restUser.email || '').trim().toLowerCase();
    displayName = (restUser.displayName || '').trim();
    photoUrl = restUser.photoUrl || '';
    idToken = restUser.oauthIdToken;
    accessToken = restUser.oauthAccessToken;
  }

  if (!idToken && !accessToken && !firebaseUid) {
    throw new Error('Google Sign-In did not return credentials. Please try again or use Email & Password below.');
  }

  const claims = decodeIdTokenClaims(idToken);
  email = (email || claims.email || '').trim().toLowerCase();
  displayName = (displayName || claims.name || '').trim();
  photoUrl = photoUrl || claims.picture || '';

  if (auth && (idToken || accessToken)) {
    try {
      const credential = GoogleAuthProvider.credential(idToken || null, accessToken || null);
      const userCred = await signInWithCredential(auth, credential);
      const fbUser = userCred.user;
      firebaseUid = fbUser.uid;
      email = (fbUser.email || email || '').trim().toLowerCase();
      displayName = (fbUser.displayName || displayName || '').trim();
      photoUrl = fbUser.photoURL || photoUrl;
    } catch (fbErr: any) {
      const fbCode = String(fbErr?.code || '');
      console.warn('Firebase signInWithCredential notice:', fbCode, fbErr?.message);

      if (fbCode === 'auth/user-disabled') {
        throw new Error('This Google account has been disabled in Firebase Authentication.');
      }
      if (fbCode === 'auth/account-exists-with-different-credential') {
        throw new Error(
          'An account already exists with this email using Email & Password. Please sign in with Email & Password below.'
        );
      }
      if (fbCode === 'auth/operation-not-allowed') {
        throw new Error(
          'Google Sign-In is disabled in Firebase Console. Enable Google under Authentication -> Sign-in method, or use Email & Password below.'
        );
      }
      if (fbCode === 'auth/network-request-failed') {
        throw new Error(
          'Network error while completing Google Sign-In. Please check your internet connection and try again.'
        );
      }
      // If REST signInWithIdp already verified the Firebase UID, avoid blocking sign-in on client sync error
      if (!firebaseUid) {
        throw new Error(
          fbErr?.message || 'Unable to verify Google credentials with Firebase. Please try again.'
        );
      }
    }
  } else if (!firebaseUid) {
    const restUser = await signInFirebaseWithIdpRest({
      idToken,
      accessToken,
      requestUri: fallbackRequestUri,
      sessionId
    });
    firebaseUid = restUser.uid;
    email = (restUser.email || email || '').trim().toLowerCase();
    displayName = (restUser.displayName || displayName || '').trim();
    photoUrl = restUser.photoUrl || photoUrl;
  }

  if (!email) {
    throw new Error('Could not read the email address from the selected Google account.');
  }

  const finalName = displayName.length >= 2 ? displayName : email.split('@')[0] || 'Quick Karya User';
  const finalPhoto =
    photoUrl ||
    `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(finalName)}&backgroundColor=001F3F&textColor=FFA500`;

  return {
    uid: firebaseUid,
    name: finalName,
    email,
    photoUrl: finalPhoto
  };
}
