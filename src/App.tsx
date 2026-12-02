import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  ActiveTab,
  ServiceCategory,
  UserLocation,
  WorkerProfile,
  AppUser,
  ServiceRequest,
  WorkerNotification
} from './types';
import { Header } from './components/Header';
import { LocationBar } from './components/LocationBar';
import { WorkerList } from './components/WorkerList';
import { CategoriesView } from './components/CategoriesView';
import { RegisterWorker } from './components/RegisterWorker';
import { BottomNav } from './components/BottomNav';
import { CallModal } from './components/CallModal';
import { LocationModal } from './components/LocationModal';
import { AuthModal } from './components/AuthModal';
import { ProfileView } from './components/ProfileView';
import { RatingModal } from './components/RatingModal';
import { WorkerDetailModal } from './components/WorkerDetailModal';
import { HighwaySosModal } from './components/HighwaySosModal';
import { SettingsView } from './components/SettingsView';
import { NotificationToast } from './components/NotificationToast';
import { CityCoord, KNOWN_LOCATIONS, scopeWorkersByArea } from './utils/geo';
import {
  auth,
  onAuthStateChanged,
  signOutUser,
  subscribeWorkersFromCloud,
  cleanAndDeduplicateWorkers,
  purgeLocalStorageArtifacts,
  enforceFirestoreSecurityAndCleanup,
  deleteAccountAndAssociatedData,
  isMockOrTestProfile,
  isPurgedAccountProfile,
  subscribeWorkerNotificationsFromCloud,
  markWorkerNotificationReadInCloud,
  normalizePhone10
} from './firebase';
import { setupNotifications, triggerIncomingWorkerLocalNotification } from './utils/notifications';

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('home');
  const [selectedCategory, setSelectedCategory] = useState<ServiceCategory | 'All'>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [callingWorker, setCallingWorker] = useState<WorkerProfile | null>(null);
  const [ratingWorker, setRatingWorker] = useState<WorkerProfile | null>(null);
  const [detailWorker, setDetailWorker] = useState<WorkerProfile | null>(null);
  const [isLocationModalOpen, setIsLocationModalOpen] = useState(false);
  const [isHighwaySosOpen, setIsHighwaySosOpen] = useState(false);

  // Authentication State
  const [currentUser, setCurrentUser] = useState<AppUser | null>(null);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);

  // Service Request & Rating State
  const [activeServiceRequest, setActiveServiceRequest] = useState<ServiceRequest | null>(null);
  const [isRatingModalOpen, setIsRatingModalOpen] = useState(false);

  // Worker Incoming Work Notifications ("Quick Karya se kaam aaya!")
  const [workerNotifications, setWorkerNotifications] = useState<WorkerNotification[]>([]);
  const seenWorkerNotifIdsRef = React.useRef<Set<string>>(new Set());
  const hasLoadedInitialNotifsRef = React.useRef(false);

  // Check persistent local user session & Firebase Auth on mount, purge mock/purged/duplicate records, and initialize notifications
  useEffect(() => {
    setupNotifications().catch(() => {});
    purgeLocalStorageArtifacts();
    enforceFirestoreSecurityAndCleanup().catch(() => {});

    let restoredValidSession = false;
    try {
      const stored = localStorage.getItem('quick_karya_user');
      if (stored) {
        const parsed = JSON.parse(stored);
        if (
          parsed &&
          (parsed.phone || parsed.email) &&
          parsed.verified !== false &&
          !isPurgedAccountProfile(parsed) &&
          !isMockOrTestProfile(parsed)
        ) {
          setCurrentUser(parsed);
          setIsAuthModalOpen(false);
          restoredValidSession = true;
        } else {
          localStorage.removeItem('quick_karya_user');
          localStorage.removeItem('@quickkarya_user_session_v1');
        }
      }
    } catch {
      // Ignore localStorage parse errors
    }

    if (!restoredValidSession) {
      // New or cleared user on startup: open mandatory Google Sign-In
      setIsAuthModalOpen(true);
    }

    if (auth && typeof onAuthStateChanged === 'function') {
      const unsubAuth = onAuthStateChanged(auth, (fbUser) => {
        if (
          fbUser &&
          (isPurgedAccountProfile({ uid: fbUser.uid, email: fbUser.email }) ||
            isMockOrTestProfile({ id: fbUser.uid, name: fbUser.displayName, email: fbUser.email }))
        ) {
          signOutUser().catch(() => {});
          purgeLocalStorageArtifacts({ email: fbUser.email || undefined, userId: fbUser.uid });
          deleteAccountAndAssociatedData({ email: fbUser.email || undefined, userId: fbUser.uid }).catch(() => {});
          setCurrentUser(null);
          setIsAuthModalOpen(true);
        }
      });
      return () => {
        unsubAuth();
      };
    }
  }, []);

  // User location state (defaults to Agartala, Tripura as requested benchmark)
  const [userLocation, setUserLocation] = useState<UserLocation>({
    latitude: 23.8315,
    longitude: 91.2868,
    city: 'Agartala',
    state: 'Tripura',
    pincode: '799001',
    isLiveGps: false,
    status: 'idle'
  });

  const [workers, setWorkers] = useState<WorkerProfile[]>([]);
  const [loadingWorkers, setLoadingWorkers] = useState(false);

  // Fetch full verified & registered worker directory (scoped to selected area client-side)
  const fetchWorkers = useCallback(async () => {
    setLoadingWorkers(true);
    try {
      const res = await fetch('/api/workers');
      if (res.ok) {
        const data = (await res.json()) as WorkerProfile[];
        const clean = cleanAndDeduplicateWorkers(data);
        setWorkers(clean);
      }
    } catch (err) {
      console.error('Error loading workers:', err);
    } finally {
      setLoadingWorkers(false);
    }
  }, []);

  // Request Live Device GPS location
  const requestLiveGps = useCallback(() => {
    if (!navigator.geolocation) {
      setUserLocation((prev) => ({
        ...prev,
        status: 'denied',
        error: 'Geolocation is not supported by your browser'
      }));
      return;
    }

    setUserLocation((prev) => ({ ...prev, status: 'requesting' }));

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude, longitude, accuracy } = pos.coords;

        let detectedCity = 'Current Location';
        let detectedState = '';
        let detectedPincode = '';

        try {
          const revRes = await fetch(
            `/api/reverse-geocode?lat=${latitude}&lng=${longitude}`
          );
          if (revRes.ok) {
            const revData = await revRes.json();
            detectedCity = revData.city || 'Current Area';
            detectedState = revData.state || '';
            detectedPincode = revData.pincode || '';
          }
        } catch (e) {
          console.warn('Reverse geocode error, using coordinates:', e);
        }

        setUserLocation({
          latitude,
          longitude,
          city: detectedCity,
          state: detectedState,
          pincode: detectedPincode,
          accuracyMeters: accuracy,
          isLiveGps: true,
          status: 'granted'
        });
      },
      (err) => {
        console.warn('Live GPS error or permission denied:', err.message);
        setUserLocation((prev) => ({
          ...prev,
          isLiveGps: false,
          status: 'denied',
          error: err.message
        }));
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 60000
      }
    );
  }, []);

  // Fetch device GPS on initial mount
  useEffect(() => {
    requestLiveGps();
  }, [requestLiveGps]);

  // Re-fetch workers when location, category or search query changes
  useEffect(() => {
    fetchWorkers();
  }, [fetchWorkers]);

  // Subscribe to Cloud Firestore for live real-time synchronization
  useEffect(() => {
    const unsubscribe = subscribeWorkersFromCloud(() => {
      fetchWorkers();
    });
    return () => {
      if (typeof unsubscribe === 'function') unsubscribe();
    };
  }, [fetchWorkers]);

  // Subscribe to incoming worker job alerts ("Quick Karya se kaam aaya!")
  useEffect(() => {
    if (!currentUser) {
      setWorkerNotifications([]);
      hasLoadedInitialNotifsRef.current = false;
      seenWorkerNotifIdsRef.current.clear();
      return;
    }
    const cleanPhone = normalizePhone10(currentUser.phone);
    const matchingWorker = workers.find(
      (w) =>
        (currentUser.workerId && w.workerId === currentUser.workerId) ||
        (cleanPhone && normalizePhone10(w.phone) === cleanPhone) ||
        (w as any).userId === currentUser.id
    );
    const targetPhone = currentUser.phone || matchingWorker?.phone;
    const targetWorkerId = matchingWorker?.id || currentUser.workerId;

    if (!targetPhone && !targetWorkerId) {
      setWorkerNotifications([]);
      return;
    }

    const unsubscribe = subscribeWorkerNotificationsFromCloud(
      targetPhone,
      targetWorkerId,
      (notifs) => {
        setWorkerNotifications(notifs);
        if (!hasLoadedInitialNotifsRef.current) {
          notifs.forEach((n) => seenWorkerNotifIdsRef.current.add(n.id));
          hasLoadedInitialNotifsRef.current = true;
          return;
        }
        for (const n of notifs) {
          if (!seenWorkerNotifIdsRef.current.has(n.id)) {
            seenWorkerNotifIdsRef.current.add(n.id);
            if (!n.read) {
              triggerIncomingWorkerLocalNotification(n).catch(() => {});
            }
          }
        }
      }
    );
    return () => {
      if (typeof unsubscribe === 'function') unsubscribe();
    };
  }, [currentUser, workers]);

  // Handle browser back button smoothly for Web/PWA
  useEffect(() => {
    const handlePopState = () => {
      if (isHighwaySosOpen) {
        setIsHighwaySosOpen(false);
        return;
      }
      if (isLocationModalOpen) {
        setIsLocationModalOpen(false);
        return;
      }
      if (callingWorker) {
        setCallingWorker(null);
        return;
      }
      if (selectedCategory !== 'All') {
        setSelectedCategory('All');
        return;
      }
      if (activeTab !== 'home' && activeTab !== 'workers') {
        setActiveTab('home');
        return;
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [isHighwaySosOpen, isLocationModalOpen, callingWorker, selectedCategory, activeTab]);

  const handleSelectManualLocation = (loc: CityCoord) => {
    setUserLocation({
      latitude: loc.lat,
      longitude: loc.lng,
      city: loc.city,
      state: loc.state,
      pincode: loc.pincode,
      isLiveGps: false,
      status: 'fallback'
    });
  };

  const handleSearchCustomText = (text: string) => {
    setSearchQuery(text);
  };

  const handleSelectCategoryFromCategories = (cat: ServiceCategory) => {
    if (cat === 'Emergency Highway Assistance') {
      setIsHighwaySosOpen(true);
      return;
    }
    setSelectedCategory(cat);
    setActiveTab('home');
  };

  const handleWorkerRegistered = (newWorker: WorkerProfile) => {
    setWorkers((prev) => {
      const cleanPhone = (newWorker.phone || '').replace(/[^0-9]/g, '').slice(-10);
      const filtered = prev.filter(
        (w) =>
          w.id !== newWorker.id &&
          !(cleanPhone && (w.phone || '').replace(/[^0-9]/g, '').slice(-10) === cleanPhone && w.category === newWorker.category)
      );
      return [newWorker, ...filtered];
    });
    setSelectedCategory(newWorker.category);
    setActiveTab('home');
  };

  const handleResetFilters = () => {
    setSelectedCategory('All');
    setSearchQuery('');
  };

  const handleLogout = () => {
    signOutUser().catch(() => {});
    try {
      localStorage.removeItem('quick_karya_user');
      localStorage.removeItem('@quickkarya_user_session_v1');
    } catch {}
    setCurrentUser(null);
    setIsAuthModalOpen(true);
  };

  const handleDeleteAccount = async () => {
    if (!currentUser) return;
    await deleteAccountAndAssociatedData({
      email: currentUser.email,
      userId: currentUser.id,
      workerId: currentUser.workerId,
      phone: currentUser.phone
    }).catch(() => {});
    await signOutUser().catch(() => {});
    try {
      localStorage.removeItem('quick_karya_user');
      localStorage.removeItem('@quickkarya_user_session_v1');
    } catch {}
    setCurrentUser(null);
    setActiveTab('home');
    setIsAuthModalOpen(true);
    fetchWorkers();
  };

  const cleanCurrentUserPhone = normalizePhone10(currentUser?.phone);
  const activeWorkerProfile = currentUser
    ? workers.find(
        (w) =>
          w.id === currentUser.id ||
          (w as any).userId === currentUser.id ||
          (currentUser.workerId && w.workerId === currentUser.workerId) ||
          (cleanCurrentUserPhone && normalizePhone10(w.phone) === cleanCurrentUserPhone)
      ) || null
    : null;

  const activeDetailWorker = detailWorker
    ? workers.find((w) => w.id === detailWorker.id) || detailWorker
    : null;

  const areaWorkers = useMemo(
    () => scopeWorkersByArea(workers, userLocation),
    [workers, userLocation]
  );

  const areaLabel = userLocation.city
    ? `${userLocation.city}${userLocation.state ? `, ${userLocation.state}` : ''}`
    : 'Selected Area';

  return (
    <div className="min-h-screen bg-[#001F3F]/5 text-gray-900 flex flex-col items-center">
      {/* Mobile-contained shell for authentic React Native / Expo experience */}
      <div className="w-full max-w-md min-h-screen bg-[#f7faf8] flex flex-col shadow-2xl relative border-x border-[#001F3F]/15">
        {/* Top Header */}
        <Header
          userLocation={userLocation}
          onOpenLocationModal={() => setIsLocationModalOpen(true)}
          onRefreshGps={requestLiveGps}
          onSelectCategory={handleSelectCategoryFromCategories}
          onOpenHighwaySos={() => setIsHighwaySosOpen(true)}
        />

        {/* Main Body content according to Active Tab */}
        <main className="flex-1 px-4 pt-3 pb-20 overflow-y-auto">
          {(activeTab === 'home' || activeTab === 'workers') && (
            <div className="space-y-3.5">
              {/* Proximity Location & Search bar */}
              <LocationBar
                userLocation={userLocation}
                searchQuery={searchQuery}
                onSearchChange={setSearchQuery}
                onRequestLiveGps={requestLiveGps}
                onSelectCity={handleSelectManualLocation}
              />

              {/* Workers Listing */}
              <WorkerList
                workers={areaWorkers}
                selectedCategory={selectedCategory}
                onSelectCategory={setSelectedCategory}
                searchQuery={searchQuery}
                onClearSearch={() => setSearchQuery('')}
                userLocation={userLocation}
                onCallNow={(w) => {
                  setCallingWorker(w);
                }}
                onShareGps={(w) => {
                  setCallingWorker(w);
                }}
                onOpenRating={(w) => setRatingWorker(w)}
                onOpenDetails={(w) => setDetailWorker(w)}
                onGoToRegister={() => setActiveTab('register')}
                onResetFilters={handleResetFilters}
                isLoading={loadingWorkers}
              />
            </div>
          )}

          {activeTab === 'register' && (
            <RegisterWorker
              userLocation={userLocation}
              onRequestGps={requestLiveGps}
              onWorkerRegistered={handleWorkerRegistered}
              onGoToWorkers={() => setActiveTab('home')}
              existingWorker={activeWorkerProfile}
            />
          )}

          {activeTab === 'categories' && (
            <CategoriesView
              onSelectCategory={handleSelectCategoryFromCategories}
              workers={areaWorkers}
              areaLabel={areaLabel}
            />
          )}

          {activeTab === 'profile' && (
            <ProfileView
              user={currentUser}
              onLoginClick={() => setIsAuthModalOpen(true)}
              onLogout={handleLogout}
              workers={workers}
              onGoToRegister={() => setActiveTab('register')}
              onOpenSettings={() => setActiveTab('settings')}
              workerNotifications={workerNotifications}
              onMarkNotificationRead={(id) => {
                setWorkerNotifications((prev) =>
                  prev.map((n) => (n.id === id ? { ...n, read: true } : n))
                );
                markWorkerNotificationReadInCloud(id).catch(() => {});
              }}
              onWorkerUpdated={(updatedWorker) => {
                setWorkers((prev) =>
                  prev.map((w) => (w.id === updatedWorker.id ? updatedWorker : w))
                );
              }}
            />
          )}

          {activeTab === 'settings' && (
            <SettingsView
              user={currentUser}
              userLocation={userLocation}
              onRequestLiveGps={requestLiveGps}
              onLogout={handleLogout}
              onDeleteAccount={handleDeleteAccount}
              onDone={() => setActiveTab('home')}
              onRefreshDirectory={fetchWorkers}
              hasActiveWorkerProfile={Boolean(activeWorkerProfile)}
              activeWorkerId={activeWorkerProfile?.workerId}
            />
          )}
        </main>

        {/* Bottom Navigation with 4 working tabs: Workers, Register, Categories, My Profile */}
        <BottomNav
          activeTab={activeTab}
          onChangeTab={(tab) => setActiveTab(tab)}
          workersCount={areaWorkers.length}
          userName={currentUser?.name}
          isLoggedIn={Boolean(currentUser)}
          userPhoto={currentUser?.profilePhoto || currentUser?.avatar}
        />

        {/* Direct Call Dialog Sheet */}
        <CallModal
          worker={callingWorker}
          onClose={() => setCallingWorker(null)}
          userLocation={userLocation}
          currentUser={currentUser}
          onServiceBooked={(req) => {
            setActiveServiceRequest(req);
          }}
        />

        {/* Location Switcher Modal */}
        <LocationModal
          isOpen={isLocationModalOpen}
          onClose={() => setIsLocationModalOpen(false)}
          currentLocation={userLocation}
          onRequestLiveGps={requestLiveGps}
          onSelectManualLocation={handleSelectManualLocation}
          onSearchCustomText={handleSearchCustomText}
        />

        {/* Google Sign-In Modal */}
        <AuthModal
          isOpen={isAuthModalOpen}
          onClose={() => {
            // Allow close only if user has logged in
            if (currentUser) {
              setIsAuthModalOpen(false);
            }
          }}
          forceLogin={!currentUser}
          onLoginSuccess={(u, role) => {
            setCurrentUser(u);
            setIsAuthModalOpen(false);
            // Profile Separation: Worker -> 'register', Customer -> 'home'
            if (role === 'worker') {
              setActiveTab('register');
            } else {
              setActiveTab('home');
            }
          }}
        />

        {/* Worker Detailed Profile & Review List Modal */}
        <WorkerDetailModal
          worker={activeDetailWorker}
          isOpen={Boolean(activeDetailWorker)}
          onClose={() => setDetailWorker(null)}
          onCallWorker={(w) => setCallingWorker(w)}
          onOpenRating={(w) => setRatingWorker(w)}
        />

        {/* Rating Modal for Customer Star Rating & Written Reviews */}
        <RatingModal
          isOpen={isRatingModalOpen || Boolean(ratingWorker)}
          onClose={() => {
            setIsRatingModalOpen(false);
            setRatingWorker(null);
          }}
          worker={ratingWorker}
          serviceRequest={activeServiceRequest}
          currentUser={currentUser}
          onRatingSubmitted={(updated) => {
            if (updated && ratingWorker) {
              setWorkers((prev) =>
                prev.map((w) =>
                  w.id === ratingWorker.id
                    ? { ...w, rating: updated.rating, reviewCount: updated.reviewCount }
                    : w
                )
              );
              if (detailWorker && detailWorker.id === ratingWorker.id) {
                setDetailWorker((prev) =>
                  prev ? { ...prev, rating: updated.rating, reviewCount: updated.reviewCount } : null
                );
              }
            }
            fetchWorkers();
          }}
        />

        {/* Dedicated Highway SOS (24/7) Roadside Assistance Screen */}
        <HighwaySosModal
          isOpen={isHighwaySosOpen}
          onClose={() => setIsHighwaySosOpen(false)}
          userLocation={userLocation}
          currentUser={currentUser}
          emergencyWorkers={areaWorkers.filter((w) => w.category === 'Emergency Highway Assistance')}
          onCallWorker={(w) => setCallingWorker(w)}
        />

        {/* Global In-App Activity & Local Notification Banner */}
        <NotificationToast />
      </div>
    </div>
  );
}
