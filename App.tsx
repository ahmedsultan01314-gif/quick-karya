import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import {
  Platform,
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Linking,
  Image,
  Alert,
  Modal,
  BackHandler,
  ToastAndroid,
  Animated,
  ActivityIndicator,
  PanResponder,
  Share,
  useWindowDimensions
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar as ExpoStatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';

// Blinkit-Style StatusBar component supporting style, backgroundColor and translucent props
const StatusBar = ExpoStatusBar as React.ComponentType<{
  style?: 'auto' | 'inverted' | 'light' | 'dark';
  backgroundColor?: string;
  translucent?: boolean;
  barStyle?: string;
}>;
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as ImagePicker from 'expo-image-picker';
import * as ImageManipulator from 'expo-image-manipulator';
import * as Location from 'expo-location';
import * as Notifications from 'expo-notifications';
import { CATEGORIES, ORDERED_CATEGORIES, CATEGORY_SUB_ROLES } from './src/data/categories';
import {
  INDIAN_STATES,
  STATE_CITIES,
  DEFAULT_POPULAR_CITIES,
  getCitiesForState
} from './src/data/indianStates';
import {
  LegalDocType,
  LEGAL_CONSENT_VERSION,
  SAFETY_NOTICE_SHORT,
  TERMS_SECTIONS,
  DISCLAIMER_SECTIONS,
  PRIVACY_POLICY_TITLE,
  PRIVACY_POLICY_SUBTITLE,
  PRIVACY_POLICY_UPDATED,
  PRIVACY_POLICY_SUPPORT_EMAIL,
  PRIVACY_SECTIONS
} from './src/data/legal';
import {
  ActiveTab,
  ServiceCategory,
  WorkerProfile,
  AppUser,
  UserRole,
  WorkerReview,
  CallLogRecord,
  DriverSubCategory,
  DriverVehicleType
} from './src/types';
import {
  auth,
  onAuthStateChanged,
  signOutUser,
  saveWorkerToCloud,
  subscribeWorkersFromCloud,
  cleanAndDeduplicateWorkers,
  isGenuinePhone10,
  isMockOrTestProfile,
  isPurgedAccountProfile,
  deleteAccountAndAssociatedData,
  normalizePhone10,
  findMatchingWorkerForUser,
  saveReviewToCloud,
  fetchReviewsForWorker,
  saveUserToCloud,
  fetchUserFromCloud,
  purgeLocalStorageArtifacts,
  signInWithEmail,
  signUpWithEmail,
  sanitizeWorkPhotos,
  subscribeWorkerNotificationsFromCloud
} from './src/firebase';
import {
  configureNativeGoogleSignIn,
  performNativeGoogleSignIn,
  signOutNativeGoogle
} from './src/utils/googleAuth';
import {
  setupNotifications,
  registerForWorkerPushTokenAsync,
  triggerRegistrationNotification,
  triggerCallWorkerNotification,
  triggerIncomingWorkerLocalNotification,
  markNotificationIdDelivered,
  hasNotificationIdBeenDelivered
} from './src/utils/notifications';
import {
  addCallRecord,
  getCallHistory,
  clearCallHistory,
  deleteCallRecord,
  subscribeCallHistoryUpdates,
  hydrateCallHistory,
  buildUnifiedCallHistoryForUser,
  refreshSharedCallLogsForUser,
  subscribeSharedCallLogsForUser,
  CallLogViewItem
} from './src/utils/callHistory';
import { KNOWN_LOCATIONS, CityCoord, lookupCityCoords, formatDistance, scopeWorkersByArea } from './src/utils/geo';
import {
  getDriverSubCategory,
  formatWorkerPricing,
  getVehicleTypeForDriverSubRole,
  normalizeDriverSubRole
} from './src/utils/pricing';
import { getApiUrl, getApiCandidateUrls } from './src/config';

const STORAGE_KEY = '@quickkarya_workers_v3';
const AUTH_STORAGE_KEY = '@quickkarya_user_session_v1';
const CALL_HISTORY_ASYNC_KEY = '@quickkarya_call_history_v1';
const SAVED_GOOGLE_ACCOUNTS_KEY = '@quickkarya_saved_google_accounts_v1';
const SHARE_APP_URL = 'https://ais-pre-hpm4hugeyt2slmwiro2zk5-94418484178.asia-southeast1.run.app';
const INSTAGRAM_PROFILE_URL = 'https://www.instagram.com/quickkarya';
const SUPPORT_EMAIL = 'quickkaryasupport@gmail.com';
const SUPPORT_MAILTO_URL = `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(
  'Quick Karya Support / Report'
)}`;

const AnimatedView = Animated.View as any;
const AnimatedText = Animated.Text as any;

function getCategoryIonicon(categoryName: string): keyof typeof Ionicons.glyphMap {
  switch (categoryName) {
    case 'Plumber':
      return 'build-outline';
    case 'Electrician':
      return 'flash-outline';
    case 'Carpenter':
      return 'hammer-outline';
    case 'Security Guard':
      return 'shield-checkmark-outline';
    case 'Painter':
      return 'color-palette-outline';
    case 'Driver':
      return 'car-outline';
    case 'Rajmistri / Mason':
      return 'business-outline';
    case 'Labour / Helper':
      return 'people-outline';
    case 'Welder':
      return 'flame-outline';
    case 'Pest Control':
      return 'bug-outline';
    case 'Laundry / Clothes Wash':
      return 'shirt-outline';
    case 'Hotel Staff':
      return 'bed-outline';
    case 'Restaurant Staff':
      return 'restaurant-outline';
    case 'Bike & Car Mechanic / Road Help':
      return 'construct-outline';
    default:
      return 'construct-outline';
  }
}

type NavOutlineIconName = 'home' | 'register' | 'categories' | 'profile';

function NavOutlineIcon({
  name,
  active
}: {
  name: NavOutlineIconName;
  active: boolean;
}) {
  const color = active ? '#fbbf24' : '#cbd5e1';
  const stroke = active ? 2.0 : 1.75;

  if (name === 'home') {
    return (
      <View style={styles.navVecBox}>
        <View
          style={{
            position: 'absolute',
            top: 4.5,
            left: 0.7,
            width: 9.6,
            height: stroke,
            borderRadius: stroke / 2,
            backgroundColor: color,
            transform: [{ rotate: '-39deg' }]
          }}
        />
        <View
          style={{
            position: 'absolute',
            top: 4.5,
            right: 0.7,
            width: 9.6,
            height: stroke,
            borderRadius: stroke / 2,
            backgroundColor: color,
            transform: [{ rotate: '39deg' }]
          }}
        />
        <View
          style={{
            position: 'absolute',
            bottom: 1.5,
            left: 2.75,
            width: 12.5,
            height: 9.1,
            borderLeftWidth: stroke,
            borderRightWidth: stroke,
            borderBottomWidth: stroke,
            borderBottomLeftRadius: 2,
            borderBottomRightRadius: 2,
            borderColor: color
          }}
        />
        <View
          style={{
            position: 'absolute',
            bottom: 1.5,
            left: 6.75,
            width: 4.5,
            height: 5.5,
            borderTopWidth: stroke,
            borderLeftWidth: stroke,
            borderRightWidth: stroke,
            borderTopLeftRadius: 1,
            borderTopRightRadius: 1,
            borderColor: color
          }}
        />
      </View>
    );
  }

  if (name === 'register') {
    return (
      <View style={styles.navVecBox}>
        <View
          style={{
            position: 'absolute',
            top: 2.2,
            left: 3.0,
            width: 6.4,
            height: 6.4,
            borderRadius: 3.2,
            borderWidth: stroke,
            borderColor: color
          }}
        />
        <View
          style={{
            position: 'absolute',
            bottom: 2.2,
            left: 1.0,
            width: 10.4,
            height: 6.2,
            borderTopLeftRadius: 5.2,
            borderTopRightRadius: 5.2,
            borderTopWidth: stroke,
            borderLeftWidth: stroke,
            borderRightWidth: stroke,
            borderBottomWidth: 0,
            borderColor: color
          }}
        />
        <View
          style={{
            position: 'absolute',
            top: 8.2 - stroke / 2,
            left: 12.0,
            width: 4.8,
            height: stroke,
            borderRadius: stroke / 2,
            backgroundColor: color
          }}
        />
        <View
          style={{
            position: 'absolute',
            top: 5.8,
            left: 14.4 - stroke / 2,
            width: stroke,
            height: 4.8,
            borderRadius: stroke / 2,
            backgroundColor: color
          }}
        />
      </View>
    );
  }

  if (name === 'categories') {
    const cellStyle = {
      width: 6,
      height: 6,
      borderRadius: 1.6,
      borderWidth: stroke,
      borderColor: color
    };
    return (
      <View style={styles.navVecGridBox}>
        <View style={styles.navVecGridRow}>
          <View style={cellStyle} />
          <View style={cellStyle} />
        </View>
        <View style={styles.navVecGridRow}>
          <View style={cellStyle} />
          <View style={cellStyle} />
        </View>
      </View>
    );
  }

  return (
    <View style={styles.navVecBox}>
      <View
        style={{
          position: 'absolute',
          top: 2.2,
          left: 5.6,
          width: 6.8,
          height: 6.8,
          borderRadius: 3.4,
          borderWidth: stroke,
          borderColor: color
        }}
      />
      <View
        style={{
          position: 'absolute',
          bottom: 2.2,
          left: 3.2,
          width: 11.6,
          height: 6.4,
          borderTopLeftRadius: 5.8,
          borderTopRightRadius: 5.8,
          borderTopWidth: stroke,
          borderLeftWidth: stroke,
          borderRightWidth: stroke,
          borderBottomWidth: 0,
          borderColor: color
        }}
      />
    </View>
  );
}

// Helper: Haversine distance in km
function calculateDistanceKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

function NativeApp() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('home');
  const [selectedCategory, setSelectedCategory] = useState<ServiceCategory | 'All'>('All');
  const [searchQuery, setSearchQuery] = useState<string>('');
  // Workers starts empty - pure directory with real registrations only
  const [workers, setWorkers] = useState<WorkerProfile[]>([]);
  const [avatarErrors, setAvatarErrors] = useState<Record<string, boolean>>({});

  // User Auth & Session Gate
  const [currentUser, setCurrentUser] = useState<AppUser | null>(null);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [authStep, setAuthStep] = useState<'google_sign_in' | 'role_selection'>('google_sign_in');
  const [selectedAuthRole, setSelectedAuthRole] = useState<UserRole>('customer');
  const [roleConfirmLoading, setRoleConfirmLoading] = useState(false);
  const [loginName, setLoginName] = useState('');
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPhone, setLoginPhone] = useState('');
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [pendingVerifiedUser, setPendingVerifiedUser] = useState<AppUser | null>(null);
  const [roleConsentAccepted, setRoleConsentAccepted] = useState(false);
  const [regConsentAccepted, setRegConsentAccepted] = useState(false);
  const [legalModalType, setLegalModalType] = useState<LegalDocType | null>(null);
  const [showSplashScreen, setShowSplashScreen] = useState(true);

  // Email & Password Auth State
  const [authShowEmailForm, setAuthShowEmailForm] = useState(false);
  const [authEmailMode, setAuthEmailMode] = useState<'login' | 'register'>('login');
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authFullName, setAuthFullName] = useState('');
  const [authShowPassword, setAuthShowPassword] = useState(false);
  const [authEmailLoading, setAuthEmailLoading] = useState(false);

  // Interactive Photo Crop, Zoom & Framing Modal State
  const [isCropModalOpen, setIsCropModalOpen] = useState(false);
  const [cropSourceUri, setCropSourceUri] = useState<string | null>(null);
  const [cropZoom, setCropZoom] = useState(1);
  const [cropRotation, setCropRotation] = useState(0);
  const [cropOffset, setCropOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const cropOffsetRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const cropPanStartRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const cropPanResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: () => {
        cropPanStartRef.current = { ...cropOffsetRef.current };
      },
      onPanResponderMove: (_, gestureState) => {
        const nextX = Math.max(-110, Math.min(110, cropPanStartRef.current.x + gestureState.dx));
        const nextY = Math.max(-110, Math.min(110, cropPanStartRef.current.y + gestureState.dy));
        cropOffsetRef.current = { x: nextX, y: nextY };
        setCropOffset({ x: nextX, y: nextY });
      }
    })
  ).current;

  // Profile Name Editing State
  const [isEditingProfileName, setIsEditingProfileName] = useState(false);
  const [editProfileNameInput, setEditProfileNameInput] = useState('');
  const [savingProfileName, setSavingProfileName] = useState(false);

  // Location Switcher Modal State
  const [isLocationModalOpen, setIsLocationModalOpen] = useState(false);
  const [locationSearchInput, setLocationSearchInput] = useState('');
  const [isLiveGpsMode, setIsLiveGpsMode] = useState(true);

  // Driver Sub-Category Filter
  const [driverSubFilter, setDriverSubFilter] = useState<DriverSubCategory>('all');

  // Call & WhatsApp Dispatch Modal State (Web CallModal parity)
  const [callingWorker, setCallingWorker] = useState<WorkerProfile | null>(null);
  const [callPickupLocation, setCallPickupLocation] = useState('');
  const [callDropLocation, setCallDropLocation] = useState('');
  const [callLocatingGps, setCallLocatingGps] = useState(false);
  const [callGpsCoords, setCallGpsCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [callValidationError, setCallValidationError] = useState<string | null>(null);

  const [activeCallAlert, setActiveCallAlert] = useState<{
    workerName: string;
    category: string;
    title?: string;
    message?: string;
    icon?: keyof typeof Ionicons.glyphMap;
  } | null>(null);
  const seenWorkerNotifIdsRef = useRef<Set<string>>(new Set());
  const [nativeCallHistory, setNativeCallHistory] = useState<CallLogRecord[]>(() => {
    try {
      return getCallHistory();
    } catch {
      return [];
    }
  });
  const [sharedCloudCallLogs, setSharedCloudCallLogs] = useState<CallLogRecord[]>([]);
  const [callHistoryFilter, setCallHistoryFilter] = useState<'all' | 'incoming' | 'outgoing'>('all');
  const [refreshingSharedLogs, setRefreshingSharedLogs] = useState(false);
  const [nativePushPermStatus, setNativePushPermStatus] = useState<'granted' | 'denied' | 'undetermined'>('undetermined');
  const backfilledWorkerIdentityRef = useRef<string | null>(null);
  const [isSettingsCallHistoryExpanded, setIsSettingsCallHistoryExpanded] = useState(false);
  const { width: windowWidth } = useWindowDimensions();
  const [lightboxPhotos, setLightboxPhotos] = useState<string[]>([]);
  const [lightboxIndex, setLightboxIndex] = useState<number>(0);
  const lightboxScrollRef = useRef<ScrollView | null>(null);
  const openLightbox = useCallback((photos: string[], startIndex: number) => {
    if (!Array.isArray(photos) || photos.length === 0) return;
    const clamped = Math.max(0, Math.min(startIndex, photos.length - 1));
    setLightboxPhotos(photos);
    setLightboxIndex(clamped);
    requestAnimationFrame(() => {
      lightboxScrollRef.current?.scrollTo({ x: clamped * windowWidth, animated: false });
    });
  }, [windowWidth]);
  const closeLightbox = useCallback(() => {
    setLightboxPhotos([]);
    setLightboxIndex(0);
  }, []);
  const goToLightboxSlide = useCallback(
    (nextIndex: number) => {
      const clamped = Math.max(0, Math.min(nextIndex, Math.max(0, lightboxPhotos.length - 1)));
      setLightboxIndex(clamped);
      lightboxScrollRef.current?.scrollTo({ x: clamped * windowWidth, animated: true });
    },
    [lightboxPhotos.length, windowWidth]
  );

  // Configure native Google Sign-In & run startup mock/duplicate purge
  useEffect(() => {
    configureNativeGoogleSignIn();
    purgeLocalStorageArtifacts();
    AsyncStorage.removeItem(SAVED_GOOGLE_ACCOUNTS_KEY).catch(() => {});
  }, []);

  useEffect(() => {
    let isMounted = true;

    const loadCallHistory = async () => {
      try {
        const raw = await AsyncStorage.getItem(CALL_HISTORY_ASYNC_KEY).catch(() => null);
        if (raw && isMounted) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            const cleanParsed = parsed.filter(
              (item) =>
                item &&
                !isPurgedAccountProfile({ id: item.workerId, callerId: item.callerId }) &&
                !isMockOrTestProfile({
                  id: item.workerId,
                  name: item.workerName,
                  phone: item.workerPhone
                })
            );
            if (cleanParsed.length !== parsed.length) {
              AsyncStorage.setItem(CALL_HISTORY_ASYNC_KEY, JSON.stringify(cleanParsed)).catch(() => {});
            }
            const hydrated = hydrateCallHistory(cleanParsed);
            setNativeCallHistory(hydrated);
            return;
          }
        }
      } catch (err) {
        console.warn('Could not load call history from AsyncStorage:', err);
      }
      if (isMounted) {
        try {
          setNativeCallHistory(getCallHistory());
        } catch {
          setNativeCallHistory([]);
        }
      }
    };

    loadCallHistory();

    const unsubscribeHistory = subscribeCallHistoryUpdates(() => {
      if (!isMounted) return;
      try {
        const latest = getCallHistory();
        setNativeCallHistory(latest);
        AsyncStorage.setItem(CALL_HISTORY_ASYNC_KEY, JSON.stringify(latest)).catch(() => {});
      } catch {
        // ignore
      }
    });

    return () => {
      isMounted = false;
      unsubscribeHistory();
    };
  }, []);

  // Auto-dismiss initial brand splash after 2 seconds
  useEffect(() => {
    const timer = setTimeout(() => {
      setShowSplashScreen(false);
    }, 2000);
    return () => clearTimeout(timer);
  }, []);

  // Check persistent session on initial mount & monitor Firebase Auth for purged/deleted accounts
  useEffect(() => {
    const clearDeletedAccountCaches = async (profile?: {
      id?: string;
      email?: string;
      workerId?: string;
    }) => {
      try {
        await Promise.all([
          AsyncStorage.removeItem(AUTH_STORAGE_KEY).catch(() => {}),
          AsyncStorage.removeItem('quick_karya_user').catch(() => {}),
          AsyncStorage.removeItem(SAVED_GOOGLE_ACCOUNTS_KEY).catch(() => {})
        ]);
        const rawLogs = await AsyncStorage.getItem(CALL_HISTORY_ASYNC_KEY).catch(() => null);
        if (rawLogs) {
          const parsedLogs = JSON.parse(rawLogs);
          if (Array.isArray(parsedLogs)) {
            const cleanLogs = parsedLogs.filter(
              (item) =>
                item &&
                !isPurgedAccountProfile({ id: item.workerId, callerId: item.callerId }) &&
                !(profile?.id && (item.callerId === profile.id || item.workerId === profile.id))
            );
            await AsyncStorage.setItem(CALL_HISTORY_ASYNC_KEY, JSON.stringify(cleanLogs)).catch(() => {});
          }
        }
      } catch {}
      purgeLocalStorageArtifacts({
        email: profile?.email,
        userId: profile?.id,
        workerId: profile?.workerId
      });
      await signOutNativeGoogle().catch(() => {});
      await signOutUser().catch(() => {});
      if (profile?.email || profile?.id) {
        deleteAccountAndAssociatedData({
          email: profile.email,
          userId: profile.id,
          workerId: profile.workerId
        }).catch(() => {});
      }
    };

    const checkUserSession = async () => {
      try {
        let stored: string | null = null;
        try {
          stored = await AsyncStorage.getItem(AUTH_STORAGE_KEY);
        } catch (storageErr) {
          console.warn('AsyncStorage session read failed:', storageErr);
        }
        if (!stored && typeof localStorage !== 'undefined' && typeof localStorage.getItem === 'function') {
          try {
            stored = localStorage.getItem('quick_karya_user') || localStorage.getItem(AUTH_STORAGE_KEY);
          } catch {
            stored = null;
          }
        }
        if (stored) {
          const parsed = JSON.parse(stored);
          if (
            parsed?.name &&
            parsed?.verified !== false &&
            !isPurgedAccountProfile(parsed) &&
            !isMockOrTestProfile(parsed) &&
            (!parsed.phone || isGenuinePhone10(parsed.phone))
          ) {
            setCurrentUser(parsed);
            setIsAuthModalOpen(false); // Explicitly ensure auth modal is CLOSED
            if (parsed.name) setRegName(parsed.name);
            if (parsed.phone) {
              setRegPhone(parsed.phone.replace(/[^0-9]/g, '').slice(-10));
            }
            if (parsed.profilePhoto || parsed.avatar) {
              setRegPhoto(parsed.profilePhoto || parsed.avatar);
            }
            return; // Launch directly into main Home Directory screen
          } else {
            await clearDeletedAccountCaches({
              id: parsed?.id,
              email: parsed?.email,
              workerId: parsed?.workerId
            });
          }
        }
      } catch (err) {
        console.warn('Session check error:', err);
      }
      // Mandatory Startup Gate: Only for brand-new users on first run with zero stored session
      setIsAuthModalOpen(true);
      setAuthStep('google_sign_in');
    };

    checkUserSession();

    if (auth && typeof onAuthStateChanged === 'function') {
      const unsubscribeAuth = onAuthStateChanged(auth, (fbUser) => {
        if (
          fbUser &&
          (isPurgedAccountProfile({ uid: fbUser.uid, email: fbUser.email }) ||
            isMockOrTestProfile({ id: fbUser.uid, name: fbUser.displayName, email: fbUser.email }))
        ) {
          clearDeletedAccountCaches({
            id: fbUser.uid,
            email: fbUser.email || undefined
          }).catch(() => {});
          setCurrentUser(null);
          setIsAuthModalOpen(true);
          setAuthStep('google_sign_in');
        }
      });
      return () => {
        unsubscribeAuth();
      };
    }
  }, []);

  // Real Native Google Sign-In across all Android phones (opens system Google Account chooser)
  const handleNativeGoogleSignIn = async () => {
    setAuthError(null);
    setAuthLoading(true);
    try {
      const gUser = await performNativeGoogleSignIn();
      const cleanEmail = gUser.email.trim().toLowerCase();
      const cleanName = gUser.name.trim() || cleanEmail.split('@')[0] || 'Quick Karya User';
      if (
        isPurgedAccountProfile({ uid: gUser.uid, email: cleanEmail }) ||
        isMockOrTestProfile({ id: gUser.uid, name: cleanName, email: cleanEmail })
      ) {
        await signOutNativeGoogle().catch(() => {});
        await signOutUser().catch(() => {});
        throw new Error('This account has been permanently removed or is blocked. Please choose another Google account.');
      }

      const existingCloudUser = await fetchUserFromCloud(gUser.uid).catch(() => null);
      const safeExisting =
        existingCloudUser &&
        !isPurgedAccountProfile(existingCloudUser) &&
        !isMockOrTestProfile(existingCloudUser)
          ? existingCloudUser
          : null;

      const verifiedUserObj: AppUser = {
        ...(safeExisting || {}),
        id: gUser.uid,
        name: cleanName || safeExisting?.name || 'Quick Karya User',
        email: cleanEmail,
        profilePhoto: gUser.photoUrl || safeExisting?.profilePhoto,
        avatar: gUser.photoUrl || safeExisting?.avatar,
        authProvider: 'google',
        role: safeExisting?.role || 'customer',
        verified: true,
        createdAt: safeExisting?.createdAt || new Date().toISOString()
      };

      setPendingVerifiedUser(verifiedUserObj);
      setLoginName(verifiedUserObj.name);
      setLoginEmail(cleanEmail);
      setRegName(verifiedUserObj.name);
      if (verifiedUserObj.phone) {
        setLoginPhone(verifiedUserObj.phone);
        setRegPhone(verifiedUserObj.phone.replace(/[^0-9]/g, '').slice(-10));
      }
      if (verifiedUserObj.profilePhoto) {
        setRegPhoto(verifiedUserObj.profilePhoto);
      }

      await saveUserToCloud(verifiedUserObj).catch((e) => console.warn('Firestore user save notice:', e));
      setSelectedAuthRole(verifiedUserObj.role === 'worker' ? 'worker' : 'customer');
      setRoleConfirmLoading(false);
      setAuthStep('role_selection');
    } catch (err: any) {
      if (!err?.isCancelled) {
        const msg =
          err?.message ||
          'Google Sign-In failed on this device. Please try again or use Email & Password below.';
        setAuthError(msg);
        Alert.alert('Google Sign-In Issue', msg);
      }
    } finally {
      setAuthLoading(false);
    }
  };

  // Alternative Manual Email & Password Authentication
  const handleNativeEmailAuthSubmit = async () => {
    setAuthError(null);
    if (!authEmail.trim() || !authPassword.trim()) {
      setAuthError('Please fill in your email address and password.');
      return;
    }
    if (authEmailMode === 'register' && authFullName.trim().length < 2) {
      setAuthError('Please enter your full name (at least 2 characters) to create an account.');
      return;
    }

    setAuthEmailLoading(true);
    try {
      const authRes =
        authEmailMode === 'register'
          ? await signUpWithEmail(authEmail.trim(), authPassword.trim(), authFullName.trim())
          : await signInWithEmail(authEmail.trim(), authPassword.trim());

      if (
        isPurgedAccountProfile({ uid: authRes.uid, email: authRes.email }) ||
        isMockOrTestProfile({ id: authRes.uid, name: authRes.name, email: authRes.email })
      ) {
        await signOutUser().catch(() => {});
        throw new Error('This account has been permanently removed and cannot be used.');
      }

      const existingCloudUser =
        authEmailMode === 'login' ? await fetchUserFromCloud(authRes.uid).catch(() => null) : null;
      const safeExisting =
        existingCloudUser &&
        !isPurgedAccountProfile(existingCloudUser) &&
        !isMockOrTestProfile(existingCloudUser)
          ? existingCloudUser
          : null;

      const userObj: AppUser = {
        ...(safeExisting || {}),
        id: authRes.uid,
        name: authRes.name || safeExisting?.name || 'Quick Karya User',
        email: authRes.email,
        profilePhoto: safeExisting?.profilePhoto || authRes.photoUrl,
        avatar: safeExisting?.avatar || authRes.photoUrl,
        authProvider: 'email',
        role: safeExisting?.role || 'customer',
        verified: true,
        createdAt: safeExisting?.createdAt || new Date().toISOString()
      };

      // Keep Modal open until user completes Step 2 Role Selection
      setPendingVerifiedUser(userObj);
      setLoginName(userObj.name);
      setLoginEmail(userObj.email || authEmail.trim());
      setRegName(userObj.name);
      if (userObj.phone) {
        setLoginPhone(userObj.phone);
        setRegPhone(userObj.phone.replace(/[^0-9]/g, '').slice(-10));
      }
      if (userObj.profilePhoto) {
        setRegPhoto(userObj.profilePhoto);
      }

      await saveUserToCloud(userObj).catch((e) => console.warn('Firestore user save notice:', e));

      setSelectedAuthRole(userObj.role === 'worker' ? 'worker' : 'customer');
      setRoleConfirmLoading(false);
      setAuthStep('role_selection');
    } catch (err: any) {
      setAuthError(err?.message || 'Authentication failed. Please verify credentials.');
    } finally {
      setAuthEmailLoading(false);
    }
  };

  const handleConfirmRole = async (role: UserRole) => {
    if (!pendingVerifiedUser || roleConfirmLoading) return;
    if (!roleConsentAccepted) {
      Alert.alert(
        'Consent Required',
        'Please agree to the Terms & Conditions and Safety Disclaimer to continue.'
      );
      return;
    }
    setRoleConfirmLoading(true);
    try {
      const workerId =
      role === 'worker'
        ? pendingVerifiedUser.workerId || `QK-${Math.floor(10000 + Math.random() * 90000)}`
        : undefined;

    const finalUser: AppUser = {
      ...pendingVerifiedUser,
      role,
      workerId,
      name: loginName.trim() || pendingVerifiedUser.name,
      verified: true,
      consentAcceptedAt: pendingVerifiedUser.consentAcceptedAt || new Date().toISOString(),
      consentVersion: LEGAL_CONSENT_VERSION
    };

    setCurrentUser(finalUser);
    setRegName(finalUser.name);
    if (finalUser.profilePhoto) setRegPhoto(finalUser.profilePhoto);

    try {
      await AsyncStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(finalUser));
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem('quick_karya_user', JSON.stringify(finalUser));
        localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(finalUser));
      }
    } catch (e) {
      console.warn('Local user session save error:', e);
    }

    saveUserToCloud(finalUser).catch((e) => {
      console.warn('Cloud user session sync notice:', e);
    });

    setAuthError(null);
    setIsAuthModalOpen(false);
    setAuthStep('google_sign_in');

    if (role === 'worker') {
      const matched = workers.find(
        (w) =>
          (finalUser.workerId && w.workerId === finalUser.workerId) ||
          (finalUser.id && (w.id === finalUser.id || (w as any).userId === finalUser.id))
      );
      if (matched) {
        setRegName(matched.name);
        setRegCategory(matched.category);
        setRegSubRole(normalizeDriverSubRole(matched.category, matched.subRole, matched.vehicleType));
        setRegExperience(String(matched.experience || 1));
        setRegPhone(normalizePhone10(matched.phone));
        setRegCity(matched.city || regCity);
        setRegState(matched.state || regState);
        setRegPincode(matched.pincode || regPincode);
        setRegPhoto(matched.photo || matched.avatar || '');
        setRegWorkPhotos(sanitizeWorkPhotos(matched.workPhotos));
        setRegConsentAccepted(Boolean(matched.consentAcceptedAt));
      } else {
        setRegConsentAccepted(Boolean(finalUser.consentAcceptedAt));
      }
      setRegSuccessWorker(null);
      setActiveTab('register');
    } else {
      setActiveTab('home');
    }
    } finally {
      setRoleConfirmLoading(false);
    }
  };

  const handleLogout = async () => {
    try {
      await signOutNativeGoogle();
      await signOutUser();
      await Promise.all([
        AsyncStorage.removeItem(AUTH_STORAGE_KEY),
        AsyncStorage.removeItem('quick_karya_user'),
        AsyncStorage.removeItem(SAVED_GOOGLE_ACCOUNTS_KEY)
      ]);
      if (typeof localStorage !== 'undefined') {
        localStorage.removeItem('quick_karya_user');
        localStorage.removeItem(AUTH_STORAGE_KEY);
      }
    } catch (e) {
      console.warn('AsyncStorage logout error:', e);
    }
    setCurrentUser(null);
    setLoginName('');
    setLoginPhone('');
    setLoginEmail('');
    setRegWorkPhotos([]);
    closeLightbox();
    setSelectedAuthRole('customer');
    setRoleConfirmLoading(false);
    setRoleConsentAccepted(false);
    setRegConsentAccepted(false);
    setAuthStep('google_sign_in');
    setIsAuthModalOpen(true);
  };

  const handleDeleteCurrentAccount = () => {
    if (!currentUser) return;
    Alert.alert(
      'Delete Account & Data?',
      'This will permanently delete your Quick Karya account, any linked artisan profile, call history, and saved session on this device.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete Permanently',
          style: 'destructive',
          onPress: async () => {
            const matchedWorker = findMatchingWorkerForUser(workers, currentUser);
            const target = {
              email: currentUser.email,
              userId: currentUser.id,
              workerId: currentUser.workerId || matchedWorker?.id,
              phone: currentUser.phone || matchedWorker?.phone
            };
            const report = await deleteAccountAndAssociatedData(target);
            const deletedWorkerSet = new Set(report.deletedWorkerIds);
            if (deletedWorkerSet.size > 0) {
              setWorkers((prev) => {
                const remaining = prev.filter((w) => !deletedWorkerSet.has(w.id));
                AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(remaining)).catch(() => {});
                return remaining;
              });
            } else {
              AsyncStorage.removeItem(STORAGE_KEY).catch(() => {});
            }
            await Promise.all([
              AsyncStorage.removeItem(AUTH_STORAGE_KEY).catch(() => {}),
              AsyncStorage.removeItem('quick_karya_user').catch(() => {}),
              AsyncStorage.removeItem(SAVED_GOOGLE_ACCOUNTS_KEY).catch(() => {}),
              AsyncStorage.removeItem(CALL_HISTORY_ASYNC_KEY).catch(() => {})
            ]);
            clearCallHistory();
            setActiveTab('home');
            await handleLogout();
            const workerDeleteFailed = report.errors.some((e) => e.startsWith('delete workers/'));
            if (workerDeleteFailed) {
              Alert.alert(
                'Signed Out',
                'Your session was cleared, but your listing could not be removed automatically. Please sign in again and retry.'
              );
            } else {
              Alert.alert('Account Deleted', 'Your Quick Karya account and associated data have been permanently deleted.');
            }
          }
        }
      ]
    );
  };

  // Detailed Profile View & Reviews State
  const [detailWorker, setDetailWorker] = useState<WorkerProfile | null>(null);
  const [workerReviews, setWorkerReviews] = useState<WorkerReview[]>([]);
  const [loadingReviews, setLoadingReviews] = useState(false);

  // Star Rating Modal State
  const [ratingWorker, setRatingWorker] = useState<WorkerProfile | null>(null);
  const [starRating, setStarRating] = useState<number>(5);
  const [reviewComment, setReviewComment] = useState<string>('');
  const [submittingReview, setSubmittingReview] = useState<boolean>(false);
  const [reviewSuccess, setReviewSuccess] = useState<boolean>(false);
  const [reviewError, setReviewError] = useState<string | null>(null);

  const handleOpenRating = (worker: WorkerProfile) => {
    setRatingWorker(worker);
    setStarRating(5);
    setReviewComment('');
    setReviewError(null);
    setReviewSuccess(false);
  };

  const handleOpenDetail = (worker: WorkerProfile) => {
    setDetailWorker(worker);
    setLoadingReviews(true);
    fetchReviewsForWorker(worker.id)
      .then((data) => setWorkerReviews(data))
      .catch(() => setWorkerReviews([]))
      .finally(() => setLoadingReviews(false));
  };

  const handleSubmitReview = async () => {
    if (!ratingWorker) return;
    setSubmittingReview(true);
    setReviewError(null);

    try {
      const customerName = currentUser?.name || regName || 'Verified Customer';
      const customerId = currentUser?.id || `cust-${Date.now()}`;
      const newRev: WorkerReview = {
        id: `rev-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
        workerId: ratingWorker.id,
        customerId,
        customerName,
        rating: starRating,
        comment: reviewComment.trim() || undefined,
        serviceRequestId: `direct-${Date.now()}`,
        createdAt: new Date().toISOString(),
        reported: false
      };

      const { newRating, newCount } = await saveReviewToCloud(newRev);

      // Update in local workers state immediately in real-time
      setWorkers((prev) =>
        prev.map((w) =>
          w.id === ratingWorker.id ? { ...w, rating: newRating, reviewCount: newCount } : w
        )
      );

      if (detailWorker && detailWorker.id === ratingWorker.id) {
        setDetailWorker((prev) =>
          prev ? { ...prev, rating: newRating, reviewCount: newCount } : null
        );
        setWorkerReviews((prev) => [newRev, ...prev]);
      }

      setReviewSuccess(true);
      setTimeout(() => {
        setRatingWorker(null);
        setReviewSuccess(false);
      }, 1400);
    } catch (err: any) {
      setReviewError(err?.message || 'Could not submit review to cloud database.');
    } finally {
      setSubmittingReview(false);
    }
  };

  // User GPS Coordinates
  const [userCoords, setUserCoords] = useState<{
    latitude: number;
    longitude: number;
  }>({
    latitude: 23.8315,
    longitude: 91.2868
  });
  const [userLocationName, setUserLocationName] = useState('Agartala, Tripura');
  const [gpsLoading, setGpsLoading] = useState(false);

  // Registration Form State (Strictly: Profile Photo, Full Name, Service Category, Experience, Mobile, City, State, Pincode)
  const [regName, setRegName] = useState('');
  const [regCategory, setRegCategory] = useState<ServiceCategory>('Plumber');
  const [regSubRole, setRegSubRole] = useState<string>('');
  const [regExperience, setRegExperience] = useState('4');
  const [regPhone, setRegPhone] = useState('');
  const [regCity, setRegCity] = useState('Agartala');
  const [regState, setRegState] = useState('Tripura');
  const [regPincode, setRegPincode] = useState('799001');
  const [regPhoto, setRegPhoto] = useState<string>('');
  const [regWorkPhotos, setRegWorkPhotos] = useState<string[]>([]);
  const [savingWorkPhoto, setSavingWorkPhoto] = useState(false);
  const [regSuccessWorker, setRegSuccessWorker] = useState<WorkerProfile | null>(null);

  // Subtle animated right-arrow scroll indicator for Service Category selector
  const categoryScrollRef = useRef<ScrollView>(null);
  const categoryScrollArrowAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    try {
      const animation = Animated.loop(
        Animated.sequence([
          Animated.timing(categoryScrollArrowAnim, {
            toValue: 5,
            duration: 650,
            useNativeDriver: true,
          }),
          Animated.timing(categoryScrollArrowAnim, {
            toValue: 0,
            duration: 650,
            useNativeDriver: true,
          }),
        ])
      );
      animation.start();
      return () => animation.stop();
    } catch (err) {
      console.warn('Category arrow animation error:', err);
    }
  }, [categoryScrollArrowAnim]);

  // Category, State & City Selector Modals & Search query in Modals
  const [isAllCategoriesModalOpen, setIsAllCategoriesModalOpen] = useState(false);
  const [isStateModalOpen, setIsStateModalOpen] = useState(false);
  const [isCityModalOpen, setIsCityModalOpen] = useState(false);
  const [stateSearchText, setStateSearchText] = useState('');
  const [citySearchText, setCitySearchText] = useState('');
  const [formGpsLoading, setFormGpsLoading] = useState(false);

  // Quick-fill State, City, Pincode using device GPS
  const handleUseGpsInForm = async () => {
    setFormGpsLoading(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert(
          'Location Permission Required',
          'Please allow GPS access to auto-fill your location details.'
        );
        setFormGpsLoading(false);
        return;
      }

      const loc = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced
      });

      setUserCoords({
        latitude: loc.coords.latitude,
        longitude: loc.coords.longitude
      });

      let detectedCity = '';
      let detectedState = '';
      let detectedPin = '';

      // Try expo-location reverseGeocodeAsync
      try {
        const [geo] = await Location.reverseGeocodeAsync({
          latitude: loc.coords.latitude,
          longitude: loc.coords.longitude
        });
        if (geo) {
          detectedCity = geo.city || geo.subregion || '';
          detectedState = geo.region || '';
          detectedPin = geo.postalCode || '';
        }
      } catch (e) {
        // Fallback to server endpoint
      }

      if (!detectedCity || !detectedState) {
        try {
          const res = await fetch(
            getApiUrl(`/api/reverse-geocode?lat=${loc.coords.latitude}&lng=${loc.coords.longitude}`)
          );
          if (res.ok) {
            const data = await res.json();
            if (data.city) detectedCity = data.city;
            if (data.state) detectedState = data.state;
            if (data.pincode) detectedPin = data.pincode;
          }
        } catch {
          // Fallback coordinates
        }
      }

      if (detectedCity) setRegCity(detectedCity);
      if (detectedState) setRegState(detectedState);
      if (detectedPin) setRegPincode(detectedPin);

      if (detectedCity && detectedState) {
        setUserLocationName(`${detectedCity}, ${detectedState}`);
        Alert.alert(
          'GPS Location Auto-Filled',
          `Detected: ${detectedCity}, ${detectedState} ${detectedPin ? `(${detectedPin})` : ''}`
        );
      } else {
        Alert.alert('GPS Location', `Coordinates updated: ${loc.coords.latitude.toFixed(4)}, ${loc.coords.longitude.toFixed(4)}`);
      }
    } catch (err: any) {
      Alert.alert('Location Error', err?.message || 'Could not fetch GPS location.');
    } finally {
      setFormGpsLoading(false);
    }
  };

  // 1. Cloud Firestore Real-time synchronization with local offline cache fallback & Notifications setup
  useEffect(() => {
    try {
      setupNotifications().catch(() => {});
    } catch (notifErr) {
      console.warn('Notification setup skipped:', notifErr);
    }

    // First, load from local offline cache (AsyncStorage) immediately
    const loadOfflineCache = async () => {
      try {
        const stored = await AsyncStorage.getItem(STORAGE_KEY);
        if (stored) {
          const parsed = JSON.parse(stored);
          if (Array.isArray(parsed) && parsed.length > 0) {
            const clean = cleanAndDeduplicateWorkers(parsed);
            setWorkers(clean);
            if (clean.length !== parsed.length) {
              AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(clean)).catch(() => {});
            }
          }
        }
      } catch (err) {
        console.warn('Error reading from offline storage cache:', err);
      }
    };
    loadOfflineCache();

    // Subscribe to Cloud Firestore for live real-time sync across all devices
    let unsubscribe: (() => void) | undefined;
    try {
      unsubscribe = subscribeWorkersFromCloud(
        (cloudWorkers) => {
          if (Array.isArray(cloudWorkers)) {
            const clean = cleanAndDeduplicateWorkers(cloudWorkers);
            setWorkers(clean);
            // Persist to local offline cache
            AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(clean)).catch(
              (e) => console.warn('Error caching cloud workers locally:', e)
            );
          }
        },
        (err) => {
          console.warn('Firestore live sync listener error:', err);
        }
      );
    } catch (subErr) {
      console.warn('Firestore subscription initialization error:', subErr);
    }

    // Listen for incoming notifications arriving on device tray & tray tap actions
    let receivedSub: Notifications.EventSubscription | undefined;
    let responseSub: Notifications.EventSubscription | undefined;
    try {
      receivedSub = Notifications.addNotificationReceivedListener((notification) => {
        const content = notification?.request?.content;
        if (!content) return;
        const data = (content.data || {}) as Record<string, any>;
        if (typeof data.notificationId === 'string' && data.notificationId.trim()) {
          markNotificationIdDelivered(data.notificationId);
          seenWorkerNotifIdsRef.current.add(data.notificationId.trim());
        }
        if (content.title || content.body) {
          setActiveCallAlert({
            workerName: String(data.customerName || 'Customer'),
            category: String(data.category || 'Service'),
            icon: 'notifications-outline',
            title: String(content.title || 'Quick Karya — New Work Inquiry'),
            message: String(content.body || 'You have a new work inquiry on Quick Karya.')
          });
          setTimeout(() => {
            setActiveCallAlert(null);
          }, 6000);
        }
      });

      responseSub = Notifications.addNotificationResponseReceivedListener((response) => {
        const content = response?.notification?.request?.content;
        if (!content) return;
        const data = (content.data || {}) as Record<string, any>;
        if (content.body) {
          setActiveCallAlert({
            workerName: String(data.customerName || 'Customer'),
            category: String(data.category || 'Service'),
            icon: 'notifications-outline',
            title: String(content.title || 'Quick Karya — New Work Inquiry'),
            message: String(content.body)
          });
          setTimeout(() => {
            setActiveCallAlert(null);
          }, 6000);
        }
      });
    } catch {
      // Ignore on unsupported web runtimes
    }

    return () => {
      try {
        receivedSub?.remove();
        responseSub?.remove();
        if (typeof unsubscribe === 'function') {
          unsubscribe();
        }
      } catch {
        // ignore cleanup error
      }
    };
  }, []);

  // Register device push token & sync to worker/user/backend for targeted work inquiry notifications
  useEffect(() => {
    let active = true;
    const checkPerms = async () => {
      try {
        const perm = await Notifications.getPermissionsAsync();
        if (!active) return;
        if (perm.status === 'granted') setNativePushPermStatus('granted');
        else if (perm.status === 'denied') setNativePushPermStatus('denied');
        else setNativePushPermStatus('undetermined');
      } catch {}
    };
    checkPerms();

    if (!currentUser) {
      return () => {
        active = false;
      };
    }

    const syncPushToken = async () => {
      try {
        const matchedWorker = findMatchingWorkerForUser(workers, currentUser, regPhone);
        const cleanEmail = (currentUser.email || '').trim().toLowerCase();
        if (
          matchedWorker &&
          ((currentUser.id && !matchedWorker.userId) || (cleanEmail && !matchedWorker.email)) &&
          backfilledWorkerIdentityRef.current !== matchedWorker.id
        ) {
          backfilledWorkerIdentityRef.current = matchedWorker.id;
          saveWorkerToCloud({
            ...matchedWorker,
            userId: matchedWorker.userId || currentUser.id,
            email: matchedWorker.email || cleanEmail || undefined
          }).catch(() => {});
        }

        const token = await registerForWorkerPushTokenAsync();
        if (!active) return;
        const permAfter = await Notifications.getPermissionsAsync().catch(() => null);
        if (permAfter?.status === 'granted') setNativePushPermStatus('granted');
        if (!token) return;

        const cleanUserPhone = normalizePhone10(currentUser.phone || regPhone);
        const regPayload = {
          phone: cleanUserPhone || undefined,
          workerId: matchedWorker?.id || currentUser.workerId,
          userId: currentUser.id,
          token
        };
        for (const url of getApiCandidateUrls('/api/notifications/register-token')) {
          try {
            const res = await fetch(url, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(regPayload)
            });
            if (res.ok) break;
          } catch {
            // Try next candidate backend URL
          }
        }

        if (matchedWorker && matchedWorker.pushToken !== token) {
          saveWorkerToCloud({
            ...matchedWorker,
            pushToken: token,
            userId: matchedWorker.userId || currentUser.id,
            email: matchedWorker.email || cleanEmail || undefined
          }).catch(() => {});
        }
        if (currentUser.pushToken !== token) {
          const updatedUser = { ...currentUser, pushToken: token };
          setCurrentUser(updatedUser);
          saveUserToCloud(updatedUser).catch(() => {});
        }
      } catch {
        // ignore push token registration errors on unsupported devices
      }
    };
    syncPushToken();
    return () => {
      active = false;
    };
  }, [currentUser?.id, currentUser?.phone, currentUser?.email, currentUser?.workerId, currentUser?.pushToken, regPhone, workers.length]);

  // Real-time incoming work call & inquiry notification delivery (no message inbox)
  useEffect(() => {
    if (!currentUser) return;
    const cleanUserPhone = normalizePhone10(currentUser.phone || regPhone);
    const matchedWorker = findMatchingWorkerForUser(workers, currentUser, regPhone);
    const targetPhone = matchedWorker?.phone || cleanUserPhone;
    const candidateWorkerIds = [
      matchedWorker?.id,
      matchedWorker?.workerId,
      currentUser.workerId
    ].filter((v): v is string => typeof v === 'string' && v.trim().length >= 2);
    const extraMatch = {
      workerUserId: matchedWorker?.userId || currentUser.id,
      workerEmail: matchedWorker?.email || currentUser.email,
      workerCode: matchedWorker?.workerId || currentUser.workerId
    };

    if (
      !isGenuinePhone10(targetPhone) &&
      candidateWorkerIds.length === 0 &&
      !extraMatch.workerUserId &&
      !extraMatch.workerEmail &&
      !extraMatch.workerCode
    ) {
      return;
    }

    const listenerWindowStartMs = Date.now() - 120_000;
    const unsubscribeNotifs = subscribeWorkerNotificationsFromCloud(
      targetPhone,
      candidateWorkerIds,
      (notifications) => {
        for (const notif of notifications) {
          if (!notif || !notif.id || notif.read) continue;
          if (seenWorkerNotifIdsRef.current.has(notif.id) || hasNotificationIdBeenDelivered(notif.id)) {
            continue;
          }
          const createdMs = new Date(notif.createdAt).getTime();
          if (!Number.isFinite(createdMs) || createdMs < listenerWindowStartMs) {
            seenWorkerNotifIdsRef.current.add(notif.id);
            continue;
          }
          seenWorkerNotifIdsRef.current.add(notif.id);
          triggerIncomingWorkerLocalNotification(notif).catch(() => {});
        }
      },
      extraMatch
    );

    return () => {
      try {
        unsubscribeNotifs();
      } catch {
        // ignore cleanup error
      }
    };
  }, [currentUser?.id, currentUser?.phone, currentUser?.email, currentUser?.workerId, regPhone, workers]);

  // Real-time shared caller & worker Call History subscription + refresh when Settings tab opens
  const matchedWorkerForSharedLogs = useMemo(
    () => (currentUser ? findMatchingWorkerForUser(workers, currentUser, regPhone) : null),
    [workers, currentUser, regPhone]
  );

  const syncSharedCallLogs = useCallback(async () => {
    if (!currentUser && !matchedWorkerForSharedLogs) return;
    setRefreshingSharedLogs(true);
    try {
      const logs = await refreshSharedCallLogsForUser(currentUser, matchedWorkerForSharedLogs);
      setSharedCloudCallLogs(logs);
    } finally {
      setRefreshingSharedLogs(false);
    }
  }, [currentUser, matchedWorkerForSharedLogs]);

  useEffect(() => {
    if (!currentUser && !matchedWorkerForSharedLogs) {
      setSharedCloudCallLogs([]);
      return;
    }
    const unsub = subscribeSharedCallLogsForUser(currentUser, matchedWorkerForSharedLogs, (logs) => {
      setSharedCloudCallLogs(logs);
    });
    syncSharedCallLogs().catch(() => {});
    return () => {
      unsub();
    };
  }, [currentUser?.id, currentUser?.email, currentUser?.phone, matchedWorkerForSharedLogs?.id, syncSharedCallLogs]);

  useEffect(() => {
    if (activeTab === 'settings') {
      syncSharedCallLogs().catch(() => {});
    }
  }, [activeTab, syncSharedCallLogs]);

  // Handle hardware Back button on Android smoothly without abrupt app exit
  useEffect(() => {
    if (Platform.OS !== 'android') return;

    let lastBackPressTime = 0;

    const backAction = () => {
      // 0. If Legal Doc Modal, Lightbox, Crop Modal, Call Dispatch Modal, Location Modal, or Google Picker is open, close it first
      if (legalModalType) {
        setLegalModalType(null);
        return true;
      }

      if (lightboxPhotos.length > 0) {
        closeLightbox();
        return true;
      }

      if (isCropModalOpen) {
        setIsCropModalOpen(false);
        return true;
      }

      if (callingWorker) {
        setCallingWorker(null);
        return true;
      }

      if (isLocationModalOpen) {
        setIsLocationModalOpen(false);
        return true;
      }

      // 0.1 If Rating Modal is open, close it
      if (ratingWorker) {
        setRatingWorker(null);
        return true;
      }

      // 0.1 If Worker Detail Modal is open, close it
      if (detailWorker) {
        setDetailWorker(null);
        return true;
      }

      // 0.2 If Auth Modal is active (first-time login gate)
      if (isAuthModalOpen && !currentUser) {
        if (authStep === 'role_selection') {
          setAuthError(null);
          setAuthStep('google_sign_in');
          return true;
        }
        if (ToastAndroid?.show) {
          ToastAndroid.show('Please sign in to continue', ToastAndroid.SHORT);
        }
        return true;
      }

      // 1. If any modal is open, close it first
      if (isAllCategoriesModalOpen) {
        setIsAllCategoriesModalOpen(false);
        return true;
      }
      if (isStateModalOpen) {
        setIsStateModalOpen(false);
        return true;
      }
      if (isCityModalOpen) {
        setIsCityModalOpen(false);
        return true;
      }

      // 2. If viewing a category filter, reset to 'All'
      if (selectedCategory !== 'All') {
        setSelectedCategory('All');
        setDriverSubFilter('all');
        return true;
      }

      // 3. If on an inner tab (Register, Categories, Profile, Settings), navigate back to Home
      if (activeTab !== 'home' && activeTab !== 'workers') {
        setActiveTab('home');
        return true;
      }

      // 4. If search query is entered on Home, clear search query first
      if (searchQuery.trim().length > 0) {
        setSearchQuery('');
        return true;
      }

      // 5. On Home tab with no active search/modal: double tap back within 2 seconds to exit gracefully
      const now = Date.now();
      if (now - lastBackPressTime < 2000) {
        BackHandler.exitApp();
        return true;
      }

      lastBackPressTime = now;
      if (ToastAndroid?.show) {
        ToastAndroid.show('Press back again to exit Quick Karya', ToastAndroid.SHORT);
      }
      return true;
    };

    const backHandler = BackHandler.addEventListener('hardwareBackPress', backAction);
    return () => backHandler.remove();
  }, [
    isAuthModalOpen,
    isCropModalOpen,
    callingWorker,
    isLocationModalOpen,
    currentUser,
    authStep,
    isAllCategoriesModalOpen,
    isStateModalOpen,
    isCityModalOpen,
    selectedCategory,
    activeTab,
    searchQuery,
    ratingWorker,
    detailWorker,
    legalModalType,
    lightboxPhotos.length,
    closeLightbox
  ]);

  // 2. Request Expo Location for device GPS
  const requestDeviceLocation = useCallback(async () => {
    setGpsLoading(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        setGpsLoading(false);
        return;
      }
      const loc = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced
      });
      setUserCoords({
        latitude: loc.coords.latitude,
        longitude: loc.coords.longitude
      });

      // Reverse geocode
      try {
        const [geo] = await Location.reverseGeocodeAsync({
          latitude: loc.coords.latitude,
          longitude: loc.coords.longitude
        });
        if (geo) {
          const c = geo.city || geo.subregion || 'Current Area';
          const s = geo.region || '';
          setUserLocationName(`${c}${s ? ', ' + s : ''}`);
          if (geo.city) setRegCity(geo.city);
          if (geo.region) setRegState(geo.region);
          if (geo.postalCode) setRegPincode(geo.postalCode);
        }
      } catch {
        // Fallback to coordinates
      }
    } catch (err) {
      console.warn('Location retrieval error:', err);
    } finally {
      setGpsLoading(false);
    }
  }, []);

  useEffect(() => {
    requestDeviceLocation();
  }, [requestDeviceLocation]);

  // 3. Interactive Photo Crop & Picker Helpers (Gallery + Camera + Crop Framing Modal)
  const openCropModalWithUri = (photoUri: string) => {
    setCropSourceUri(photoUri);
    setCropZoom(1);
    setCropRotation(0);
    cropOffsetRef.current = { x: 0, y: 0 };
    setCropOffset({ x: 0, y: 0 });
    setIsCropModalOpen(true);
  };

  const applyCroppedPhoto = async (photoUri: string) => {
    setRegPhoto(photoUri);
    if (currentUser) {
      const updatedUser: AppUser = {
        ...currentUser,
        profilePhoto: photoUri,
        avatar: photoUri
      };
      setCurrentUser(updatedUser);
      AsyncStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(updatedUser)).catch(() => {});
      saveUserToCloud(updatedUser).catch(() => {});
      fetch(getApiUrl('/api/auth/profile'), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: currentUser.id, profilePhoto: photoUri })
      }).catch(() => {});

      const matchingWorker = workers.find(
        (w) =>
          (currentUser.workerId && w.workerId === currentUser.workerId) ||
          w.id === currentUser.id ||
          (currentUser.phone && w.phone.replace(/[^0-9]/g, '').slice(-10) === currentUser.phone.replace(/[^0-9]/g, '').slice(-10))
      );
      if (matchingWorker) {
        const updatedWorker: WorkerProfile = {
          ...matchingWorker,
          photo: photoUri,
          avatar: photoUri,
          avatarUrl: photoUri
        };
        const updatedList = workers.map((w) => (w.id === matchingWorker.id ? updatedWorker : w));
        setWorkers(updatedList);
        AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(updatedList)).catch(() => {});
        saveWorkerToCloud(updatedWorker).catch(() => {});
      }
    }
    if (Platform.OS === 'android' && ToastAndroid) {
      ToastAndroid.show('Profile photo framed and saved!', ToastAndroid.SHORT);
    }
  };

  const handleSaveProfileName = async () => {
    const trimmed = editProfileNameInput.trim();
    if (!trimmed) {
      Alert.alert('Required Field', 'Please enter your full name.');
      return;
    }
    setSavingProfileName(true);
    try {
      setRegName(trimmed);
      if (currentUser) {
        const updatedUser: AppUser = { ...currentUser, name: trimmed };
        setCurrentUser(updatedUser);
        await AsyncStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(updatedUser)).catch(() => {});
        await saveUserToCloud(updatedUser).catch(() => {});
        fetch(getApiUrl('/api/auth/profile'), {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id: currentUser.id, name: trimmed })
        }).catch(() => {});

        const matchingWorker = workers.find(
          (w) =>
            (currentUser.workerId && w.workerId === currentUser.workerId) ||
            w.id === currentUser.id ||
            (currentUser.phone && w.phone.replace(/[^0-9]/g, '').slice(-10) === currentUser.phone.replace(/[^0-9]/g, '').slice(-10))
        );
        if (matchingWorker) {
          const updatedWorker: WorkerProfile = { ...matchingWorker, name: trimmed };
          const updatedList = workers.map((w) => (w.id === matchingWorker.id ? updatedWorker : w));
          setWorkers(updatedList);
          await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(updatedList)).catch(() => {});
          saveWorkerToCloud(updatedWorker).catch(() => {});
        }
      }
      setIsEditingProfileName(false);
      if (Platform.OS === 'android' && ToastAndroid) {
        ToastAndroid.show('Display name updated!', ToastAndroid.SHORT);
      }
    } finally {
      setSavingProfileName(false);
    }
  };

  const handlePickFromGallery = async () => {
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        Alert.alert(
          'Permission Required',
          'Camera roll access is needed to upload a profile photo.'
        );
        return;
      }
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.7,
        base64: true
      });
      if (!res.canceled && res.assets && res.assets.length > 0) {
        const asset = res.assets[0];
        const photoUri = asset.base64 ? `data:image/jpeg;base64,${asset.base64}` : asset.uri;
        openCropModalWithUri(photoUri);
      }
    } catch (err) {
      console.warn('Image picker error:', err);
    }
  };

  const handleTakePhoto = async () => {
    try {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) {
        Alert.alert(
          'Permission Required',
          'Camera access is needed to capture a profile photo.'
        );
        return;
      }
      const res = await ImagePicker.launchCameraAsync({
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.7,
        base64: true
      });
      if (!res.canceled && res.assets && res.assets.length > 0) {
        const asset = res.assets[0];
        const photoUri = asset.base64 ? `data:image/jpeg;base64,${asset.base64}` : asset.uri;
        openCropModalWithUri(photoUri);
      }
    } catch (err) {
      console.warn('Camera capture error:', err);
    }
  };

  // Work Photos / Portfolio upload & management helpers (max 6 compressed photos)
  const persistWorkerPortfolioPhotos = async (worker: WorkerProfile, nextPhotos: string[]) => {
    const cleanPhotos = sanitizeWorkPhotos(nextPhotos);
    const updatedWorker: WorkerProfile = {
      ...worker,
      workPhotos: cleanPhotos
    };
    setSavingWorkPhoto(true);
    try {
      await saveWorkerToCloud(updatedWorker);
      const updatedList = workers.map((w) => (w.id === worker.id ? updatedWorker : w));
      setWorkers(updatedList);
      setRegWorkPhotos(cleanPhotos);
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(updatedList)).catch(() => {});
      fetch(getApiUrl('/api/workers'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: updatedWorker.id,
          workerId: updatedWorker.workerId,
          name: updatedWorker.name,
          category: updatedWorker.category,
          subRole: updatedWorker.subRole,
          vehicleType: updatedWorker.vehicleType,
          experience: updatedWorker.experience,
          phone: updatedWorker.phone,
          city: updatedWorker.city,
          state: updatedWorker.state,
          pincode: updatedWorker.pincode,
          latitude: updatedWorker.latitude,
          longitude: updatedWorker.longitude,
          photo: updatedWorker.photo,
          workPhotos: cleanPhotos,
          userId: currentUser?.id
        })
      }).catch(() => {});
      if (Platform.OS === 'android' && ToastAndroid) {
        ToastAndroid.show('Work portfolio updated!', ToastAndroid.SHORT);
      }
    } catch (err: any) {
      Alert.alert('Upload Failed', err?.message || 'Could not update work photos.');
    } finally {
      setSavingWorkPhoto(false);
    }
  };

  const compressNativeWorkPhoto = async (
    uri: string,
    origWidth?: number,
    origHeight?: number,
    targetMaxChars = 185000
  ): Promise<string> => {
    let workingUri = uri;
    let imgW = origWidth || 0;
    let imgH = origHeight || 0;

    if (!imgW || !imgH) {
      const probed = await ImageManipulator.manipulateAsync(workingUri, [], {
        compress: 0.9,
        format: ImageManipulator.SaveFormat.JPEG
      });
      workingUri = probed.uri;
      imgW = probed.width || 1080;
      imgH = probed.height || 1080;
    }

    const passes: Array<{ maxDim: number; compress: number }> = [
      { maxDim: 1080, compress: 0.78 },
      { maxDim: 1080, compress: 0.62 },
      { maxDim: 900, compress: 0.54 },
      { maxDim: 760, compress: 0.46 },
      { maxDim: 620, compress: 0.38 },
      { maxDim: 500, compress: 0.32 },
      { maxDim: 400, compress: 0.26 },
      { maxDim: 320, compress: 0.22 },
      { maxDim: 240, compress: 0.2 }
    ];

    let bestDataUri = '';
    for (const pass of passes) {
      const actions: ImageManipulator.Action[] =
        Math.max(imgW, imgH) > pass.maxDim
          ? [imgW >= imgH ? { resize: { width: pass.maxDim } } : { resize: { height: pass.maxDim } }]
          : [];

      const manipulated = await ImageManipulator.manipulateAsync(workingUri, actions, {
        compress: pass.compress,
        format: ImageManipulator.SaveFormat.JPEG,
        base64: true
      });

      if (!manipulated.base64) continue;
      const candidate = `data:image/jpeg;base64,${manipulated.base64}`;
      if (!bestDataUri || candidate.length < bestDataUri.length) {
        bestDataUri = candidate;
      }
      if (candidate.length <= targetMaxChars) {
        return candidate;
      }
    }

    if (!bestDataUri) {
      throw new Error('Could not optimize selected photo.');
    }
    return bestDataUri;
  };

  const handlePickWorkPhoto = async (
    source: 'gallery' | 'camera',
    target: 'register' | 'profile',
    profileWorker?: WorkerProfile
  ) => {
    const currentList =
      target === 'profile' && profileWorker
        ? sanitizeWorkPhotos(profileWorker.workPhotos)
        : regWorkPhotos;

    if (currentList.length >= 6) {
      Alert.alert('Portfolio Limit Reached', 'You can upload up to 6 work photos.');
      return;
    }

    try {
      const perm =
        source === 'camera'
          ? await ImagePicker.requestCameraPermissionsAsync()
          : await ImagePicker.requestMediaLibraryPermissionsAsync();

      if (!perm.granted) {
        Alert.alert(
          'Permission Required',
          source === 'camera'
            ? 'Camera access is needed to capture a work photo.'
            : 'Gallery access is needed to select a work photo.'
        );
        return;
      }

      const pickerOptions: ImagePicker.ImagePickerOptions = {
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: false,
        quality: 0.9,
        base64: false
      };

      const res =
        source === 'camera'
          ? await ImagePicker.launchCameraAsync(pickerOptions)
          : await ImagePicker.launchImageLibraryAsync(pickerOptions);

      if (res.canceled || !res.assets || res.assets.length === 0) return;
      const asset = res.assets[0];
      if (!asset.uri) {
        Alert.alert('Photo Error', 'Could not read image data. Please try another photo.');
        return;
      }

      setSavingWorkPhoto(true);
      const existingBytes = currentList.reduce((acc, item) => acc + item.length, 0);
      const slotsLeft = Math.max(1, 6 - currentList.length);
      const fairShare = Math.floor((740000 - existingBytes) / slotsLeft);
      const targetMaxChars = Math.min(
        185000,
        Math.max(40000, existingBytes < 370000 ? 185000 : fairShare)
      );

      const dataUri = await compressNativeWorkPhoto(
        asset.uri,
        asset.width,
        asset.height,
        targetMaxChars
      );

      const nextList = [...currentList, dataUri];
      if (target === 'profile' && profileWorker) {
        await persistWorkerPortfolioPhotos(profileWorker, nextList);
      } else {
        setRegWorkPhotos(nextList);
        if (Platform.OS === 'android' && ToastAndroid) {
          ToastAndroid.show('Work photo optimized & added!', ToastAndroid.SHORT);
        }
        setSavingWorkPhoto(false);
      }
    } catch (err: any) {
      setSavingWorkPhoto(false);
      console.warn('Work photo picker error:', err);
      Alert.alert('Photo Error', err?.message || 'Could not process selected photo.');
    }
  };

  const handleRemoveWorkPhoto = (
    index: number,
    target: 'register' | 'profile',
    profileWorker?: WorkerProfile
  ) => {
    if (target === 'profile' && profileWorker) {
      const nextList = sanitizeWorkPhotos(profileWorker.workPhotos).filter((_, i) => i !== index);
      persistWorkerPortfolioPhotos(profileWorker, nextList);
    } else {
      setRegWorkPhotos((prev) => prev.filter((_, i) => i !== index));
    }
  };

  // Direct Phone Call handler using Expo Linking with explicit customer identity push alert & toast
  const handleCall = (
    workerPhone: string,
    workerName?: string,
    workerCategory?: string,
    workerMeta?: WorkerProfile,
    customLocation?: string
  ) => {
    const cleanPhone = workerPhone.replace(/[^0-9+]/g, '');
    const cleanPhone10 = normalizePhone10(cleanPhone);
    const resolvedWorkerMeta =
      workerMeta ||
      workers.find(
        (w) =>
          (cleanPhone10 && normalizePhone10(w.phone) === cleanPhone10) ||
          (workerName && w.name === workerName && (!workerCategory || w.category === workerCategory))
      );
    const callerName = currentUser?.name || regName || 'A customer';
    const callerPhone = currentUser?.phone || (regPhone ? `+91 ${regPhone}` : '');

    // In-app visual notification banner & toast alert
    const cleanLoc = (customLocation || userLocationName || '').replace(/^Live GPS Area\s*\((.+)\)$/i, '$1').trim();
    setActiveCallAlert({
      workerName: workerName || resolvedWorkerMeta?.name || 'Artisan',
      category: workerCategory || resolvedWorkerMeta?.category || 'Artisan',
      icon: 'call-outline',
      title: `Calling ${workerName || resolvedWorkerMeta?.name || 'Artisan'} (${workerCategory || resolvedWorkerMeta?.category || 'Artisan'})`,
      message: `Work inquiry notification sent to ${workerName || resolvedWorkerMeta?.name || 'Artisan'}${cleanLoc ? ` from ${cleanLoc}` : ''}.`
    });
    setTimeout(() => {
      setActiveCallAlert(null);
    }, 4500);

    if (Platform.OS === 'android' && ToastAndroid) {
      ToastAndroid.show(`Calling ${workerName || resolvedWorkerMeta?.name || 'Artisan'}... Work inquiry alert sent!`, ToastAndroid.LONG);
    }

    // Trigger push notification to worker device with explicit customer identity
    triggerCallWorkerNotification(
      workerName || resolvedWorkerMeta?.name || 'Artisan',
      cleanPhone,
      workerCategory || resolvedWorkerMeta?.category || 'Artisan',
      callerName,
      callerPhone,
      'call',
      {
        workerId: resolvedWorkerMeta?.id,
        workerCode: resolvedWorkerMeta?.workerId,
        workerEmail: resolvedWorkerMeta?.email,
        userId: resolvedWorkerMeta?.userId,
        customerId: currentUser?.id,
        callerEmail: currentUser?.email,
        location: cleanLoc || userLocationName,
        pushToken: resolvedWorkerMeta?.pushToken || resolvedWorkerMeta?.fcmToken
      }
    ).catch(() => {});

    // Save call to shared Call History (Local + AsyncStorage + Cloud Firestore + Backend)
    try {
      const resolvedLocationText = (customLocation || userLocationName || '').trim();
      addCallRecord({
        workerId: resolvedWorkerMeta?.id || `w_${cleanPhone.slice(-6)}`,
        workerUserId: resolvedWorkerMeta?.userId,
        workerCode: resolvedWorkerMeta?.workerId,
        workerEmail: resolvedWorkerMeta?.email,
        workerName: workerName || resolvedWorkerMeta?.name || 'Artisan',
        workerCategory: workerCategory || resolvedWorkerMeta?.category || 'Artisan',
        workerPhone: cleanPhone,
        workerPhoto: resolvedWorkerMeta?.photo || resolvedWorkerMeta?.avatar,
        workerCity: resolvedWorkerMeta?.city,
        workerRating: resolvedWorkerMeta?.rating,
        type: 'phone',
        callType: 'phone',
        status: 'outgoing_call',
        callerId: currentUser?.id,
        callerName,
        callerEmail: currentUser?.email,
        callerPhone: callerPhone || undefined,
        location: resolvedLocationText || undefined,
        locationText: resolvedLocationText || undefined
      });
    } catch {}

    Linking.openURL(`tel:${cleanPhone}`).catch((err) => {
      console.warn('Could not trigger call:', err);
      Alert.alert('Phone Call Error', `Could not initiate call to ${cleanPhone}`);
    });
  };

  // Open Web-parity Call & WhatsApp Dispatch Modal for any worker
  const openCallDispatchModal = (worker: WorkerProfile) => {
    setCallingWorker(worker);
    setCallPickupLocation(
      isLiveGpsMode ? `Live GPS Area (${userLocationName})` : userLocationName
    );
    setCallDropLocation('');
    setCallGpsCoords({ lat: userCoords.latitude, lng: userCoords.longitude });
    setCallValidationError(null);
  };

  const handleCallModalDetectGps = async () => {
    setCallLocatingGps(true);
    setCallValidationError(null);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        setCallValidationError('Location permission denied. Please type your job site or pickup address.');
        return;
      }
      const loc = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced
      });
      const coords = { lat: loc.coords.latitude, lng: loc.coords.longitude };
      setCallGpsCoords(coords);
      setUserCoords({ latitude: coords.lat, longitude: coords.lng });
      try {
        const [geo] = await Location.reverseGeocodeAsync({
          latitude: coords.lat,
          longitude: coords.lng
        });
        if (geo) {
          const area = [geo.name || geo.street, geo.city || geo.subregion, geo.region, geo.postalCode]
            .filter(Boolean)
            .join(', ');
          if (area) setCallPickupLocation(area);
          const shortLoc = `${geo.city || geo.subregion || 'Current Area'}${geo.region ? ', ' + geo.region : ''}`;
          setUserLocationName(shortLoc);
          setIsLiveGpsMode(true);
        } else {
          setCallPickupLocation(`GPS Pin (${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)})`);
        }
      } catch {
        setCallPickupLocation(`GPS Pin (${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)})`);
      }
    } catch {
      setCallValidationError('Could not detect GPS coordinates. Enter address manually.');
    } finally {
      setCallLocatingGps(false);
    }
  };

  // Customer GPS Location & Service Address Sharing with artisan (Direct WhatsApp + Map Pin + In-App Alert)
  const handleShareGpsWithWorker = (
    worker: WorkerProfile,
    overrideAddress?: string,
    overrideCoords?: { lat: number; lng: number } | null,
    overrideDrop?: string
  ) => {
    const pinLat = overrideCoords?.lat ?? userCoords.latitude;
    const pinLng = overrideCoords?.lng ?? userCoords.longitude;
    const rawCoords = `${pinLat.toFixed(5)},${pinLng.toFixed(5)}`;
    const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${rawCoords}`;
    const cleanPhone = (worker.phone || '').replace(/[^0-9]/g, '');
    const targetPhone = cleanPhone.startsWith('91') ? cleanPhone : `91${cleanPhone.slice(-10)}`;
    const addressText = (overrideAddress ?? userLocationName).trim() || userLocationName;
    const isDriver = worker.category === 'Driver';
    const customerName = currentUser?.name || regName || 'Customer';
    const customerPhone = currentUser?.phone || (regPhone ? `+91 ${regPhone}` : '');

    // Trigger immediate in-app service request notification banner + worker push alert
    const cleanGpsLoc = addressText.replace(/^Live GPS Area\s*\((.+)\)$/i, '$1').trim();
    setActiveCallAlert({
      workerName: worker.name,
      category: worker.category,
      icon: 'location-outline',
      title: `GPS Pin & Inquiry Sent (${worker.name})`,
      message: `GPS location pin and ${worker.category} work inquiry alert sent to ${worker.name} (${cleanGpsLoc || addressText}).`
    });
    setTimeout(() => {
      setActiveCallAlert(null);
    }, 4500);

    triggerCallWorkerNotification(
      worker.name,
      worker.phone,
      worker.category,
      customerName,
      customerPhone,
      'gps_share',
      {
        workerId: worker.id,
        workerCode: worker.workerId,
        workerEmail: worker.email,
        userId: worker.userId,
        customerId: currentUser?.id,
        callerEmail: currentUser?.email,
        location: cleanGpsLoc || addressText,
        pushToken: worker.pushToken || worker.fcmToken
      }
    ).catch(() => {});

    const msg = isDriver
      ? `Hello ${worker.name}, I would like to book a ride via Quick Karya:\nPickup: ${addressText}\nDrop: ${overrideDrop?.trim() || 'Full Day / As required'}\nGoogle Maps Pin: ${mapsUrl}\nCustomer: ${customerName}\nPlease confirm your availability. Thank you!`
      : `Hello ${worker.name}, here is my service location for Quick Karya (${worker.category}):\nAddress: ${addressText}\nGoogle Maps Navigation Pin: ${mapsUrl}\nCustomer: ${customerName}\nPlease navigate to this location. Thank you!`;

    // Save WhatsApp sharing to shared Call History
    try {
      addCallRecord({
        workerId: worker.id,
        workerUserId: worker.userId,
        workerCode: worker.workerId,
        workerEmail: worker.email,
        workerName: worker.name,
        workerCategory: worker.category,
        workerPhone: worker.phone,
        workerPhoto: worker.photo || worker.avatar,
        workerCity: worker.city,
        workerRating: worker.rating,
        type: 'whatsapp',
        callType: 'whatsapp',
        status: 'whatsapp_inquiry',
        callerId: currentUser?.id,
        callerName: customerName,
        callerEmail: currentUser?.email,
        callerPhone: customerPhone || undefined,
        location: addressText,
        locationText: addressText
      });
    } catch {}

    if (Platform.OS === 'android' && ToastAndroid) {
      ToastAndroid.show('Service alert logged! Opening WhatsApp with GPS Map Pin...', ToastAndroid.LONG);
    }

    Linking.openURL(`https://wa.me/${targetPhone}?text=${encodeURIComponent(msg)}`).catch(() => {
      Linking.openURL(`sms:${worker.phone}?body=${encodeURIComponent(msg)}`).catch(() => {
        Alert.alert('Service Location Ready', `Google Maps Pin:\n${mapsUrl}\n\nAddress: ${addressText}`);
      });
    });
  };

  // Manual Location Switcher Handler
  const handleSelectPresetLocation = (loc: CityCoord) => {
    setUserCoords({ latitude: loc.lat, longitude: loc.lng });
    setUserLocationName(`${loc.city}, ${loc.state}`);
    setRegCity(loc.city);
    setRegState(loc.state);
    setRegPincode(loc.pincode);
    setIsLiveGpsMode(false);
    setIsLocationModalOpen(false);
  };

  const handleSearchCustomLocation = async () => {
    const q = locationSearchInput.trim();
    if (!q) return;
    const matched = lookupCityCoords(q);
    if (matched) {
      handleSelectPresetLocation(matched);
      setLocationSearchInput('');
      return;
    }
    try {
      const results = await Location.geocodeAsync(q);
      if (results && results.length > 0) {
        setUserCoords({ latitude: results[0].latitude, longitude: results[0].longitude });
      }
    } catch {}
    setUserLocationName(q);
    setIsLiveGpsMode(false);
    setLocationSearchInput('');
    setIsLocationModalOpen(false);
  };

  // Scope verified registered workers strictly to the user's selected location / area
  const [areaCityRaw = '', areaStateRaw = ''] = userLocationName
    .split(',')
    .map((s) => s.trim());
  const matchedAreaCoord = lookupCityCoords(userLocationName);
  const areaScopedWorkers = useMemo(
    () =>
      scopeWorkersByArea(cleanAndDeduplicateWorkers(workers), {
        city: areaCityRaw,
        state: areaStateRaw || matchedAreaCoord?.state || '',
        pincode:
          matchedAreaCoord?.pincode ||
          (/^\d{6}$/.test(userLocationName.trim())
            ? userLocationName.trim()
            : isLiveGpsMode
            ? regPincode
            : ''),
        latitude: userCoords.latitude,
        longitude: userCoords.longitude,
        isLiveGps: isLiveGpsMode
      }),
    [
      workers,
      areaCityRaw,
      areaStateRaw,
      matchedAreaCoord,
      userLocationName,
      isLiveGpsMode,
      regPincode,
      userCoords.latitude,
      userCoords.longitude
    ]
  );

  const trimmedSearch = searchQuery.trim().toLowerCase();

  // Filter area-scoped registered workers by selected trade, driver sub-category, and search keyword
  const filteredWorkers = areaScopedWorkers.filter((w) => {
    const matchesCategory =
      selectedCategory === 'All' || w.category === selectedCategory;
    const matchesDriverSub =
      selectedCategory !== 'Driver' ||
      driverSubFilter === 'all' ||
      getDriverSubCategory(w.vehicleType, w.subRole) === driverSubFilter;
    const matchesSearch =
      !trimmedSearch ||
      w.name.toLowerCase().includes(trimmedSearch) ||
      w.category.toLowerCase().includes(trimmedSearch) ||
      w.city.toLowerCase().includes(trimmedSearch) ||
      (w.state && w.state.toLowerCase().includes(trimmedSearch)) ||
      (w.pincode && w.pincode.includes(trimmedSearch)) ||
      (w.workerId && w.workerId.toLowerCase().includes(trimmedSearch)) ||
      (w.subRole && w.subRole.toLowerCase().includes(trimmedSearch)) ||
      (w.vehicleType && w.vehicleType.toLowerCase().includes(trimmedSearch)) ||
      (w.skills &&
        w.skills.some((s) => s.toLowerCase().includes(trimmedSearch))) ||
      (w.languages &&
        w.languages.some((l) => l.toLowerCase().includes(trimmedSearch)));
    return matchesCategory && matchesDriverSub && matchesSearch;
  });

  // Submit registration: validate genuine phone/profile, persist to AsyncStorage & Cloud Firestore
  const handleRegisterSubmit = async () => {
    if (!regName.trim()) {
      Alert.alert('Required Field', 'Please enter your full name or artisan team name.');
      return;
    }
    const cleanPhone = normalizePhone10(regPhone);
    if (!isGenuinePhone10(regPhone)) {
      Alert.alert(
        'Invalid Phone Number',
        'Please enter a genuine 10-digit Indian mobile number (starting with 6–9). Test or repeated digits are not permitted.'
      );
      return;
    }
    if (isMockOrTestProfile({ name: regName.trim(), phone: cleanPhone })) {
      Alert.alert(
        'Invalid Profile',
        'Test, demo, or placeholder artisan names are not allowed. Please enter your genuine name.'
      );
      return;
    }
    if (!regConsentAccepted) {
      Alert.alert(
        'Consent Required',
        'Please agree to the Terms & Conditions and Safety Disclaimer to publish or update your profile.'
      );
      return;
    }

    const expNum = parseInt(regExperience, 10) || 1;
    const formattedPhone = `+91 ${cleanPhone.slice(0, 5)} ${cleanPhone.slice(5)}`;

    const ownerMatch = workers.find(
      (w) =>
        (currentUser?.workerId && w.workerId === currentUser.workerId) ||
        (currentUser?.id && (w.id === currentUser.id || (w as any).userId === currentUser.id))
    );

    const phoneConflict = workers.find(
      (w) => normalizePhone10(w.phone) === cleanPhone && (!ownerMatch || w.id !== ownerMatch.id)
    );

    if (phoneConflict) {
      Alert.alert(
        'Duplicate Phone Blocked',
        `Mobile number +91 ${cleanPhone} is already registered to another Quick Karya profile. Only one genuine profile per phone number is allowed.`
      );
      return;
    }

    const existing = ownerMatch;
    const derivedVehicleType: DriverVehicleType | undefined =
      regCategory === 'Driver' ? getVehicleTypeForDriverSubRole(regSubRole) : undefined;
    let targetWorker: WorkerProfile;

    if (existing) {
      targetWorker = {
        ...existing,
        name: regName.trim(),
        category: regCategory,
        subRole: regSubRole ? regSubRole.trim() : undefined,
        vehicleType: derivedVehicleType || existing.vehicleType,
        experience: expNum,
        phone: formattedPhone,
        city: regCity.trim() || existing.city,
        state: regState.trim() || existing.state,
        pincode: regPincode.trim() || existing.pincode,
        latitude: userCoords.latitude,
        longitude: userCoords.longitude,
        photo: regPhoto || existing.photo,
        workPhotos: sanitizeWorkPhotos(regWorkPhotos),
        skills: regSubRole ? [regSubRole.trim(), regCategory] : [regCategory],
        consentAcceptedAt: existing.consentAcceptedAt || new Date().toISOString(),
        consentVersion: LEGAL_CONSENT_VERSION,
        ...(currentUser?.id ? { userId: currentUser.id } : {}),
        ...(currentUser?.email ? { email: currentUser.email.trim().toLowerCase() } : {})
      } as WorkerProfile;
    } else {
      targetWorker = {
        id: `w-local-${Date.now()}`,
        workerId: `QK-${Math.floor(10000 + Math.random() * 90000)}`,
        name: regName.trim(),
        category: regCategory,
        subRole: regSubRole ? regSubRole.trim() : undefined,
        vehicleType: derivedVehicleType,
        experience: expNum,
        rating: 5.0,
        reviewCount: 0,
        hourlyRate: 0,
        rate: 0,
        phone: formattedPhone,
        city: regCity.trim() || 'Agartala',
        state: regState.trim() || 'Tripura',
        pincode: regPincode.trim() || '799001',
        latitude: userCoords.latitude,
        longitude: userCoords.longitude,
        verified: false,
        isVerified: false,
        available: true,
        completedJobs: 0,
        languages: ['Bengali', 'Hindi', 'English'],
        skills: regSubRole ? [regSubRole.trim(), regCategory] : [regCategory],
        photo: regPhoto || undefined,
        workPhotos: sanitizeWorkPhotos(regWorkPhotos),
        emergencyAvailable: regCategory === 'Bike & Car Mechanic / Road Help',
        consentAcceptedAt: new Date().toISOString(),
        consentVersion: LEGAL_CONSENT_VERSION,
        ...(currentUser?.id ? { userId: currentUser.id } : {}),
        ...(currentUser?.email ? { email: currentUser.email.trim().toLowerCase() } : {})
      } as WorkerProfile;
    }

    // Attach Expo Push Token if device permissions allow
    const expoPushToken = await registerForWorkerPushTokenAsync().catch(() => null);
    if (expoPushToken) {
      targetWorker.pushToken = expoPushToken;
    }

    // 1. Save directly to Cloud Firestore (enforces uniqueness lock & security rules)
    try {
      await saveWorkerToCloud(targetWorker);
    } catch (cloudErr: any) {
      Alert.alert(
        'Registration Blocked',
        cloudErr?.message || 'Could not verify and save worker profile in Firestore.'
      );
      return;
    }

    const updated = existing
      ? workers.map((w) => (w.id === existing.id ? targetWorker : w))
      : [targetWorker, ...workers.filter((w) => w.id !== targetWorker.id)];
    setWorkers(updated);
    try {
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
    } catch (e) {
      console.warn('Failed saving to AsyncStorage:', e);
    }

    // 2. Also dispatch to central backend API endpoint
    try {
      fetch(getApiUrl('/api/workers'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: targetWorker.id,
          workerId: targetWorker.workerId,
          name: targetWorker.name,
          category: targetWorker.category,
          subRole: targetWorker.subRole,
          vehicleType: targetWorker.vehicleType,
          experience: targetWorker.experience,
          phone: formattedPhone,
          city: targetWorker.city,
          state: targetWorker.state,
          pincode: targetWorker.pincode,
          latitude: targetWorker.latitude,
          longitude: targetWorker.longitude,
          photo: targetWorker.photo,
          workPhotos: targetWorker.workPhotos || [],
          userId: currentUser?.id,
          email: targetWorker.email || currentUser?.email,
          consentAcceptedAt: targetWorker.consentAcceptedAt,
          consentVersion: targetWorker.consentVersion
        })
      }).catch((apiErr) => {
        console.warn('Backend API worker registration error:', apiErr);
      });
    } catch {}

    // 3. Update current user session if registered
    if (currentUser) {
      const updatedUser: AppUser = {
        ...currentUser,
        name: targetWorker.name,
        role: 'worker',
        workerId: targetWorker.workerId,
        profilePhoto: targetWorker.photo || currentUser.profilePhoto,
        consentAcceptedAt: targetWorker.consentAcceptedAt,
        consentVersion: targetWorker.consentVersion
      };
      setCurrentUser(updatedUser);
      AsyncStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(updatedUser)).catch(() => {});
    }

    // Trigger local push notification on phone
    triggerRegistrationNotification(targetWorker.name, targetWorker.category).catch(() => {});

    setRegSuccessWorker(targetWorker);
  };

  const cleanUserPhone = normalizePhone10(currentUser?.phone || regPhone);
  const activeWorkerProfile = matchedWorkerForSharedLogs;
  const hasActiveWorkerProfile = Boolean(activeWorkerProfile);
  const unifiedCallHistory = useMemo(
    () =>
      buildUnifiedCallHistoryForUser(
        nativeCallHistory,
        sharedCloudCallLogs,
        currentUser,
        activeWorkerProfile
      ),
    [nativeCallHistory, sharedCloudCallLogs, currentUser, activeWorkerProfile]
  );
  const displayedNativeCallHistory: CallLogViewItem[] =
    callHistoryFilter === 'incoming'
      ? unifiedCallHistory.incomingLogs
      : callHistoryFilter === 'outgoing'
        ? unifiedCallHistory.outgoingLogs
        : unifiedCallHistory.allLogs;
  const customerIdSeed = currentUser?.id || currentUser?.email || regPhone || '799001';
  const customerAccountId = `QK-CUST-${Math.abs(
    customerIdSeed.split('').reduce((a, b) => a + b.charCodeAt(0), 10000)
  )}`;
  const activeDetailWorker = detailWorker
    ? workers.find((w) => w.id === detailWorker.id) || detailWorker
    : null;

  const openEditOrRegisterScreen = () => {
    if (activeWorkerProfile) {
      setRegName(activeWorkerProfile.name || currentUser?.name || '');
      setRegCategory(activeWorkerProfile.category);
      setRegSubRole(
        normalizeDriverSubRole(
          activeWorkerProfile.category,
          activeWorkerProfile.subRole,
          activeWorkerProfile.vehicleType
        )
      );
      setRegExperience(String(activeWorkerProfile.experience || 1));
      setRegPhone(normalizePhone10(activeWorkerProfile.phone) || cleanUserPhone);
      setRegCity(activeWorkerProfile.city || regCity);
      setRegState(activeWorkerProfile.state || regState);
      setRegPincode(activeWorkerProfile.pincode || regPincode);
      setRegPhoto(activeWorkerProfile.photo || activeWorkerProfile.avatar || '');
      setRegWorkPhotos(sanitizeWorkPhotos(activeWorkerProfile.workPhotos));
      setRegConsentAccepted(Boolean(activeWorkerProfile.consentAcceptedAt));
    } else {
      setRegConsentAccepted(Boolean(currentUser?.consentAcceptedAt));
    }
    setRegSuccessWorker(null);
    setActiveTab('register');
  };

  const userProfilePhoto =
    currentUser?.profilePhoto ||
    currentUser?.avatar ||
    regPhoto ||
    (currentUser?.phone
      ? workers.find((w) => w.phone.replace(/[^0-9]/g, '').slice(-10) === currentUser.phone.replace(/[^0-9]/g, '').slice(-10))?.photo
      : undefined);

  const renderLegalModalContent = (isOverlay = false) => {
    if (!legalModalType) return null;
    const isTerms = legalModalType === 'terms';
    const isPrivacy = legalModalType === 'privacy';
    const sections = isTerms
      ? TERMS_SECTIONS
      : isPrivacy
        ? PRIVACY_SECTIONS
        : DISCLAIMER_SECTIONS;

    return (
      <View
        style={[
          styles.legalModalOverlay,
          isOverlay && styles.legalModalOverlayAbsolute
        ]}
      >
        <TouchableOpacity
          activeOpacity={1}
          style={StyleSheet.absoluteFill}
          onPress={() => setLegalModalType(null)}
        />
        <View style={styles.legalModalCard}>
          <View style={styles.legalModalHeader}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1, minWidth: 0 }}>
              <Ionicons
                name={
                  isTerms
                    ? 'document-text-outline'
                    : isPrivacy
                      ? 'lock-closed-outline'
                      : 'shield-outline'
                }
                size={17}
                color="#FFA500"
              />
              <Text style={styles.legalModalTitle} numberOfLines={1}>
                {isTerms
                  ? 'Terms & Conditions'
                  : isPrivacy
                    ? PRIVACY_POLICY_TITLE
                    : 'Safety Disclaimer'}
              </Text>
            </View>
            <TouchableOpacity
              onPress={() => setLegalModalType(null)}
              style={styles.legalModalCloseBtn}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <Ionicons name="close" size={17} color="#FFD700" />
            </TouchableOpacity>
          </View>

          <ScrollView
            style={styles.legalModalBody}
            contentContainerStyle={styles.legalModalBodyContent}
            showsVerticalScrollIndicator={true}
            nestedScrollEnabled={true}
            bounces={true}
          >
            {isPrivacy && (
              <View style={styles.legalModalSection}>
                <Text style={styles.legalModalSectionHeading}>{PRIVACY_POLICY_SUBTITLE}</Text>
                <Text style={styles.legalModalSectionBody}>{PRIVACY_POLICY_UPDATED}</Text>
                <Text style={styles.legalModalSectionBody}>{PRIVACY_POLICY_SUPPORT_EMAIL}</Text>
              </View>
            )}
            {sections.map((sec) => (
              <View key={sec.heading} style={styles.legalModalSection}>
                <Text style={styles.legalModalSectionHeading}>{sec.heading}</Text>
                <Text style={styles.legalModalSectionBody}>{sec.body}</Text>
              </View>
            ))}
          </ScrollView>

          <View style={styles.legalModalFooter}>
            <TouchableOpacity
              style={styles.legalModalDoneBtn}
              onPress={() => setLegalModalType(null)}
            >
              <Text style={styles.legalModalDoneBtnText}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    );
  };

  return (
    <SafeAreaProvider>
      <StatusBar style="light" backgroundColor="#001F3F" translucent={false} />
      <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>

      {/* 0. OFFICIAL STARTUP SPLASH SCREEN */}
      {showSplashScreen && (
        <Modal visible={showSplashScreen} transparent={false} animationType="fade">
          <View style={styles.splashFullScreen}>
            <StatusBar style="light" backgroundColor="#001F3F" translucent={false} />
            <View style={styles.splashContent}>
              <View style={styles.splashEmblemRing}>
                <Image
                  source={require('./assets/icon.png')}
                  style={styles.splashEmblemImg}
                  resizeMode="cover"
                />
              </View>
              <Text style={styles.splashTitle}>Quick Karya</Text>
              <Text style={styles.splashSubtitle}>DIRECT ARTISAN CALL DIRECTORY</Text>
              <View style={styles.splashDivider} />
              <Text style={styles.splashTagline}>Instant Nearby Verified Artisans • Live GPS Proximity</Text>
              <ActivityIndicator size="small" color="#FFA500" style={styles.splashLoader} />
            </View>
          </View>
        </Modal>
      )}

      {/* HEADER WITH BRAND & GPS LOCATION */}
      <View style={styles.header}>
        <View style={styles.brandRow}>
          <View style={styles.logoBadge}>
            <Image
              source={require('./assets/icon.png')}
              style={styles.headerLogoImg}
              resizeMode="cover"
            />
          </View>
          <View>
            <Text style={styles.brandTitle}>Quick Karya</Text>
            <Text style={styles.brandSubtitle}>DIRECT ARTISAN CALL DIRECTORY</Text>
          </View>
        </View>
        <TouchableOpacity
          style={styles.locationPill}
          onPress={() => setIsLocationModalOpen(true)}
          activeOpacity={0.8}
        >
          <Ionicons name="location-outline" size={13} color="#F5B800" style={{ flexShrink: 0 }} />
          <Text style={[styles.locationPillText, { flexShrink: 1 }]} numberOfLines={1} ellipsizeMode="tail">
            {gpsLoading ? 'Locating...' : userLocationName}
          </Text>
          <Ionicons name="chevron-down" size={13} color="#F5B800" style={{ flexShrink: 0 }} />
        </TouchableOpacity>
      </View>

      {/* IN-APP SERVICE REQUEST & CALL NOTIFICATION BANNER */}
      {activeCallAlert && (
        <View style={styles.inAppCallAlertBanner}>
          <View style={styles.inAppCallAlertIconBadge}>
            <Ionicons name={activeCallAlert.icon || 'call-outline'} size={18} color="#001F3F" />
          </View>
          <View style={styles.inAppCallAlertContent}>
            <Text style={styles.inAppCallAlertTitle}>
              {activeCallAlert.title || `Calling ${activeCallAlert.workerName} (${activeCallAlert.category})`}
            </Text>
            <Text style={styles.inAppCallAlertDesc}>
              {activeCallAlert.message || 'New Customer Call Alert: A client from Quick Karya is calling you for work!'}
            </Text>
          </View>
          <TouchableOpacity
            onPress={() => setActiveCallAlert(null)}
            style={styles.inAppCallAlertClose}
            accessibilityLabel="Dismiss alert"
          >
            <Ionicons name="close" size={16} color="#94a3b8" />
          </TouchableOpacity>
        </View>
      )}

      {/* BODY CONTENT BY ACTIVE TAB */}

      {/* TAB 1: HOME (PROXIMITY DIRECTORY) */}
      {(activeTab === 'home' || activeTab === 'workers') && (
        <View style={styles.bodyFlex}>
          {/* Search Input */}
          <View style={styles.searchContainer}>
            <TextInput
              style={styles.searchInput}
              placeholder="Search artisan, trade, area, or phone..."
              placeholderTextColor="#6ee7b7"
              value={searchQuery}
              onChangeText={setSearchQuery}
            />
          </View>

          {/* Category Filter Pills (All Trades + Specific Trades scoped to active area) */}
          <View style={styles.categoryContainer}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.categoryScroll}
            >
              <TouchableOpacity
                style={[
                  styles.categoryPill,
                  selectedCategory === 'All' && styles.categoryPillActive
                ]}
                onPress={() => {
                  setSelectedCategory('All');
                  setDriverSubFilter('all');
                }}
              >
                <Text
                  style={[
                    styles.categoryPillText,
                    selectedCategory === 'All' && styles.categoryPillTextActive
                  ]}
                >
                  All Trades ({areaScopedWorkers.length})
                </Text>
              </TouchableOpacity>
              {ORDERED_CATEGORIES.map((cat) => {
                const count = areaScopedWorkers.filter(
                  (w) => w.category === cat.name
                ).length;
                const isSelected = selectedCategory === cat.name;
                return (
                  <TouchableOpacity
                    key={cat.id}
                    style={[
                      styles.categoryPill,
                      isSelected && styles.categoryPillActive
                    ]}
                    onPress={() => {
                      setSelectedCategory(cat.name);
                      if (cat.name !== 'Driver') setDriverSubFilter('all');
                    }}
                  >
                    <Text
                      style={[
                        styles.categoryPillText,
                        isSelected && styles.categoryPillTextActive
                      ]}
                    >
                      {cat.name} ({count})
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            {/* Driver Sub-Category Filter Pills */}
            {selectedCategory === 'Driver' && (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={[styles.categoryScroll, { paddingTop: 8 }]}
              >
                {(
                  [
                    { key: 'all', label: 'All Drivers', icon: 'apps-outline' },
                    { key: 'personal', label: 'Personal & Family', icon: 'car-outline' },
                    { key: 'commercial', label: 'Commercial Freight', icon: 'cube-outline' },
                    { key: 'heavy', label: 'JCB & Heavy Machinery', icon: 'construct-outline' }
                  ] as { key: DriverSubCategory; label: string; icon: keyof typeof Ionicons.glyphMap }[]
                ).map((sub) => {
                  const isSubActive = driverSubFilter === sub.key;
                  return (
                    <TouchableOpacity
                      key={sub.key}
                      style={[
                        styles.categoryPill,
                        { flexDirection: 'row', alignItems: 'center', gap: 5 },
                        isSubActive && styles.categoryPillActive
                      ]}
                      onPress={() => setDriverSubFilter(sub.key)}
                    >
                      <Ionicons
                        name={sub.icon}
                        size={12}
                        color={isSubActive ? '#001F3F' : '#cbd5e1'}
                      />
                      <Text
                        style={[
                          styles.categoryPillText,
                          isSubActive && styles.categoryPillTextActive
                        ]}
                      >
                        {sub.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            )}
          </View>

          {/* WORKERS LIST / MATCHING CARDS */}
          <ScrollView
            style={styles.listContainer}
            contentContainerStyle={styles.listContent}
          >
            <View style={styles.sectionHeaderRow}>
              <Text style={styles.sectionTitle}>
                {selectedCategory === 'All'
                  ? `Nearby Available Artisans (${filteredWorkers.length})`
                  : `${selectedCategory} (${filteredWorkers.length})`}
              </Text>
              {(selectedCategory !== 'All' || trimmedSearch.length > 0) && (
                <TouchableOpacity
                  onPress={() => {
                    setSelectedCategory('All');
                    setDriverSubFilter('all');
                    setSearchQuery('');
                  }}
                >
                  <Text style={styles.resetFilterText}>Reset to All</Text>
                </TouchableOpacity>
              )}
            </View>

            {/* EMPTY STATE WHEN NO AREA-SCOPED WORKERS MATCH */}
            {filteredWorkers.length === 0 ? (
              <View style={styles.emptyCard}>
                <View style={styles.emptyIconCircle}>
                  <Ionicons name="people-outline" size={30} color="#001F3F" />
                </View>
                <Text style={styles.emptyTitle}>
                  {areaScopedWorkers.length === 0
                    ? `No Registered Workers in ${userLocationName}`
                    : selectedCategory !== 'All'
                    ? `0 Registered Artisans in ${selectedCategory}`
                    : 'No Matching Artisans in Area'}
                </Text>
                <Text style={styles.emptySubtitle}>
                  {areaScopedWorkers.length === 0
                    ? `Currently 0 registered service providers in ${userLocationName}. Be the first genuine local artisan to register for direct phone calls!`
                    : selectedCategory !== 'All'
                    ? `Currently 0 registered service providers found in ${selectedCategory} for ${userLocationName}. Only verified registered artisans are listed.`
                    : `No registered artisans matched your search in ${userLocationName}. Only verified registered artisans are listed.`}
                </Text>
                <TouchableOpacity
                  style={styles.emptyButton}
                  onPress={() => {
                    if (areaScopedWorkers.length === 0) {
                      setActiveTab('register');
                    } else {
                      setSelectedCategory('All');
                      setDriverSubFilter('all');
                      setSearchQuery('');
                    }
                  }}
                >
                  {areaScopedWorkers.length === 0 && (
                    <Ionicons name="add-circle-outline" size={16} color="#001F3F" />
                  )}
                  <Text style={styles.emptyButtonText}>
                    {areaScopedWorkers.length === 0
                      ? 'Register as First Artisan'
                      : 'Show All Artisans'}
                  </Text>
                </TouchableOpacity>
              </View>
            ) : (
              /* COMPACT WORKER CARDS (3–4 CARDS PER SCREEN) */
              filteredWorkers.map((worker) => {
                const isEmergency =
                  worker.category === 'Bike & Car Mechanic / Road Help';
                const initials = worker.name
                  .split(' ')
                  .map((n) => n[0])
                  .filter(Boolean)
                  .slice(0, 2)
                  .join('')
                  .toUpperCase() || 'WK';
                const workerAvatarUri =
                  worker.photo || worker.avatar || worker.avatarUrl || worker.photoUrl;
                const hasValidAvatar = Boolean(
                  workerAvatarUri && !avatarErrors[worker.id]
                );
                const portfolioCount = worker.workPhotos?.length || 0;

                return (
                  <View
                    key={worker.id}
                    style={[
                      styles.workerCard,
                      isEmergency && styles.workerCardEmergency
                    ]}
                  >
                    {/* Slim Banner for Bike & Car Mechanic / Road Help */}
                    {isEmergency && (
                      <View style={styles.cardEmergencyTopBanner}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                          <Ionicons name="construct-outline" size={11} color="#ffffff" />
                          <Text style={styles.cardEmergencyBannerText}>
                            VEHICLE & ROAD HELP
                          </Text>
                        </View>
                        <View style={styles.cardEmergencyOnCallBadge}>
                          <Text style={styles.cardEmergencyOnCallText}>
                            DIRECT CALL
                          </Text>
                        </View>
                      </View>
                    )}

                    <View style={styles.cardBody}>
                      {/* Compact Tappable Row: Avatar + Details + Rating */}
                      <TouchableOpacity
                        activeOpacity={0.85}
                        onPress={() => handleOpenDetail(worker)}
                        style={styles.cardHeaderRow}
                      >
                        <View style={styles.avatarContainer}>
                          {hasValidAvatar ? (
                            <Image
                              source={{ uri: workerAvatarUri }}
                              style={styles.avatarImg}
                              resizeMode="cover"
                              onError={() => {
                                setAvatarErrors((prev) => ({
                                  ...prev,
                                  [worker.id]: true
                                }));
                              }}
                            />
                          ) : (
                            <View style={styles.avatarInitialBox}>
                              <Text style={styles.avatarInitialText}>
                                {initials}
                              </Text>
                            </View>
                          )}
                        </View>

                        <View style={styles.cardDetailsCol}>
                          <View style={styles.cardNameRow}>
                            <View style={styles.cardNameLeft}>
                              <Text style={styles.cardWorkerName} numberOfLines={1}>
                                {worker.name}
                              </Text>
                              {(worker.isVerified ?? worker.verified) ? (
                                <View style={styles.cardVerifiedBadge}>
                                  <Ionicons name="checkmark" size={10} color="#B45309" />
                                </View>
                              ) : null}
                            </View>
                            <View style={styles.cardRatingBadge}>
                              <Ionicons name="star" size={11} color="#F59E0B" />
                              <Text style={styles.cardRatingText}>
                                {(worker.rating || 5.0).toFixed(1)}
                              </Text>
                            </View>
                          </View>

                          <Text style={styles.cardSubLineText} numberOfLines={1}>
                            <Text style={styles.cardCategoryText}>{worker.category}</Text>
                            {worker.subRole ? ` • ${worker.subRole}` : ''}
                            {` • ${worker.experience} yrs exp`}
                          </Text>

                          <View style={styles.cardLocationRow}>
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3, flexShrink: 1 }}>
                              <Ionicons name="location-outline" size={11} color="#6b7280" style={{ flexShrink: 0 }} />
                              <Text style={styles.cardLocationText} numberOfLines={1}>
                                {worker.city}{worker.state ? `, ${worker.state}` : ''}
                              </Text>
                            </View>
                            {worker.distanceKm !== undefined && (
                              <View style={styles.distanceBadge}>
                                <Text style={styles.distanceBadgeText}>
                                  {worker.distanceKm} km
                                </Text>
                              </View>
                            )}
                            {portfolioCount > 0 && (
                              <View style={styles.cardPortfolioPill}>
                                <Ionicons name="images-outline" size={10} color="#1e3a8a" />
                                <Text style={styles.cardPortfolioPillText}>
                                  {portfolioCount}
                                </Text>
                              </View>
                            )}
                            <Text style={styles.cardTapHint}>View</Text>
                          </View>
                        </View>
                      </TouchableOpacity>

                      {/* Single Compact 3-Button Action Bar */}
                      <View style={styles.cardActionsRow}>
                        <TouchableOpacity
                          style={[
                            styles.callNowButtonCompact,
                            isEmergency && styles.callNowButtonEmergency
                          ]}
                          onPress={() => openCallDispatchModal(worker)}
                          activeOpacity={0.85}
                        >
                          <Ionicons
                            name="call-outline"
                            size={13}
                            color={isEmergency ? '#ffffff' : '#001F3F'}
                          />
                          <Text style={[styles.callNowButtonCompactText, isEmergency && { color: '#ffffff' }]}>
                            Call
                          </Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                          style={styles.shareGpsCompactBtn}
                          onPress={() => handleShareGpsWithWorker(worker)}
                          activeOpacity={0.85}
                        >
                          <Ionicons name="location-outline" size={13} color="#FFD700" />
                          <Text style={styles.shareGpsCompactBtnText}>
                            GPS Pin
                          </Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                          style={styles.rateArtisanCompactBtn}
                          onPress={() => handleOpenRating(worker)}
                          activeOpacity={0.85}
                        >
                          <Ionicons name="star-outline" size={13} color="#001F3F" />
                          <Text style={styles.rateArtisanCompactBtnText}>
                            Rate
                          </Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  </View>
                );
              })
            )}
          </ScrollView>
        </View>
      )}

      {/* TAB 2: CATEGORIES VIEW */}
      {activeTab === 'categories' && (
        <ScrollView
          style={styles.listContainer}
          contentContainerStyle={styles.listContent}
        >
          {/* Category Header Banner */}
          <View style={styles.categoriesBanner}>
            <Text style={styles.categoriesBannerTitle}>Service Categories</Text>
            <Text style={styles.categoriesBannerSubtitle}>
              Browse verified local trades & artisans with direct phone contacts
            </Text>
          </View>

          {/* Featured Vehicle & Road Help Card: Bike & Car Mechanic / Road Help */}
          <View style={styles.emergencyCard}>
            <View style={styles.emergencyCardHeader}>
              <View style={styles.emergencyBadge}>
                <Text style={styles.emergencyBadgeText}>VEHICLE & ROAD HELP</Text>
              </View>
              <Text style={styles.emergencyStatusText}>Direct Dial Contact</Text>
            </View>

            <Text style={styles.emergencyTitle}>
              Bike & Car Mechanic / Road Help
            </Text>
            <Text style={styles.emergencyHindiTitle}>
              बाइक व कार मैकेनिक / सड़क सहायता
            </Text>
            <Text style={styles.emergencyDescription}>
              Local bike & car mechanics and road help: puncture fix, jump start, minor repairs & towing.
            </Text>

            <View style={styles.emergencyFooter}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Ionicons name="construct-outline" size={14} color="#081B33" />
                <Text style={styles.emergencyTeamCount}>
                  {areaScopedWorkers.filter((w) => w.category === 'Bike & Car Mechanic / Road Help').length} local mechanics registered
                </Text>
              </View>
              <TouchableOpacity
                style={[styles.emergencyActionBtn, { flexDirection: 'row', alignItems: 'center', gap: 4 }]}
                onPress={() => {
                  setSelectedCategory('Bike & Car Mechanic / Road Help');
                  setActiveTab('home');
                }}
              >
                <Text style={styles.emergencyActionBtnText}>View Artisans</Text>
                <Ionicons name="arrow-forward" size={12} color="#F5B800" />
              </TouchableOpacity>
            </View>
          </View>

          {/* Regular Categories Grid */}
          <Text style={styles.categoriesSectionLabel}>
            SERVICE TRADES & ARTISANS ({CATEGORIES.length})
          </Text>

          {CATEGORIES.filter(
            (c) => c.name !== 'Bike & Car Mechanic / Road Help'
          ).map((cat) => {
            const count = areaScopedWorkers.filter((w) => w.category === cat.name).length;
            return (
              <TouchableOpacity
                key={cat.id}
                style={styles.categoryCard}
                onPress={() => {
                  setSelectedCategory(cat.name);
                  setActiveTab('home');
                }}
              >
                <View style={styles.categoryCardTop}>
                  <View style={styles.categoryIconSquare}>
                    <Ionicons name={getCategoryIonicon(cat.name)} size={20} color="#081B33" />
                  </View>
                  <View style={styles.categoryCardInfo}>
                    <Text style={styles.categoryCardName}>{cat.name}</Text>
                    <Text style={styles.categoryCardHindi}>{cat.hindiName}</Text>
                  </View>
                  <View style={styles.categoryCountBadge}>
                    <Text style={styles.categoryCountBadgeText}>
                      {count} available
                    </Text>
                  </View>
                </View>

                <Text style={styles.categoryCardDesc} numberOfLines={2}>
                  {cat.description}
                </Text>

                <View style={styles.categoryCardBottom}>
                  <Text style={styles.categoryAvgRate}>Direct Dial Contact</Text>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                    <Text style={styles.categoryCardAction}>View Artisans</Text>
                    <Ionicons name="arrow-forward" size={13} color="#FFA500" />
                  </View>
                </View>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      )}

      {/* TAB 3: WORKER ONBOARDING / REGISTRATION (PURE DIRECTORY FIELDS ONLY) */}
      {activeTab === 'register' && (
        <View style={styles.tabScreenWrapper}>
          {/* Navigation Header without Done Button */}
          <View style={styles.instaHeaderBar}>
            <TouchableOpacity onPress={() => setActiveTab('home')} style={[styles.instaHeaderLeftBtn, { flexDirection: 'row', alignItems: 'center', gap: 2 }]} activeOpacity={0.7}>
              <Ionicons name="chevron-back" size={16} color="#FFD700" />
              <Text style={styles.instaHeaderBackText}>Home</Text>
            </TouchableOpacity>
            <Text style={styles.instaHeaderTitle}>Register Artisan</Text>
            <View style={{ width: 60 }} />
          </View>
          <ScrollView
            style={styles.listContainer}
            contentContainerStyle={styles.listContent}
          >
          {regSuccessWorker ? (
            /* SUCCESS CONFIRMATION CARD */
            <View style={styles.successCard}>
              <View style={styles.successIconBadge}>
                <Ionicons name="checkmark-circle-outline" size={34} color="#059669" />
              </View>
              <Text style={styles.successTitle}>Welcome to Quick Karya!</Text>
              <Text style={styles.successSubtitle}>
                Your profile for <Text style={styles.boldText}>{regSuccessWorker.name}</Text> has been saved locally and published to the free contact directory!
              </Text>

              <View style={styles.summaryBox}>
                <Text style={styles.summaryLine}>
                  <Text style={styles.summaryLabel}>Category: </Text>
                  {regSuccessWorker.category}
                </Text>
                <Text style={styles.summaryLine}>
                  <Text style={styles.summaryLabel}>Direct Phone: </Text>
                  {regSuccessWorker.phone}
                </Text>
                <Text style={styles.summaryLine}>
                  <Text style={styles.summaryLabel}>Experience: </Text>
                  {regSuccessWorker.experience} years
                </Text>
                <Text style={styles.summaryLine}>
                  <Text style={styles.summaryLabel}>Location: </Text>
                  {regSuccessWorker.city}, {regSuccessWorker.state} (
                  {regSuccessWorker.pincode})
                </Text>
              </View>

              <TouchableOpacity
                style={[styles.primaryActionButton, { flexDirection: 'row', justifyContent: 'center', gap: 6 }]}
                onPress={() => {
                  setSelectedCategory(regSuccessWorker.category);
                  setRegSuccessWorker(null);
                  setActiveTab('home');
                }}
              >
                <Text style={styles.primaryActionButtonText}>
                  View Your Profile in Directory
                </Text>
                <Ionicons name="arrow-forward" size={15} color="#ffffff" />
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.secondaryActionButton}
                onPress={() => {
                  setRegSuccessWorker(null);
                  setRegName('');
                  setRegPhone('');
                  setRegPhoto('');
                  setRegWorkPhotos([]);
                }}
              >
                <Text style={styles.secondaryActionButtonText}>
                  Register Another Worker
                </Text>
              </TouchableOpacity>
            </View>
          ) : (
            /* ONBOARDING FORM: Profile Photo, Full Name, Category, Experience, Mobile, City, State, Pincode */
            <View style={styles.formCard}>
              <View style={styles.formHeader}>
                <Text style={styles.formHeaderTitle}>Worker Registration</Text>
                <Text style={styles.formHeaderSubtitle}>
                  100% free proximity contact directory — clients call you directly.
                </Text>
              </View>

              {/* 2. Full Name */}
              <Text style={styles.inputLabel}>Full Name or Team Name *</Text>
              <TextInput
                style={styles.formInput}
                placeholder="e.g. Rajesh Sharma"
                placeholderTextColor="#9ca3af"
                value={regName}
                onChangeText={setRegName}
              />

              {/* 3. Service Category */}
              <View style={styles.categoryLabelRow}>
                <Text style={styles.inputLabelNoMargin}>Service Category *</Text>
                <TouchableOpacity
                  style={styles.categoryScrollIndicatorHint}
                  activeOpacity={0.75}
                  onPress={() => setIsAllCategoriesModalOpen(true)}
                >
                  <Text style={styles.scrollIndicatorDots}>•••</Text>
                  <AnimatedView
                    style={[
                      { marginRight: 4 },
                      { transform: [{ translateX: categoryScrollArrowAnim }] }
                    ]}
                  >
                    <Ionicons name="arrow-forward" size={12} color="#b45309" />
                  </AnimatedView>
                  <Text style={styles.scrollIndicatorLabel}>View All ({CATEGORIES.length})</Text>
                </TouchableOpacity>
              </View>

              <View style={styles.categoryScrollContainer}>
                <ScrollView
                  ref={categoryScrollRef}
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.categoryChipScrollContent}
                  style={styles.categoryChipScroll}
                >
                  {CATEGORIES.map((c) => {
                    const isSelected = regCategory === c.name;
                    return (
                      <TouchableOpacity
                        key={c.id}
                        onPress={() => {
                          setRegCategory(c.name);
                          setRegSubRole('');
                        }}
                        style={[
                          styles.categoryChip,
                          isSelected
                            ? styles.categoryChipActive
                            : styles.categoryChipUnselected
                        ]}
                        activeOpacity={0.75}
                      >
                        {isSelected && (
                          <View style={styles.categoryTickIcon}>
                            <Ionicons name="checkmark" size={10} color="#001F3F" />
                          </View>
                        )}
                        <Text
                          style={[
                            styles.categoryChipText,
                            isSelected
                              ? styles.categoryChipTextActive
                              : styles.categoryChipTextUnselected
                          ]}
                        >
                          {c.name}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>

                {/* Open Full All-Categories View Button */}
                <TouchableOpacity
                  style={styles.categoryRightArrowBtn}
                  activeOpacity={0.7}
                  onPress={() => setIsAllCategoriesModalOpen(true)}
                >
                  <AnimatedView
                    style={[
                      styles.categoryRightArrowInner,
                      { transform: [{ translateX: categoryScrollArrowAnim }] }
                    ]}
                  >
                    <Text style={styles.categoryRightArrowDots}>••</Text>
                    <Ionicons name="arrow-forward" size={13} color="#92400e" />
                  </AnimatedView>
                </TouchableOpacity>
              </View>

              {/* Sub-Role Selector for Categories with Specialized Sub-Roles */}
              {CATEGORY_SUB_ROLES[regCategory] && (
                <View style={styles.subRoleContainer}>
                  <Text style={styles.inputLabel}>Select Specific Role / Specialty</Text>
                  <View style={styles.subRoleRow}>
                    {CATEGORY_SUB_ROLES[regCategory]!.map((role) => (
                      <TouchableOpacity
                        key={role}
                        onPress={() => setRegSubRole(regSubRole === role ? '' : role)}
                        style={[
                          styles.subRoleBtn,
                          { flexDirection: 'row', alignItems: 'center', gap: 5 },
                          regSubRole === role && styles.subRoleBtnActive
                        ]}
                      >
                        {regSubRole === role && (
                          <Ionicons name="checkmark" size={12} color="#ffffff" />
                        )}
                        <Text
                          style={[
                            styles.subRoleBtnText,
                            regSubRole === role && styles.subRoleBtnTextActive
                          ]}
                        >
                          {role}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>
              )}

              {/* 4. Experience (Years) */}
              <Text style={styles.inputLabel}>Experience (Years) *</Text>
              <TextInput
                style={styles.formInput}
                placeholder="e.g. 5"
                placeholderTextColor="#9ca3af"
                keyboardType="numeric"
                value={regExperience}
                onChangeText={setRegExperience}
              />

              {/* 5. Mobile Number */}
              <Text style={styles.inputLabel}>Mobile Number (Direct Calls) *</Text>
              <TextInput
                style={styles.formInput}
                placeholder="10-digit mobile number (e.g. 9862154321)"
                placeholderTextColor="#9ca3af"
                keyboardType="phone-pad"
                value={regPhone}
                onChangeText={setRegPhone}
              />

              {/* 6. Service Location Header with Auto-Detect via GPS Button */}
              <View style={styles.locationSectionHeaderRow}>
                <Text style={styles.inputSectionLabel}>Service Location Details *</Text>
                <TouchableOpacity
                  style={styles.gpsAutoFillBtn}
                  onPress={handleUseGpsInForm}
                  disabled={formGpsLoading}
                >
                  <Ionicons name="location-outline" size={13} color="#001F3F" />
                  <Text style={styles.gpsAutoFillBtnText}>
                    {formGpsLoading ? 'Locating...' : 'Use Current Location'}
                  </Text>
                </TouchableOpacity>
              </View>

              {/* State Dropdown Trigger */}
              <Text style={styles.inputLabel}>State *</Text>
              <TouchableOpacity
                style={[styles.dropdownTrigger, { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }]}
                onPress={() => {
                  setStateSearchText('');
                  setIsStateModalOpen(true);
                }}
              >
                <Text style={styles.dropdownTriggerText} numberOfLines={1}>
                  {regState}
                </Text>
                <Ionicons name="chevron-down" size={15} color="#001F3F" />
              </TouchableOpacity>

              {/* Dynamic City Selection: Combo-Box with State Filtering & Free Manual Typing */}
              <View style={styles.cityFieldHeaderRow}>
                <Text style={styles.inputLabel}>City / Town *</Text>
                <Text style={styles.cityFieldHintText}>
                  Pick from {regState} or type custom
                </Text>
              </View>

              <View style={styles.cityComboContainer}>
                <TextInput
                  style={styles.cityComboInput}
                  placeholder={`Type city in ${regState}...`}
                  placeholderTextColor="#9ca3af"
                  value={regCity}
                  onChangeText={setRegCity}
                />
                <TouchableOpacity
                  style={[styles.cityComboDropdownBtn, { flexDirection: 'row', alignItems: 'center', gap: 4 }]}
                  onPress={() => {
                    setCitySearchText('');
                    setIsCityModalOpen(true);
                  }}
                >
                  <Text style={styles.cityComboDropdownText}>Pick</Text>
                  <Ionicons name="chevron-down" size={13} color="#001F3F" />
                </TouchableOpacity>
              </View>

              {/* Quick-Select Chips for Top Cities in Selected State */}
              <View style={styles.quickCitiesContainer}>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.quickCitiesScroll}
                >
                  <Text style={styles.quickCitiesLabel}>Popular:</Text>
                  {getCitiesForState(regState).slice(0, 6).map((qc) => (
                    <TouchableOpacity
                      key={qc}
                      onPress={() => setRegCity(qc)}
                      style={[
                        styles.quickCityChip,
                        regCity.toLowerCase() === qc.toLowerCase() && styles.quickCityChipActive
                      ]}
                    >
                      <Text
                        style={[
                          styles.quickCityChipText,
                          regCity.toLowerCase() === qc.toLowerCase() && styles.quickCityChipTextActive
                        ]}
                      >
                        {qc}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              </View>

              {/* 7. Pincode */}
              <Text style={styles.inputLabel}>Pincode *</Text>
              <TextInput
                style={styles.formInput}
                keyboardType="numeric"
                maxLength={6}
                value={regPincode}
                onChangeText={setRegPincode}
              />

              {/* Legal & Safety Consent Checkbox */}
              <View style={styles.legalConsentBox}>
                <TouchableOpacity
                  activeOpacity={0.8}
                  style={styles.legalCheckboxTouch}
                  onPress={() => setRegConsentAccepted((prev) => !prev)}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <View
                    style={[
                      styles.legalCheckboxSquare,
                      regConsentAccepted && styles.legalCheckboxSquareChecked
                    ]}
                  >
                    {regConsentAccepted && <Ionicons name="checkmark" size={12} color="#FFD700" />}
                  </View>
                </TouchableOpacity>
                <Text style={styles.legalConsentText}>
                  I agree to the{' '}
                  <Text
                    style={styles.legalConsentLink}
                    onPress={() => setLegalModalType('terms')}
                  >
                    Terms &amp; Conditions
                  </Text>{' '}
                  and{' '}
                  <Text
                    style={styles.legalConsentLink}
                    onPress={() => setLegalModalType('disclaimer')}
                  >
                    Safety Disclaimer
                  </Text>
                  , and{' '}
                  <Text
                    style={styles.legalConsentLink}
                    onPress={() => setLegalModalType('privacy')}
                  >
                    Privacy Policy
                  </Text>
                  , and acknowledge that Quick Karya is only a discovery directory with no commission or supervision.
                </Text>
              </View>

              {/* Submit Button */}
              <TouchableOpacity
                style={styles.submitButton}
                onPress={handleRegisterSubmit}
              >
                <Ionicons name="checkmark-circle-outline" size={17} color="#001F3F" />
                <Text style={styles.submitButtonText}>
                  {hasActiveWorkerProfile ? 'Update Artisan Profile' : 'Publish Free Profile'}
                </Text>
              </TouchableOpacity>
            </View>
          )}

          {/* ALL CATEGORIES PICKER MODAL */}
          <Modal
            visible={isAllCategoriesModalOpen}
            animationType="slide"
            transparent={true}
            onRequestClose={() => setIsAllCategoriesModalOpen(false)}
          >
            <TouchableOpacity
              style={styles.modalOverlay}
              activeOpacity={1}
              onPress={() => setIsAllCategoriesModalOpen(false)}
            >
              <TouchableOpacity
                activeOpacity={1}
                onPress={() => {}}
                style={styles.modalContent}
              >
                <View style={styles.modalHeader}>
                  <View>
                    <Text style={styles.modalTitle}>
                      All Service Categories ({CATEGORIES.length})
                    </Text>
                    <Text style={{ fontSize: 11, color: '#FFD700', marginTop: 2 }}>
                      Tap any category to select
                    </Text>
                  </View>
                  <TouchableOpacity
                    style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}
                    onPress={() => setIsAllCategoriesModalOpen(false)}
                  >
                    <Ionicons name="close" size={16} color="#FFA500" />
                    <Text style={styles.modalCloseText}>Close</Text>
                  </TouchableOpacity>
                </View>

                <ScrollView
                  style={styles.modalList}
                  showsVerticalScrollIndicator={false}
                >
                  <View style={styles.allCategoriesGrid}>
                    {CATEGORIES.map((c) => {
                      const isSelected = regCategory === c.name;
                      return (
                        <TouchableOpacity
                          key={`all-modal-cat-${c.id}`}
                          activeOpacity={0.78}
                          onPress={() => {
                            setRegCategory(c.name);
                            setRegSubRole('');
                            setIsAllCategoriesModalOpen(false);
                          }}
                          style={[
                            styles.allCategoryGridCard,
                            isSelected && styles.allCategoryGridCardActive
                          ]}
                        >
                          <View style={{ flex: 1 }}>
                            <Text
                              style={[
                                styles.allCategoryGridTitle,
                                isSelected && styles.allCategoryGridTitleActive
                              ]}
                              numberOfLines={2}
                            >
                              {c.name}
                            </Text>
                            <Text
                              style={[
                                styles.allCategoryGridHindi,
                                isSelected && { color: '#001F3F', opacity: 0.85 }
                              ]}
                              numberOfLines={1}
                            >
                              {c.hindiName}
                            </Text>
                          </View>
                          {isSelected && (
                            <View style={styles.allCategoryGridCheck}>
                              <Ionicons name="checkmark" size={11} color="#FFD700" />
                            </View>
                          )}
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </ScrollView>
              </TouchableOpacity>
            </TouchableOpacity>
          </Modal>

          {/* STATE PICKER MODAL */}
          <Modal
            visible={isStateModalOpen}
            animationType="slide"
            transparent={true}
            onRequestClose={() => setIsStateModalOpen(false)}
          >
            <View style={styles.modalOverlay}>
              <View style={styles.modalContent}>
                <View style={styles.modalHeader}>
                  <Text style={styles.modalTitle}>Select State</Text>
                  <TouchableOpacity
                    style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}
                    onPress={() => setIsStateModalOpen(false)}
                  >
                    <Ionicons name="close" size={16} color="#FFA500" />
                    <Text style={styles.modalCloseText}>Close</Text>
                  </TouchableOpacity>
                </View>
                <TextInput
                  style={styles.modalSearchInput}
                  placeholder="Search state..."
                  placeholderTextColor="#9ca3af"
                  value={stateSearchText}
                  onChangeText={setStateSearchText}
                />
                <ScrollView style={styles.modalList}>
                  {INDIAN_STATES.filter((s) =>
                    !stateSearchText.trim() ||
                    s.toLowerCase().includes(stateSearchText.toLowerCase().trim())
                  ).map((s) => (
                    <TouchableOpacity
                      key={s}
                      style={[
                        styles.modalListItem,
                        regState === s && styles.modalListItemActive
                      ]}
                      onPress={() => {
                        setRegState(s);
                        const stateCities = getCitiesForState(s);
                        if (stateCities.length > 0 && !stateCities.includes(regCity)) {
                          setRegCity(stateCities[0]);
                        }
                        setIsStateModalOpen(false);
                      }}
                    >
                      <Text
                        style={[
                          styles.modalListItemText,
                          regState === s && styles.modalListItemTextActive
                        ]}
                      >
                        {s}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              </View>
            </View>
          </Modal>

          {/* STATE-FILTERED CITY PICKER MODAL */}
          <Modal
            visible={isCityModalOpen}
            animationType="slide"
            transparent={true}
            onRequestClose={() => setIsCityModalOpen(false)}
          >
            <View style={styles.modalOverlay}>
              <View style={styles.modalContent}>
                <View style={styles.modalHeader}>
                  <Text style={styles.modalTitle}>
                    Cities in {regState} ({getCitiesForState(regState).length})
                  </Text>
                  <TouchableOpacity
                    style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}
                    onPress={() => setIsCityModalOpen(false)}
                  >
                    <Ionicons name="close" size={16} color="#FFA500" />
                    <Text style={styles.modalCloseText}>Close</Text>
                  </TouchableOpacity>
                </View>
                <TextInput
                  style={styles.modalSearchInput}
                  placeholder={`Search or type city in ${regState}...`}
                  placeholderTextColor="#9ca3af"
                  value={citySearchText}
                  onChangeText={setCitySearchText}
                />
                {citySearchText.trim() !== '' && (
                  <TouchableOpacity
                    style={[styles.modalCustomOption, { flexDirection: 'row', alignItems: 'center', gap: 6 }]}
                    onPress={() => {
                      setRegCity(citySearchText.trim());
                      setIsCityModalOpen(false);
                    }}
                  >
                    <Ionicons name="create-outline" size={14} color="#FFD700" />
                    <Text style={styles.modalCustomOptionText}>
                      Use custom city: &quot;{citySearchText.trim()}&quot;
                    </Text>
                  </TouchableOpacity>
                )}
                <ScrollView style={styles.modalList}>
                  {getCitiesForState(regState)
                    .filter((c) =>
                      !citySearchText.trim() ||
                      c.toLowerCase().includes(citySearchText.toLowerCase().trim())
                    )
                    .map((c) => (
                      <TouchableOpacity
                        key={c}
                        style={[
                          styles.modalListItem,
                          { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
                          regCity.toLowerCase() === c.toLowerCase() && styles.modalListItemActive
                        ]}
                        onPress={() => {
                          setRegCity(c);
                          setIsCityModalOpen(false);
                        }}
                      >
                        <Text
                          style={[
                            styles.modalListItemText,
                            regCity.toLowerCase() === c.toLowerCase() && styles.modalListItemTextActive
                          ]}
                        >
                          {c}
                        </Text>
                        {regCity.toLowerCase() === c.toLowerCase() && (
                          <Ionicons name="checkmark" size={16} color="#FFA500" />
                        )}
                      </TouchableOpacity>
                    ))}
                </ScrollView>
              </View>
            </View>
          </Modal>
        </ScrollView>
      </View>
      )}

      {/* TAB 4: MY PROFILE (CUSTOMER ID OR PERMANENT WORKER ID) */}
      {activeTab === 'profile' && (
        <View style={styles.tabScreenWrapper}>
          {/* Navigation Header without Done Button */}
          <View style={styles.instaHeaderBar}>
            <TouchableOpacity onPress={() => setActiveTab('home')} style={[styles.instaHeaderLeftBtn, { flexDirection: 'row', alignItems: 'center', gap: 2 }]} activeOpacity={0.7}>
              <Ionicons name="chevron-back" size={16} color="#FFD700" />
              <Text style={styles.instaHeaderBackText}>Home</Text>
            </TouchableOpacity>
            <Text style={styles.instaHeaderTitle}>Profile</Text>
            <View style={{ width: 60, alignItems: 'flex-end' }}>
              <TouchableOpacity
                onPress={() => setActiveTab('settings')}
                style={styles.profileHeaderSettingsBtn}
                activeOpacity={0.8}
                accessibilityLabel="Settings"
              >
                <Ionicons name="settings-outline" size={17} color="#FFD700" />
              </TouchableOpacity>
            </View>
          </View>
          <ScrollView
            style={styles.listContainer}
            contentContainerStyle={styles.listContent}
          >
          {/* Profile Header Banner */}
          <View style={styles.profileCard}>
            <View style={styles.profileHeaderBanner}>
              <View style={styles.profileAvatarLarge}>
                {regPhoto || currentUser?.profilePhoto || currentUser?.avatar ? (
                  <Image
                    source={{
                      uri:
                        regPhoto ||
                        currentUser?.profilePhoto ||
                        currentUser?.avatar
                    }}
                    style={styles.profileAvatarImg}
                    resizeMode="cover"
                  />
                ) : (
                  <Text style={styles.profileAvatarText}>
                    {regName ? regName.slice(0, 2).toUpperCase() : 'QK'}
                  </Text>
                )}
              </View>
              <View style={styles.profileHeaderInfo}>
                {isEditingProfileName ? (
                  <View style={{ gap: 6 }}>
                    <TextInput
                      style={styles.profileNameInlineInput}
                      value={editProfileNameInput}
                      onChangeText={setEditProfileNameInput}
                      placeholder="Enter your full name"
                      placeholderTextColor="#9ca3af"
                      autoFocus
                    />
                    <View style={{ flexDirection: 'row', gap: 8 }}>
                      <TouchableOpacity
                        style={[styles.profileNameSaveBtn, { flexDirection: 'row', alignItems: 'center', gap: 4 }]}
                        onPress={handleSaveProfileName}
                        disabled={savingProfileName}
                      >
                        {!savingProfileName && <Ionicons name="checkmark" size={12} color="#FFD700" />}
                        <Text style={styles.profileNameSaveBtnText}>
                          {savingProfileName ? 'Saving...' : 'Save'}
                        </Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.profileNameCancelBtn}
                        onPress={() => setIsEditingProfileName(false)}
                      >
                        <Text style={styles.profileNameCancelBtnText}>Cancel</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                ) : (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <Text style={[styles.profileUserName, { flexShrink: 1 }]} numberOfLines={1}>
                      {currentUser?.name || regName || 'Quick Karya Member'}
                    </Text>
                    <TouchableOpacity
                      onPress={() => {
                        setEditProfileNameInput(currentUser?.name || regName || '');
                        setIsEditingProfileName(true);
                      }}
                      style={[styles.profileEditNameChip, { flexDirection: 'row', alignItems: 'center', gap: 4 }]}
                    >
                      <Ionicons name="create-outline" size={11} color="#001F3F" />
                      <Text style={styles.profileEditNameChipText}>Edit</Text>
                    </TouchableOpacity>
                  </View>
                )}
                <Text style={styles.profileUserPhone}>
                  {currentUser?.email || currentUser?.phone || (regPhone ? `+91 ${regPhone}` : 'Verified Quick Karya Account')}
                </Text>
                <View style={styles.profileRoleBadge}>
                  <Text style={styles.profileRoleBadgeText}>
                    {hasActiveWorkerProfile ? 'Registered Worker' : 'Customer Account'}
                  </Text>
                </View>
              </View>
            </View>

            {/* Permanent Worker ID (if active worker profile) or Customer ID */}
            <View style={styles.workerIdBox}>
              <Text style={styles.workerIdLabel}>
                {hasActiveWorkerProfile ? 'PERMANENT WORKER ID' : 'CUSTOMER ID'}
              </Text>
              <Text style={styles.workerIdCode}>
                {hasActiveWorkerProfile
                  ? activeWorkerProfile?.workerId ||
                    currentUser?.workerId ||
                    `QK-${activeWorkerProfile!.id.slice(-5).toUpperCase()}`
                  : customerAccountId}
              </Text>
              <Text style={styles.workerIdHint}>
                {hasActiveWorkerProfile
                  ? 'Permanently registered on Quick Karya cloud backend.'
                  : 'Verified Quick Karya customer account ID.'}
              </Text>
            </View>

            {/* Worker Details Summary */}
            <View style={styles.profileStatsGrid}>
              <View style={styles.profileStatCard}>
                <Text style={styles.profileStatLabel}>Role</Text>
                <Text style={styles.profileStatVal}>
                  {hasActiveWorkerProfile ? 'Artisan / Worker' : 'Customer'}
                </Text>
              </View>
              <View style={styles.profileStatCard}>
                <Text style={styles.profileStatLabel}>Status</Text>
                <Text style={styles.profileStatVal}>Active Profile</Text>
              </View>
              <View style={styles.profileStatCard}>
                <Text style={styles.profileStatLabel}>Location</Text>
                <Text style={styles.profileStatVal}>{regCity}, {regState}</Text>
              </View>
              <View style={styles.profileStatCard}>
                <Text style={styles.profileStatLabel}>Directory</Text>
                <Text style={styles.profileStatVal}>100% Free Access</Text>
              </View>
            </View>

            {/* Photo Crop, Gallery & Camera Quick Actions */}
            <View style={{ flexDirection: 'row', gap: 8, marginBottom: 8 }}>
              <TouchableOpacity
                style={[styles.profileActionBtn, { flex: 1 }]}
                onPress={handlePickFromGallery}
              >
                <Ionicons name="images-outline" size={15} color="#ffffff" />
                <Text style={styles.profileActionBtnText}>
                  Gallery & Crop
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.profileActionBtn, { flex: 1 }]}
                onPress={handleTakePhoto}
              >
                <Ionicons name="camera-outline" size={15} color="#ffffff" />
                <Text style={styles.profileActionBtnText}>
                  Camera & Crop
                </Text>
              </TouchableOpacity>
            </View>

            {(regPhoto || currentUser?.profilePhoto || currentUser?.avatar) && (
              <TouchableOpacity
                style={[styles.profileActionBtn, { backgroundColor: '#FFF8E7', borderWidth: 1, borderColor: '#FFA500', marginBottom: 8 }]}
                onPress={() => openCropModalWithUri((regPhoto || currentUser?.profilePhoto || currentUser?.avatar)!)}
              >
                <Ionicons name="crop-outline" size={15} color="#001F3F" />
                <Text style={[styles.profileActionBtnText, { color: '#001F3F' }]}>
                  Adjust Zoom & Circular Frame
                </Text>
              </TouchableOpacity>
            )}

            <TouchableOpacity
              style={[styles.profileActionBtn, { marginBottom: 10 }]}
              onPress={openEditOrRegisterScreen}
            >
              <Ionicons
                name={hasActiveWorkerProfile ? 'create-outline' : 'add-circle-outline'}
                size={15}
                color="#ffffff"
              />
              <Text style={styles.profileActionBtnText}>
                {hasActiveWorkerProfile
                  ? 'Edit Artisan Profile'
                  : 'Register as Worker / Artisan'}
              </Text>
            </TouchableOpacity>

            {/* Work Photos / Portfolio Gallery & Upload on Active Artisan Profile */}
            {hasActiveWorkerProfile && activeWorkerProfile && (
              <View style={styles.profilePortfolioCard}>
                <View style={styles.profilePortfolioHeader}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Ionicons name="images-outline" size={15} color="#001F3F" />
                    <Text style={styles.profilePortfolioTitle}>
                      Work Photos / Portfolio ({(activeWorkerProfile.workPhotos || []).length}/6)
                    </Text>
                  </View>
                  {savingWorkPhoto && (
                    <Text style={styles.profilePortfolioSaving}>Optimizing...</Text>
                  )}
                </View>

                <View style={styles.workPhotosPickerRow}>
                  <TouchableOpacity
                    style={styles.pickerBtn}
                    disabled={savingWorkPhoto}
                    onPress={() => handlePickWorkPhoto('gallery', 'profile', activeWorkerProfile)}
                  >
                    <Ionicons name="images-outline" size={15} color="#001F3F" />
                    <Text style={styles.pickerBtnText}>Gallery</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.pickerBtn}
                    disabled={savingWorkPhoto}
                    onPress={() => handlePickWorkPhoto('camera', 'profile', activeWorkerProfile)}
                  >
                    <Ionicons name="camera-outline" size={15} color="#001F3F" />
                    <Text style={styles.pickerBtnText}>Camera</Text>
                  </TouchableOpacity>
                </View>

                {savingWorkPhoto && (
                  <View style={styles.workPhotoOptimizingBar}>
                    <ActivityIndicator size="small" color="#FFA500" />
                    <Text style={styles.workPhotoOptimizingText}>
                      Optimizing &amp; uploading photo...
                    </Text>
                  </View>
                )}

                {(activeWorkerProfile.workPhotos || []).length === 0 ? (
                  <View style={styles.workPhotosEmptyBox}>
                    <Text style={styles.workPhotosEmptyText}>
                      No work photos yet. Upload photos of completed work so customers can view your craft on your profile.
                    </Text>
                  </View>
                ) : (
                  <View style={styles.workPhotosGrid}>
                    {(activeWorkerProfile.workPhotos || []).map((uri, idx) => (
                      <View key={`prof-wp-${idx}`} style={styles.workPhotoThumbWrap}>
                        <TouchableOpacity
                          activeOpacity={0.85}
                          onPress={() => openLightbox(activeWorkerProfile.workPhotos || [], idx)}
                          style={styles.workPhotoThumbTouch}
                        >
                          <Image
                            source={{ uri }}
                            style={styles.workPhotoThumbImg}
                            resizeMode="contain"
                          />
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={styles.workPhotoDeleteBadge}
                          onPress={() => handleRemoveWorkPhoto(idx, 'profile', activeWorkerProfile)}
                          accessibilityLabel="Delete work photo"
                        >
                          <Ionicons name="close" size={12} color="#ffffff" />
                        </TouchableOpacity>
                      </View>
                    ))}
                  </View>
                )}
              </View>
            )}

            <TouchableOpacity
              style={styles.profileLogoutBtn}
              onPress={handleLogout}
            >
              <Text style={styles.profileLogoutBtnText}>
                Switch Account / Sign Out
              </Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </View>
      )}

      {/* TAB 5: SETTINGS & PREFERENCES */}
      {activeTab === 'settings' && (
        <View style={styles.tabScreenWrapper}>
          {/* Navigation Header without Done Button */}
          <View style={styles.instaHeaderBar}>
            <TouchableOpacity onPress={() => setActiveTab('home')} style={[styles.instaHeaderLeftBtn, { flexDirection: 'row', alignItems: 'center', gap: 2 }]} activeOpacity={0.7}>
              <Ionicons name="chevron-back" size={16} color="#FFD700" />
              <Text style={styles.instaHeaderBackText}>Home</Text>
            </TouchableOpacity>
            <Text style={styles.instaHeaderTitle}>Settings</Text>
            <View style={{ width: 60 }} />
          </View>
          <ScrollView
            style={styles.listContainer}
            contentContainerStyle={styles.listContent}
          >
            {/* Account Card */}
            <View style={styles.settingsCard}>
              <View style={styles.settingsUserRow}>
                <View style={styles.settingsAvatarCircle}>
                  {regPhoto || currentUser?.profilePhoto || currentUser?.avatar ? (
                    <Image
                      source={{ uri: regPhoto || currentUser?.profilePhoto || currentUser?.avatar }}
                      style={styles.settingsAvatarImg}
                      resizeMode="cover"
                    />
                  ) : (
                    <Text style={styles.settingsAvatarText}>
                      {regName ? regName.slice(0, 2).toUpperCase() : 'QK'}
                    </Text>
                  )}
                </View>
                <View style={styles.settingsUserInfo}>
                  <Text style={styles.settingsUserName}>
                    {currentUser?.name || regName || 'Quick Karya Member'}
                  </Text>
                  <Text style={styles.settingsUserSub}>
                    {currentUser?.email || currentUser?.phone || 'Direct Artisan Call Account'}
                  </Text>
                  <View style={styles.settingsBadgeRow}>
                    <Text style={styles.settingsRoleBadge}>
                      {hasActiveWorkerProfile ? 'Artisan / Worker' : 'Customer Account'}
                    </Text>
                    <Text style={styles.settingsWorkerIdBadge}>
                      {hasActiveWorkerProfile
                        ? `ID: ${activeWorkerProfile?.workerId || currentUser?.workerId}`
                        : `CUSTOMER ID: ${customerAccountId}`}
                    </Text>
                  </View>
                </View>
              </View>
            </View>

            {/* Collapsible Shared Call History Section (Caller Outgoing + Worker Incoming) */}
            <View style={styles.settingsCard}>
              <TouchableOpacity
                activeOpacity={0.8}
                onPress={() => {
                  const nextOpen = !isSettingsCallHistoryExpanded;
                  setIsSettingsCallHistoryExpanded(nextOpen);
                  if (nextOpen) {
                    syncSharedCallLogs().catch(() => {});
                  }
                }}
                style={styles.collapsibleCallToggleBtn}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Ionicons name="call-outline" size={15} color="#FFD700" />
                  <Text style={styles.collapsibleCallToggleText}>
                    Call History ({unifiedCallHistory.allLogs.length})
                    {unifiedCallHistory.incomingLogs.length > 0
                      ? ` • ${unifiedCallHistory.incomingLogs.length} Incoming`
                      : ''}
                  </Text>
                </View>
                <Ionicons
                  name={isSettingsCallHistoryExpanded ? 'chevron-up' : 'chevron-down'}
                  size={16}
                  color="#FFD700"
                />
              </TouchableOpacity>

              {isSettingsCallHistoryExpanded && (
                <View style={{ marginTop: 10 }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                    <TouchableOpacity
                      onPress={() => syncSharedCallLogs()}
                      style={{ paddingVertical: 2, paddingHorizontal: 6, flexDirection: 'row', alignItems: 'center', gap: 4 }}
                    >
                      <Ionicons name="refresh-outline" size={13} color="#001F3F" />
                      <Text style={{ fontSize: 11, color: '#001F3F', fontWeight: 'bold' }}>
                        {refreshingSharedLogs ? 'Syncing...' : 'Sync History'}
                      </Text>
                    </TouchableOpacity>
                    {unifiedCallHistory.allLogs.length > 0 && (
                      <TouchableOpacity
                        onPress={() => {
                          clearCallHistory();
                          setNativeCallHistory([]);
                          setSharedCloudCallLogs([]);
                          AsyncStorage.removeItem(CALL_HISTORY_ASYNC_KEY).catch(() => {});
                        }}
                        style={{ paddingVertical: 2, paddingHorizontal: 6 }}
                      >
                        <Text style={{ fontSize: 11, color: '#ef4444', fontWeight: 'bold' }}>
                          Clear All History
                        </Text>
                      </TouchableOpacity>
                    )}
                  </View>

                  {(hasActiveWorkerProfile || unifiedCallHistory.incomingLogs.length > 0) && (
                    <View style={{ flexDirection: 'row', gap: 6, marginBottom: 10 }}>
                      {(
                        [
                          { key: 'all', label: `All (${unifiedCallHistory.allLogs.length})` },
                          { key: 'incoming', label: `Incoming (${unifiedCallHistory.incomingLogs.length})` },
                          { key: 'outgoing', label: `Outgoing (${unifiedCallHistory.outgoingLogs.length})` }
                        ] as const
                      ).map((tab) => {
                        const isActive = callHistoryFilter === tab.key;
                        return (
                          <TouchableOpacity
                            key={tab.key}
                            onPress={() => setCallHistoryFilter(tab.key)}
                            style={{
                              paddingHorizontal: 10,
                              paddingVertical: 5,
                              borderRadius: 8,
                              borderWidth: 1,
                              backgroundColor: isActive ? '#001F3F' : '#f9fafb',
                              borderColor: isActive ? '#FFA500' : '#e5e7eb'
                            }}
                          >
                            <Text
                              style={{
                                fontSize: 11,
                                fontWeight: 'bold',
                                color: isActive ? '#FFD700' : '#4b5563'
                              }}
                            >
                              {tab.label}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  )}

                  {displayedNativeCallHistory.length === 0 ? (
                    <View style={{ paddingVertical: 14, alignItems: 'center', backgroundColor: '#f9fafb', borderRadius: 12 }}>
                      <Ionicons name="call-outline" size={22} color="#6b7280" style={{ marginBottom: 4 }} />
                      <Text style={{ fontSize: 12, fontWeight: 'bold', color: '#374151' }}>No Call History Yet</Text>
                      <Text style={{ fontSize: 11, color: '#9ca3af', textAlign: 'center', marginTop: 2, paddingHorizontal: 12 }}>
                        {hasActiveWorkerProfile
                          ? 'Customer calls to your worker profile and your outgoing calls will sync here automatically.'
                          : 'Your recent worker calls and WhatsApp inquiries will appear here.'}
                      </Text>
                    </View>
                  ) : (
                    <View style={{ gap: 8 }}>
                      {displayedNativeCallHistory.slice(0, 50).map((log) => {
                        const isIncoming = log.direction === 'incoming_call';
                        const matchedWorker = workers.find(
                          (w) =>
                            w.id === log.workerId ||
                            (log.workerCode && w.workerId === log.workerCode) ||
                            normalizePhone10(w.phone) === normalizePhone10(log.workerPhone)
                        );
                        const displayTitle = isIncoming
                          ? log.callerName || 'Quick Karya Customer'
                          : log.workerName;
                        const displayPhoneLine = isIncoming
                          ? `${log.workerCategory} • ${log.callerPhone || log.callerEmail || 'Caller protected'}`
                          : `${log.workerCategory} • ${log.workerPhone}`;
                        const locLabel = log.locationText || log.location;
                        const initials = (displayTitle || 'WK')
                          .split(' ')
                          .map((n) => n[0])
                          .filter(Boolean)
                          .slice(0, 2)
                          .join('')
                          .toUpperCase();
                        const canCallAction = !isIncoming || Boolean(log.callerPhone);

                        return (
                          <View
                            key={`${log.direction}_${log.id}`}
                            style={{
                              padding: 10,
                              backgroundColor: '#f9fafb',
                              borderRadius: 12,
                              borderWidth: 1,
                              borderColor: isIncoming ? '#FDE68A' : '#e5e7eb',
                              flexDirection: 'row',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              gap: 8
                            }}
                          >
                            <View
                              style={{
                                width: 38,
                                height: 38,
                                borderRadius: 19,
                                backgroundColor: '#001F3F',
                                borderWidth: 1.5,
                                borderColor: '#FFA500',
                                alignItems: 'center',
                                justifyContent: 'center',
                                overflow: 'hidden'
                              }}
                            >
                              {!isIncoming && log.workerPhoto ? (
                                <Image source={{ uri: log.workerPhoto }} style={{ width: '100%', height: '100%' }} resizeMode="cover" />
                              ) : isIncoming ? (
                                <Ionicons name="arrow-down-outline" size={16} color="#FFD700" />
                              ) : (
                                <Text style={{ fontSize: 12, fontWeight: 'bold', color: '#FFD700' }}>
                                  {initials}
                                </Text>
                              )}
                            </View>

                            <View style={{ flex: 1 }}>
                              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                                <Text style={{ fontSize: 13, fontWeight: 'bold', color: '#111827' }} numberOfLines={1}>
                                  {displayTitle}
                                </Text>
                                <View
                                  style={{
                                    paddingHorizontal: 6,
                                    paddingVertical: 2,
                                    borderRadius: 4,
                                    flexDirection: 'row',
                                    alignItems: 'center',
                                    gap: 3,
                                    backgroundColor: isIncoming
                                      ? '#fef3c7'
                                      : log.type === 'whatsapp'
                                        ? '#dcfce7'
                                        : '#dbeafe'
                                  }}
                                >
                                  <Ionicons
                                    name={
                                      isIncoming
                                        ? 'arrow-down-circle-outline'
                                        : log.type === 'whatsapp'
                                          ? 'logo-whatsapp'
                                          : 'arrow-up-circle-outline'
                                    }
                                    size={10}
                                    color={
                                      isIncoming
                                        ? '#92400e'
                                        : log.type === 'whatsapp'
                                          ? '#166534'
                                          : '#1e40af'
                                    }
                                  />
                                  <Text
                                    style={{
                                      fontSize: 9,
                                      fontWeight: 'bold',
                                      color: isIncoming
                                        ? '#92400e'
                                        : log.type === 'whatsapp'
                                          ? '#166534'
                                          : '#1e40af'
                                    }}
                                  >
                                    {isIncoming
                                      ? log.type === 'whatsapp'
                                        ? 'Incoming Inquiry'
                                        : 'Incoming Call'
                                      : log.type === 'whatsapp'
                                        ? 'WhatsApp'
                                        : 'Outgoing Call'}
                                  </Text>
                                </View>
                              </View>
                              <Text style={{ fontSize: 11, color: '#b45309', marginTop: 1 }} numberOfLines={1}>
                                {displayPhoneLine}
                              </Text>
                              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 }}>
                                <Text style={{ fontSize: 10, color: '#6b7280' }} numberOfLines={1}>
                                  {new Date(log.createdAt || log.timestamp).toLocaleDateString([], { month: 'short', day: 'numeric' })} at{' '}
                                  {new Date(log.createdAt || log.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                </Text>
                                {locLabel ? (
                                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2, flexShrink: 1 }}>
                                    <Text style={{ fontSize: 10, color: '#6b7280' }}>•</Text>
                                    <Ionicons name="location-outline" size={10} color="#6b7280" />
                                    <Text style={{ fontSize: 10, color: '#6b7280', flexShrink: 1 }} numberOfLines={1}>
                                      {locLabel}
                                    </Text>
                                  </View>
                                ) : null}
                              </View>
                            </View>

                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                              {canCallAction && (
                                <TouchableOpacity
                                  onPress={() => {
                                    if (isIncoming && log.callerPhone) {
                                      Linking.openURL(`tel:${log.callerPhone.replace(/[^0-9+]/g, '')}`).catch(() => {});
                                    } else if (matchedWorker) {
                                      openCallDispatchModal(matchedWorker);
                                    } else {
                                      handleCall(log.workerPhone, log.workerName, log.workerCategory, undefined, locLabel);
                                    }
                                  }}
                                  style={{
                                    backgroundColor: '#FFA500',
                                    paddingVertical: 6,
                                    paddingHorizontal: 10,
                                    borderRadius: 8
                                  }}
                                >
                                  <Text style={{ fontSize: 11, fontWeight: 'bold', color: '#001F3F' }}>
                                    {isIncoming ? 'Call Back' : 'Call Again'}
                                  </Text>
                                </TouchableOpacity>
                              )}
                              <TouchableOpacity
                                onPress={() => {
                                  deleteCallRecord(log.id);
                                  setSharedCloudCallLogs((prev) => prev.filter((item) => item.id !== log.id));
                                }}
                                style={{
                                  backgroundColor: '#fee2e2',
                                  paddingVertical: 6,
                                  paddingHorizontal: 8,
                                  borderRadius: 8,
                                  alignItems: 'center',
                                  justifyContent: 'center'
                                }}
                                accessibilityLabel="Delete call log"
                              >
                                <Ionicons name="close" size={12} color="#b91c1c" />
                              </TouchableOpacity>
                            </View>
                          </View>
                        );
                      })}
                    </View>
                  )}
                </View>
              )}
            </View>

            {/* Notification & Call Alerts Settings */}
            <View style={styles.settingsCard}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                <Text style={[styles.settingsSectionTitle, { marginBottom: 0 }]}>
                  ALERTS &amp; NOTIFICATIONS
                </Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: '#15803d' }} />
                  <Text style={{ fontSize: 10, fontWeight: 'bold', color: '#15803d' }}>
                    LIVE
                  </Text>
                </View>
              </View>

              <View style={styles.settingsRow}>
                <View style={styles.settingsRowTextCol}>
                  <Text style={styles.settingsRowLabel}>Push Notifications &amp; Tray Alerts</Text>
                  <Text style={styles.settingsRowSub}>
                    {nativePushPermStatus === 'granted'
                      ? 'System tray alerts enabled for direct artisan calls'
                      : 'Tap Enable to allow tray notifications on this phone'}
                  </Text>
                </View>
                {nativePushPermStatus === 'granted' ? (
                  <View style={styles.settingsToggleOnBadge}>
                    <Ionicons name="checkmark-circle" size={12} color="#059669" />
                    <Text style={styles.settingsToggleOnText}>ENABLED</Text>
                  </View>
                ) : (
                  <TouchableOpacity
                    style={styles.settingsActionBtnSmall}
                    onPress={async () => {
                      await setupNotifications().catch(() => {});
                      const tok = await registerForWorkerPushTokenAsync().catch(() => null);
                      const p = await Notifications.getPermissionsAsync().catch(() => null);
                      if (p?.status === 'granted') {
                        setNativePushPermStatus('granted');
                        if (tok && activeWorkerProfile && activeWorkerProfile.pushToken !== tok) {
                          saveWorkerToCloud({ ...activeWorkerProfile, pushToken: tok }).catch(() => {});
                        }
                      } else {
                        Alert.alert('Notifications', 'Please enable notifications for Quick Karya in Android Settings.');
                      }
                    }}
                  >
                    <Text style={styles.settingsActionBtnSmallText}>Enable</Text>
                  </TouchableOpacity>
                )}
              </View>

              <View style={styles.settingsDivider} />
              <View style={styles.settingsRow}>
                <View style={styles.settingsRowTextCol}>
                  <Text style={styles.settingsRowLabel}>Worker Call Alert System</Text>
                  <Text style={styles.settingsRowSub}>
                    Prompts artisan device with sound, vibration &amp; caller identity
                  </Text>
                </View>
                <View style={styles.settingsToggleOnBadge}>
                  <Ionicons name="checkmark-circle" size={12} color="#059669" />
                  <Text style={styles.settingsToggleOnText}>ACTIVE</Text>
                </View>
              </View>
            </View>

            {/* Location & GPS Sharing Preferences */}
            <View style={styles.settingsCard}>
              <Text style={styles.settingsSectionTitle}>LOCATION & GPS SHARING</Text>
              <View style={styles.settingsRow}>
                <View style={styles.settingsRowTextCol}>
                  <Text style={styles.settingsRowLabel}>Service Area</Text>
                  <Text style={styles.settingsRowSub}>{userLocationName} ({regPincode || '799001'})</Text>
                </View>
                <TouchableOpacity
                  style={[styles.settingsActionBtnSmall, { flexDirection: 'row', alignItems: 'center', gap: 4 }]}
                  onPress={() => setIsLocationModalOpen(true)}
                >
                  <Ionicons name="location-outline" size={13} color="#001F3F" />
                  <Text style={styles.settingsActionBtnSmallText}>
                    {gpsLoading ? 'Locating...' : 'Change / GPS'}
                  </Text>
                </TouchableOpacity>
              </View>
              <View style={styles.settingsDivider} />
              <View style={styles.settingsRow}>
                <View style={styles.settingsRowTextCol}>
                  <Text style={styles.settingsRowLabel}>Auto-Share GPS on Inquiries</Text>
                  <Text style={styles.settingsRowSub}>Generates Google Maps pin so artisans navigate directly</Text>
                </View>
                <View style={styles.settingsToggleOnBadge}>
                  <Ionicons name="checkmark-circle" size={12} color="#059669" />
                  <Text style={styles.settingsToggleOnText}>AUTO ON</Text>
                </View>
              </View>
            </View>

            {/* Share App & Official Instagram */}
            <View style={styles.settingsCard}>
              <Text style={styles.settingsSectionTitle}>SHARE &amp; CONNECT</Text>
              <TouchableOpacity
                style={[styles.settingsMenuBtn, { backgroundColor: '#FFF8E7', borderColor: '#FFA500' }]}
                onPress={async () => {
                  try {
                    await Share.share({
                      title: 'Quick Karya — Direct Artisan Call Directory',
                      message: `Check out Quick Karya — Find verified local Plumbers, Electricians, Drivers & Artisans near you with zero middlemen: ${SHARE_APP_URL}`,
                      url: SHARE_APP_URL
                    });
                  } catch {
                    Alert.alert('Share Quick Karya', SHARE_APP_URL);
                  }
                }}
              >
                <View style={styles.instagramBtnRow}>
                  <Image
                    source={require('./assets/icon.png')}
                    style={{ width: 22, height: 22, borderRadius: 6, borderWidth: 1, borderColor: '#FFA500' }}
                    resizeMode="cover"
                  />
                  <Text style={[styles.settingsMenuBtnText, { color: '#001F3F' }]}>
                    Share Quick Karya App with Friends
                  </Text>
                </View>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.settingsMenuBtn, styles.instagramBtn]}
                onPress={async () => {
                  try {
                    await Linking.openURL(INSTAGRAM_PROFILE_URL);
                  } catch {
                    Alert.alert('Instagram @quickkarya', `Visit us on Instagram: ${INSTAGRAM_PROFILE_URL}`);
                  }
                }}
              >
                <View style={styles.instagramBtnRow}>
                  <View style={styles.instagramIconBadge}>
                    <View style={styles.instagramIconGlow} />
                    <View style={styles.instagramIconFrame}>
                      <View style={styles.instagramIconLens} />
                      <View style={styles.instagramIconDot} />
                    </View>
                  </View>
                  <Text style={[styles.settingsMenuBtnText, { color: '#FFD700' }]}>
                    Follow Us on Instagram (@quickkarya)
                  </Text>
                </View>
              </TouchableOpacity>
            </View>

            {/* Cache & Sign Out */}
            <View style={styles.settingsCard}>
              <Text style={styles.settingsSectionTitle}>DATA & APP CONTROLS</Text>
              <TouchableOpacity
                style={styles.settingsMenuBtn}
                onPress={async () => {
                  try {
                    await AsyncStorage.removeItem(STORAGE_KEY);
                    Alert.alert('Cache Cleared', 'Offline directory cache cleared. Refreshed with latest Cloud Firestore data.');
                  } catch {}
                }}
              >
                <Ionicons name="refresh-outline" size={15} color="#0f172a" />
                <Text style={styles.settingsMenuBtnText}>Refresh Directory & Clear Cache</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.settingsLogoutBtn}
                onPress={handleLogout}
              >
                <Ionicons name="log-out-outline" size={15} color="#dc2626" />
                <Text style={styles.settingsLogoutBtnText}>Switch Account / Sign Out</Text>
              </TouchableOpacity>
              {currentUser && (
                <TouchableOpacity
                  style={[styles.settingsLogoutBtn, { marginTop: 10, backgroundColor: '#FEF2F2', borderColor: '#DC2626' }]}
                  onPress={handleDeleteCurrentAccount}
                >
                  <Ionicons name="trash-outline" size={15} color="#B91C1C" />
                  <Text style={[styles.settingsLogoutBtnText, { color: '#B91C1C' }]}>
                    Delete My Account &amp; Data
                  </Text>
                </TouchableOpacity>
              )}
            </View>

            {/* Helpline (Email-Only Support) */}
            <View style={styles.settingsCard}>
              <Text style={styles.settingsSectionTitle}>HELPLINE</Text>
              <View style={styles.helplineCardInner}>
                <Text selectable style={styles.helplineEmailText}>
                  {SUPPORT_EMAIL}
                </Text>
                <TouchableOpacity
                  style={styles.helplineEmailBtn}
                  onPress={async () => {
                    try {
                      await Linking.openURL(SUPPORT_MAILTO_URL);
                    } catch {
                      Alert.alert('Email Support', SUPPORT_EMAIL);
                    }
                  }}
                >
                  <Ionicons name="mail-outline" size={15} color="#FFA500" />
                  <Text style={styles.helplineEmailBtnText}>Email Support</Text>
                </TouchableOpacity>
                <Text style={styles.helplineNoticeText}>
                  Email us for support or reports. Replies are sent within 1 week (often earlier).
                </Text>
              </View>
            </View>

            {/* Legal & Safety */}
            <View style={styles.settingsCard}>
              <Text style={styles.settingsSectionTitle}>LEGAL &amp; SAFETY</Text>
              <TouchableOpacity
                style={styles.settingsMenuBtn}
                onPress={() => setLegalModalType('terms')}
              >
                <Ionicons name="document-text-outline" size={15} color="#FFA500" />
                <Text style={[styles.settingsMenuBtnText, { flex: 1 }]}>Terms &amp; Conditions</Text>
                <Ionicons name="chevron-forward" size={15} color="#94a3b8" />
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.settingsMenuBtn, { marginTop: 8 }]}
                onPress={() => setLegalModalType('disclaimer')}
              >
                <Ionicons name="shield-outline" size={15} color="#FFA500" />
                <Text style={[styles.settingsMenuBtnText, { flex: 1 }]}>Safety Disclaimer</Text>
                <Ionicons name="chevron-forward" size={15} color="#94a3b8" />
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.settingsMenuBtn, { marginTop: 8 }]}
                onPress={() => setLegalModalType('privacy')}
              >
                <Ionicons name="lock-closed-outline" size={15} color="#FFA500" />
                <Text style={[styles.settingsMenuBtnText, { flex: 1 }]}>Privacy Policy</Text>
                <Ionicons name="chevron-forward" size={15} color="#94a3b8" />
              </TouchableOpacity>
            </View>

            {/* App Version Info */}
            <View style={styles.settingsAppInfoBox}>
              <Text style={styles.settingsAppInfoTitle}>Quick Karya v3.2.0 (Build 2026.11)</Text>
              <Text style={styles.settingsAppInfoSub}>
                Direct Artisan Call Directory • Zero Middlemen • 100% Free
              </Text>
            </View>
          </ScrollView>
        </View>
      )}

      {/* FIXED BOTTOM NAVIGATION BAR */}
      {/* FIXED BOTTOM NAVIGATION BAR WITH CRISP OUTLINE VECTOR ICONS */}
      <View style={styles.bottomNavContainer}>
        {/* Tab 1: Home (Proximity Directory) */}
        <TouchableOpacity
          style={styles.navTabButton}
          onPress={() => setActiveTab('home')}
          activeOpacity={0.8}
        >
          <View
            style={[
              styles.nav3dBadge,
              (activeTab === 'workers' || activeTab === 'home') && styles.nav3dBadgeActive
            ]}
          >
            <NavOutlineIcon
              name="home"
              active={activeTab === 'workers' || activeTab === 'home'}
            />
          </View>
          <Text
            style={[
              styles.navTabLabel,
              (activeTab === 'workers' || activeTab === 'home') && styles.navTabLabelActive
            ]}
          >
            Home
          </Text>
          {(activeTab === 'workers' || activeTab === 'home') && <View style={styles.navActiveIndicator} />}
        </TouchableOpacity>

        {/* Tab 2: Register (Worker Onboarding) */}
        <TouchableOpacity
          style={styles.navTabButton}
          onPress={openEditOrRegisterScreen}
          activeOpacity={0.8}
        >
          <View
            style={[
              styles.nav3dBadge,
              activeTab === 'register' && styles.nav3dBadgeActive
            ]}
          >
            <NavOutlineIcon name="register" active={activeTab === 'register'} />
          </View>
          <Text
            style={[
              styles.navTabLabel,
              activeTab === 'register' && styles.navTabLabelActive
            ]}
          >
            Register
          </Text>
          {activeTab === 'register' && <View style={styles.navActiveIndicator} />}
        </TouchableOpacity>

        {/* Tab 3: Categories */}
        <TouchableOpacity
          style={styles.navTabButton}
          onPress={() => setActiveTab('categories')}
          activeOpacity={0.8}
        >
          <View
            style={[
              styles.nav3dBadge,
              activeTab === 'categories' && styles.nav3dBadgeActive
            ]}
          >
            <NavOutlineIcon name="categories" active={activeTab === 'categories'} />
          </View>
          <Text
            style={[
              styles.navTabLabel,
              activeTab === 'categories' && styles.navTabLabelActive
            ]}
          >
            Categories
          </Text>
          {activeTab === 'categories' && <View style={styles.navActiveIndicator} />}
        </TouchableOpacity>

        {/* Tab 4: Profile */}
        <TouchableOpacity
          style={styles.navTabButton}
          onPress={() => setActiveTab('profile')}
          activeOpacity={0.8}
        >
          <View style={styles.navIconWrapper}>
            {userProfilePhoto ? (
              <View
                style={[
                  styles.navProfileAvatarFrame,
                  activeTab === 'profile' && styles.navProfileAvatarFrameActive
                ]}
              >
                <Image
                  source={{ uri: userProfilePhoto }}
                  style={styles.navProfileAvatarImg}
                  resizeMode="cover"
                />
              </View>
            ) : (
              <View
                style={[
                  styles.nav3dBadge,
                  activeTab === 'profile' && styles.nav3dBadgeActive
                ]}
              >
                <NavOutlineIcon name="profile" active={activeTab === 'profile'} />
              </View>
            )}
            {currentUser && !userProfilePhoto && <View style={styles.navProfileOnlineDot} />}
          </View>
          <Text
            style={[
              styles.navTabLabel,
              activeTab === 'profile' && styles.navTabLabelActive
            ]}
          >
            Profile
          </Text>
          {activeTab === 'profile' && <View style={styles.navActiveIndicator} />}
        </TouchableOpacity>
      </View>

      {/* MANDATORY STARTUP WELCOME & GOOGLE SIGN-IN MODAL */}
      <Modal
        visible={isAuthModalOpen && !currentUser}
        animationType="slide"
        transparent={false}
        statusBarTranslucent={false}
        onRequestClose={() => {
          if (legalModalType) {
            setLegalModalType(null);
            return;
          }
          // Handled by hardware BackHandler
        }}
      >
        <SafeAreaView style={styles.authGateContainer} edges={['top', 'bottom', 'left', 'right']}>
          <StatusBar style="light" backgroundColor="#001F3F" translucent={false} />
          <ScrollView
            contentContainerStyle={[
              styles.authGateScroll,
              authStep === 'role_selection' && styles.authGateScrollRole
            ]}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {/* Top Hero Brand Header */}
            <View
              style={[
                styles.authHeroHeader,
                authStep === 'role_selection' && styles.authHeroHeaderCompact
              ]}
            >
              <View
                style={[
                  styles.authLogoBadge,
                  authStep === 'role_selection' && styles.authLogoBadgeCompact
                ]}
              >
                <Image
                  source={require('./assets/icon.png')}
                  style={styles.authLogoImg}
                  resizeMode="cover"
                />
              </View>
              <Text style={styles.authAppTitle}>Quick Karya</Text>
              <Text style={styles.authAppSubtitle}>
                DIRECT ARTISAN CALL DIRECTORY
              </Text>
              {authStep === 'google_sign_in' && (
                <View style={styles.authTrustBadgeRow}>
                  <View style={styles.authTrustBadge}>
                    <Ionicons name="flash-outline" size={12} color="#FFD700" />
                    <Text style={styles.authTrustBadgeText}>100% Free Contact</Text>
                  </View>
                  <View style={styles.authTrustBadge}>
                    <Ionicons name="lock-closed-outline" size={12} color="#FFD700" />
                    <Text style={styles.authTrustBadgeText}>No Middlemen</Text>
                  </View>
                </View>
              )}
            </View>

            {/* Step 1: Modern Continue with Google */}
            {authStep === 'google_sign_in' && (
              <View style={styles.authCard}>
                <View style={styles.authCardHeader}>
                  <Text style={styles.authCardTitle}>Welcome to Quick Karya</Text>
                  <Text style={styles.authCardSubtitle}>
                    Instant, 100% free proximity contact directory for verified local artisans & emergency services.
                  </Text>
                </View>

                {authError && (
                  <View style={styles.authErrorBox}>
                    <Ionicons name="alert-circle-outline" size={15} color="#b91c1c" />
                    <Text style={[styles.authErrorText, { flex: 1 }]}>{authError}</Text>
                  </View>
                )}

                {/* Primary Google Sign-In Button */}
                <TouchableOpacity
                  style={[styles.googleSignInBtn, (authLoading || authEmailLoading) && styles.authBtnDisabled]}
                  onPress={() => handleNativeGoogleSignIn()}
                  disabled={authLoading || authEmailLoading}
                  activeOpacity={0.85}
                >
                  <View style={styles.googleIconBadge}>
                    <Ionicons name="logo-google" size={16} color="#001F3F" />
                  </View>
                  <Text style={styles.googleSignInBtnText}>
                    {authLoading ? 'Signing in with Google...' : 'Continue with Google'}
                  </Text>
                </TouchableOpacity>

                {/* Dual Auth Choice: Sign in with Email & Password */}
                {!authShowEmailForm ? (
                  <>
                    <View style={styles.authDividerRow}>
                      <View style={styles.authDividerLine} />
                      <Text style={styles.authDividerText}>OR WITH EMAIL</Text>
                      <View style={styles.authDividerLine} />
                    </View>

                    <TouchableOpacity
                      style={styles.emailToggleBtn}
                      onPress={() => {
                        setAuthError(null);
                        setAuthShowEmailForm(true);
                      }}
                      activeOpacity={0.8}
                    >
                      <Ionicons name="mail-outline" size={17} color="#374151" />
                      <Text style={styles.emailToggleBtnText}>Sign in with Email & Password</Text>
                    </TouchableOpacity>

                    {/* Benefits / Instant Access Notice */}
                    <View style={styles.googlePerksBox}>
                      <View style={styles.googlePerkRow}>
                        <Ionicons name="checkmark-circle-outline" size={14} color="#10b981" style={{ marginTop: 1 }} />
                        <Text style={styles.googlePerkText}>
                          Zero Password with Google & 100% Free Contact
                        </Text>
                      </View>
                      <View style={styles.googlePerkRow}>
                        <Ionicons name="checkmark-circle-outline" size={14} color="#10b981" style={{ marginTop: 1 }} />
                        <Text style={styles.googlePerkText}>
                          Auto-fills your Full Name & Profile Picture
                        </Text>
                      </View>
                      <View style={styles.googlePerkRow}>
                        <Ionicons name="checkmark-circle-outline" size={14} color="#10b981" style={{ marginTop: 1 }} />
                        <Text style={styles.googlePerkText}>
                          Mobile number is only needed if you register as a worker
                        </Text>
                      </View>
                    </View>
                  </>
                ) : (
                  <View style={styles.emailFormContainer}>
                    <View style={styles.emailTabRow}>
                      <TouchableOpacity
                        style={[styles.emailTabBtn, authEmailMode === 'login' && styles.emailTabBtnActive]}
                        onPress={() => {
                          setAuthError(null);
                          setAuthEmailMode('login');
                        }}
                      >
                        <Text style={[styles.emailTabBtnText, authEmailMode === 'login' && styles.emailTabBtnTextActive]}>
                          Sign In
                        </Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[styles.emailTabBtn, authEmailMode === 'register' && styles.emailTabBtnActive]}
                        onPress={() => {
                          setAuthError(null);
                          setAuthEmailMode('register');
                        }}
                      >
                        <Text style={[styles.emailTabBtnText, authEmailMode === 'register' && styles.emailTabBtnTextActive]}>
                          Create Account
                        </Text>
                      </TouchableOpacity>
                    </View>

                    {authEmailMode === 'register' && (
                      <View style={styles.emailInputWrapper}>
                        <Text style={styles.emailInputLabel}>Full Name</Text>
                        <TextInput
                          style={styles.emailTextInput}
                          placeholder="e.g. Sultan Ahamed"
                          placeholderTextColor="#9ca3af"
                          value={authFullName}
                          onChangeText={setAuthFullName}
                          autoCapitalize="words"
                        />
                      </View>
                    )}

                    <View style={styles.emailInputWrapper}>
                      <Text style={styles.emailInputLabel}>Email Address</Text>
                      <TextInput
                        style={styles.emailTextInput}
                        placeholder="e.g. name@example.com"
                        placeholderTextColor="#9ca3af"
                        value={authEmail}
                        onChangeText={setAuthEmail}
                        keyboardType="email-address"
                        autoCapitalize="none"
                        autoCorrect={false}
                      />
                    </View>

                    <View style={styles.emailInputWrapper}>
                      <Text style={styles.emailInputLabel}>Password</Text>
                      <View style={styles.emailPasswordRow}>
                        <TextInput
                          style={[styles.emailTextInput, { flex: 1, borderTopRightRadius: 0, borderBottomRightRadius: 0 }]}
                          placeholder={authEmailMode === 'register' ? 'Min 6 characters' : 'Enter password'}
                          placeholderTextColor="#9ca3af"
                          value={authPassword}
                          onChangeText={setAuthPassword}
                          secureTextEntry={!authShowPassword}
                          autoCapitalize="none"
                        />
                        <TouchableOpacity
                          style={styles.passwordEyeBtn}
                          onPress={() => setAuthShowPassword(!authShowPassword)}
                          activeOpacity={0.7}
                          accessibilityLabel={authShowPassword ? 'Hide password' : 'Show password'}
                        >
                          <Ionicons
                            name={authShowPassword ? 'eye-off-outline' : 'eye-outline'}
                            size={17}
                            color="#4b5563"
                          />
                        </TouchableOpacity>
                      </View>
                    </View>

                    <TouchableOpacity
                      style={[styles.emailSubmitBtn, (authLoading || authEmailLoading) && styles.authBtnDisabled]}
                      onPress={handleNativeEmailAuthSubmit}
                      disabled={authLoading || authEmailLoading}
                      activeOpacity={0.85}
                    >
                      <Text style={styles.emailSubmitBtnText}>
                        {authEmailLoading
                          ? 'Please wait...'
                          : authEmailMode === 'login'
                          ? 'Sign In with Email'
                          : 'Create Free Account'}
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[styles.emailCancelBtn, { flexDirection: 'row', justifyContent: 'center', gap: 5 }]}
                      onPress={() => {
                        setAuthShowEmailForm(false);
                        setAuthError(null);
                      }}
                    >
                      <Ionicons name="arrow-back" size={14} color="#6b7280" />
                      <Text style={styles.emailCancelBtnText}>Back to Google Sign-In</Text>
                    </TouchableOpacity>
                  </View>
                )}
              </View>
            )}

            {/* Step 2: Two-Step Role Selection (Select Card -> Continue Button) */}
            {authStep === 'role_selection' && (
              <View style={[styles.authCard, styles.authRoleCard]}>
                <View style={styles.authRoleHeaderCenter}>
                  {pendingVerifiedUser?.profilePhoto && (
                    <View style={styles.authGoogleAvatarPreview}>
                      <Image
                        source={{ uri: pendingVerifiedUser.profilePhoto }}
                        style={styles.authGoogleAvatarImg}
                        resizeMode="cover"
                      />
                    </View>
                  )}
                  <View style={[styles.authVerifiedPill, { alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 5 }]}>
                    <Ionicons name="shield-checkmark-outline" size={14} color="#001F3F" />
                    <Text style={styles.authVerifiedPillText}>
                      {pendingVerifiedUser?.authProvider === 'email'
                        ? 'Email Account Verified'
                        : 'Google Account Linked'}
                    </Text>
                  </View>
                  <Text style={[styles.authCardTitle, { textAlign: 'center', fontSize: 18 }]}>
                    Welcome, {pendingVerifiedUser?.name || 'Member'}!
                  </Text>
                  <Text style={[styles.authCardSubtitle, { textAlign: 'center' }]}>
                    {pendingVerifiedUser?.email ? `${pendingVerifiedUser.email} • ` : ''}
                    Choose how you wish to proceed:
                  </Text>
                </View>

                {/* Option 1: Customer */}
                <TouchableOpacity
                  activeOpacity={0.85}
                  style={[
                    styles.authRoleOption,
                    selectedAuthRole === 'customer' && styles.authRoleOptionSelectedCustomer
                  ]}
                  onPress={() => setSelectedAuthRole('customer')}
                >
                  <View
                    style={[
                      styles.authRoleIconBox,
                      selectedAuthRole === 'customer' && styles.authRoleIconBoxActive
                    ]}
                  >
                    <Ionicons
                      name="search-outline"
                      size={20}
                      color={selectedAuthRole === 'customer' ? '#FFD700' : '#001F3F'}
                    />
                  </View>
                  <View style={styles.authRoleInfo}>
                    <View style={styles.authRoleTitleRow}>
                      <Text style={styles.authRoleTitle}>I am a Customer</Text>
                      {selectedAuthRole === 'customer' && (
                        <View style={[styles.authRoleSelectedBadge, { flexDirection: 'row', alignItems: 'center', gap: 3 }]}>
                          <Ionicons name="checkmark-circle" size={11} color="#001F3F" />
                          <Text style={styles.authRoleSelectedBadgeText}>Selected</Text>
                        </View>
                      )}
                    </View>
                    <Text style={styles.authRoleDesc}>
                      Browse local plumbers, electricians, drivers &amp; call workers directly.
                    </Text>
                  </View>
                </TouchableOpacity>

                {/* Option 2: Artisan / Worker */}
                <TouchableOpacity
                  activeOpacity={0.85}
                  style={[
                    styles.authRoleOption,
                    selectedAuthRole === 'worker' && styles.authRoleOptionSelectedWorker
                  ]}
                  onPress={() => setSelectedAuthRole('worker')}
                >
                  <View
                    style={[
                      styles.authRoleIconBox,
                      selectedAuthRole === 'worker' && styles.authRoleIconBoxActive
                    ]}
                  >
                    <Ionicons
                      name="construct-outline"
                      size={20}
                      color={selectedAuthRole === 'worker' ? '#FFD700' : '#001F3F'}
                    />
                  </View>
                  <View style={styles.authRoleInfo}>
                    <View style={styles.authRoleTitleRow}>
                      <Text style={styles.authRoleTitle}>I am an Artisan / Worker</Text>
                      {selectedAuthRole === 'worker' && (
                        <View style={[styles.authRoleSelectedBadge, { flexDirection: 'row', alignItems: 'center', gap: 3 }]}>
                          <Ionicons name="checkmark-circle" size={11} color="#001F3F" />
                          <Text style={styles.authRoleSelectedBadgeText}>Selected</Text>
                        </View>
                      )}
                    </View>
                    <Text style={styles.authRoleDesc}>
                      Register your skills to get a permanent Worker ID &amp; receive direct calls.
                    </Text>
                  </View>
                </TouchableOpacity>

                {/* Compact Legal & Safety Consent */}
                <View style={styles.legalRoleConsentBox}>
                  <TouchableOpacity
                    activeOpacity={0.8}
                    style={styles.legalCheckboxTouch}
                    onPress={() => setRoleConsentAccepted((prev) => !prev)}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  >
                    <View
                      style={[
                        styles.legalCheckboxSquare,
                        roleConsentAccepted && styles.legalCheckboxSquareChecked
                      ]}
                    >
                      {roleConsentAccepted && <Ionicons name="checkmark" size={12} color="#FFD700" />}
                    </View>
                  </TouchableOpacity>
                  <Text style={styles.legalRoleConsentText}>
                    I agree to the{' '}
                    <Text
                      style={styles.legalConsentLink}
                      onPress={() => setLegalModalType('terms')}
                    >
                      Terms &amp; Conditions
                    </Text>{' '}
                    and{' '}
                    <Text
                      style={styles.legalConsentLink}
                      onPress={() => setLegalModalType('disclaimer')}
                    >
                      Safety Disclaimer
                    </Text>
                    , and{' '}
                    <Text
                      style={styles.legalConsentLink}
                      onPress={() => setLegalModalType('privacy')}
                    >
                      Privacy Policy
                    </Text>{' '}
                    (discovery directory only, no commission or supervision).
                  </Text>
                </View>

                {/* Primary Confirmation Button */}
                <TouchableOpacity
                  activeOpacity={0.88}
                  style={[styles.authRoleContinueBtn, roleConfirmLoading && styles.authBtnDisabled]}
                  disabled={roleConfirmLoading}
                  onPress={() => handleConfirmRole(selectedAuthRole)}
                >
                  <Text style={styles.authRoleContinueBtnText}>
                    {roleConfirmLoading ? 'Configuring Profile...' : 'OK, Continue'}
                  </Text>
                  {!roleConfirmLoading && <Ionicons name="arrow-forward" size={15} color="#FFD700" />}
                </TouchableOpacity>
              </View>
            )}
          </ScrollView>

          {legalModalType !== null && renderLegalModalContent(true)}
        </SafeAreaView>
      </Modal>

      {/* DETAILED WORKER PROFILE & WRITTEN REVIEWS MODAL */}
      <Modal
        visible={Boolean(detailWorker)}
        animationType="slide"
        transparent={false}
        onRequestClose={() => setDetailWorker(null)}
      >
        {detailWorker && (
          <SafeAreaView style={styles.detailModalContainer} edges={['top', 'bottom', 'left', 'right']}>
            <StatusBar style="light" backgroundColor="#001F3F" translucent={false} />
            {/* Header */}
            <View style={styles.detailHeader}>
              <View style={styles.detailHeaderTop}>
                <TouchableOpacity
                  style={styles.detailCloseBtn}
                  onPress={() => setDetailWorker(null)}
                  accessibilityLabel="Close profile"
                >
                  <Ionicons name="close" size={18} color="#ffffff" />
                </TouchableOpacity>
                <Text style={styles.detailHeaderBadge}>Artisan Profile</Text>
                <View style={{ width: 32 }} />
              </View>

              <View style={styles.detailProfileRow}>
                {(() => {
                  const detailAvatarUri =
                    detailWorker.photo ||
                    detailWorker.avatar ||
                    detailWorker.avatarUrl ||
                    detailWorker.photoUrl;
                  const hasValidDetailAvatar = Boolean(
                    detailAvatarUri && !avatarErrors[detailWorker.id]
                  );
                  return hasValidDetailAvatar ? (
                    <Image
                      source={{ uri: detailAvatarUri }}
                      style={styles.detailAvatar}
                      resizeMode="cover"
                      onError={() => {
                        setAvatarErrors((prev) => ({
                          ...prev,
                          [detailWorker.id]: true
                        }));
                      }}
                    />
                  ) : (
                    <View style={styles.detailAvatarInitial}>
                      <Text style={styles.detailAvatarInitialText}>
                        {detailWorker.name
                          .split(' ')
                          .map((n) => n[0])
                          .filter(Boolean)
                          .slice(0, 2)
                          .join('')
                          .toUpperCase() || 'WK'}
                      </Text>
                    </View>
                  );
                })()}

                <View style={styles.detailNameCol}>
                  <Text style={styles.detailWorkerName} numberOfLines={1}>
                    {detailWorker.name}
                  </Text>
                  <Text style={styles.detailWorkerCategory}>
                    {detailWorker.category}
                    {detailWorker.subRole ? ` • ${detailWorker.subRole}` : ''}
                  </Text>
                  <View style={styles.detailWorkerIdPill}>
                    <Text style={styles.detailWorkerIdText}>
                      ID: {detailWorker.workerId || `QK-${detailWorker.id.slice(-5).toUpperCase()}`}
                    </Text>
                  </View>
                </View>
              </View>
            </View>

            {/* Scrollable Profile Body */}
            <ScrollView style={styles.detailBodyScroll}>
              {/* Quick Info Grid */}
              <View style={styles.detailCard}>
                <Text style={styles.detailCardTitle}>Artisan Overview</Text>
                <View style={styles.detailStatsGrid}>
                  <View style={styles.detailStatBox}>
                    <Text style={styles.detailStatLabel} numberOfLines={1}>Rating</Text>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
                      <Ionicons name="star" size={11} color="#F59E0B" />
                      <Text style={styles.detailStatValue} numberOfLines={1}>
                        {(detailWorker.rating || 5.0).toFixed(1)}
                      </Text>
                    </View>
                  </View>
                  <View style={styles.detailStatBox}>
                    <Text style={styles.detailStatLabel} numberOfLines={1}>Experience</Text>
                    <Text style={styles.detailStatValue} numberOfLines={1}>
                      {detailWorker.experience} Yrs
                    </Text>
                  </View>
                  <View style={styles.detailStatBox}>
                    <Text style={styles.detailStatLabel} numberOfLines={1}>Status</Text>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2, maxWidth: '100%' }}>
                      {(detailWorker.isVerified ?? detailWorker.verified) && (
                        <Ionicons name="shield-checkmark-outline" size={10} color="#10b981" />
                      )}
                      <Text
                        style={[styles.detailStatValue, { flexShrink: 1 }]}
                        numberOfLines={1}
                        ellipsizeMode="tail"
                        adjustsFontSizeToFit
                        minimumFontScale={0.75}
                      >
                        {(detailWorker.isVerified ?? detailWorker.verified) ? 'Verified' : 'Community'}
                      </Text>
                    </View>
                  </View>
                  <View style={styles.detailStatBox}>
                    <Text style={styles.detailStatLabel} numberOfLines={1}>Total Reviews</Text>
                    <Text style={styles.detailStatValue} numberOfLines={1}>
                      {detailWorker.reviewCount || 0}
                    </Text>
                  </View>
                </View>
              </View>

              {/* Location & Service Charges */}
              <View style={styles.detailCard}>
                <Text style={styles.detailCardTitle}>Location & Fair Rates</Text>
                <View style={styles.detailLocationBox}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                    <Ionicons name="location-outline" size={13} color="#94a3b8" />
                    <Text style={[styles.detailLocationText, { flexShrink: 1 }]}>
                      {detailWorker.city}, {detailWorker.state || 'India'}
                      {detailWorker.pincode ? ` (${detailWorker.pincode})` : ''}
                    </Text>
                  </View>
                  {detailWorker.distanceKm !== undefined && (
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 3 }}>
                      <Ionicons name="navigate-outline" size={12} color="#FFA500" />
                      <Text style={[styles.detailDistanceText, { marginTop: 0 }]}>
                        {detailWorker.distanceKm} km from current GPS location
                      </Text>
                    </View>
                  )}
                </View>
                <View style={styles.detailRatesRow}>
                  <View>
                    <Text style={styles.detailRatesLabel}>Direct Dial Directory</Text>
                    <Text style={styles.detailRatesSub}>
                      100% Free Contact • Rates agreed upon call
                    </Text>
                  </View>
                  <View style={styles.detailRatesBadge}>
                    <Text style={styles.detailRatesBadgeText}>Free Call</Text>
                  </View>
                </View>
              </View>

              {/* Skills Tags */}
              {detailWorker.skills && detailWorker.skills.length > 0 && (
                <View style={styles.detailCard}>
                  <Text style={styles.detailCardTitle}>Skills & Specialties</Text>
                  <View style={styles.detailSkillsRow}>
                    {detailWorker.skills.map((s, idx) => (
                      <View key={idx} style={styles.detailSkillPill}>
                        <Text style={styles.detailSkillPillText}>{s}</Text>
                      </View>
                    ))}
                  </View>
                </View>
              )}

              {/* Work Photos / Portfolio Gallery */}
              <View style={styles.detailCard}>
                <Text style={styles.detailCardTitle}>
                  Work Photos / Portfolio ({(activeDetailWorker?.workPhotos || []).length})
                </Text>
                {activeDetailWorker?.workPhotos && activeDetailWorker.workPhotos.length > 0 ? (
                  <View style={styles.detailWorkPhotosGrid}>
                    {activeDetailWorker.workPhotos.map((uri, idx) => (
                      <TouchableOpacity
                        key={`detail-wp-${idx}`}
                        activeOpacity={0.85}
                        onPress={() => openLightbox(activeDetailWorker.workPhotos || [], idx)}
                        style={styles.detailWorkPhotoItem}
                      >
                        <Image
                          source={{ uri }}
                          style={styles.detailWorkPhotoImg}
                          resizeMode="contain"
                        />
                      </TouchableOpacity>
                    ))}
                  </View>
                ) : (
                  <View style={styles.detailEmptyReviews}>
                    <Ionicons name="images-outline" size={18} color="#94a3b8" style={{ marginBottom: 4 }} />
                    <Text style={styles.detailEmptyReviewsText}>
                      No work photos uploaded yet by this artisan.
                    </Text>
                  </View>
                )}
              </View>

              {/* Customer Written Reviews & Star Ratings */}
              <View style={styles.detailCard}>
                <View style={styles.detailReviewsHeader}>
                  <View style={{ flex: 1, paddingRight: 8 }}>
                    <Text style={styles.detailCardTitle}>
                      Customer Ratings & Reviews
                    </Text>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 1 }}>
                      <Ionicons name="star" size={11} color="#F59E0B" />
                      <Text style={[styles.detailReviewsSubtitle, { marginTop: 0 }]}>
                        {(detailWorker.rating || 5.0).toFixed(1)} average from {detailWorker.reviewCount || 0} reviews
                      </Text>
                    </View>
                  </View>
                  <TouchableOpacity
                    style={styles.detailRateSmallBtn}
                    onPress={() => handleOpenRating(detailWorker)}
                  >
                    <Text style={styles.detailRateSmallBtnText}>Rate Artisan</Text>
                    <Ionicons name="star" size={11} color="#FFD700" />
                  </TouchableOpacity>
                </View>

                {loadingReviews ? (
                  <View style={styles.detailEmptyReviews}>
                    <Text style={styles.detailEmptyReviewsText}>Loading reviews from Firestore...</Text>
                  </View>
                ) : workerReviews.length === 0 ? (
                  <View style={styles.detailEmptyReviews}>
                    <Text style={styles.detailEmptyReviewsText}>
                      No written customer reviews yet for this artisan.
                    </Text>
                    <TouchableOpacity
                      style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}
                      onPress={() => handleOpenRating(detailWorker)}
                    >
                      <Text style={styles.detailEmptyReviewsLink}>
                        Be the first customer to leave a review
                      </Text>
                      <Ionicons name="arrow-forward" size={12} color="#FFA500" />
                    </TouchableOpacity>
                  </View>
                ) : (
                  <View style={styles.detailReviewsList}>
                    {workerReviews.map((rev) => (
                      <View key={rev.id} style={styles.detailReviewItem}>
                        <View style={styles.detailReviewHeader}>
                          <Text style={styles.detailReviewName}>
                            {rev.customerName}
                          </Text>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
                            {[1, 2, 3, 4, 5].map((star) => (
                              <View key={star}>
                                <Ionicons
                                  name={star <= rev.rating ? 'star' : 'star-outline'}
                                  size={11}
                                  color={star <= rev.rating ? '#F59E0B' : '#475569'}
                                />
                              </View>
                            ))}
                          </View>
                        </View>
                        {rev.comment ? (
                          <Text style={styles.detailReviewComment}>
                            &quot;{rev.comment}&quot;
                          </Text>
                        ) : null}
                        <Text style={styles.detailReviewDate}>
                          {new Date(rev.createdAt).toLocaleDateString()}
                        </Text>
                      </View>
                    ))}
                  </View>
                )}
              </View>
            </ScrollView>

            {/* Concise Safety Notice */}
            <View style={styles.nativeSafetyNoticeBar}>
              <Ionicons name="shield-outline" size={13} color="#FFA500" style={{ marginTop: 1 }} />
              <Text style={styles.nativeSafetyNoticeText}>{SAFETY_NOTICE_SHORT}</Text>
            </View>

            {/* Bottom Actions Bar */}
            <View style={styles.detailBottomBar}>
              <TouchableOpacity
                style={styles.detailBottomRateBtn}
                onPress={() => handleShareGpsWithWorker(detailWorker)}
              >
                <Ionicons name="location-outline" size={15} color="#FFD700" />
                <Text style={styles.detailBottomRateBtnText}>Share GPS Pin</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.detailBottomCallBtn}
                onPress={() => openCallDispatchModal(activeDetailWorker || detailWorker)}
              >
                <Ionicons name="call-outline" size={15} color="#001F3F" />
                <Text style={styles.detailBottomCallBtnText}>Call Worker</Text>
              </TouchableOpacity>
            </View>
          </SafeAreaView>
        )}
      </Modal>

      {/* FULL-SIZE SWIPEABLE WORK PHOTO LIGHTBOX CAROUSEL */}
      <Modal
        visible={lightboxPhotos.length > 0}
        animationType="fade"
        transparent={true}
        onRequestClose={closeLightbox}
      >
        <View style={styles.lightboxOverlay}>
          {/* Top Bar: Counter + Close */}
          <View style={styles.lightboxTopBar}>
            <View style={styles.lightboxCounterPill}>
              <Text style={styles.lightboxCounterText}>
                {lightboxPhotos.length > 0 ? `${lightboxIndex + 1} / ${lightboxPhotos.length}` : ''}
              </Text>
            </View>
            <TouchableOpacity
              style={styles.lightboxCloseBtn}
              onPress={closeLightbox}
              activeOpacity={0.85}
            >
              <Ionicons name="close" size={15} color="#001F3F" />
              <Text style={styles.lightboxCloseText}>Close</Text>
            </TouchableOpacity>
          </View>

          {/* Horizontal Paging Carousel */}
          <ScrollView
            ref={lightboxScrollRef}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            bounces={false}
            contentOffset={{ x: lightboxIndex * windowWidth, y: 0 }}
            onMomentumScrollEnd={(e) => {
              const offsetX = e.nativeEvent.contentOffset.x;
              if (windowWidth > 0) {
                const nextIdx = Math.round(offsetX / windowWidth);
                setLightboxIndex(Math.max(0, Math.min(nextIdx, lightboxPhotos.length - 1)));
              }
            }}
            onScroll={(e) => {
              if (Platform.OS === 'web' && windowWidth > 0) {
                const nextIdx = Math.round(e.nativeEvent.contentOffset.x / windowWidth);
                if (nextIdx !== lightboxIndex && nextIdx >= 0 && nextIdx < lightboxPhotos.length) {
                  setLightboxIndex(nextIdx);
                }
              }
            }}
            scrollEventThrottle={16}
            style={{ width: windowWidth, flex: 1 }}
          >
            {lightboxPhotos.map((uri, idx) => (
              <TouchableOpacity
                key={`lb-slide-${idx}`}
                activeOpacity={1}
                onPress={closeLightbox}
                style={[styles.lightboxSlide, { width: windowWidth }]}
              >
                <Image
                  source={{ uri }}
                  style={styles.lightboxFullImg}
                  resizeMode="contain"
                />
              </TouchableOpacity>
            ))}
          </ScrollView>

          {/* Desktop / Wide Screen Arrows */}
          {Platform.OS === 'web' && windowWidth >= 640 && lightboxPhotos.length > 1 && (
            <>
              <TouchableOpacity
                style={[styles.lightboxArrowBtn, { left: 16 }, lightboxIndex === 0 && { opacity: 0.3 }]}
                disabled={lightboxIndex === 0}
                onPress={() => goToLightboxSlide(lightboxIndex - 1)}
              >
                <Ionicons name="chevron-back" size={22} color="#ffffff" />
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.lightboxArrowBtn,
                  { right: 16 },
                  lightboxIndex >= lightboxPhotos.length - 1 && { opacity: 0.3 }
                ]}
                disabled={lightboxIndex >= lightboxPhotos.length - 1}
                onPress={() => goToLightboxSlide(lightboxIndex + 1)}
              >
                <Ionicons name="chevron-forward" size={22} color="#ffffff" />
              </TouchableOpacity>
            </>
          )}

          {/* Pagination Dots */}
          {lightboxPhotos.length > 1 && (
            <View style={styles.lightboxDotsRow}>
              {lightboxPhotos.map((_, idx) => (
                <TouchableOpacity
                  key={`lb-dot-${idx}`}
                  onPress={() => goToLightboxSlide(idx)}
                  style={[
                    styles.lightboxDot,
                    idx === lightboxIndex && styles.lightboxDotActive
                  ]}
                />
              ))}
            </View>
          )}
        </View>
      </Modal>

      {/* INTERACTIVE STAR RATING & WRITTEN REVIEW MODAL */}
      <Modal
        visible={Boolean(ratingWorker)}
        animationType="fade"
        transparent={true}
        onRequestClose={() => setRatingWorker(null)}
      >
        <View style={styles.ratingModalOverlay}>
          <View style={styles.ratingModalCard}>
            <View style={styles.ratingModalHeader}>
              <View style={{ flex: 1, paddingRight: 8 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Ionicons name="star" size={16} color="#F59E0B" />
                  <Text style={styles.ratingModalTitle}>Rate Artisan</Text>
                </View>
                <Text style={styles.ratingModalSubtitle}>
                  {ratingWorker?.name} • {ratingWorker?.category}
                </Text>
              </View>
              <TouchableOpacity onPress={() => setRatingWorker(null)} style={{ padding: 4 }} accessibilityLabel="Close rating modal">
                <Ionicons name="close" size={18} color="#ffffff" />
              </TouchableOpacity>
            </View>

            <View style={styles.ratingModalBody}>
              {reviewError && (
                <View style={styles.authErrorBox}>
                  <Ionicons name="alert-circle-outline" size={15} color="#b91c1c" />
                  <Text style={[styles.authErrorText, { flex: 1 }]}>{reviewError}</Text>
                </View>
              )}

              {reviewSuccess ? (
                <View style={styles.ratingSuccessBox}>
                  <Ionicons name="checkmark-circle-outline" size={34} color="#10b981" />
                  <Text style={styles.ratingSuccessTitle}>Rating Submitted!</Text>
                  <Text style={styles.ratingSuccessDesc}>
                    Your genuine star rating and review have been saved to Cloud Firestore in real-time.
                  </Text>
                </View>
              ) : (
                <>
                  {/* Star Picker */}
                  <View style={styles.ratingPickerBox}>
                    <Text style={styles.ratingPickerPrompt}>
                      Tap to select your rating (1 to 5 Stars):
                    </Text>
                    <View style={styles.ratingStarsRow}>
                      {[1, 2, 3, 4, 5].map((star) => (
                        <TouchableOpacity
                          key={star}
                          style={styles.ratingStarBtn}
                          onPress={() => setStarRating(star)}
                        >
                          <Ionicons
                            name={star <= starRating ? 'star' : 'star-outline'}
                            size={28}
                            color={star <= starRating ? '#F59E0B' : '#64748b'}
                          />
                        </TouchableOpacity>
                      ))}
                    </View>
                    <Text style={styles.ratingSelectedText}>
                      {starRating === 1
                        ? '1 Star - Poor'
                        : starRating === 2
                        ? '2 Stars - Fair'
                        : starRating === 3
                        ? '3 Stars - Good'
                        : starRating === 4
                        ? '4 Stars - Very Good'
                        : '5 Stars - Excellent!'}
                    </Text>
                  </View>

                  {/* Comment Text Box */}
                  <Text style={styles.ratingInputLabel}>
                    Written Customer Review / Feedback:
                  </Text>
                  <TextInput
                    style={styles.ratingTextInput}
                    placeholder="Write your feedback about craftsmanship, punctuality, and behavior..."
                    placeholderTextColor="#9ca3af"
                    value={reviewComment}
                    onChangeText={setReviewComment}
                    multiline={true}
                    numberOfLines={3}
                  />

                  {/* Action Buttons */}
                  <View style={styles.ratingModalActions}>
                    <TouchableOpacity
                      style={styles.ratingCancelBtn}
                      onPress={() => setRatingWorker(null)}
                      disabled={submittingReview}
                    >
                      <Text style={styles.ratingCancelBtnText}>Cancel</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[
                        styles.ratingSubmitBtn,
                        submittingReview && styles.ratingSubmitBtnDisabled
                      ]}
                      onPress={handleSubmitReview}
                      disabled={submittingReview}
                    >
                      {!submittingReview && <Ionicons name="star" size={14} color="#001F3F" />}
                      <Text style={styles.ratingSubmitBtnText}>
                        {submittingReview ? 'Submitting...' : 'Submit Rating'}
                      </Text>
                    </TouchableOpacity>
                  </View>
                </>
              )}
            </View>
          </View>
        </View>
      </Modal>

      {/* NATIVE CALL & WHATSAPP GPS DISPATCH MODAL (WEB CallModal PARITY) */}
      <Modal
        visible={Boolean(callingWorker)}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setCallingWorker(null)}
      >
        {callingWorker && (() => {
          const isDriver = callingWorker.category === 'Driver';
          const isKmRate = callingWorker.pricingType === 'per_km' || callingWorker.rateUnit === '/km';
          const isDropMandatory = isDriver && isKmRate;
          const pricing = formatWorkerPricing(callingWorker);
          const pinCoords = callGpsCoords || { lat: userCoords.latitude, lng: userCoords.longitude };

          const validateCallDispatch = (): boolean => {
            if (isDriver && !callPickupLocation.trim()) {
              setCallValidationError('Please enter a Pickup Location (or tap Share My GPS Pin).');
              return false;
            }
            if (isDropMandatory && !callDropLocation.trim()) {
              setCallValidationError('Please enter a Drop Location for per-km ride booking.');
              return false;
            }
            setCallValidationError(null);
            return true;
          };

          const handleDispatchCall = () => {
            if (!validateCallDispatch()) return;
            handleCall(
              callingWorker.phone,
              callingWorker.name,
              callingWorker.category,
              callingWorker,
              callPickupLocation.trim() || userLocationName
            );
          };

          const handleDispatchWhatsApp = () => {
            if (!validateCallDispatch()) return;
            handleShareGpsWithWorker(
              callingWorker,
              callPickupLocation,
              pinCoords,
              callDropLocation
            );
          };

          const handleDispatchShareSummary = async () => {
            const mapsLink = `https://www.google.com/maps/search/?api=1&query=${pinCoords.lat.toFixed(5)},${pinCoords.lng.toFixed(5)}`;
            const summary = isDriver
              ? `Quick Karya Driver Booking\nDriver: ${callingWorker.name} (${callingWorker.phone})\nPickup: ${callPickupLocation.trim() || userLocationName}\nDrop: ${callDropLocation.trim() || 'Flexible'}\nCustomer: ${currentUser?.name || 'Customer'}\nMap Pin: ${mapsLink}`
              : `Quick Karya Artisan Contact\nArtisan: ${callingWorker.name} (${callingWorker.category})\nPhone: ${callingWorker.phone}\nLocation: ${callPickupLocation.trim() || userLocationName}\nCustomer: ${currentUser?.name || 'Customer'}\nMap Pin: ${mapsLink}`;
            try {
              await Share.share({ message: summary });
            } catch {
              Alert.alert('Dispatch Details', summary);
            }
          };

          return (
            <View style={styles.nativeModalBackdrop}>
              <View style={styles.nativeDispatchCard}>
                {/* Header */}
                <View style={styles.nativeDispatchHeader}>
                  <View style={{ flex: 1, paddingRight: 12 }}>
                    <Text style={styles.nativeDispatchName} numberOfLines={1}>
                      {callingWorker.name}
                    </Text>
                    <Text style={styles.nativeDispatchSub} numberOfLines={1}>
                      {callingWorker.category}
                      {pricing.vehicleBadge ? ` • ${pricing.vehicleBadge}` : ''}
                    </Text>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 3 }}>
                      <Ionicons name="location-outline" size={12} color="#cbd5e1" />
                      <Text style={[styles.nativeDispatchLoc, { marginTop: 0, flexShrink: 1 }]} numberOfLines={1}>
                        {callingWorker.city}{callingWorker.state ? `, ${callingWorker.state}` : ''} • {formatDistance(callingWorker.distanceKm)}
                      </Text>
                    </View>
                  </View>
                  <TouchableOpacity
                    style={styles.nativeDispatchCloseBtn}
                    onPress={() => setCallingWorker(null)}
                    accessibilityLabel="Close dispatch modal"
                  >
                    <Ionicons name="close" size={17} color="#ffffff" />
                  </TouchableOpacity>
                </View>

                <View style={styles.nativeCallerIdStrip}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                    <Ionicons name="shield-checkmark-outline" size={13} color="#FFD700" />
                    <Text style={styles.nativeCallerIdText}>Caller ID: Quick Karya</Text>
                  </View>
                  <Text style={styles.nativeCallerIdSub}>Direct Free Contact</Text>
                </View>

                {activeCallAlert && (
                  <View style={[styles.inAppCallAlertBanner, { marginHorizontal: 14, marginTop: 10, borderRadius: 12, borderWidth: 1.5, borderColor: '#FFA500' }]}>
                    <View style={styles.inAppCallAlertIconBadge}>
                      <Ionicons name={activeCallAlert.icon || 'call-outline'} size={18} color="#001F3F" />
                    </View>
                    <View style={styles.inAppCallAlertContent}>
                      <Text style={styles.inAppCallAlertTitle}>
                        {activeCallAlert.title || `Calling ${activeCallAlert.workerName}`}
                      </Text>
                      <Text style={styles.inAppCallAlertDesc}>
                        {activeCallAlert.message || 'Incoming Quick Karya service alert sent to artisan!'}
                      </Text>
                    </View>
                  </View>
                )}

                <ScrollView style={{ maxHeight: 420 }} contentContainerStyle={{ padding: 14, gap: 12 }} keyboardShouldPersistTaps="handled">
                  {/* Job Site / Pickup Address + Live GPS Pin */}
                  <View style={styles.nativeDispatchBox}>
                    <View style={styles.nativeDispatchBoxTop}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, flex: 1, marginRight: 6 }}>
                        <Ionicons name="location-outline" size={13} color="#FFD700" />
                        <Text style={[styles.nativeDispatchBoxLabel, { marginRight: 0 }]} numberOfLines={1}>
                          {isDriver ? 'Pickup Location *' : 'Job Site Address / GPS Pin'}
                        </Text>
                      </View>
                      <TouchableOpacity
                        style={styles.nativeDetectGpsBtn}
                        onPress={handleCallModalDetectGps}
                        disabled={callLocatingGps}
                      >
                        <Ionicons name="locate-outline" size={13} color="#001F3F" />
                        <Text style={styles.nativeDetectGpsBtnText}>
                          {callLocatingGps ? 'Detecting...' : 'Share My GPS Pin'}
                        </Text>
                      </TouchableOpacity>
                    </View>

                    <TextInput
                      style={styles.nativeDispatchInput}
                      value={callPickupLocation}
                      onChangeText={(t) => {
                        setCallPickupLocation(t);
                        if (callValidationError) setCallValidationError(null);
                      }}
                      placeholder="Enter house/shop address or landmark..."
                      placeholderTextColor="#64748b"
                    />

                    {isDriver && (
                      <View style={{ marginTop: 8 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                          <Ionicons name="navigate-outline" size={13} color="#FFD700" />
                          <Text style={styles.nativeDispatchBoxLabel}>
                            Drop Location {isDropMandatory ? '*' : '(Optional)'}
                          </Text>
                        </View>
                        <TextInput
                          style={[styles.nativeDispatchInput, { marginTop: 4 }]}
                          value={callDropLocation}
                          onChangeText={(t) => {
                            setCallDropLocation(t);
                            if (callValidationError) setCallValidationError(null);
                          }}
                          placeholder="Enter destination / drop landmark..."
                          placeholderTextColor="#64748b"
                        />
                      </View>
                    )}

                    <TouchableOpacity
                      style={styles.nativeMapPinRow}
                      onPress={() => Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${pinCoords.lat.toFixed(5)},${pinCoords.lng.toFixed(5)}`).catch(() => {})}
                    >
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, flex: 1, marginRight: 8 }}>
                        <Ionicons name="location-outline" size={13} color="#fde68a" />
                        <Text style={[styles.nativeMapPinCoord, { marginRight: 0 }]} numberOfLines={1}>
                          GPS: {pinCoords.lat.toFixed(4)}, {pinCoords.lng.toFixed(4)}
                        </Text>
                      </View>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
                        <Text style={styles.nativeMapPinLink}>Open Map</Text>
                        <Ionicons name="open-outline" size={12} color="#FFA500" />
                      </View>
                    </TouchableOpacity>
                  </View>

                  {callValidationError && (
                    <View style={styles.authErrorBox}>
                      <Ionicons name="alert-circle-outline" size={15} color="#b91c1c" />
                      <Text style={[styles.authErrorText, { flex: 1 }]}>{callValidationError}</Text>
                    </View>
                  )}

                  {/* Phone Number Highlight Box */}
                  <View style={styles.nativePhoneBox}>
                    <Text style={styles.nativePhoneLabel}>
                      {isDriver ? 'DRIVER DIRECT PHONE' : 'ARTISAN DIRECT CONTACT'}
                    </Text>
                    <Text style={styles.nativePhoneValue}>{callingWorker.phone}</Text>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 3 }}>
                      <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: '#34d399' }} />
                      <Text style={[styles.nativePhoneAvail, { marginTop: 0 }]}>Available for immediate dispatch</Text>
                    </View>
                  </View>

                  {/* Concise Safety Notice Before Call */}
                  <View style={styles.nativeCallSafetyBox}>
                    <Ionicons name="shield-outline" size={13} color="#FFA500" style={{ marginTop: 1 }} />
                    <Text style={styles.nativeSafetyNoticeText}>{SAFETY_NOTICE_SHORT}</Text>
                  </View>

                  {/* Primary Call Now Action */}
                  <TouchableOpacity
                    style={styles.nativePrimaryCallBtn}
                    onPress={handleDispatchCall}
                    activeOpacity={0.85}
                  >
                    <Ionicons name="call-outline" size={17} color="#001F3F" />
                    <Text style={styles.nativePrimaryCallBtnText}>
                      {isDriver ? 'Call Driver Now' : `Call ${callingWorker.name.split(' ')[0]} Now`}
                    </Text>
                  </TouchableOpacity>

                  {/* WhatsApp + Share Details */}
                  <View style={{ flexDirection: 'row', gap: 10 }}>
                    <TouchableOpacity
                      style={styles.nativeWhatsappBtn}
                      onPress={handleDispatchWhatsApp}
                    >
                      <Ionicons name="logo-whatsapp" size={15} color="#6ee7b7" />
                      <Text style={styles.nativeWhatsappBtnText}>WhatsApp GPS</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.nativeShareDetailsBtn}
                      onPress={handleDispatchShareSummary}
                    >
                      <Ionicons name="share-social-outline" size={15} color="#e2e8f0" />
                      <Text style={styles.nativeShareDetailsBtnText}>Share Details</Text>
                    </TouchableOpacity>
                  </View>
                </ScrollView>
              </View>
            </View>
          );
        })()}
      </Modal>

      {/* LOCATION SWITCHER MODAL (WEB LocationModal PARITY) */}
      <Modal
        visible={isLocationModalOpen}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setIsLocationModalOpen(false)}
      >
        <View style={styles.nativeModalBackdrop}>
          <View style={styles.nativeLocationCard}>
            <View style={styles.nativeLocationHeader}>
              <View style={{ flex: 1, paddingRight: 8 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Ionicons name="location-outline" size={17} color="#FFA500" />
                  <Text style={styles.nativeLocationTitle}>Select Your Location</Text>
                </View>
                <Text style={styles.nativeLocationSub}>
                  Find nearest artisans with live GPS distance sorting
                </Text>
              </View>
              <TouchableOpacity
                style={styles.nativeDispatchCloseBtn}
                onPress={() => setIsLocationModalOpen(false)}
                accessibilityLabel="Close location modal"
              >
                <Ionicons name="close" size={17} color="#ffffff" />
              </TouchableOpacity>
            </View>

            <ScrollView style={{ maxHeight: 460 }} contentContainerStyle={{ padding: 14, gap: 12 }} keyboardShouldPersistTaps="handled">
              {/* Live GPS Button */}
              <TouchableOpacity
                style={styles.nativeLiveGpsCard}
                onPress={() => {
                  setIsLiveGpsMode(true);
                  requestDeviceLocation();
                  setIsLocationModalOpen(false);
                }}
              >
                <View style={styles.nativeLiveGpsIconBox}>
                  <Ionicons name="compass-outline" size={20} color="#FFA500" />
                </View>
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Text style={styles.nativeLiveGpsTitle}>Use Live Device GPS</Text>
                    {isLiveGpsMode && (
                      <View style={styles.nativeLiveBadge}>
                        <Text style={styles.nativeLiveBadgeText}>ACTIVE</Text>
                      </View>
                    )}
                  </View>
                  <Text style={styles.nativeLiveGpsSub}>
                    Detect current latitude/longitude &amp; pincode automatically
                  </Text>
                </View>
              </TouchableOpacity>

              {/* Search City or Pincode */}
              <View style={{ gap: 6 }}>
                <Text style={styles.nativeLocInputLabel}>Search City, District or Pincode</Text>
                <View style={styles.nativeLocSearchRow}>
                  <TextInput
                    style={styles.nativeLocSearchInput}
                    placeholder="e.g., Agartala, Tripura or 799001"
                    placeholderTextColor="#64748b"
                    value={locationSearchInput}
                    onChangeText={setLocationSearchInput}
                    onSubmitEditing={handleSearchCustomLocation}
                  />
                  <TouchableOpacity
                    style={styles.nativeLocSearchBtn}
                    onPress={handleSearchCustomLocation}
                  >
                    <Text style={styles.nativeLocSearchBtnText}>Search</Text>
                  </TouchableOpacity>
                </View>
              </View>

              {/* Preset Popular Hubs */}
              <Text style={styles.nativeLocSectionLabel}>POPULAR SERVICE REGIONS</Text>
              <View style={{ gap: 8 }}>
                {KNOWN_LOCATIONS.map((loc) => {
                  const isSel = !isLiveGpsMode && regCity.toLowerCase() === loc.city.toLowerCase();
                  return (
                    <TouchableOpacity
                      key={loc.city}
                      style={[
                        styles.nativeLocPresetItem,
                        isSel && styles.nativeLocPresetItemActive
                      ]}
                      onPress={() => handleSelectPresetLocation(loc)}
                    >
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7, flex: 1, paddingRight: 8 }}>
                        <Ionicons
                          name="location-outline"
                          size={14}
                          color={isSel ? '#FFD700' : '#94a3b8'}
                        />
                        <Text
                          style={[styles.nativeLocPresetText, isSel && styles.nativeLocPresetTextActive, { flexShrink: 1 }]}
                          numberOfLines={1}
                        >
                          {loc.city}, {loc.state} ({loc.pincode})
                        </Text>
                      </View>
                      {isSel && <Ionicons name="checkmark" size={16} color="#FFA500" />}
                    </TouchableOpacity>
                  );
                })}
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* INTERACTIVE PROFILE PHOTO CROP, ZOOM & FRAMING MODAL */}
      <Modal
        visible={isCropModalOpen && Boolean(cropSourceUri)}
        animationType="fade"
        transparent={true}
        onRequestClose={() => setIsCropModalOpen(false)}
      >
        <View style={styles.cropModalOverlay}>
          <View style={styles.cropModalCard}>
            <View style={styles.cropModalHeader}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Ionicons name="crop-outline" size={16} color="#FFD700" />
                <Text style={styles.cropModalTitle}>Adjust Profile Picture</Text>
              </View>
              <TouchableOpacity
                onPress={() => setIsCropModalOpen(false)}
                style={styles.nativeDispatchCloseBtn}
                accessibilityLabel="Close crop modal"
              >
                <Ionicons name="close" size={17} color="#ffffff" />
              </TouchableOpacity>
            </View>

            <View style={styles.cropModalBody}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                <Ionicons name="move-outline" size={14} color="#cbd5e1" />
                <Text style={styles.cropModalHint}>
                  Drag photo to frame face inside the golden circle
                </Text>
              </View>

              {/* 240x240 Interactive Viewport with Circular Ring Mask */}
              <View style={styles.cropViewport} {...cropPanResponder.panHandlers}>
                {cropSourceUri && (
                  <AnimatedView
                    style={{
                      width: 240,
                      height: 240,
                      alignItems: 'center',
                      justifyContent: 'center',
                      transform: [
                        { translateX: cropOffset.x },
                        { translateY: cropOffset.y },
                        { rotate: `${cropRotation}deg` },
                        { scale: cropZoom }
                      ]
                    }}
                  >
                    <Image
                      source={{ uri: cropSourceUri }}
                      style={{ width: 240, height: 240 }}
                      resizeMode="cover"
                    />
                  </AnimatedView>
                )}

                {/* Golden Circular Ring Overlay */}
                <View pointerEvents="none" style={styles.cropMaskOverlay}>
                  <View style={styles.cropGoldenRing} />
                </View>

                <View style={styles.cropStatusPill}>
                  <Text style={styles.cropStatusText}>
                    {Math.round(cropZoom * 100)}% • {cropRotation}°
                  </Text>
                </View>
              </View>

              {/* Zoom Step Controls */}
              <View style={styles.cropControlsRow}>
                <TouchableOpacity
                  style={styles.cropControlBtn}
                  onPress={() => setCropZoom((z) => Math.max(1, Math.round((z - 0.2) * 10) / 10))}
                >
                  <Ionicons name="remove-outline" size={15} color="#fbbf24" />
                  <Text style={styles.cropControlBtnText}>Zoom Out</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.cropControlBtn}
                  onPress={() => setCropZoom((z) => Math.min(3, Math.round((z + 0.2) * 10) / 10))}
                >
                  <Ionicons name="add-outline" size={15} color="#fbbf24" />
                  <Text style={styles.cropControlBtnText}>Zoom In</Text>
                </TouchableOpacity>
              </View>

              {/* Rotate & Reset Controls */}
              <View style={styles.cropControlsRow}>
                <TouchableOpacity
                  style={styles.cropControlBtn}
                  onPress={() => setCropRotation((r) => (r + 90) % 360)}
                >
                  <Ionicons name="refresh-outline" size={15} color="#fbbf24" />
                  <Text style={styles.cropControlBtnText}>Rotate 90°</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.cropControlBtn}
                  onPress={() => {
                    setCropZoom(1);
                    setCropRotation(0);
                    cropOffsetRef.current = { x: 0, y: 0 };
                    setCropOffset({ x: 0, y: 0 });
                  }}
                >
                  <Ionicons name="arrow-undo-outline" size={15} color="#fbbf24" />
                  <Text style={styles.cropControlBtnText}>Reset View</Text>
                </TouchableOpacity>
              </View>
            </View>

            <View style={styles.cropFooterRow}>
              <TouchableOpacity
                style={styles.cropCancelBtn}
                onPress={() => setIsCropModalOpen(false)}
              >
                <Text style={styles.cropCancelBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.cropApplyBtn}
                onPress={() => {
                  if (cropSourceUri) {
                    applyCroppedPhoto(cropSourceUri);
                  }
                  setIsCropModalOpen(false);
                }}
              >
                <Ionicons name="checkmark-circle-outline" size={16} color="#001F3F" />
                <Text style={styles.cropApplyBtnText}>Apply Photo</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* TERMS & CONDITIONS / SAFETY DISCLAIMER / PRIVACY POLICY MODAL */}
      <Modal
        visible={legalModalType !== null && !(isAuthModalOpen && !currentUser)}
        animationType="fade"
        transparent={true}
        onRequestClose={() => setLegalModalType(null)}
      >
        {renderLegalModalContent(false)}
      </Modal>
    </SafeAreaView>
  </SafeAreaProvider>
);
}

interface RootErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

class RootErrorBoundary extends React.Component<
  { children: React.ReactNode },
  RootErrorBoundaryState
> {
  state: RootErrorBoundaryState = { hasError: false, errorMessage: '' };

  constructor(props: { children: React.ReactNode }) {
    super(props);
  }

  static getDerivedStateFromError(error: Error): RootErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'Unexpected startup exception occurred.'
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.warn('Quick Karya RootErrorBoundary caught error:', error, info);
  }

  handleRetry = () => {
    (this as any).setState({ hasError: false, errorMessage: '' });
  };

  render() {
    if (this.state.hasError) {
      return (
        <SafeAreaProvider>
          <SafeAreaView style={styles.errorBoundaryContainer} edges={['top', 'bottom', 'left', 'right']}>
            <StatusBar style="light" backgroundColor="#0B192C" translucent={false} />
            <View style={styles.errorBoundaryCard}>
              <Ionicons name="alert-circle-outline" size={38} color="#FFA500" style={{ marginBottom: 12 }} />
              <Text style={styles.errorBoundaryTitle}>Quick Karya Recovery</Text>
              <Text style={styles.errorBoundaryMsg}>
                Something unexpected happened while opening this screen. Your saved data is safe.
              </Text>
              {this.state.errorMessage ? (
                <Text style={styles.errorBoundaryDetail} numberOfLines={3}>
                  {this.state.errorMessage}
                </Text>
              ) : null}
              <TouchableOpacity
                style={styles.errorBoundaryBtn}
                onPress={this.handleRetry}
                activeOpacity={0.85}
              >
                <Text style={styles.errorBoundaryBtnText}>Retry & Continue</Text>
              </TouchableOpacity>
            </View>
          </SafeAreaView>
        </SafeAreaProvider>
      );
    }
    return (this as any).props.children;
  }
}

export default function App() {
  if (Platform.OS === 'web') {
    try {
      // Lazy-load web-only app bundle so Android Hermes never evaluates browser DOM modules at startup
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const WebAppModule = require('./src/App');
      const WebApp = WebAppModule?.default || WebAppModule;
      if (WebApp) {
        return (
          <RootErrorBoundary>
            <WebApp />
          </RootErrorBoundary>
        );
      }
    } catch (err) {
      console.warn('WebApp load fallback to NativeApp:', err);
    }
  }
  return (
    <RootErrorBoundary>
      <NativeApp />
    </RootErrorBoundary>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#001F3F'
  },
  tabScreenWrapper: {
    flex: 1,
    backgroundColor: '#001F3F'
  },
  instaHeaderBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#001933',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 165, 0, 0.25)'
  },
  instaHeaderLeftBtn: {
    paddingVertical: 4,
    paddingHorizontal: 8
  },
  instaHeaderBackText: {
    color: '#FFD700',
    fontSize: 15,
    fontWeight: '600'
  },
  instaHeaderTitle: {
    color: '#ffffff',
    fontSize: 17,
    fontWeight: '700',
    letterSpacing: 0.3
  },
  profileHeaderSettingsBtn: {
    backgroundColor: '#002b54',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(255, 165, 0, 0.4)',
    alignItems: 'center',
    justifyContent: 'center'
  },
  profileHeaderSettingsIcon: {
    fontSize: 14,
    color: '#FFD700'
  },
  splashFullScreen: {
    flex: 1,
    backgroundColor: '#001F3F',
    justifyContent: 'center',
    alignItems: 'center'
  },
  splashContent: {
    alignItems: 'center',
    paddingHorizontal: 32
  },
  splashEmblemRing: {
    width: 140,
    height: 140,
    borderRadius: 70,
    borderWidth: 3,
    borderColor: '#FFA500',
    backgroundColor: '#00162e',
    overflow: 'hidden',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 20,
    shadowColor: '#FFA500',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 10,
    elevation: 8
  },
  splashEmblemImg: {
    width: 134,
    height: 134,
    borderRadius: 67
  },
  splashTitle: {
    fontSize: 32,
    fontWeight: '900',
    color: '#ffffff',
    letterSpacing: 1,
    marginBottom: 6
  },
  splashSubtitle: {
    fontSize: 12,
    fontWeight: '800',
    color: '#FFD700',
    letterSpacing: 2,
    textAlign: 'center'
  },
  splashDivider: {
    width: 60,
    height: 3,
    backgroundColor: '#FFA500',
    borderRadius: 2,
    marginVertical: 14
  },
  splashTagline: {
    fontSize: 12,
    color: '#94a3b8',
    textAlign: 'center',
    marginBottom: 24,
    fontWeight: '500'
  },
  splashLoader: {
    marginTop: 8
  },
  bodyFlex: {
    flex: 1
  },
  topEmergencyStrip: {
    backgroundColor: '#00162e',
    paddingHorizontal: 16,
    paddingVertical: 6,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 165, 0, 0.2)'
  },
  dotRow: {
    flexDirection: 'row',
    alignItems: 'center'
  },
  greenDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#34d399',
    marginRight: 6
  },
  topStripText: {
    color: '#cbd5e1',
    fontSize: 11,
    fontWeight: '500'
  },
  sosButton: {
    backgroundColor: 'rgba(245, 158, 11, 0.25)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.5)'
  },
  sosText: {
    color: '#fbbf24',
    fontSize: 11,
    fontWeight: 'bold'
  },
  header: {
    backgroundColor: '#001F3F',
    paddingHorizontal: 14,
    paddingVertical: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
    overflow: 'hidden',
    borderBottomWidth: 1,
    borderBottomColor: '#0a2e5c'
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 0
  },
  logoBadge: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: '#001F3F',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 10,
    borderWidth: 1.5,
    borderColor: '#FFA500',
    overflow: 'hidden'
  },
  headerLogoImg: {
    width: 36,
    height: 36,
    borderRadius: 8
  },
  authLogoImg: {
    width: 66,
    height: 66,
    borderRadius: 18
  },
  logoBadgeText: {
    color: '#ffffff',
    fontWeight: '900',
    fontSize: 17
  },
  brandTitle: {
    color: '#ffffff',
    fontSize: 18,
    fontWeight: '900',
    letterSpacing: -0.5
  },
  brandSubtitle: {
    color: '#FFD700',
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 0.8
  },
  locationPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    flexShrink: 1,
    minWidth: 0,
    maxWidth: '46%',
    backgroundColor: '#0a2e5c',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#1e4d8c'
  },
  locationPillText: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '700'
  },
  searchContainer: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: '#001F3F'
  },
  searchInput: {
    backgroundColor: '#00162e',
    color: '#ffffff',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 8,
    fontSize: 13,
    borderWidth: 1,
    borderColor: '#0a2e5c'
  },
  categoryContainer: {
    backgroundColor: '#001F3F',
    paddingBottom: 10
  },
  categoryScroll: {
    paddingHorizontal: 16
  },
  categoryPill: {
    backgroundColor: '#0a2e5c',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    marginRight: 8,
    borderWidth: 1,
    borderColor: '#1e4d8c'
  },
  categoryPillActive: {
    backgroundColor: '#FFA500',
    borderColor: '#FFD700'
  },
  categoryPillText: {
    color: '#cbd5e1',
    fontSize: 12,
    fontWeight: '600'
  },
  categoryPillTextActive: {
    color: '#001F3F',
    fontWeight: '900'
  },
  listContainer: {
    flex: 1,
    backgroundColor: '#f3f4f6'
  },
  listContent: {
    padding: 14,
    paddingBottom: 90
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#374151',
    textTransform: 'uppercase',
    letterSpacing: 0.5
  },
  resetFilterText: {
    fontSize: 12,
    color: '#FFA500',
    fontWeight: '700'
  },

  /* EMPTY STATE */
  emptyCard: {
    backgroundColor: '#ffffff',
    borderRadius: 18,
    padding: 24,
    alignItems: 'center',
    marginTop: 20,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 3,
    elevation: 2
  },
  emptyIconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#FFF8E7',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 12
  },
  emptyIconText: {
    fontSize: 28
  },
  emptyTitle: {
    fontSize: 17,
    fontWeight: 'bold',
    color: '#111827',
    marginBottom: 6
  },
  emptySubtitle: {
    fontSize: 12,
    color: '#6b7280',
    textAlign: 'center',
    lineHeight: 18,
    marginBottom: 16
  },
  emptyButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#FFA500',
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 12
  },
  emptyButtonText: {
    color: '#001F3F',
    fontWeight: 'bold',
    fontSize: 13
  },
  quickTradeWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
    marginBottom: 16
  },
  quickTradeChip: {
    backgroundColor: '#FFF9E6',
    borderWidth: 1,
    borderColor: '#FFE082',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12
  },
  quickTradeChipText: {
    color: '#001F3F',
    fontSize: 11,
    fontWeight: '700'
  },

  /* COMPACT WORKER CARD STYLES (3–4 CARDS PER SCREEN) */
  workerCard: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: 'rgba(6, 78, 59, 0.14)',
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 3,
    elevation: 2
  },
  workerCardEmergency: {
    borderColor: '#f59e0b',
    borderWidth: 1.5,
    backgroundColor: '#fffdfa'
  },
  cardEmergencyTopBanner: {
    backgroundColor: '#d97706',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 2
  },
  cardEmergencyBannerText: {
    color: '#ffffff',
    fontSize: 9,
    fontWeight: 'bold',
    letterSpacing: 0.4
  },
  cardEmergencyOnCallBadge: {
    backgroundColor: 'rgba(255, 255, 255, 0.25)',
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 4
  },
  cardEmergencyOnCallText: {
    color: '#ffffff',
    fontSize: 8,
    fontWeight: 'bold'
  },
  cardBody: {
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 6
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10
  },
  avatarContainer: {
    position: 'relative',
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 2,
    borderColor: '#FFA500',
    backgroundColor: '#001F3F',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    elevation: 2
  },
  avatarImg: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#001F3F'
  },
  avatarInitialBox: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#001F3F',
    justifyContent: 'center',
    alignItems: 'center'
  },
  avatarInitialText: {
    color: '#FFD700',
    fontSize: 15,
    fontWeight: 'bold'
  },
  cardDetailsCol: {
    flex: 1
  },
  cardNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6
  },
  cardNameLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5
  },
  cardWorkerName: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#111827',
    flexShrink: 1
  },
  cardVerifiedBadge: {
    backgroundColor: '#FFF8E7',
    borderWidth: 1,
    borderColor: '#FFE082',
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 8
  },
  cardVerifiedBadgeText: {
    fontSize: 9,
    fontWeight: '800',
    color: '#B45309'
  },
  cardSubLineText: {
    fontSize: 11,
    color: '#4b5563',
    marginTop: 1
  },
  cardSubDetailsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 4,
    marginTop: 2
  },
  cardCategoryText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#B45309'
  },
  cardDot: {
    color: '#9ca3af',
    fontSize: 11
  },
  cardExpText: {
    fontSize: 11,
    color: '#4b5563'
  },
  cardLocationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'nowrap',
    gap: 5,
    marginTop: 2
  },
  cardLocationText: {
    fontSize: 10.5,
    color: '#4b5563',
    fontWeight: '500',
    flexShrink: 1
  },
  distanceBadge: {
    backgroundColor: '#FFF8E7',
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 5,
    borderWidth: 0.5,
    borderColor: '#FFE082'
  },
  distanceBadgeText: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#001F3F'
  },
  cardPortfolioPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#eff6ff',
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 5,
    borderWidth: 0.5,
    borderColor: '#bfdbfe'
  },
  cardPortfolioPillText: {
    fontSize: 9.5,
    fontWeight: '700',
    color: '#1e3a8a'
  },
  cardStatsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: '#f3f4f6'
  },
  cardRatingBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#fffbeb',
    borderWidth: 1,
    borderColor: '#fde68a',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6
  },
  cardRatingText: {
    fontSize: 10.5,
    fontWeight: 'bold',
    color: '#92400e'
  },
  cardReviewCountText: {
    fontSize: 10,
    color: '#b45309'
  },
  cardAvailabilityBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#FFF8E7',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6
  },
  availableDotSmall: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#10b981'
  },
  cardAvailabilityText: {
    fontSize: 10,
    fontWeight: '600',
    color: '#001F3F'
  },
  skillsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6
  },
  skillTag: {
    backgroundColor: '#f3f4f6',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6
  },
  skillTagText: {
    fontSize: 10,
    color: '#4b5563'
  },
  skillTagMore: {
    paddingHorizontal: 4,
    paddingVertical: 3
  },
  skillTagMoreText: {
    fontSize: 10,
    color: '#9ca3af'
  },
  callNowButton: {
    backgroundColor: '#001F3F',
    borderRadius: 12,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2
  },
  callNowButtonEmergency: {
    backgroundColor: '#b45309'
  },
  callNowButtonIcon: {
    fontSize: 14
  },
  callNowButtonText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: 'bold'
  },

  /* CATEGORIES VIEW STYLES */
  categoriesBanner: {
    backgroundColor: '#001F3F',
    borderRadius: 14,
    padding: 16,
    marginBottom: 14
  },
  categoriesBannerTitle: {
    color: '#ffffff',
    fontSize: 17,
    fontWeight: 'bold'
  },
  categoriesBannerSubtitle: {
    color: '#FFD700',
    fontSize: 12,
    marginTop: 4
  },
  emergencyCard: {
    backgroundColor: '#fffbeb',
    borderRadius: 16,
    padding: 16,
    borderWidth: 2,
    borderColor: '#f59e0b',
    marginBottom: 16
  },
  emergencyCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6
  },
  emergencyBadge: {
    backgroundColor: '#081B33',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 12
  },
  emergencyBadgeText: {
    color: '#F5B800',
    fontSize: 10,
    fontWeight: 'bold'
  },
  emergencyStatusText: {
    fontSize: 11,
    color: '#081B33',
    fontWeight: '600'
  },
  emergencyTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#081B33'
  },
  emergencyHindiTitle: {
    fontSize: 12,
    color: '#b45309',
    fontWeight: '600',
    marginBottom: 6
  },
  emergencyDescription: {
    fontSize: 12,
    color: '#374151',
    lineHeight: 18,
    marginBottom: 12
  },
  emergencyFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: '#fde68a',
    paddingTop: 10
  },
  emergencyTeamCount: {
    fontSize: 11,
    fontWeight: '600',
    color: '#081B33'
  },
  emergencyActionBtn: {
    backgroundColor: '#081B33',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8
  },
  emergencyActionBtnText: {
    color: '#F5B800',
    fontWeight: 'bold',
    fontSize: 11
  },
  categoriesSectionLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#6b7280',
    marginBottom: 10,
    letterSpacing: 0.5
  },
  categoryCard: {
    backgroundColor: '#ffffff',
    borderRadius: 14,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#e5e7eb'
  },
  categoryCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8
  },
  categoryIconSquare: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: '#FFF8E7',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 10
  },
  categoryIconEmoji: {
    fontSize: 20
  },
  categoryCardInfo: {
    flex: 1
  },
  categoryCardName: {
    fontSize: 15,
    fontWeight: '700',
    color: '#111827'
  },
  categoryCardHindi: {
    fontSize: 11,
    color: '#FFA500',
    fontWeight: '500'
  },
  categoryCountBadge: {
    backgroundColor: '#FFF8E7',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10
  },
  categoryCountBadgeText: {
    color: '#FFA500',
    fontSize: 11,
    fontWeight: '600'
  },
  categoryCardDesc: {
    fontSize: 12,
    color: '#6b7280',
    lineHeight: 17,
    marginBottom: 10
  },
  categoryCardBottom: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: '#f3f4f6',
    paddingTop: 8
  },
  categoryAvgRate: {
    fontSize: 11,
    color: '#6b7280'
  },
  categoryCardAction: {
    fontSize: 12,
    fontWeight: '700',
    color: '#FFA500'
  },

  /* REGISTRATION & ONBOARDING STYLES */
  formCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#e5e7eb'
  },
  formHeader: {
    backgroundColor: '#001F3F',
    borderRadius: 12,
    padding: 14,
    marginBottom: 16
  },
  formHeaderTitle: {
    color: '#ffffff',
    fontSize: 17,
    fontWeight: 'bold'
  },
  formHeaderSubtitle: {
    color: '#FFD700',
    fontSize: 11,
    marginTop: 4
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#374151',
    marginTop: 12,
    marginBottom: 6
  },
  photoPreviewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#FFF8E7',
    padding: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#FFE082'
  },
  photoPreviewImg: {
    width: 60,
    height: 60,
    borderRadius: 14
  },
  photoPreviewActions: {
    flex: 1
  },
  photoAttachedText: {
    fontSize: 12,
    fontWeight: 'bold',
    color: '#001F3F'
  },
  photoButtonRow: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 6
  },
  photoActionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 4,
    paddingHorizontal: 8,
    backgroundColor: '#ffffff',
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#FFE082'
  },
  photoActionButtonText: {
    fontSize: 11,
    color: '#001F3F',
    fontWeight: 'bold'
  },
  photoActionRemove: {
    paddingVertical: 4,
    paddingHorizontal: 8
  },
  photoActionRemoveText: {
    fontSize: 11,
    color: '#dc2626',
    fontWeight: '600'
  },
  photoPickerBox: {
    backgroundColor: '#f9fafb',
    borderRadius: 12,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: '#d1d5db',
    padding: 12,
    alignItems: 'center',
    gap: 8
  },
  pickerButtonsRow: {
    flexDirection: 'row',
    gap: 10,
    width: '100%'
  },
  pickerBtn: {
    flex: 1,
    flexDirection: 'row',
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#FFE082',
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6
  },
  pickerBtnText: {
    fontSize: 12,
    fontWeight: 'bold',
    color: '#001F3F'
  },
  sampleAvatarLabel: {
    fontSize: 10,
    color: '#9ca3af',
    marginTop: 4
  },
  sampleAvatarsRow: {
    flexDirection: 'row',
    gap: 10
  },
  sampleAvatarThumbBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#d1d5db'
  },
  sampleAvatarThumb: {
    width: '100%',
    height: '100%'
  },
  formInput: {
    backgroundColor: '#f9fafb',
    borderWidth: 1,
    borderColor: '#d1d5db',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13,
    color: '#111827'
  },
  categoryLabelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6
  },
  inputLabelNoMargin: {
    fontSize: 12,
    fontWeight: 'bold',
    color: '#374151'
  },
  categoryScrollIndicatorHint: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fffbeb',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#fde68a'
  },
  scrollIndicatorDots: {
    fontSize: 10,
    color: '#b45309',
    fontWeight: 'bold',
    letterSpacing: 1.5,
    marginRight: 3
  },
  scrollIndicatorArrow: {
    fontSize: 12,
    color: '#b45309',
    fontWeight: 'bold',
    marginRight: 4
  },
  scrollIndicatorLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: '#92400e'
  },
  categoryScrollContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8
  },
  categoryChipScroll: {
    flex: 1
  },
  categoryChipScrollContent: {
    paddingRight: 6,
    alignItems: 'center'
  },
  categoryChip: {
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: 18,
    marginRight: 6,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2
  },
  categoryChipUnselected: {
    backgroundColor: '#0a2e5c',
    borderWidth: 1.5,
    borderColor: '#1e4d8c'
  },
  categoryChipActive: {
    backgroundColor: '#FFA500',
    borderWidth: 1.5,
    borderColor: '#FFD700'
  },
  categoryChipText: {
    fontSize: 11,
    fontWeight: '700'
  },
  categoryChipTextUnselected: {
    color: '#cbd5e1'
  },
  categoryChipTextActive: {
    color: '#001F3F'
  },
  categoryTickIcon: {
    width: 15,
    height: 15,
    borderRadius: 8,
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 5
  },
  categoryTickIconText: {
    color: '#001F3F',
    fontSize: 10,
    fontWeight: '900',
    lineHeight: 12
  },
  categoryRightArrowBtn: {
    backgroundColor: '#fffbeb',
    borderWidth: 1.5,
    borderColor: '#fcd34d',
    paddingHorizontal: 7,
    paddingVertical: 6,
    borderRadius: 14,
    marginLeft: 4,
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 2,
    shadowColor: '#d97706',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.15,
    shadowRadius: 2
  },
  categoryRightArrowInner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center'
  },
  categoryRightArrowDots: {
    fontSize: 9,
    fontWeight: 'bold',
    color: '#b45309',
    letterSpacing: 1,
    marginRight: 2
  },
  categoryRightArrowText: {
    fontSize: 13,
    fontWeight: 'bold',
    color: '#92400e'
  },
  twoColumnRow: {
    flexDirection: 'row',
    gap: 10
  },
  columnHalf: {
    flex: 1
  },
  dropdownTrigger: {
    backgroundColor: '#f9fafb',
    borderWidth: 1,
    borderColor: '#d1d5db',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    justifyContent: 'center'
  },
  dropdownTriggerText: {
    fontSize: 13,
    color: '#111827',
    fontWeight: '600'
  },
  submitButton: {
    flexDirection: 'row',
    backgroundColor: '#FFA500',
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 18
  },
  submitButtonText: {
    color: '#001F3F',
    fontSize: 14,
    fontWeight: 'bold'
  },

  /* MODALS */
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'flex-end'
  },
  modalContent: {
    backgroundColor: '#0B192C',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderWidth: 1,
    borderColor: '#0a2e5c',
    maxHeight: '70%',
    padding: 16
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#0a2e5c'
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#ffffff'
  },
  modalCloseText: {
    fontSize: 14,
    color: '#FFA500',
    fontWeight: 'bold'
  },
  modalList: {
    paddingVertical: 8
  },
  modalListItem: {
    paddingVertical: 12,
    paddingHorizontal: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#0a2e5c'
  },
  modalListItemActive: {
    backgroundColor: '#002b54',
    borderRadius: 8
  },
  modalListItemText: {
    fontSize: 14,
    color: '#e2e8f0'
  },
  modalListItemTextActive: {
    color: '#FFD700',
    fontWeight: 'bold'
  },
  allCategoriesGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 8,
    paddingBottom: 12
  },
  allCategoryGridCard: {
    width: '48.5%',
    backgroundColor: '#001F3F',
    borderWidth: 1.5,
    borderColor: '#1e4d8c',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6
  },
  allCategoryGridCardActive: {
    backgroundColor: '#FFA500',
    borderColor: '#FFD700'
  },
  allCategoryGridTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: '#ffffff'
  },
  allCategoryGridTitleActive: {
    color: '#001F3F'
  },
  allCategoryGridHindi: {
    fontSize: 10,
    fontWeight: '600',
    color: '#fcd34d',
    marginTop: 2
  },
  allCategoryGridCheck: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: '#001F3F',
    alignItems: 'center',
    justifyContent: 'center'
  },

  /* SUCCESS CARD */
  successCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 20,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#FFE082'
  },
  successIconBadge: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#FFF8E7',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 12
  },
  successIconEmoji: {
    fontSize: 32
  },
  successTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#001F3F',
    marginBottom: 6
  },
  successSubtitle: {
    fontSize: 12,
    color: '#4b5563',
    textAlign: 'center',
    lineHeight: 18,
    marginBottom: 16
  },
  boldText: {
    fontWeight: 'bold',
    color: '#111827'
  },
  summaryBox: {
    backgroundColor: '#f9fafb',
    padding: 14,
    borderRadius: 12,
    width: '100%',
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#e5e7eb'
  },
  summaryLine: {
    fontSize: 12,
    color: '#374151',
    marginBottom: 4
  },
  summaryLabel: {
    fontWeight: '700',
    color: '#111827'
  },
  primaryActionButton: {
    backgroundColor: '#FFA500',
    borderRadius: 10,
    paddingVertical: 12,
    width: '100%',
    alignItems: 'center',
    marginBottom: 10
  },
  primaryActionButtonText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: 'bold'
  },
  secondaryActionButton: {
    paddingVertical: 8
  },
  secondaryActionButtonText: {
    color: '#FFA500',
    fontSize: 12,
    fontWeight: '600'
  },

  /* BOTTOM NAVIGATION BAR IN DEEP NAVY BLUE #001F3F WITH OUTLINE VECTOR ICONS */
  bottomNavContainer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 66,
    backgroundColor: '#001F3F',
    borderTopWidth: 1,
    borderTopColor: '#0a2e5c',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    elevation: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -3 },
    shadowOpacity: 0.35,
    shadowRadius: 6
  },
  navTabButton: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 4
  },
  nav3dBadge: {
    width: 34,
    height: 32,
    borderRadius: 11,
    backgroundColor: '#08254a',
    borderWidth: 1,
    borderColor: 'rgba(30, 77, 140, 0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.35,
    shadowRadius: 2,
    elevation: 3
  },
  nav3dBadgeActive: {
    backgroundColor: '#133d73',
    borderColor: '#fbbf24',
    borderWidth: 1.5,
    shadowColor: '#fbbf24',
    shadowOpacity: 0.45,
    shadowRadius: 4,
    elevation: 6
  },
  navVecBox: {
    width: 18,
    height: 18,
    position: 'relative'
  },
  navVecGridBox: {
    width: 18,
    height: 18,
    padding: 2,
    justifyContent: 'space-between'
  },
  navVecGridRow: {
    flexDirection: 'row',
    justifyContent: 'space-between'
  },
  navProfileAvatarFrame: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 1.5,
    borderColor: '#94a3b8',
    overflow: 'hidden',
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#001F3F'
  },
  navProfileAvatarFrameActive: {
    borderColor: '#fbbf24',
    borderWidth: 2,
    shadowColor: '#fbbf24',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.6,
    shadowRadius: 3,
    elevation: 4
  },
  navProfileAvatarImg: {
    width: 26,
    height: 26,
    borderRadius: 13
  },
  navProfileOnlineDot: {
    position: 'absolute',
    top: -1.5,
    right: -2.5,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#FFA500',
    borderWidth: 1.5,
    borderColor: '#001F3F'
  },
  navIconWrapper: {
    position: 'relative'
  },
  navCountBadge: {
    position: 'absolute',
    top: -5,
    right: -8,
    backgroundColor: '#FFA500',
    borderColor: '#FFD700',
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 4,
    paddingVertical: 1,
    elevation: 3
  },
  navCountBadgeText: {
    fontSize: 8.5,
    color: '#001F3F',
    fontWeight: '900'
  },
  navCenterBadge: {
    width: 34,
    height: 34,
    borderRadius: 12,
    backgroundColor: '#0a2e5c',
    borderWidth: 1,
    borderColor: '#1e4d8c',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 2
  },
  navCenterBadgeActive: {
    backgroundColor: '#133d73',
    borderColor: '#fbbf24',
    borderWidth: 1.5
  },
  navCenterBadgeText: {
    fontSize: 15
  },
  navTabLabel: {
    fontSize: 10.5,
    fontWeight: '500',
    color: '#cbd5e1',
    marginTop: 2
  },
  navTabLabelActive: {
    color: '#fbbf24',
    fontWeight: '700'
  },
  navActiveIndicator: {
    width: 20,
    height: 2.5,
    borderRadius: 1.5,
    backgroundColor: '#fbbf24',
    marginTop: 2
  },
  cardSubRoleText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#001F3F',
    backgroundColor: '#FFF8E7',
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 4
  },
  subRoleContainer: {
    marginTop: 8,
    marginBottom: 6
  },
  subRoleRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 4
  },
  subRoleBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#d1d5db',
    backgroundColor: '#ffffff'
  },
  subRoleBtnActive: {
    backgroundColor: '#001F3F',
    borderColor: '#001F3F'
  },
  subRoleBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#374151'
  },
  subRoleBtnTextActive: {
    color: '#ffffff',
    fontWeight: 'bold'
  },

  /* LOCATION & COMBO-BOX STYLES */
  locationSectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 12,
    marginBottom: 4,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#f3f4f6'
  },
  inputSectionLabel: {
    fontSize: 13,
    fontWeight: 'bold',
    color: '#1f2937'
  },
  gpsAutoFillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FFF8E7',
    borderColor: '#FFE082',
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 5
  },
  gpsAutoFillBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#001F3F'
  },
  cityFieldHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 6
  },
  cityFieldHintText: {
    fontSize: 11,
    color: '#001F3F',
    fontWeight: '600'
  },
  cityComboContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#d1d5db',
    borderRadius: 12,
    backgroundColor: '#ffffff',
    marginTop: 4,
    overflow: 'hidden'
  },
  cityComboInput: {
    flex: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: '#111827',
    fontWeight: '500'
  },
  cityComboDropdownBtn: {
    backgroundColor: '#f3f4f6',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderLeftWidth: 1,
    borderLeftColor: '#e5e7eb'
  },
  cityComboDropdownText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#001F3F'
  },
  quickCitiesContainer: {
    marginTop: 6,
    marginBottom: 4
  },
  quickCitiesScroll: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 2
  },
  quickCitiesLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: '#9ca3af',
    marginRight: 2
  },
  quickCityChip: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    backgroundColor: '#f3f4f6',
    borderWidth: 1,
    borderColor: '#e5e7eb'
  },
  quickCityChipActive: {
    backgroundColor: '#001F3F',
    borderColor: '#001F3F'
  },
  quickCityChipText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#374151'
  },
  quickCityChipTextActive: {
    color: '#ffffff',
    fontWeight: 'bold'
  },
  modalSearchInput: {
    marginHorizontal: 16,
    marginVertical: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#0a2e5c',
    backgroundColor: '#001428',
    fontSize: 13,
    color: '#ffffff'
  },
  modalCustomOption: {
    marginHorizontal: 16,
    marginBottom: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: '#002b54',
    borderWidth: 1,
    borderColor: 'rgba(255, 165, 0, 0.4)',
    borderRadius: 8
  },
  modalCustomOptionText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#FFD700'
  },
  modalCheckText: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#FFA500'
  },
  subRoleChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    backgroundColor: '#f9fafb'
  },
  subRoleChipActive: {
    borderColor: '#FFA500',
    backgroundColor: '#FFF8E7'
  },
  subRoleChipText: {
    fontSize: 11,
    fontWeight: '500',
    color: '#4b5563'
  },
  subRoleChipTextActive: {
    color: '#001F3F',
    fontWeight: '700'
  },
  /* PROFILE VIEW STYLES */
  profileCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    marginBottom: 16
  },
  profileHeaderBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#f3f4f6'
  },
  profileAvatarLarge: {
    width: 60,
    height: 60,
    borderRadius: 16,
    backgroundColor: '#001F3F',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden'
  },
  profileAvatarImg: {
    width: '100%',
    height: '100%',
    resizeMode: 'cover'
  },
  profileAvatarText: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#ffffff'
  },
  profileHeaderInfo: {
    flex: 1
  },
  profileUserName: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#111827'
  },
  profileUserPhone: {
    fontSize: 12,
    color: '#6b7280',
    marginTop: 2,
    fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace'
  },
  profileRoleBadge: {
    alignSelf: 'flex-start',
    backgroundColor: '#FFF8E7',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
    marginTop: 4
  },
  profileRoleBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#001F3F'
  },
  workerIdBox: {
    backgroundColor: '#f0fdf4',
    borderWidth: 1,
    borderColor: '#bbf7d0',
    borderRadius: 12,
    padding: 12,
    marginVertical: 14
  },
  workerIdLabel: {
    fontSize: 10,
    fontWeight: 'bold',
    color: '#166534',
    letterSpacing: 0.5
  },
  workerIdCode: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#001F3F',
    marginTop: 2,
    fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace'
  },
  workerIdHint: {
    fontSize: 11,
    color: '#15803d',
    marginTop: 4
  },
  profileStatsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 14
  },
  profileStatCard: {
    flex: 1,
    minWidth: '45%',
    backgroundColor: '#f9fafb',
    borderWidth: 1,
    borderColor: '#e5e7eb',
    borderRadius: 10,
    padding: 10
  },
  profileStatLabel: {
    fontSize: 10,
    fontWeight: '600',
    color: '#6b7280',
    textTransform: 'uppercase'
  },
  profileStatVal: {
    fontSize: 12,
    fontWeight: 'bold',
    color: '#111827',
    marginTop: 2
  },
  profileActionBtn: {
    flexDirection: 'row',
    backgroundColor: '#001F3F',
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7
  },
  profileActionBtnText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: 'bold'
  },
  profileLogoutBtn: {
    marginTop: 10,
    paddingVertical: 11,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#ef4444',
    alignItems: 'center',
    backgroundColor: '#fef2f2'
  },
  profileLogoutBtnText: {
    color: '#dc2626',
    fontSize: 13,
    fontWeight: '700'
  },
  /* AUTH GATE & ONBOARDING MODAL STYLES */
  authGateContainer: {
    flex: 1,
    backgroundColor: '#001F3F'
  },
  authGateScroll: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: 20
  },
  authGateScrollRole: {
    paddingHorizontal: 16,
    paddingVertical: 14,
    paddingBottom: 24
  },
  authHeroHeader: {
    alignItems: 'center',
    marginBottom: 20
  },
  authHeroHeaderCompact: {
    marginBottom: 12
  },
  authLogoBadge: {
    width: 68,
    height: 68,
    borderRadius: 20,
    backgroundColor: '#001F3F',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#FFA500',
    overflow: 'hidden',
    marginBottom: 10
  },
  authLogoBadgeCompact: {
    width: 52,
    height: 52,
    borderRadius: 16,
    marginBottom: 6
  },
  authLogoText: {
    color: '#ffffff',
    fontSize: 26,
    fontWeight: '900'
  },
  authAppTitle: {
    color: '#ffffff',
    fontSize: 24,
    fontWeight: '900',
    letterSpacing: -0.5
  },
  authAppSubtitle: {
    color: '#FFD700',
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 1.2,
    marginTop: 2
  },
  authTrustBadgeRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 10
  },
  authTrustBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#0a2e5c',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#1e4d8c'
  },
  authTrustBadgeText: {
    color: '#FFD700',
    fontSize: 11,
    fontWeight: '700'
  },
  authCard: {
    backgroundColor: '#ffffff',
    borderRadius: 20,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 12,
    elevation: 8
  },
  authCardHeader: {
    marginBottom: 16
  },
  authCardTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: '#111827'
  },
  authCardSubtitle: {
    fontSize: 13,
    color: '#6b7280',
    marginTop: 4,
    lineHeight: 18
  },
  authErrorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: '#fef2f2',
    borderWidth: 1,
    borderColor: '#fecaca',
    borderRadius: 10,
    padding: 10,
    marginBottom: 14
  },
  authErrorText: {
    color: '#b91c1c',
    fontSize: 12,
    fontWeight: '600'
  },
  authSuccessBox: {
    backgroundColor: '#FFF8E7',
    borderWidth: 1,
    borderColor: '#FFE082',
    borderRadius: 10,
    padding: 10,
    marginBottom: 14
  },
  authSuccessText: {
    color: '#001F3F',
    fontSize: 12,
    fontWeight: '600'
  },
  authFieldGroup: {
    marginBottom: 16
  },
  authLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#374151',
    letterSpacing: 0.5,
    marginBottom: 6
  },
  authInput: {
    backgroundColor: '#f9fafb',
    borderWidth: 1.5,
    borderColor: '#e5e7eb',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    color: '#111827'
  },
  authPhoneInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8
  },
  authCountryCode: {
    backgroundColor: '#f3f4f6',
    borderWidth: 1.5,
    borderColor: '#e5e7eb',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 12,
    justifyContent: 'center',
    alignItems: 'center'
  },
  authCountryCodeText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#374151'
  },
  authPhoneInput: {
    flex: 1,
    backgroundColor: '#f9fafb',
    borderWidth: 1.5,
    borderColor: '#e5e7eb',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
    color: '#111827',
    fontWeight: '600',
    letterSpacing: 1
  },
  googleSignInBtn: {
    backgroundColor: '#ffffff',
    borderWidth: 1.5,
    borderColor: '#FFA500',
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    marginTop: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3
  },
  googleIconBadge: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#FFF8E7',
    borderWidth: 1,
    borderColor: '#FFA500',
    alignItems: 'center',
    justifyContent: 'center'
  },
  googleIconText: {
    color: '#FFD700',
    fontSize: 16,
    fontWeight: '900'
  },
  googleSignInBtnText: {
    color: '#001F3F',
    fontSize: 15,
    fontWeight: '800'
  },
  googleOneTapBtn: {
    backgroundColor: '#FFF8E7',
    borderWidth: 1,
    borderColor: '#FFE082',
    borderRadius: 12,
    paddingVertical: 11,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 10
  },
  googleOneTapEmoji: {
    fontSize: 14
  },
  googleOneTapText: {
    fontSize: 12,
    color: '#001F3F',
    fontWeight: '600'
  },
  googlePerksBox: {
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginTop: 14,
    gap: 6
  },
  googlePerkRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8
  },
  googlePerkCheck: {
    color: '#10b981',
    fontWeight: 'bold',
    fontSize: 12
  },
  googlePerkText: {
    fontSize: 11,
    color: '#475569',
    flex: 1,
    lineHeight: 16
  },
  authDividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 14,
    gap: 10
  },
  authDividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: '#e5e7eb'
  },
  authDividerText: {
    color: '#9ca3af',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.8
  },
  emailToggleBtn: {
    backgroundColor: '#f9fafb',
    borderWidth: 1.5,
    borderColor: '#e5e7eb',
    borderRadius: 14,
    paddingVertical: 13,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10
  },
  emailToggleBtnIcon: {
    fontSize: 16
  },
  emailToggleBtnText: {
    color: '#374151',
    fontSize: 14,
    fontWeight: '700'
  },
  emailFormContainer: {
    marginTop: 10
  },
  emailTabRow: {
    flexDirection: 'row',
    backgroundColor: '#f3f4f6',
    borderRadius: 10,
    padding: 3,
    marginBottom: 14
  },
  emailTabBtn: {
    flex: 1,
    paddingVertical: 8,
    alignItems: 'center',
    borderRadius: 8
  },
  emailTabBtnActive: {
    backgroundColor: '#001F3F'
  },
  emailTabBtnText: {
    color: '#6b7280',
    fontSize: 13,
    fontWeight: '700'
  },
  emailTabBtnTextActive: {
    color: '#FFD700'
  },
  emailInputWrapper: {
    marginBottom: 12
  },
  emailInputLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#4b5563',
    marginBottom: 4,
    letterSpacing: 0.3
  },
  emailTextInput: {
    backgroundColor: '#f9fafb',
    borderWidth: 1.5,
    borderColor: '#e5e7eb',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: '#111827'
  },
  emailPasswordRow: {
    flexDirection: 'row',
    alignItems: 'center'
  },
  passwordEyeBtn: {
    backgroundColor: '#f3f4f6',
    borderWidth: 1.5,
    borderLeftWidth: 0,
    borderColor: '#e5e7eb',
    borderTopRightRadius: 10,
    borderBottomRightRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    justifyContent: 'center',
    alignItems: 'center'
  },
  passwordEyeText: {
    fontSize: 14
  },
  emailSubmitBtn: {
    backgroundColor: '#001F3F',
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: 'center',
    marginTop: 6
  },
  emailSubmitBtnText: {
    color: '#FFD700',
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: 0.3
  },
  emailCancelBtn: {
    alignItems: 'center',
    paddingVertical: 10,
    marginTop: 6
  },
  emailCancelBtnText: {
    color: '#6b7280',
    fontSize: 12,
    fontWeight: '600'
  },
  /* Customer GPS Location & Map Pin Sharing Button */
  shareGpsCardBtn: {
    marginTop: 8,
    backgroundColor: '#001F3F',
    borderWidth: 1.5,
    borderColor: '#FFA500',
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 3,
    elevation: 2
  },
  shareGpsCardBtnIcon: {
    fontSize: 14
  },
  shareGpsCardBtnText: {
    color: '#FFD700',
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.2
  },

  /* In-App Call Notification & Worker Alert Banner */
  inAppCallAlertBanner: {
    backgroundColor: '#001F3F',
    borderBottomWidth: 2,
    borderBottomColor: '#FFA500',
    paddingHorizontal: 14,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 6,
    elevation: 6
  },
  inAppCallAlertIconBadge: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#FFA500',
    justifyContent: 'center',
    alignItems: 'center'
  },
  inAppCallAlertIcon: {
    fontSize: 18,
    color: '#001F3F'
  },
  inAppCallAlertContent: {
    flex: 1
  },
  inAppCallAlertTitle: {
    color: '#FFD700',
    fontSize: 13,
    fontWeight: '800'
  },
  inAppCallAlertDesc: {
    color: '#e2e8f0',
    fontSize: 11,
    fontWeight: '500',
    marginTop: 1
  },
  inAppCallAlertClose: {
    padding: 6
  },
  inAppCallAlertCloseText: {
    color: '#94a3b8',
    fontSize: 14,
    fontWeight: '700'
  },

  /* Settings Screen Styles */
  settingsCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 6,
    elevation: 2
  },
  helplineCardInner: {
    backgroundColor: '#fffbeb',
    borderWidth: 1,
    borderColor: '#fde68a',
    borderRadius: 12,
    padding: 12,
    gap: 8
  },
  helplineEmailText: {
    color: '#001F3F',
    fontSize: 12.5,
    fontWeight: '800'
  },
  helplineEmailBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: '#001F3F',
    borderWidth: 1,
    borderColor: '#FFA500',
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 12
  },
  helplineEmailBtnText: {
    color: '#FFD700',
    fontSize: 12.5,
    fontWeight: '800'
  },
  helplineNoticeText: {
    color: '#475569',
    fontSize: 11,
    lineHeight: 15
  },
  settingsUserRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12
  },
  settingsAvatarCircle: {
    width: 58,
    height: 58,
    borderRadius: 29,
    borderWidth: 2.5,
    borderColor: '#FFA500',
    overflow: 'hidden',
    backgroundColor: '#001F3F',
    justifyContent: 'center',
    alignItems: 'center'
  },
  settingsAvatarImg: {
    width: '100%',
    height: '100%'
  },
  settingsAvatarText: {
    color: '#FFD700',
    fontSize: 20,
    fontWeight: '900'
  },
  settingsUserInfo: {
    flex: 1
  },
  settingsUserName: {
    color: '#0f172a',
    fontSize: 16,
    fontWeight: '800'
  },
  settingsUserSub: {
    color: '#64748b',
    fontSize: 12,
    marginTop: 2
  },
  settingsBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 6
  },
  settingsRoleBadge: {
    backgroundColor: '#001F3F',
    color: '#FFD700',
    fontSize: 10,
    fontWeight: '800',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6
  },
  settingsWorkerIdBadge: {
    backgroundColor: '#FFF8E7',
    color: '#001F3F',
    fontSize: 10,
    fontWeight: '800',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#FFE082'
  },
  settingsSectionTitle: {
    fontSize: 11,
    fontWeight: '800',
    color: '#64748b',
    letterSpacing: 0.8,
    marginBottom: 10
  },
  settingsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 6
  },
  settingsRowTextCol: {
    flex: 1,
    paddingRight: 10
  },
  settingsRowLabel: {
    color: '#0f172a',
    fontSize: 13,
    fontWeight: '700'
  },
  settingsRowSub: {
    color: '#64748b',
    fontSize: 11,
    marginTop: 2
  },
  settingsToggleOn: {
    color: '#059669',
    fontSize: 11,
    fontWeight: '800',
    backgroundColor: '#ecfdf5',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#a7f3d0'
  },
  settingsToggleOnBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#ecfdf5',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#a7f3d0'
  },
  settingsToggleOnText: {
    color: '#059669',
    fontSize: 11,
    fontWeight: '800'
  },
  settingsDivider: {
    height: 1,
    backgroundColor: '#f1f5f9',
    marginVertical: 8
  },
  settingsActionBtnSmall: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FFF8E7',
    borderWidth: 1,
    borderColor: '#FFA500',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8
  },
  settingsActionBtnSmallText: {
    color: '#001F3F',
    fontSize: 11,
    fontWeight: '700'
  },
  settingsMenuBtn: {
    flexDirection: 'row',
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginBottom: 8
  },
  settingsMenuBtnText: {
    color: '#0f172a',
    fontSize: 13,
    fontWeight: '700'
  },
  instagramBtn: {
    backgroundColor: '#001F3F',
    borderColor: '#FFA500',
    marginBottom: 0
  },
  instagramBtnRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10
  },
  instagramIconBadge: {
    width: 24,
    height: 24,
    borderRadius: 7,
    backgroundColor: '#DD2A7B',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden'
  },
  instagramIconGlow: {
    position: 'absolute',
    bottom: -6,
    left: -6,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#F58529',
    opacity: 0.9
  },
  instagramIconFrame: {
    width: 16,
    height: 16,
    borderRadius: 4.5,
    borderWidth: 1.6,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center'
  },
  instagramIconLens: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    borderWidth: 1.6,
    borderColor: '#FFFFFF'
  },
  instagramIconDot: {
    position: 'absolute',
    top: 2,
    right: 2,
    width: 2.2,
    height: 2.2,
    borderRadius: 1.1,
    backgroundColor: '#FFFFFF'
  },
  settingsLogoutBtn: {
    flexDirection: 'row',
    backgroundColor: '#fef2f2',
    borderWidth: 1,
    borderColor: '#fecaca',
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8
  },
  settingsLogoutBtnText: {
    color: '#dc2626',
    fontSize: 13,
    fontWeight: '700'
  },
  settingsAppInfoBox: {
    alignItems: 'center',
    paddingVertical: 12,
    gap: 4
  },
  settingsAppInfoTitle: {
    color: '#cbd5e1',
    fontSize: 12,
    fontWeight: '800'
  },
  settingsAppInfoSub: {
    color: '#94a3b8',
    fontSize: 11,
    fontWeight: '500',
    textAlign: 'center'
  },
  legalConsentBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    backgroundColor: '#fffbeb',
    borderWidth: 1,
    borderColor: '#fde68a',
    borderRadius: 12,
    padding: 10,
    marginTop: 12,
    marginBottom: 4
  },
  legalRoleConsentBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: '#fffbeb',
    borderWidth: 1,
    borderColor: '#fde68a',
    borderRadius: 10,
    padding: 9,
    marginTop: 4,
    marginBottom: 8
  },
  legalCheckboxTouch: {
    paddingTop: 1
  },
  legalCheckboxSquare: {
    width: 18,
    height: 18,
    borderRadius: 5,
    borderWidth: 1.5,
    borderColor: '#001F3F',
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center'
  },
  legalCheckboxSquareChecked: {
    backgroundColor: '#001F3F',
    borderColor: '#001F3F'
  },
  legalConsentText: {
    flex: 1,
    fontSize: 11,
    lineHeight: 16,
    color: '#001F3F',
    fontWeight: '500'
  },
  legalRoleConsentText: {
    flex: 1,
    fontSize: 10.5,
    lineHeight: 15,
    color: '#001F3F',
    fontWeight: '500'
  },
  legalConsentLink: {
    fontWeight: '800',
    color: '#001F3F',
    textDecorationLine: 'underline'
  },
  nativeSafetyNoticeBar: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 7,
    backgroundColor: '#001a35',
    borderTopWidth: 1,
    borderTopColor: '#0a2e5c',
    paddingHorizontal: 14,
    paddingVertical: 8
  },
  nativeCallSafetyBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 7,
    backgroundColor: '#001428',
    borderWidth: 1,
    borderColor: 'rgba(255, 165, 0, 0.25)',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginBottom: 8
  },
  nativeSafetyNoticeText: {
    flex: 1,
    color: '#cbd5e1',
    fontSize: 10.5,
    lineHeight: 14.5
  },
  legalModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.72)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16
  },
  legalModalOverlayAbsolute: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 100,
    elevation: 20
  },
  legalModalCard: {
    width: '100%',
    maxWidth: 420,
    maxHeight: '88%',
    backgroundColor: '#0B192C',
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: '#FFA500',
    overflow: 'hidden',
    flexDirection: 'column'
  },
  legalModalHeader: {
    backgroundColor: '#001F3F',
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 165, 0, 0.3)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexShrink: 0
  },
  legalModalTitle: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '900',
    flexShrink: 1
  },
  legalModalCloseBtn: {
    padding: 4,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.1)',
    flexShrink: 0
  },
  legalModalBody: {
    flexShrink: 1,
    flexGrow: 0
  },
  legalModalBodyContent: {
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 24
  },
  legalModalSection: {
    marginBottom: 12
  },
  legalModalSectionHeading: {
    color: '#FFD700',
    fontSize: 12,
    fontWeight: '800',
    marginBottom: 3
  },
  legalModalSectionBody: {
    color: '#cbd5e1',
    fontSize: 11.5,
    lineHeight: 16.5
  },
  legalModalFooter: {
    backgroundColor: '#001428',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: '#0a2e5c',
    flexShrink: 0
  },
  legalModalDoneBtn: {
    backgroundColor: '#FFA500',
    borderRadius: 10,
    paddingVertical: 9,
    alignItems: 'center',
    justifyContent: 'center'
  },
  legalModalDoneBtnText: {
    color: '#001F3F',
    fontSize: 12,
    fontWeight: '900'
  },
  authGoogleAvatarPreview: {
    width: 64,
    height: 64,
    borderRadius: 32,
    borderWidth: 2.5,
    borderColor: '#FFA500',
    overflow: 'hidden',
    alignSelf: 'center',
    marginBottom: 10,
    backgroundColor: '#001F3F'
  },
  authGoogleAvatarImg: {
    width: '100%',
    height: '100%'
  },
  authPrimaryBtn: {
    backgroundColor: '#001F3F',
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 6,
    shadowColor: '#001F3F',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 3
  },
  authBtnDisabled: {
    opacity: 0.6
  },
  authPrimaryBtnText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '800'
  },
  authSecurityNote: {
    marginTop: 14,
    alignItems: 'center'
  },
  authSecurityNoteText: {
    fontSize: 11,
    color: '#6b7280',
    textAlign: 'center',
    lineHeight: 16
  },
  authTextBtn: {
    paddingVertical: 6,
    paddingHorizontal: 8
  },
  authTextBtnText: {
    fontSize: 13,
    color: '#001F3F',
    fontWeight: '700'
  },
  authTextBtnDisabled: {
    color: '#9ca3af'
  },
  authVerifiedPill: {
    alignSelf: 'flex-start',
    backgroundColor: '#FFF8E7',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#FFE082',
    marginBottom: 8
  },
  authVerifiedPillText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#001F3F'
  },
  authRoleCard: {
    padding: 16
  },
  authRoleHeaderCenter: {
    alignItems: 'center',
    marginBottom: 14
  },
  authRoleOption: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: '#e5e7eb',
    backgroundColor: '#f9fafb',
    marginBottom: 10,
    gap: 12
  },
  authRoleOptionSelectedCustomer: {
    borderColor: '#001F3F',
    backgroundColor: '#EFF6FF'
  },
  authRoleOptionSelectedWorker: {
    borderColor: '#001F3F',
    backgroundColor: '#FFFBEB'
  },
  authRoleOptionWorker: {
    borderColor: '#FFE082',
    backgroundColor: '#f0fdf4'
  },
  authRoleIconBox: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: '#e5e7eb',
    justifyContent: 'center',
    alignItems: 'center'
  },
  authRoleIconBoxActive: {
    backgroundColor: '#001F3F'
  },
  authRoleIconBoxWorker: {
    backgroundColor: '#dcfce7'
  },
  authRoleIconText: {
    fontSize: 20
  },
  authRoleInfo: {
    flex: 1
  },
  authRoleTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6
  },
  authRoleTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#111827',
    flexShrink: 1
  },
  authRoleSelectedBadge: {
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#F59E0B',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6
  },
  authRoleSelectedBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#001F3F'
  },
  authRoleDesc: {
    fontSize: 11,
    color: '#6b7280',
    marginTop: 3,
    lineHeight: 15
  },
  authRoleContinueBtn: {
    width: '100%',
    flexDirection: 'row',
    gap: 6,
    backgroundColor: '#001F3F',
    borderWidth: 1.5,
    borderColor: '#FFA500',
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 4
  },
  authRoleContinueBtnText: {
    color: '#FFD700',
    fontSize: 14,
    fontWeight: '900',
    letterSpacing: 0.3
  },
  authRoleAction: {
    fontSize: 12,
    fontWeight: '700',
    color: '#2563eb',
    marginTop: 4
  },
  authRoleActionWorker: {
    fontSize: 12,
    fontWeight: '700',
    color: '#001F3F',
    marginTop: 4
  },

  /* COMPACT WORKER CARD ACTION ROW */
  cardActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 2
  },
  callNowButtonCompact: {
    flex: 1.15,
    flexDirection: 'row',
    backgroundColor: '#FFA500',
    borderRadius: 8,
    paddingVertical: 6.5,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4
  },
  callNowButtonCompactText: {
    fontSize: 11.5,
    fontWeight: '900',
    color: '#001F3F'
  },
  shareGpsCompactBtn: {
    flex: 1.1,
    flexDirection: 'row',
    backgroundColor: '#001F3F',
    borderWidth: 1,
    borderColor: '#FFA500',
    borderRadius: 8,
    paddingVertical: 6.5,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4
  },
  shareGpsCompactBtnText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#FFD700'
  },
  rateArtisanCompactBtn: {
    flex: 0.9,
    flexDirection: 'row',
    backgroundColor: '#fffbeb',
    borderWidth: 1,
    borderColor: '#FFA500',
    borderRadius: 8,
    paddingVertical: 6.5,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4
  },
  rateArtisanCompactBtnText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#001F3F'
  },
  rateArtisanButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#fffbeb',
    borderColor: '#FFA500',
    borderWidth: 2,
    paddingVertical: 10,
    borderRadius: 12
  },
  rateArtisanButtonIcon: {
    fontSize: 13
  },
  rateArtisanButtonText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#001F3F'
  },
  callNowButtonHalf: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#001F3F',
    borderWidth: 1,
    borderColor: '#0a2e5c',
    paddingVertical: 10,
    borderRadius: 12,
    elevation: 2
  },
  cardTapHint: {
    fontSize: 10,
    color: '#d97706',
    fontWeight: '700',
    marginLeft: 'auto'
  },

  /* DETAILED WORKER PROFILE MODAL */
  detailModalContainer: {
    flex: 1,
    backgroundColor: '#0B192C'
  },
  detailHeader: {
    backgroundColor: '#001F3F',
    paddingHorizontal: 16,
    paddingTop: Platform.OS === 'android' ? 12 : 8,
    paddingBottom: 16
  },
  detailHeaderTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12
  },
  detailCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(0,0,0,0.4)',
    justifyContent: 'center',
    alignItems: 'center'
  },
  detailCloseBtnText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: 'bold'
  },
  detailHeaderBadge: {
    color: '#FFD700',
    fontSize: 12,
    fontWeight: '700'
  },
  detailProfileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14
  },
  detailAvatar: {
    width: 64,
    height: 64,
    borderRadius: 32,
    borderWidth: 2.5,
    borderColor: '#FFA500',
    backgroundColor: '#001F3F'
  },
  detailAvatarInitial: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#001F3F',
    borderWidth: 2.5,
    borderColor: '#FFA500',
    justifyContent: 'center',
    alignItems: 'center'
  },
  detailAvatarInitialText: {
    color: '#FFD700',
    fontSize: 22,
    fontWeight: 'bold'
  },
  detailNameCol: {
    flex: 1
  },
  detailWorkerName: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#ffffff'
  },
  detailWorkerCategory: {
    fontSize: 13,
    color: '#FFE082',
    marginTop: 2
  },
  detailWorkerIdPill: {
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(5, 150, 105, 0.4)',
    borderColor: '#34d399',
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
    marginTop: 6
  },
  detailWorkerIdText: {
    color: '#FFF8E7',
    fontSize: 10,
    fontWeight: 'bold',
    fontFamily: Platform.OS === 'android' ? 'monospace' : 'Courier'
  },
  detailBodyScroll: {
    flex: 1,
    padding: 16
  },
  detailCard: {
    backgroundColor: '#001428',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#0a2e5c',
    marginBottom: 12
  },
  detailCardTitle: {
    fontSize: 13,
    fontWeight: 'bold',
    color: '#ffffff',
    marginBottom: 8
  },
  detailStatsGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 5
  },
  detailStatBox: {
    flex: 1,
    minWidth: 0,
    backgroundColor: '#001F3F',
    paddingHorizontal: 4,
    paddingVertical: 8,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#0a2e5c',
    overflow: 'hidden'
  },
  detailStatLabel: {
    fontSize: 9,
    color: '#94a3b8',
    marginBottom: 2
  },
  detailStatValue: {
    fontSize: 10.5,
    fontWeight: 'bold',
    color: '#ffffff'
  },
  detailLocationBox: {
    marginBottom: 10
  },
  detailLocationText: {
    fontSize: 12,
    color: '#e2e8f0',
    fontWeight: '600'
  },
  detailDistanceText: {
    fontSize: 11,
    color: '#FFA500',
    fontWeight: '600',
    marginTop: 2
  },
  detailRatesRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#001F3F',
    borderRadius: 12,
    padding: 10,
    borderColor: 'rgba(255, 165, 0, 0.4)',
    borderWidth: 1
  },
  detailRatesLabel: {
    fontSize: 12,
    fontWeight: 'bold',
    color: '#FFD700'
  },
  detailRatesSub: {
    fontSize: 10,
    color: '#FFA500',
    marginTop: 2
  },
  detailRatesBadge: {
    backgroundColor: '#FFA500',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6
  },
  detailRatesBadgeText: {
    color: '#001F3F',
    fontSize: 10,
    fontWeight: 'bold'
  },
  detailSkillsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6
  },
  detailSkillPill: {
    backgroundColor: '#002b54',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: '#1e4d8c'
  },
  detailSkillPillText: {
    fontSize: 11,
    color: '#FFD700',
    fontWeight: '500'
  },
  detailReviewsHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10
  },
  detailReviewsSubtitle: {
    fontSize: 11,
    color: '#94a3b8',
    marginTop: 1
  },
  detailRateSmallBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#002b54',
    borderColor: '#FFA500',
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 8
  },
  detailRateSmallBtnText: {
    fontSize: 11,
    color: '#FFD700',
    fontWeight: 'bold'
  },
  detailReviewsList: {
    marginTop: 6
  },
  detailReviewItem: {
    backgroundColor: '#001F3F',
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: '#0a2e5c',
    marginBottom: 8
  },
  detailReviewHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4
  },
  detailReviewName: {
    fontSize: 12,
    fontWeight: 'bold',
    color: '#ffffff'
  },
  detailReviewStars: {
    fontSize: 10
  },
  detailReviewComment: {
    fontSize: 12,
    color: '#cbd5e1',
    fontStyle: 'italic',
    lineHeight: 16
  },
  detailReviewDate: {
    fontSize: 10,
    color: '#64748b',
    marginTop: 4
  },
  detailEmptyReviews: {
    padding: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#001F3F',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#0a2e5c'
  },
  detailEmptyReviewsText: {
    fontSize: 11,
    color: '#94a3b8',
    textAlign: 'center',
    marginBottom: 6
  },
  detailEmptyReviewsLink: {
    fontSize: 11,
    color: '#FFA500',
    fontWeight: 'bold'
  },
  detailBottomBar: {
    backgroundColor: '#001428',
    borderTopWidth: 1,
    borderTopColor: '#0a2e5c',
    padding: 12,
    flexDirection: 'row',
    gap: 10,
    elevation: 8
  },
  detailBottomRateBtn: {
    flex: 1,
    flexDirection: 'row',
    gap: 6,
    backgroundColor: '#002b54',
    borderColor: '#FFA500',
    borderWidth: 1,
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center'
  },
  detailBottomRateBtnText: {
    fontSize: 12,
    fontWeight: 'bold',
    color: '#FFD700'
  },
  detailBottomCallBtn: {
    flex: 1,
    backgroundColor: '#FFA500',
    paddingVertical: 12,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6
  },
  detailBottomCallBtnIcon: {
    fontSize: 14
  },
  detailBottomCallBtnText: {
    fontSize: 12,
    fontWeight: '900',
    color: '#001F3F'
  },

  /* RATING MODAL STYLES */
  ratingModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.65)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20
  },
  ratingModalCard: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: '#0B192C',
    borderRadius: 20,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#0a2e5c',
    elevation: 10
  },
  ratingModalHeader: {
    backgroundColor: '#001F3F',
    padding: 16,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 165, 0, 0.3)'
  },
  ratingModalTitle: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: 'bold'
  },
  ratingModalSubtitle: {
    color: '#FFD700',
    fontSize: 11,
    marginTop: 2
  },
  ratingModalCloseText: {
    color: '#ffffff',
    fontSize: 18,
    fontWeight: 'bold',
    padding: 4
  },
  ratingModalBody: {
    padding: 16
  },
  ratingPickerBox: {
    backgroundColor: '#001428',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(255, 165, 0, 0.3)',
    padding: 12,
    alignItems: 'center',
    marginBottom: 14
  },
  ratingPickerPrompt: {
    fontSize: 11,
    fontWeight: 'bold',
    color: '#FFD700',
    marginBottom: 8
  },
  ratingStarsRow: {
    flexDirection: 'row',
    gap: 6,
    marginBottom: 6
  },
  ratingStarBtn: {
    padding: 4
  },
  ratingStarIcon: {
    fontSize: 26
  },
  ratingSelectedText: {
    fontSize: 12,
    fontWeight: 'bold',
    color: '#FFA500'
  },
  ratingInputLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#e2e8f0',
    marginBottom: 6
  },
  ratingTextInput: {
    borderWidth: 1,
    borderColor: '#0a2e5c',
    borderRadius: 12,
    padding: 10,
    fontSize: 12,
    color: '#ffffff',
    minHeight: 70,
    textAlignVertical: 'top',
    backgroundColor: '#001428'
  },
  ratingModalActions: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 14
  },
  ratingCancelBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#0a2e5c',
    backgroundColor: '#002b54',
    alignItems: 'center'
  },
  ratingCancelBtnText: {
    fontSize: 12,
    color: '#e2e8f0',
    fontWeight: '600'
  },
  ratingSubmitBtn: {
    flex: 1,
    flexDirection: 'row',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: '#FFA500',
    alignItems: 'center',
    justifyContent: 'center'
  },
  ratingSubmitBtnDisabled: {
    opacity: 0.6
  },
  ratingSubmitBtnText: {
    fontSize: 12,
    color: '#001F3F',
    fontWeight: '900'
  },
  ratingSuccessBox: {
    backgroundColor: '#001428',
    borderColor: '#FFA500',
    borderWidth: 1,
    borderRadius: 12,
    padding: 16,
    alignItems: 'center',
    marginVertical: 10
  },
  ratingSuccessTitle: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#FFD700',
    marginTop: 6
  },
  ratingSuccessDesc: {
    fontSize: 11,
    color: '#e2e8f0',
    textAlign: 'center',
    marginTop: 2
  },

  /* VEHICLE & ROAD HELP CATEGORY SCREEN STYLES */
  sosScreenContainer: {
    flex: 1,
    backgroundColor: '#f9fafb'
  },
  sosScreenHeader: {
    backgroundColor: '#991b1b',
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center'
  },
  sosScreenHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: 10
  },
  sosScreenHeaderIconBox: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12
  },
  sosScreenHeaderIconText: {
    fontSize: 24
  },
  sosLivePill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.35)',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
    alignSelf: 'flex-start',
    marginBottom: 2
  },
  sosLiveDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#f87171',
    marginRight: 5
  },
  sosLivePillText: {
    color: '#fef08a',
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 0.5
  },
  sosScreenHeaderTitle: {
    fontSize: 17,
    fontWeight: 'bold',
    color: '#ffffff'
  },
  sosScreenHeaderSubtitle: {
    fontSize: 11,
    color: '#fee2e2',
    marginTop: 1
  },
  sosScreenCloseBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(0, 0, 0, 0.25)',
    justifyContent: 'center',
    alignItems: 'center'
  },
  sosScreenCloseBtnText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: 'bold'
  },
  sosHelplinesRow: {
    flexDirection: 'row',
    backgroundColor: '#7f1d1d',
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 8
  },
  sosHelplineBtn: {
    flex: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.25)',
    borderRadius: 10,
    paddingVertical: 6,
    alignItems: 'center',
    justifyContent: 'center'
  },
  sosHelplineBtnRed: {
    backgroundColor: 'rgba(239, 68, 68, 0.3)'
  },
  sosHelplineBtnText: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: 'bold'
  },
  sosScreenScroll: {
    flex: 1
  },
  sosScreenScrollContent: {
    padding: 14,
    paddingBottom: 24
  },
  sosLocationCard: {
    backgroundColor: '#fffbeb',
    borderWidth: 1.5,
    borderColor: '#fcd34d',
    borderRadius: 16,
    padding: 12,
    marginBottom: 14
  },
  sosLocationCardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4
  },
  sosLocationCardTitle: {
    fontSize: 12,
    fontWeight: 'bold',
    color: '#78350f'
  },
  sosCopyGpsBtn: {
    backgroundColor: '#fef3c7',
    borderWidth: 1,
    borderColor: '#f59e0b',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8
  },
  sosCopyGpsBtnText: {
    fontSize: 10,
    fontWeight: 'bold',
    color: '#92400e'
  },
  sosLocationNameText: {
    fontSize: 13,
    fontWeight: 'bold',
    color: '#111827',
    marginTop: 2
  },
  sosLocationCoordsText: {
    fontSize: 11,
    color: '#92400e',
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
    marginTop: 2
  },
  sosLocationHintText: {
    fontSize: 10,
    color: '#b45309',
    marginTop: 4,
    lineHeight: 14
  },
  sosSectionHeading: {
    fontSize: 11,
    fontWeight: 'bold',
    color: '#6b7280',
    letterSpacing: 0.5,
    marginBottom: 8,
    marginTop: 4
  },
  sosServiceCard: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e5e7eb',
    borderRadius: 16,
    padding: 12,
    marginBottom: 12,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 3,
    elevation: 1
  },
  sosServiceCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8
  },
  sosServiceIconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 10
  },
  sosServiceIconEmoji: {
    fontSize: 20
  },
  sosServiceInfo: {
    flex: 1
  },
  sosServiceTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6
  },
  sosServiceTitle: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#111827'
  },
  sosServiceHindi: {
    fontSize: 11,
    color: '#6b7280'
  },
  sosResponseBadge: {
    alignSelf: 'flex-start',
    marginTop: 2
  },
  sosResponseBadgeText: {
    fontSize: 10,
    fontWeight: 'bold',
    color: '#dc2626'
  },
  sosServiceDesc: {
    fontSize: 11,
    color: '#4b5563',
    lineHeight: 16,
    marginBottom: 10
  },
  sosActionRow: {
    flexDirection: 'row',
    gap: 8
  },
  sosCallBtn: {
    flex: 1,
    backgroundColor: '#b91c1c',
    borderRadius: 10,
    paddingVertical: 9,
    alignItems: 'center',
    justifyContent: 'center'
  },
  sosCallBtnText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: 'bold'
  },
  sosWhatsAppBtn: {
    flex: 1,
    backgroundColor: '#B45309',
    borderRadius: 10,
    paddingVertical: 9,
    alignItems: 'center',
    justifyContent: 'center'
  },
  sosWhatsAppBtnText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: 'bold'
  },
  sosRescueHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 6,
    marginBottom: 8
  },
  sosDirectTag: {
    fontSize: 10,
    color: '#FFA500',
    fontWeight: 'bold'
  },
  sosWorkerCard: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e5e7eb',
    borderRadius: 12,
    padding: 10,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8
  },
  sosWorkerInfo: {
    flex: 1
  },
  sosWorkerName: {
    fontSize: 13,
    fontWeight: 'bold',
    color: '#111827'
  },
  sosWorkerSub: {
    fontSize: 11,
    color: '#6b7280',
    marginTop: 2
  },
  sosWorkerCallBtn: {
    backgroundColor: '#FFA500',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8
  },
  sosWorkerCallBtnText: {
    color: '#001F3F',
    fontSize: 11,
    fontWeight: 'bold'
  },
  sosCleanEmptyCard: {
    backgroundColor: '#f9fafb',
    borderWidth: 1,
    borderColor: '#e5e7eb',
    borderRadius: 14,
    padding: 14,
    alignItems: 'center',
    marginVertical: 6
  },
  sosCleanEmptyIcon: {
    fontSize: 18,
    color: '#FFA500',
    fontWeight: 'bold',
    marginBottom: 4
  },
  sosCleanEmptyTitle: {
    fontSize: 12,
    fontWeight: 'bold',
    color: '#1f2937',
    marginBottom: 4
  },
  sosCleanEmptyDesc: {
    fontSize: 11,
    color: '#6b7280',
    textAlign: 'center',
    lineHeight: 16,
    marginBottom: 10
  },
  sosRegisterTeamBtn: {
    backgroundColor: '#FFF8E7',
    borderWidth: 1,
    borderColor: '#FFE082',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8
  },
  sosRegisterTeamBtnText: {
    fontSize: 11,
    fontWeight: 'bold',
    color: '#001F3F'
  },
  sosBottomBar: {
    backgroundColor: '#ffffff',
    borderTopWidth: 1,
    borderTopColor: '#e5e7eb',
    padding: 12,
    alignItems: 'center'
  },
  sosBottomCloseBtn: {
    width: '100%',
    backgroundColor: '#f3f4f6',
    borderWidth: 1,
    borderColor: '#d1d5db',
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: 'center'
  },
  sosBottomCloseBtnText: {
    fontSize: 13,
    fontWeight: 'bold',
    color: '#374151'
  },
  errorBoundaryContainer: {
    flex: 1,
    backgroundColor: '#0B192C',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24
  },
  errorBoundaryCard: {
    width: '100%',
    maxWidth: 340,
    backgroundColor: '#001F3F',
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: '#FFA500',
    padding: 24,
    alignItems: 'center'
  },
  errorBoundaryIcon: {
    fontSize: 36,
    marginBottom: 12
  },
  errorBoundaryTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#ffffff',
    marginBottom: 8
  },
  errorBoundaryMsg: {
    fontSize: 13,
    color: '#cbd5e1',
    textAlign: 'center',
    lineHeight: 19,
    marginBottom: 10
  },
  errorBoundaryDetail: {
    fontSize: 11,
    color: '#fbbf24',
    textAlign: 'center',
    marginBottom: 16
  },
  errorBoundaryBtn: {
    width: '100%',
    backgroundColor: '#FFA500',
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center'
  },
  errorBoundaryBtnText: {
    color: '#001F3F',
    fontSize: 14,
    fontWeight: 'bold'
  },

  /* PROFILE INLINE NAME EDIT STYLES */
  profileNameInlineInput: {
    backgroundColor: '#f9fafb',
    borderWidth: 1.5,
    borderColor: '#FFA500',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    fontSize: 14,
    fontWeight: '700',
    color: '#0f172a'
  },
  profileNameSaveBtn: {
    backgroundColor: '#001F3F',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 6
  },
  profileNameSaveBtnText: {
    color: '#FFD700',
    fontSize: 11,
    fontWeight: '800'
  },
  profileNameCancelBtn: {
    backgroundColor: '#e5e7eb',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 6
  },
  profileNameCancelBtnText: {
    color: '#374151',
    fontSize: 11,
    fontWeight: '700'
  },
  profileEditNameChip: {
    backgroundColor: '#FFF8E7',
    borderWidth: 1,
    borderColor: '#FFA500',
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 2
  },
  profileEditNameChipText: {
    color: '#001F3F',
    fontSize: 10,
    fontWeight: '800'
  },

  /* NATIVE GOOGLE ACCOUNT PICKER OVERLAY */
  googlePickerBackdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 9999,
    elevation: 20,
    backgroundColor: 'rgba(0, 10, 25, 0.85)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 18
  },
  googlePickerCard: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: '#0B192C',
    borderRadius: 22,
    borderWidth: 1.5,
    borderColor: '#FFA500',
    overflow: 'hidden',
    elevation: 12
  },
  googlePickerHeader: {
    backgroundColor: '#001428',
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 165, 0, 0.25)'
  },
  googlePickerBrandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1
  },
  googlePickerTitle: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '800'
  },
  googlePickerSub: {
    color: '#fbbf24',
    fontSize: 11,
    fontWeight: '600',
    marginTop: 1
  },
  googlePickerCloseBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(255,255,255,0.1)',
    alignItems: 'center',
    justifyContent: 'center'
  },
  googlePickerCloseText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '800'
  },
  googleAccountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#001F3F',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#1e4d8c',
    overflow: 'hidden'
  },
  googleAccountMainBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    gap: 10
  },
  googleAccountAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#001428',
    borderWidth: 1.5,
    borderColor: '#FFA500',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden'
  },
  googleAccountAvatarText: {
    color: '#FFD700',
    fontSize: 14,
    fontWeight: '900'
  },
  googleAccountName: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '700'
  },
  googleAccountEmail: {
    color: '#94a3b8',
    fontSize: 11,
    marginTop: 1
  },
  googleAccountSelectArrow: {
    color: '#FFA500',
    fontSize: 16,
    fontWeight: '900'
  },
  googleAccountRemoveBtn: {
    paddingHorizontal: 12,
    paddingVertical: 16,
    borderLeftWidth: 1,
    borderLeftColor: '#0a2e5c'
  },
  googleAccountRemoveText: {
    color: '#f87171',
    fontSize: 12,
    fontWeight: '800'
  },
  googleAddAnotherBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#FFA500',
    borderStyle: 'dashed',
    backgroundColor: 'rgba(255, 165, 0, 0.08)'
  },
  googleAddAnotherIcon: {
    fontSize: 13
  },
  googleAddAnotherText: {
    color: '#FFD700',
    fontSize: 13,
    fontWeight: '700'
  },
  googleInputLabel: {
    color: '#e2e8f0',
    fontSize: 11,
    fontWeight: '700',
    marginBottom: 4
  },
  googleTextInput: {
    backgroundColor: '#001428',
    borderWidth: 1,
    borderColor: '#1e4d8c',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: '#ffffff',
    fontSize: 14
  },
  googleConfirmBtn: {
    backgroundColor: '#FFA500',
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: 'center',
    marginTop: 4
  },
  googleConfirmBtnText: {
    color: '#001F3F',
    fontSize: 13,
    fontWeight: '900'
  },
  googleBackSavedBtn: {
    alignItems: 'center',
    paddingVertical: 8
  },
  googleBackSavedText: {
    color: '#93c5fd',
    fontSize: 12,
    fontWeight: '700'
  },

  /* SHARED NATIVE MODAL BACKDROP + CALL DISPATCH MODAL */
  nativeModalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.78)',
    justifyContent: 'flex-end'
  },
  nativeDispatchCard: {
    backgroundColor: '#0B192C',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1.5,
    borderColor: '#FFA500',
    overflow: 'hidden',
    paddingBottom: 16
  },
  nativeDispatchHeader: {
    backgroundColor: '#001428',
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 165, 0, 0.25)'
  },
  nativeDispatchName: {
    color: '#ffffff',
    fontSize: 17,
    fontWeight: '800'
  },
  nativeDispatchSub: {
    color: '#FFD700',
    fontSize: 12,
    fontWeight: '700',
    marginTop: 2
  },
  nativeDispatchLoc: {
    color: '#cbd5e1',
    fontSize: 11,
    marginTop: 3
  },
  nativeDispatchCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.12)',
    alignItems: 'center',
    justifyContent: 'center'
  },
  nativeDispatchCloseText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '800'
  },
  nativeCallerIdStrip: {
    backgroundColor: '#001F3F',
    paddingHorizontal: 16,
    paddingVertical: 8,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: '#0a2e5c'
  },
  nativeCallerIdText: {
    color: '#FFD700',
    fontSize: 11,
    fontWeight: '800'
  },
  nativeCallerIdSub: {
    color: '#94a3b8',
    fontSize: 11,
    fontWeight: '600'
  },
  nativeDispatchBox: {
    backgroundColor: '#001428',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255, 165, 0, 0.35)',
    padding: 12
  },
  nativeDispatchBoxTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8
  },
  nativeDispatchBoxLabel: {
    color: '#FFD700',
    fontSize: 12,
    fontWeight: '800',
    flex: 1,
    marginRight: 6
  },
  nativeDetectGpsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FFA500',
    borderRadius: 8,
    paddingHorizontal: 9,
    paddingVertical: 5
  },
  nativeDetectGpsBtnText: {
    color: '#001F3F',
    fontSize: 11,
    fontWeight: '900'
  },
  nativeDispatchInput: {
    backgroundColor: '#001F3F',
    borderWidth: 1,
    borderColor: 'rgba(255, 165, 0, 0.4)',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    color: '#ffffff',
    fontSize: 13
  },
  nativeMapPinRow: {
    marginTop: 8,
    backgroundColor: '#001F3F',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderWidth: 1,
    borderColor: '#0a2e5c',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between'
  },
  nativeMapPinCoord: {
    color: '#fde68a',
    fontSize: 11,
    flex: 1,
    marginRight: 8
  },
  nativeMapPinLink: {
    color: '#FFA500',
    fontSize: 11,
    fontWeight: '800'
  },
  nativePhoneBox: {
    backgroundColor: '#001428',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(255, 165, 0, 0.3)',
    padding: 12,
    alignItems: 'center'
  },
  nativePhoneLabel: {
    color: '#fbbf24',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.8
  },
  nativePhoneValue: {
    color: '#ffffff',
    fontSize: 22,
    fontWeight: '900',
    marginTop: 2
  },
  nativePhoneAvail: {
    color: '#34d399',
    fontSize: 11,
    fontWeight: '700',
    marginTop: 3
  },
  nativePrimaryCallBtn: {
    flexDirection: 'row',
    gap: 7,
    backgroundColor: '#FFA500',
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: 'center',
    justifyContent: 'center'
  },
  nativePrimaryCallBtnText: {
    color: '#001F3F',
    fontSize: 15,
    fontWeight: '900'
  },
  nativeWhatsappBtn: {
    flex: 1,
    flexDirection: 'row',
    gap: 6,
    backgroundColor: '#002a1a',
    borderWidth: 1,
    borderColor: '#10b981',
    borderRadius: 12,
    paddingVertical: 11,
    alignItems: 'center',
    justifyContent: 'center'
  },
  nativeWhatsappBtnText: {
    color: '#6ee7b7',
    fontSize: 12,
    fontWeight: '800'
  },
  nativeShareDetailsBtn: {
    flex: 1,
    flexDirection: 'row',
    gap: 6,
    backgroundColor: '#001428',
    borderWidth: 1,
    borderColor: '#1e4d8c',
    borderRadius: 12,
    paddingVertical: 11,
    alignItems: 'center',
    justifyContent: 'center'
  },
  nativeShareDetailsBtnText: {
    color: '#e2e8f0',
    fontSize: 12,
    fontWeight: '800'
  },

  /* LOCATION SWITCHER MODAL STYLES */
  nativeLocationCard: {
    backgroundColor: '#0B192C',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1.5,
    borderColor: '#FFA500',
    overflow: 'hidden',
    paddingBottom: 18
  },
  nativeLocationHeader: {
    backgroundColor: '#001428',
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 165, 0, 0.25)'
  },
  nativeLocationTitle: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '800'
  },
  nativeLocationSub: {
    color: '#fbbf24',
    fontSize: 11,
    marginTop: 2
  },
  nativeLiveGpsCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#001428',
    borderWidth: 1.5,
    borderColor: '#FFA500',
    borderRadius: 14,
    padding: 12
  },
  nativeLiveGpsIconBox: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: '#001F3F',
    alignItems: 'center',
    justifyContent: 'center'
  },
  nativeLiveGpsTitle: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '800'
  },
  nativeLiveBadge: {
    backgroundColor: '#FFA500',
    borderRadius: 4,
    paddingHorizontal: 6,
    paddingVertical: 1
  },
  nativeLiveBadgeText: {
    color: '#001F3F',
    fontSize: 9,
    fontWeight: '900'
  },
  nativeLiveGpsSub: {
    color: '#cbd5e1',
    fontSize: 11,
    marginTop: 2
  },
  nativeLocInputLabel: {
    color: '#e2e8f0',
    fontSize: 12,
    fontWeight: '700'
  },
  nativeLocSearchRow: {
    flexDirection: 'row',
    gap: 8
  },
  nativeLocSearchInput: {
    flex: 1,
    backgroundColor: '#001428',
    borderWidth: 1,
    borderColor: 'rgba(255, 165, 0, 0.4)',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
    color: '#ffffff',
    fontSize: 13
  },
  nativeLocSearchBtn: {
    backgroundColor: '#FFA500',
    borderRadius: 12,
    paddingHorizontal: 14,
    justifyContent: 'center'
  },
  nativeLocSearchBtnText: {
    color: '#001F3F',
    fontSize: 12,
    fontWeight: '900'
  },
  nativeLocSectionLabel: {
    color: '#FFD700',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.7
  },
  nativeLocPresetItem: {
    backgroundColor: '#001428',
    borderWidth: 1,
    borderColor: '#0a2e5c',
    borderRadius: 12,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between'
  },
  nativeLocPresetItemActive: {
    backgroundColor: '#001F3F',
    borderColor: '#FFA500'
  },
  nativeLocPresetText: {
    color: '#cbd5e1',
    fontSize: 13,
    fontWeight: '600'
  },
  nativeLocPresetTextActive: {
    color: '#FFD700',
    fontWeight: '800'
  },

  /* INTERACTIVE PHOTO CROP MODAL STYLES */
  cropModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.85)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16
  },
  cropModalCard: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: '#0B192C',
    borderRadius: 24,
    borderWidth: 1.5,
    borderColor: '#FFA500',
    overflow: 'hidden'
  },
  cropModalHeader: {
    backgroundColor: '#001F3F',
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 165, 0, 0.3)'
  },
  cropModalTitle: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '800'
  },
  cropModalBody: {
    padding: 16,
    alignItems: 'center',
    gap: 12
  },
  cropModalHint: {
    color: '#cbd5e1',
    fontSize: 11,
    textAlign: 'center',
    fontWeight: '600'
  },
  cropViewport: {
    width: 240,
    height: 240,
    borderRadius: 18,
    backgroundColor: '#001428',
    borderWidth: 1,
    borderColor: '#0a2e5c',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative'
  },
  cropMaskOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center'
  },
  cropGoldenRing: {
    width: 210,
    height: 210,
    borderRadius: 105,
    borderWidth: 2.5,
    borderColor: '#FFA500',
    backgroundColor: 'transparent'
  },
  cropStatusPill: {
    position: 'absolute',
    bottom: 8,
    left: 8,
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6
  },
  cropStatusText: {
    color: '#fbbf24',
    fontSize: 10,
    fontWeight: '700'
  },
  cropControlsRow: {
    flexDirection: 'row',
    gap: 10,
    width: '100%'
  },
  cropControlBtn: {
    flex: 1,
    flexDirection: 'row',
    gap: 6,
    backgroundColor: '#002b54',
    borderWidth: 1,
    borderColor: '#0a2e5c',
    borderRadius: 10,
    paddingVertical: 9,
    alignItems: 'center',
    justifyContent: 'center'
  },
  cropControlBtnText: {
    color: '#fbbf24',
    fontSize: 12,
    fontWeight: '700'
  },
  cropFooterRow: {
    flexDirection: 'row',
    gap: 10,
    padding: 14,
    backgroundColor: '#001428',
    borderTopWidth: 1,
    borderTopColor: '#0a2e5c'
  },
  cropCancelBtn: {
    flex: 1,
    backgroundColor: '#002b54',
    borderWidth: 1,
    borderColor: '#0a2e5c',
    borderRadius: 12,
    paddingVertical: 11,
    alignItems: 'center'
  },
  cropCancelBtnText: {
    color: '#cbd5e1',
    fontSize: 13,
    fontWeight: '700'
  },
  cropApplyBtn: {
    flex: 1,
    flexDirection: 'row',
    gap: 6,
    backgroundColor: '#FFA500',
    borderRadius: 12,
    paddingVertical: 11,
    alignItems: 'center',
    justifyContent: 'center'
  },
  cropApplyBtnText: {
    color: '#001F3F',
    fontSize: 13,
    fontWeight: '900'
  },

  /* COLLAPSIBLE CALL HISTORY BUTTON STYLES */
  collapsibleCallToggleBtn: {
    flexDirection: 'row',
    backgroundColor: '#001F3F',
    borderWidth: 1.5,
    borderColor: '#FFA500',
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 14,
    alignItems: 'center',
    justifyContent: 'space-between'
  },
  collapsibleCallToggleText: {
    color: '#FFD700',
    fontSize: 12.5,
    fontWeight: '800',
    letterSpacing: 0.2
  },

  /* WORK PHOTOS / PORTFOLIO STYLES */
  workPhotosSectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 14,
    marginBottom: 8
  },
  workPhotosSectionSub: {
    fontSize: 10.5,
    color: '#6b7280',
    fontWeight: '600'
  },
  workPhotosPickerRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 8
  },
  workPhotoOptimizingBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FCD34D',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 8
  },
  workPhotoOptimizingText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#001F3F'
  },
  workPhotosEmptyBox: {
    backgroundColor: '#f9fafb',
    borderRadius: 10,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: '#cbd5e1',
    padding: 12,
    alignItems: 'center'
  },
  workPhotosEmptyText: {
    fontSize: 11,
    color: '#64748b',
    textAlign: 'center',
    lineHeight: 16
  },
  workPhotosGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8
  },
  workPhotoThumbWrap: {
    width: '31%',
    aspectRatio: 4 / 3,
    borderRadius: 10,
    overflow: 'hidden',
    borderWidth: 1.5,
    borderColor: '#FFA500',
    backgroundColor: '#001933',
    position: 'relative'
  },
  workPhotoThumbTouch: {
    width: '100%',
    height: '100%'
  },
  workPhotoThumbImg: {
    width: '100%',
    height: '100%'
  },
  workPhotoDeleteBadge: {
    position: 'absolute',
    top: 4,
    right: 4,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: 'rgba(185, 28, 28, 0.9)',
    alignItems: 'center',
    justifyContent: 'center'
  },
  workPhotoDeleteText: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '900'
  },
  profilePortfolioCard: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#FFE082',
    padding: 12,
    marginBottom: 12
  },
  profilePortfolioHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8
  },
  profilePortfolioTitle: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#001F3F'
  },
  profilePortfolioSaving: {
    fontSize: 11,
    fontWeight: '700',
    color: '#d97706'
  },
  detailWorkPhotosGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8
  },
  detailWorkPhotoItem: {
    width: '31%',
    aspectRatio: 4 / 3,
    borderRadius: 10,
    overflow: 'hidden',
    borderWidth: 1.5,
    borderColor: '#FFA500',
    backgroundColor: '#001428'
  },
  detailWorkPhotoImg: {
    width: '100%',
    height: '100%'
  },

  /* FULL-SIZE PHOTO LIGHTBOX */
  lightboxOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 12, 26, 0.96)',
    justifyContent: 'center',
    alignItems: 'center'
  },
  lightboxTopBar: {
    position: 'absolute',
    top: 40,
    left: 16,
    right: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    zIndex: 20
  },
  lightboxCounterPill: {
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16
  },
  lightboxCounterText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '800'
  },
  lightboxCloseBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#FFA500',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20
  },
  lightboxCloseText: {
    color: '#001F3F',
    fontSize: 13,
    fontWeight: '900'
  },
  lightboxSlide: {
    height: '100%',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 16
  },
  lightboxFullImg: {
    width: '100%',
    height: '76%',
    borderRadius: 12
  },
  lightboxArrowBtn: {
    position: 'absolute',
    top: '50%',
    marginTop: -20,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255, 255, 255, 0.18)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.25)',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 20
  },
  lightboxDotsRow: {
    position: 'absolute',
    bottom: 28,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
    zIndex: 20
  },
  lightboxDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: 'rgba(255, 255, 255, 0.4)'
  },
  lightboxDotActive: {
    width: 18,
    backgroundColor: '#FFA500'
  }
});
