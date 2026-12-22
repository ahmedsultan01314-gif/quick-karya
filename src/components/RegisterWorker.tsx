import React, { useState, useRef, useMemo, useEffect } from 'react';
import { CATEGORIES, CATEGORY_SUB_ROLES } from '../data/categories';
import { INDIAN_STATES, getCitiesForState } from '../data/indianStates';
import {
  ServiceCategory,
  UserLocation,
  WorkerProfile
} from '../types';
import { getApiUrl } from '../config';
import {
  UserPlus,
  CheckCircle2,
  Phone,
  Briefcase,
  ShieldCheck,
  ArrowRight,
  X,
  ChevronDown,
  AlertCircle,
  MapPin,
  Navigation,
  Loader2,
  Check,
  Pencil
} from 'lucide-react';
import { triggerRegistrationNotification } from '../utils/notifications';
import { sanitizeWorkPhotos, saveWorkerToCloud } from '../firebase';
import { getVehicleTypeForDriverSubRole, normalizeDriverSubRole } from '../utils/pricing';
import { LegalDocType, LEGAL_CONSENT_VERSION } from '../data/legal';
import { LegalDocumentModal } from './LegalDocumentModal';

interface RegisterWorkerProps {
  userLocation: UserLocation;
  onRequestGps: () => void;
  onWorkerRegistered: (worker: WorkerProfile) => void;
  onGoToWorkers: () => void;
  existingWorker?: WorkerProfile | null;
}

export const RegisterWorker: React.FC<RegisterWorkerProps> = ({
  userLocation,
  onRequestGps,
  onWorkerRegistered,
  onGoToWorkers,
  existingWorker = null
}) => {
  const [name, setName] = useState(existingWorker?.name || '');
  const [category, setCategory] = useState<ServiceCategory>(existingWorker?.category || 'Plumber');
  const [subRole, setSubRole] = useState<string>(() =>
    existingWorker
      ? normalizeDriverSubRole(existingWorker.category, existingWorker.subRole, existingWorker.vehicleType)
      : ''
  );
  const [experience, setExperience] = useState(
    existingWorker?.experience !== undefined ? String(existingWorker.experience) : '4'
  );

  // Contact and Location
  const [phone, setPhone] = useState(
    existingWorker?.phone ? existingWorker.phone.replace(/[^0-9]/g, '').slice(-10) : ''
  );
  const [state, setState] = useState(existingWorker?.state || userLocation.state || 'Tripura');
  const [city, setCity] = useState(existingWorker?.city || userLocation.city || 'Agartala');
  const [pincode, setPincode] = useState(existingWorker?.pincode || userLocation.pincode || '799001');
  const [photo, setPhoto] = useState<string>(existingWorker?.photo || '');
  const [workPhotos, setWorkPhotos] = useState<string[]>(() =>
    sanitizeWorkPhotos(existingWorker?.workPhotos)
  );
  const [isAllCategoriesOpen, setIsAllCategoriesOpen] = useState(false);
  const [consentAccepted, setConsentAccepted] = useState<boolean>(
    Boolean(existingWorker?.consentAcceptedAt)
  );
  const [legalDocOpen, setLegalDocOpen] = useState<LegalDocType | null>(null);

  // Sync form when switching to Edit Artisan mode or from authenticated user session
  useEffect(() => {
    if (existingWorker) {
      setName(existingWorker.name || '');
      setCategory(existingWorker.category || 'Plumber');
      setSubRole(
        normalizeDriverSubRole(existingWorker.category, existingWorker.subRole, existingWorker.vehicleType)
      );
      setExperience(String(existingWorker.experience ?? 4));
      setPhone(existingWorker.phone ? existingWorker.phone.replace(/[^0-9]/g, '').slice(-10) : '');
      if (existingWorker.state) setState(existingWorker.state);
      if (existingWorker.city) setCity(existingWorker.city);
      if (existingWorker.pincode) setPincode(existingWorker.pincode);
      setPhoto(existingWorker.photo || existingWorker.avatar || '');
      setWorkPhotos(sanitizeWorkPhotos(existingWorker.workPhotos));
      setConsentAccepted(Boolean(existingWorker.consentAcceptedAt));
      return;
    }
    try {
      const stored = localStorage.getItem('quick_karya_user');
      if (stored) {
        const u = JSON.parse(stored);
        if (u.name && !name) setName(u.name);
        if (u.phone && !phone) {
          const raw = u.phone.replace(/[^0-9]/g, '').slice(-10);
          setPhone(raw);
        }
        if (u.profilePhoto && !photo) {
          setPhoto(u.profilePhoto);
        }
      }
    } catch {}
  }, [existingWorker]);

  // Dynamic City combo-box & GPS auto-detection states
  const [cityDropdownOpen, setCityDropdownOpen] = useState(false);
  const [gpsDetecting, setGpsDetecting] = useState(false);
  const [gpsNotice, setGpsNotice] = useState<string | null>(null);

  // State-filtered cities
  const stateCities = useMemo(() => getCitiesForState(state), [state]);
  const filteredCities = useMemo(() => {
    if (!city.trim()) return stateCities;
    const q = city.toLowerCase().trim();
    return stateCities.filter((c) => c.toLowerCase().includes(q));
  }, [stateCities, city]);

  // Auto-Detect via GPS handler
  const handleUseGpsLocation = () => {
    setGpsDetecting(true);
    setGpsNotice(null);
    setError(null);
    onRequestGps();

    if (!navigator.geolocation) {
      setError('Geolocation is not supported by your browser.');
      setGpsDetecting(false);
      return;
    }

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const { latitude, longitude } = pos.coords;
          const res = await fetch(`/api/reverse-geocode?lat=${latitude}&lng=${longitude}`);
          if (res.ok) {
            const data = await res.json();
            if (data.state) setState(data.state);
            if (data.city) setCity(data.city);
            if (data.pincode) setPincode(data.pincode);
            setGpsNotice(`Auto-filled: ${data.city || 'Area'}, ${data.state || ''} ${data.pincode ? `(${data.pincode})` : ''}`);
          } else if (userLocation.city) {
            if (userLocation.state) setState(userLocation.state);
            if (userLocation.city) setCity(userLocation.city);
            if (userLocation.pincode) setPincode(userLocation.pincode);
            setGpsNotice(`Auto-filled from GPS: ${userLocation.city}, ${userLocation.state || ''}`);
          }
        } catch {
          if (userLocation.city) {
            if (userLocation.state) setState(userLocation.state);
            if (userLocation.city) setCity(userLocation.city);
            if (userLocation.pincode) setPincode(userLocation.pincode);
            setGpsNotice(`Auto-filled: ${userLocation.city}`);
          }
        } finally {
          setGpsDetecting(false);
        }
      },
      (err) => {
        if (userLocation.city) {
          if (userLocation.state) setState(userLocation.state);
          if (userLocation.city) setCity(userLocation.city);
          if (userLocation.pincode) setPincode(userLocation.pincode);
          setGpsNotice(`Auto-filled: ${userLocation.city}`);
        } else {
          setError(`GPS detection: ${err.message}`);
        }
        setGpsDetecting(false);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const categoryScrollRef = useRef<HTMLDivElement>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successWorker, setSuccessWorker] = useState<WorkerProfile | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    // Validations
    if (!name.trim()) {
      setError('Please enter your full name or artisan team name.');
      return;
    }

    const cleanPhone = phone.replace(/[^0-9]/g, '');
    if (cleanPhone.length < 10) {
      setError('Please enter a valid 10-digit mobile phone number.');
      return;
    }

    if (!city.trim()) {
      setError('Please provide your service city.');
      return;
    }

    if (!state.trim()) {
      setError('Please select your state or union territory.');
      return;
    }

    const expNum = parseInt(experience, 10);
    if (isNaN(expNum) || expNum < 0 || expNum > 60) {
      setError('Please enter valid experience in years (0 to 60).');
      return;
    }

    if (!consentAccepted) {
      setError('Please agree to the Terms & Conditions and Safety Disclaimer to continue.');
      return;
    }

    setLoading(true);

    try {
      const formattedPhone = cleanPhone.startsWith('91')
        ? `+${cleanPhone}`
        : `+91 ${cleanPhone.slice(-10, -5)} ${cleanPhone.slice(-5)}`;

      // Get logged in user if available
      let currentUserId: string | undefined;
      let currentWorkerId: string | undefined;
      let currentUserEmail: string | undefined;
      try {
        const stored = localStorage.getItem('quick_karya_user');
        if (stored) {
          const parsed = JSON.parse(stored);
          currentUserId = parsed?.id;
          currentWorkerId = parsed?.workerId;
          currentUserEmail = typeof parsed?.email === 'string' ? parsed.email.trim().toLowerCase() : undefined;
        }
      } catch {}

      const derivedVehicleType =
        category === 'Driver' ? getVehicleTypeForDriverSubRole(subRole) : undefined;

      const cleanWorkPhotos = sanitizeWorkPhotos(workPhotos);
      const payload = {
        id: existingWorker?.id,
        name: name.trim(),
        category,
        subRole: subRole ? subRole.trim() : undefined,
        vehicleType: derivedVehicleType,
        experience: expNum,
        hourlyRate: 0,
        rate: 0,
        phone: formattedPhone,
        city: city.trim(),
        state: state.trim(),
        pincode: pincode.trim(),
        latitude: userLocation.latitude,
        longitude: userLocation.longitude,
        photo: photo || undefined,
        workPhotos: cleanWorkPhotos,
        pushToken: existingWorker?.pushToken,
        fcmToken: existingWorker?.fcmToken,
        userId: currentUserId,
        email: existingWorker?.email || currentUserEmail,
        workerId: existingWorker?.workerId || currentWorkerId,
        consentAcceptedAt: existingWorker?.consentAcceptedAt || new Date().toISOString(),
        consentVersion: LEGAL_CONSENT_VERSION
      };

      const res = await fetch(getApiUrl('/api/workers'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || 'Failed to register worker profile.');
      }

      const data = await res.json();
      const savedWorker: WorkerProfile = {
        ...data.worker,
        workPhotos: sanitizeWorkPhotos(data.worker?.workPhotos ?? cleanWorkPhotos)
      };
      await saveWorkerToCloud(savedWorker).catch(() => {});
      setSuccessWorker(savedWorker);
      onWorkerRegistered(savedWorker);

      // Keep user profile in sync with new name & worker ID
      try {
        const stored = localStorage.getItem('quick_karya_user');
        if (stored) {
          const u = JSON.parse(stored);
          u.name = data.worker.name;
          u.role = 'worker';
          u.workerId = data.worker.workerId;
          if (data.worker.photo) u.profilePhoto = data.worker.photo;
          u.consentAcceptedAt = savedWorker.consentAcceptedAt;
          u.consentVersion = savedWorker.consentVersion;
          localStorage.setItem('quick_karya_user', JSON.stringify(u));
        }
      } catch {}

      // Trigger automatic local push notification & in-app activity alert
      triggerRegistrationNotification(data.worker.name, data.worker.category).catch(() => {});
    } catch (err: any) {
      setError(err.message || 'Something went wrong while submitting.');
    } finally {
      setLoading(false);
    }
  };

  if (successWorker) {
    return (
      <div className="pb-20 pt-4 space-y-4">
        <div
          id="registration-success-card"
          className="bg-white rounded-3xl p-6 border border-amber-300 shadow-lg text-center space-y-4"
        >
          {/* Avatar / Photo with Checkmark Badge */}
          <div className="relative w-20 h-20 mx-auto">
            {successWorker.photo ? (
              <img
                src={successWorker.photo}
                alt={successWorker.name}
                referrerPolicy="no-referrer"
                className="w-20 h-20 rounded-full object-cover border-2 border-[#FFA500] shadow-md"
              />
            ) : (
              <div className="w-20 h-20 rounded-full bg-gradient-to-br from-[#001F3F] to-[#001428] text-white flex items-center justify-center font-bold text-2xl shadow-md border-2 border-[#FFA500]/50">
                {successWorker.name
                  .split(' ')
                  .map((n) => n[0])
                  .filter(Boolean)
                  .slice(0, 2)
                  .join('')
                  .toUpperCase() || 'WK'}
              </div>
            )}
            <div className="absolute -bottom-1.5 -right-1.5 w-7 h-7 bg-[#FFA500] rounded-full flex items-center justify-center text-white border-2 border-white shadow-xs">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>

          <div>
            <span className="inline-flex items-center gap-1 px-3 py-1 bg-amber-50 text-[#001F3F] border border-amber-200 rounded-full text-xs font-semibold">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#FFA500]" />
              Published Active Listing
            </span>
            <h2 className="text-xl font-extrabold text-gray-900 mt-2">
              Welcome to Quick Karya!
            </h2>
            <p className="text-sm text-gray-600 mt-1">
              Your profile for <strong className="text-[#001F3F]">{successWorker.name}</strong> is now live in the 100% free contact directory. Clients can find and call you directly!
            </p>
          </div>

          {/* Directory Details Breakdown */}
          <div className="bg-amber-50 rounded-2xl p-4 text-left border border-amber-200 space-y-2 text-xs">
            <div className="flex justify-between items-center">
              <span className="text-gray-500">Service Category:</span>
              <span className="font-bold text-[#001F3F]">{successWorker.category}</span>
            </div>

            <div className="flex justify-between items-center">
              <span className="text-gray-500">Direct Phone:</span>
              <span className="font-bold font-mono text-gray-800">{successWorker.phone}</span>
            </div>

            <div className="flex justify-between items-center">
              <span className="text-gray-500">Experience:</span>
              <span className="font-bold text-gray-800">{successWorker.experience} years</span>
            </div>

            <div className="flex justify-between items-center">
              <span className="text-gray-500">Location:</span>
              <span className="font-bold text-gray-800">
                {successWorker.city}{successWorker.state ? `, ${successWorker.state}` : ''} ({successWorker.pincode})
              </span>
            </div>
          </div>

          <div className="space-y-2 pt-2">
            <button
              id="view-in-workers-btn"
              onClick={onGoToWorkers}
              className="w-full py-3.5 px-4 bg-[#001F3F] hover:bg-[#002e5d] text-white font-bold rounded-xl shadow-md text-sm flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              <span>View Your Profile in Directory</span>
              <ArrowRight className="w-4 h-4" />
            </button>

            <button
              onClick={() => {
                setSuccessWorker(null);
                setName('');
                setPhone('');
                setPhoto('');
                setWorkPhotos([]);
              }}
              className="w-full py-2.5 px-4 text-[#001F3F] hover:bg-amber-50 rounded-xl text-xs font-semibold cursor-pointer transition-colors"
            >
              Register Another Worker
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="pb-24 pt-2 space-y-4">
      {/* Instagram-Style Navigation Bar with bold 'Done' action button */}
      <div className="flex items-center justify-between px-3 py-2.5 bg-[#001933] border border-[#FFA500]/30 rounded-2xl shadow-sm text-white">
        <button
          type="button"
          onClick={onGoToWorkers}
          className="text-xs font-semibold text-[#FFD700] hover:text-white flex items-center gap-1 cursor-pointer"
        >
          ‹ Directory
        </button>
        <h2 className="text-sm font-bold text-white tracking-wide">
          {existingWorker ? 'Edit Artisan Profile' : 'Register Artisan'}
        </h2>
        <button
          type="button"
          onClick={() => {
            const form = document.querySelector('form');
            if (form) form.requestSubmit();
          }}
          className="text-xs font-extrabold text-[#001F3F] bg-[#FFA500] hover:bg-[#FF8C00] px-4 py-1.5 rounded-full cursor-pointer shadow-md transition-all active:scale-95"
        >
          Done
        </button>
      </div>
      {/* Banner */}
      <div className="bg-[#001F3F] text-white rounded-2xl p-4 shadow-sm relative overflow-hidden border border-[#FFA500]/25">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-xl bg-[#002d5c] border border-amber-400/40 flex items-center justify-center shrink-0">
            <UserPlus className="w-6 h-6 text-[#FFD700]" />
          </div>
          <div>
            <h2 className="text-lg font-bold">Worker Registration</h2>
            <p className="text-xs text-[#FFD700] mt-0.5">
              100% free proximity contact directory — connect directly with clients
            </p>
          </div>
        </div>
      </div>

      {/* Error Alert */}
      {error && (
        <div
          id="registration-error-alert"
          className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 flex items-start gap-2"
        >
          <AlertCircle className="w-4 h-4 shrink-0 text-red-500 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {/* Registration Form (Only Profile Photo, Name, Category, Experience, Mobile, City, State, Pincode) */}
      <form
        id="worker-registration-form"
        onSubmit={handleSubmit}
        className="bg-white rounded-2xl p-4 border border-gray-200 shadow-xs space-y-4"
      >
        {/* Full Name */}
        <div>
          <label className="block text-xs font-bold text-gray-700 mb-1">
            Full Name or Team Name <span className="text-red-500">*</span>
          </label>
          <input
            id="reg-input-name"
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Rajesh Sharma"
            className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 focus:outline-none focus:ring-2 focus:ring-[#001F3F] focus:border-transparent text-sm"
          />
        </div>

        {/* Service Category Selector with vibrant chips, scroll indicator, and dark green active state */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label className="text-xs font-bold text-gray-700 flex items-center gap-1">
              Service Category <span className="text-red-500">*</span>
            </label>
            <button
              type="button"
              onClick={() => setIsAllCategoriesOpen(true)}
              className="flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-50 hover:bg-amber-100 border border-amber-300 text-[10px] font-bold text-amber-900 cursor-pointer transition-colors"
              title="Open full view of all service categories"
            >
              <span className="tracking-widest">•••</span>
              <ArrowRight className="w-3 h-3 animate-pulse text-amber-900" />
              <span>View All ({CATEGORIES.length})</span>
            </button>
          </div>

          <div className="relative flex items-center gap-1.5">
            <div
              ref={categoryScrollRef}
              className="flex-1 flex gap-2 overflow-x-auto pb-1.5 pt-0.5 scrollbar-none"
              style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
            >
              {CATEGORIES.map((c) => {
                const isSelected = category === c.name;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      setCategory(c.name);
                      setSubRole('');
                    }}
                    className={`whitespace-nowrap px-3.5 py-1.5 rounded-full text-xs font-bold transition-all duration-150 flex items-center gap-1.5 cursor-pointer shrink-0 shadow-xs ${
                      isSelected
                        ? 'bg-[#001F3F] text-white border-2 border-[#001F3F] shadow-sm scale-102 ring-1 ring-amber-400/50'
                        : 'bg-[#FFD700] hover:bg-[#ffe033] text-black border-2 border-yellow-400 active:scale-95'
                    }`}
                  >
                    {isSelected && (
                      <span className="w-3.5 h-3.5 rounded-full bg-white text-[#064e3b] flex items-center justify-center text-[10px] font-black shrink-0 leading-none">
                        <Check className="w-2.5 h-2.5 stroke-[3.5]" />
                      </span>
                    )}
                    <span>{c.name}</span>
                  </button>
                );
              })}
            </div>

            {/* Expand All Categories Modal Button */}
            <button
              type="button"
              title="View all service categories"
              onClick={() => setIsAllCategoriesOpen(true)}
              className="shrink-0 px-2 py-1.5 bg-amber-100 hover:bg-amber-200 text-amber-900 border border-amber-300 rounded-xl flex items-center gap-1 text-xs font-bold shadow-xs transition-colors cursor-pointer"
            >
              <span className="text-[10px] tracking-tighter text-amber-700 font-extrabold">••</span>
              <ArrowRight className="w-3.5 h-3.5 animate-pulse" />
            </button>
          </div>

          {/* Hidden Synchronized Select for Accessibility / DOM compatibility */}
          <select
            id="reg-select-category"
            value={category}
            onChange={(e) => {
              const newCat = e.target.value as ServiceCategory;
              setCategory(newCat);
              setSubRole('');
            }}
            className="sr-only"
            aria-hidden="true"
            tabIndex={-1}
          >
            {CATEGORIES.map((c) => (
              <option key={c.id} value={c.name}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        {/* Sub-Role Selector for Categories with Specialized Roles */}
        {CATEGORY_SUB_ROLES[category] && (
          <div>
            <label className="block text-xs font-bold text-gray-700 mb-1">
              Select Specific Role / Sub-Role
            </label>
            <div className="flex flex-wrap gap-2">
              {CATEGORY_SUB_ROLES[category]!.map((role) => (
                <button
                  key={role}
                  type="button"
                  onClick={() => setSubRole(subRole === role ? '' : role)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all cursor-pointer inline-flex items-center gap-1 ${
                    subRole === role
                      ? 'bg-[#001F3F] text-white border-[#001F3F] shadow-xs'
                      : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'
                  }`}
                >
                  {subRole === role && <Check className="w-3 h-3 shrink-0" />}
                  <span>{role}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Experience (Years) */}
        <div>
          <label className="block text-xs font-bold text-gray-700 mb-1">
            Experience (Years) <span className="text-red-500">*</span>
          </label>
          <div className="relative">
            <input
              id="reg-input-experience"
              type="number"
              min="0"
              max="50"
              required
              value={experience}
              onChange={(e) => setExperience(e.target.value)}
              placeholder="4"
              className="w-full pl-8 pr-3 py-2.5 rounded-xl border border-gray-300 focus:outline-none focus:ring-2 focus:ring-[#001F3F] text-sm bg-white"
            />
            <Briefcase className="w-4 h-4 text-gray-400 absolute left-2.5 top-3" />
          </div>
        </div>

        {/* Mobile Number */}
        <div>
          <label className="block text-xs font-bold text-gray-700 mb-1">
            Mobile Number (Calls will connect here) <span className="text-red-500">*</span>
          </label>
          <div className="relative">
            <input
              id="reg-input-phone"
              type="tel"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="10-digit mobile number"
              className="w-full pl-8 pr-3 py-2.5 rounded-xl border border-gray-300 focus:outline-none focus:ring-2 focus:ring-[#001F3F] text-sm bg-white font-medium"
            />
            <Phone className="w-4 h-4 text-gray-400 absolute left-2.5 top-3" />
          </div>
        </div>

        {/* Location Section Header with Auto-Detect via GPS Button */}
        <div className="pt-2 border-t border-gray-100">
          <div className="flex items-center justify-between gap-2 mb-2">
            <label className="text-xs font-bold text-gray-700 flex items-center gap-1">
              <MapPin className="w-3.5 h-3.5 text-[#001F3F]" />
              <span>Service Location Details</span>
            </label>
            <button
              id="btn-use-gps-location"
              type="button"
              onClick={handleUseGpsLocation}
              disabled={gpsDetecting}
              className="px-2.5 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-300 text-[#001F3F] text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
              title="Auto-detect State, City, and Pincode using device GPS"
            >
              {gpsDetecting ? (
                <>
                  <Loader2 className="w-3 h-3 animate-spin text-[#FFA500]" />
                  <span>Locating...</span>
                </>
              ) : (
                <>
                  <Navigation className="w-3 h-3 text-[#FFA500]" />
                  <span>Use Current Location</span>
                </>
              )}
            </button>
          </div>

          {/* GPS Detection Confirmation Banner */}
          {gpsNotice && (
            <div className="mb-2 p-2 rounded-lg bg-amber-50/80 border border-amber-200 text-[11px] text-[#001F3F] font-medium flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 min-w-0">
                <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span className="truncate">{gpsNotice}</span>
              </span>
              <button
                type="button"
                onClick={() => setGpsNotice(null)}
                aria-label="Dismiss GPS notice"
                className="text-[#FFA500] hover:text-[#001F3F] ml-1 inline-flex items-center justify-center shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* State Selection */}
        <div>
          <label className="block text-xs font-bold text-gray-700 mb-1">
            State <span className="text-red-500">*</span>
          </label>
          <div className="relative">
            <select
              id="reg-select-state"
              value={state}
              onChange={(e) => {
                const newState = e.target.value;
                setState(newState);
                const newCities = getCitiesForState(newState);
                if (newCities.length > 0 && !newCities.includes(city)) {
                  setCity(newCities[0]);
                }
              }}
              className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 bg-white focus:outline-none focus:ring-2 focus:ring-[#001F3F] text-sm font-medium text-gray-900 cursor-pointer appearance-none pr-9"
            >
              {INDIAN_STATES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
            <ChevronDown className="w-4 h-4 text-gray-500 absolute right-3 top-3.5 pointer-events-none" />
          </div>
        </div>

        {/* Dynamic City Selection: Combo-Box with State Filtering & Free Manual Typing */}
        <div className="relative">
          <div className="flex items-center justify-between mb-1">
            <label className="text-xs font-bold text-gray-700">
              City / Town <span className="text-red-500">*</span>
            </label>
            <span className="text-[11px] text-[#001F3F] font-medium">
              Pick from {state} or type custom
            </span>
          </div>

          <div className="relative">
            <input
              id="reg-input-city"
              type="text"
              required
              value={city}
              onChange={(e) => {
                setCity(e.target.value);
                setCityDropdownOpen(true);
              }}
              onFocus={() => setCityDropdownOpen(true)}
              placeholder={`Type or pick city in ${state}...`}
              className="w-full pl-3.5 pr-10 py-2.5 rounded-xl border border-gray-300 focus:outline-none focus:ring-2 focus:ring-[#001F3F] text-sm bg-white font-medium"
            />
            <button
              type="button"
              onClick={() => setCityDropdownOpen(!cityDropdownOpen)}
              className="absolute right-2 top-2 p-1 text-gray-500 hover:text-[#001F3F] cursor-pointer"
              title="Toggle city suggestions"
            >
              <ChevronDown className={`w-4 h-4 transition-transform ${cityDropdownOpen ? 'rotate-180' : ''}`} />
            </button>
          </div>

          {/* Quick-select chips for top cities in current state */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-1.5 pb-0.5">
            <span className="text-[10px] text-gray-400 font-medium shrink-0">Popular:</span>
            {stateCities.slice(0, 5).map((quickCity) => (
              <button
                key={quickCity}
                type="button"
                onClick={() => {
                  setCity(quickCity);
                  setCityDropdownOpen(false);
                }}
                className={`px-2 py-0.5 text-[11px] rounded-md font-medium whitespace-nowrap transition-colors cursor-pointer border ${
                  city === quickCity
                    ? 'bg-[#001F3F] text-white border-[#001F3F]'
                    : 'bg-amber-50/70 text-[#001F3F] border-amber-200 hover:bg-amber-100'
                }`}
              >
                {quickCity}
              </button>
            ))}
          </div>

          {/* Dropdown suggestions menu */}
          {cityDropdownOpen && (
            <div className="absolute z-30 left-0 right-0 mt-1 bg-white border border-gray-200 rounded-xl shadow-xl max-h-52 overflow-y-auto">
              <div className="p-2 border-b border-gray-100 flex items-center justify-between bg-gray-50 text-[11px] text-gray-500 font-medium sticky top-0">
                <span>Suggested in {state} ({filteredCities.length})</span>
                <button
                  type="button"
                  onClick={() => setCityDropdownOpen(false)}
                  className="text-gray-400 hover:text-gray-600 px-1 inline-flex items-center gap-1"
                >
                  <X className="w-3 h-3" />
                  <span>Close</span>
                </button>
              </div>

              {/* Custom town option if typed text doesn't exactly match */}
              {city.trim() && !stateCities.some((c) => c.toLowerCase() === city.trim().toLowerCase()) && (
                <button
                  type="button"
                  onClick={() => setCityDropdownOpen(false)}
                  className="w-full text-left px-3.5 py-2 text-xs text-[#001F3F] font-bold bg-amber-50 hover:bg-amber-100 border-b border-amber-200 flex items-center justify-between cursor-pointer"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <Pencil className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                    <span>Use custom: &quot;{city.trim()}&quot;</span>
                  </span>
                  <span className="text-[10px] bg-amber-200 text-[#001F3F] px-1.5 py-0.5 rounded">Custom</span>
                </button>
              )}

              {filteredCities.map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => {
                    setCity(item);
                    setCityDropdownOpen(false);
                  }}
                  className={`w-full text-left px-3.5 py-2 text-xs flex items-center justify-between transition-colors cursor-pointer ${
                    city === item
                      ? 'bg-[#001F3F] text-white font-bold'
                      : 'hover:bg-amber-50 text-gray-800'
                  }`}
                >
                  <span>{item}</span>
                  {city === item && <CheckCircle2 className="w-3.5 h-3.5 text-white" />}
                </button>
              ))}

              {filteredCities.length === 0 && (
                <div className="p-3 text-center text-xs text-gray-500">
                  <p>No predefined cities match &quot;{city}&quot;</p>
                  <button
                    type="button"
                    onClick={() => setCityDropdownOpen(false)}
                    className="mt-1 text-[11px] text-[#001F3F] font-bold underline cursor-pointer"
                  >
                    Keep custom city name &quot;{city}&quot;
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Pincode */}
        <div>
          <label className="block text-xs font-bold text-gray-700 mb-1">
            Pincode <span className="text-red-500">*</span>
          </label>
          <input
            id="reg-input-pincode"
            type="text"
            required
            maxLength={6}
            value={pincode}
            onChange={(e) => setPincode(e.target.value)}
            placeholder="e.g. 799001"
            className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 focus:outline-none focus:ring-2 focus:ring-[#001F3F] text-sm bg-white font-mono"
          />
        </div>

        {/* Legal & Safety Consent Checkbox */}
        <div
          className={`p-3 rounded-xl border transition-colors ${
            error && error.includes('Terms & Conditions') && !consentAccepted
              ? 'bg-red-50/70 border-red-300'
              : 'bg-amber-50/60 border-amber-200/80'
          }`}
        >
          <label className="flex items-start gap-2.5 cursor-pointer select-none">
            <input
              id="worker-consent-checkbox"
              type="checkbox"
              checked={consentAccepted}
              onChange={(e) => {
                setConsentAccepted(e.target.checked);
                if (e.target.checked && error?.includes('Terms & Conditions')) {
                  setError(null);
                }
              }}
              className="mt-0.5 w-4 h-4 rounded border-[#001F3F]/40 accent-[#001F3F] shrink-0 cursor-pointer"
            />
            <span className="text-[11px] leading-snug text-[#001F3F]/90 font-medium">
              I agree to the{' '}
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  setLegalDocOpen('terms');
                }}
                className="font-bold text-[#001F3F] underline decoration-[#FFA500] underline-offset-2 hover:text-[#003366] cursor-pointer"
              >
                Terms &amp; Conditions
              </button>{' '}
              and{' '}
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  setLegalDocOpen('disclaimer');
                }}
                className="font-bold text-[#001F3F] underline decoration-[#FFA500] underline-offset-2 hover:text-[#003366] cursor-pointer"
              >
                Safety Disclaimer
              </button>
              , and{' '}
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  setLegalDocOpen('privacy');
                }}
                className="font-bold text-[#001F3F] underline decoration-[#FFA500] underline-offset-2 hover:text-[#003366] cursor-pointer"
              >
                Privacy Policy
              </button>
              , and acknowledge that Quick Karya is only a discovery directory with no commission or supervision.
            </span>
          </label>
          {error && error.includes('Terms & Conditions') && !consentAccepted && (
            <p className="mt-1.5 pl-6 text-[10.5px] font-bold text-red-700">
              {error}
            </p>
          )}
        </div>

        {/* Submit Button */}
        <div className="pt-1">
          <button
            id="submit-worker-btn"
            type="submit"
            disabled={loading}
            className="w-full py-3.5 px-4 bg-[#FFA500] hover:bg-[#FF8C00] active:bg-[#e07b00] text-[#001F3F] font-black rounded-xl shadow-lg text-sm flex items-center justify-center gap-2 cursor-pointer transition-all disabled:opacity-60"
          >
            {loading ? (
              <span>Saving Profile...</span>
            ) : (
              <>
                <CheckCircle2 className="w-4 h-4" />
                <span>{existingWorker ? 'Update Artisan Profile' : 'Publish Free Profile'}</span>
              </>
            )}
          </button>
        </div>
      </form>

      {/* All Service Categories Modal Sheet */}
      {isAllCategoriesOpen && (
        <div
          onClick={() => setIsAllCategoriesOpen(false)}
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[1px] flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-lg bg-[#0B192C] border border-[#1e4d8c] rounded-t-3xl sm:rounded-2xl shadow-2xl max-h-[82vh] flex flex-col overflow-hidden"
          >
            <div className="px-4 py-3.5 border-b border-[#1e4d8c] flex items-center justify-between bg-[#001F3F]">
              <div>
                <h3 className="text-sm font-black text-white">
                  All Service Categories ({CATEGORIES.length})
                </h3>
                <p className="text-[11px] text-amber-300 font-medium">
                  Tap any trade to select your primary service
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsAllCategoriesOpen(false)}
                className="p-1.5 rounded-full bg-white/10 hover:bg-white/20 text-[#FFA500] cursor-pointer"
                aria-label="Close all categories"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 overflow-y-auto grid grid-cols-2 gap-2.5">
              {CATEGORIES.map((c) => {
                const isSelected = category === c.name;
                return (
                  <button
                    key={`all-cat-${c.id}`}
                    type="button"
                    onClick={() => {
                      setCategory(c.name);
                      setSubRole('');
                      setIsAllCategoriesOpen(false);
                    }}
                    className={`text-left p-3 rounded-xl border transition-all cursor-pointer flex items-start justify-between gap-2 ${
                      isSelected
                        ? 'bg-[#FFA500] border-[#FFD700] text-[#001F3F] shadow-md ring-2 ring-[#FFD700]/60'
                        : 'bg-[#001F3F] hover:bg-[#0a2e5c] border-[#1e4d8c] text-white'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <p
                        className={`text-xs font-extrabold leading-snug ${
                          isSelected ? 'text-[#001F3F]' : 'text-white'
                        }`}
                      >
                        {c.name}
                      </p>
                      <p
                        className={`text-[10px] font-medium mt-0.5 truncate ${
                          isSelected ? 'text-[#001F3F]/80' : 'text-amber-300/90'
                        }`}
                      >
                        {c.hindiName}
                      </p>
                    </div>
                    {isSelected && (
                      <span className="w-5 h-5 rounded-full bg-[#001F3F] text-[#FFD700] flex items-center justify-center shrink-0">
                        <Check className="w-3 h-3 stroke-[3]" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      <LegalDocumentModal docType={legalDocOpen} onClose={() => setLegalDocOpen(null)} />
    </div>
  );
};
