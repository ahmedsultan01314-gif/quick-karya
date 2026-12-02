import React, { useState, useEffect } from 'react';
import { AppUser, UserLocation, CallLogRecord } from '../types';
import {
  Settings,
  Bell,
  MapPin,
  ShieldCheck,
  Smartphone,
  RefreshCw,
  LogOut,
  Info,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  Check,
  User,
  Radio,
  Sliders,
  Phone,
  PhoneCall,
  Trash2,
  Clock,
  Share2,
  ExternalLink
} from 'lucide-react';
import {
  getCallHistory,
  clearCallHistory,
  deleteCallRecord,
  CALL_HISTORY_UPDATED_EVENT
} from '../utils/callHistory';

interface SettingsViewProps {
  user: AppUser | null;
  userLocation: UserLocation;
  onRequestLiveGps: () => void;
  onLogout: () => void;
  onDeleteAccount?: () => Promise<void> | void;
  onDone: () => void;
  onRefreshDirectory?: () => void;
  hasActiveWorkerProfile?: boolean;
  activeWorkerId?: string;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  user,
  userLocation,
  onRequestLiveGps,
  onLogout,
  onDeleteAccount,
  onDone,
  onRefreshDirectory,
  hasActiveWorkerProfile = false,
  activeWorkerId
}) => {
  const [pushNotifs, setPushNotifs] = useState(true);
  const [callAlerts, setCallAlerts] = useState(true);
  const [sosAlerts, setSosAlerts] = useState(true);
  const [autoShareGps, setAutoShareGps] = useState(true);
  const [clearingCache, setClearingCache] = useState(false);
  const [clearedNotice, setClearedNotice] = useState(false);
  const [shareCopied, setShareCopied] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [isCallHistoryExpanded, setIsCallHistoryExpanded] = useState(false);
  const [callHistory, setCallHistory] = useState<CallLogRecord[]>(() => getCallHistory());

  const customerIdSeed = user?.id || user?.email || user?.phone || '799001';
  const customerAccountId = `QK-CUST-${Math.abs(
    customerIdSeed.split('').reduce((a, b) => a + b.charCodeAt(0), 10000)
  )}`;
  const resolvedWorkerId = activeWorkerId || user?.workerId;

  const SHARE_APP_URL = 'https://ais-pre-hpm4hugeyt2slmwiro2zk5-94418484178.asia-southeast1.run.app';
  const SHARE_APP_MESSAGE = `Check out Quick Karya — Direct Artisan Call Directory for Plumbers, Electricians, Drivers & Local Workers near you: ${SHARE_APP_URL}`;

  const handleShareApp = async () => {
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        await navigator.share({
          title: 'Quick Karya — Direct Artisan Call Directory',
          text: 'Find verified local plumbers, electricians, drivers & artisans near you with zero middlemen.',
          url: SHARE_APP_URL
        });
        return;
      }
    } catch {
      // Fallback to clipboard below
    }
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard) {
        await navigator.clipboard.writeText(SHARE_APP_MESSAGE);
        setShareCopied(true);
        setTimeout(() => setShareCopied(false), 3000);
      }
    } catch {}
  };

  useEffect(() => {
    setCallHistory(getCallHistory());
    const handleUpdate = () => {
      setCallHistory(getCallHistory());
    };
    if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      window.addEventListener(CALL_HISTORY_UPDATED_EVENT, handleUpdate);
      return () => {
        if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
          window.removeEventListener(CALL_HISTORY_UPDATED_EVENT, handleUpdate);
        }
      };
    }
  }, []);

  const handleCallAgain = (phone: string) => {
    const raw = phone.replace(/[^0-9+]/g, '');
    window.location.href = `tel:${raw}`;
  };

  const handleDeleteLog = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    deleteCallRecord(id);
    setCallHistory(getCallHistory());
  };

  const handleClearAllLogs = () => {
    clearCallHistory();
    setCallHistory([]);
  };

  const handleClearCache = () => {
    setClearingCache(true);
    setTimeout(() => {
      try {
        if (typeof localStorage !== 'undefined') {
          const userBackup = localStorage.getItem('quick_karya_user');
          localStorage.clear();
          if (userBackup) {
            localStorage.setItem('quick_karya_user', userBackup);
          }
        }
      } catch {}
      if (onRefreshDirectory) onRefreshDirectory();
      setClearingCache(false);
      setClearedNotice(true);
      setTimeout(() => setClearedNotice(false), 3000);
    }, 600);
  };

  return (
    <div className="space-y-4 pb-20">
      {/* Top Settings Header (No Done Button) */}
      <div className="bg-[#001933] border-b border-[#FFA500]/30 px-4 py-3 flex items-center justify-between sticky top-0 z-30 shadow-md">
        <button
          onClick={onDone}
          className="text-amber-400 font-semibold text-sm hover:text-amber-300 transition-colors cursor-pointer w-14 text-left"
        >
          ‹ Home
        </button>
        <h2 className="text-white font-bold text-base tracking-wide flex items-center gap-1.5">
          <Settings className="w-4 h-4 text-[#FFA500]" />
          Settings & Preferences
        </h2>
        <div className="w-14" />
      </div>

      <div className="px-3 space-y-4 max-w-md mx-auto">
        {/* Account Info Card */}
        <div className="bg-white rounded-2xl p-4 border border-gray-200 shadow-xs space-y-3">
          <div className="flex items-center gap-3">
            <div className="w-14 h-14 rounded-full overflow-hidden border-2 border-[#FFA500] shadow-md shrink-0 bg-[#001F3F] flex items-center justify-center">
              {user?.profilePhoto || user?.avatar ? (
                <img
                  src={user.profilePhoto || user.avatar}
                  alt={user?.name || 'User'}
                  className="w-full h-full object-cover"
                />
              ) : (
                <User className="w-7 h-7 text-amber-300" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 flex-wrap">
                <h3 className="font-bold text-gray-900 text-sm truncate">
                  {user?.name || 'Quick Karya Member'}
                </h3>
                {user?.verified && (
                  <span className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-bold border border-emerald-300">
                    <Check className="w-3 h-3 text-emerald-600" />
                    Verified
                  </span>
                )}
              </div>
              <p className="text-xs text-gray-500 truncate mt-0.5">
                {user?.email || user?.phone || 'Direct Artisan Contact'}
              </p>
              <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-[#001F3F] text-amber-300 uppercase tracking-wide">
                  {hasActiveWorkerProfile ? 'Artisan / Worker' : 'Customer Account'}
                </span>
                <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-md bg-amber-50 text-[#001F3F] border border-amber-300">
                  {hasActiveWorkerProfile && resolvedWorkerId
                    ? `ID: ${resolvedWorkerId}`
                    : `CUSTOMER ID: ${customerAccountId}`}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Collapsible Worker Call History Accordion (Collapsed by Default) */}
        <div className="bg-white rounded-2xl border border-gray-200 shadow-xs overflow-hidden">
          <button
            type="button"
            id="settings-call-history-toggle"
            onClick={() => setIsCallHistoryExpanded((prev) => !prev)}
            className="w-full p-3.5 flex items-center justify-between bg-[#001F3F] hover:bg-[#002b54] text-white transition-colors cursor-pointer"
          >
            <span className="flex items-center gap-2 text-xs font-bold">
              <PhoneCall className="w-4 h-4 text-[#FFA500]" />
              <span>
                Call History ({callHistory.length}) - {isCallHistoryExpanded ? 'Hide' : 'View'}
              </span>
            </span>
            {isCallHistoryExpanded ? (
              <ChevronUp className="w-4 h-4 text-[#FFD700]" />
            ) : (
              <ChevronDown className="w-4 h-4 text-[#FFD700]" />
            )}
          </button>

          {isCallHistoryExpanded && (
            <div className="p-4 space-y-3 border-t border-gray-200">
              <div className="flex items-center justify-between border-b border-gray-100 pb-2">
                <span className="text-[11px] font-bold text-gray-600 uppercase tracking-wider">
                  Recent Calls &amp; Inquiries
                </span>
                {callHistory.length > 0 && (
                  <button
                    type="button"
                    onClick={handleClearAllLogs}
                    className="text-[11px] font-bold text-red-600 hover:text-red-700 cursor-pointer"
                  >
                    Clear History
                  </button>
                )}
              </div>

          {callHistory.length === 0 ? (
            <div className="py-6 text-center border border-dashed border-gray-200 rounded-xl space-y-1">
              <Phone className="w-6 h-6 text-gray-300 mx-auto" />
              <p className="text-xs font-semibold text-gray-700">No Call History Yet</p>
              <p className="text-[11px] text-gray-400 max-w-xs mx-auto">
                Calls and WhatsApp inquiries you make to local artisans will be saved here for quick recall.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
              {callHistory.map((log) => {
                const date = new Date(log.timestamp);
                const formattedTime = date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
                const formattedDate = date.toLocaleDateString([], { month: 'short', day: 'numeric' });

                return (
                  <div
                    key={log.id}
                    className="p-3 rounded-xl bg-gray-50 border border-gray-200 flex items-center justify-between gap-2.5 hover:border-amber-300 transition-all"
                  >
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <div className="w-10 h-10 rounded-full bg-[#001F3F] text-amber-300 border border-[#FFA500]/40 flex items-center justify-center font-bold text-xs shrink-0 overflow-hidden shadow-xs">
                        {log.workerPhoto ? (
                          <img
                            src={log.workerPhoto}
                            alt={log.workerName}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          log.workerName.slice(0, 2).toUpperCase()
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <h5 className="text-xs font-bold text-gray-900 truncate">
                            {log.workerName}
                          </h5>
                          <span
                            className={`text-[9px] font-extrabold uppercase px-1.5 py-0.2 rounded-md ${
                              log.type === 'sos'
                                ? 'bg-red-100 text-red-700 border border-red-200'
                                : log.type === 'whatsapp'
                                ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                                : 'bg-blue-100 text-blue-800 border border-blue-200'
                            }`}
                          >
                            {log.type === 'sos'
                              ? '🚨 Highway SOS'
                              : log.type === 'whatsapp'
                              ? '💬 WhatsApp'
                              : '📞 Phone Call'}
                          </span>
                        </div>

                        <div className="flex items-center gap-2 text-[11px] text-gray-500 mt-0.5">
                          <span className="font-medium text-amber-700">{log.workerCategory}</span>
                          <span>•</span>
                          <span className="font-mono">{log.workerPhone}</span>
                        </div>

                        <div className="flex items-center gap-1 text-[10px] text-gray-400 mt-0.5">
                          <Clock className="w-3 h-3" />
                          <span>{formattedDate}, {formattedTime}</span>
                          {log.location && (
                            <>
                              <span>•</span>
                              <span className="truncate max-w-[120px]">{log.location}</span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleCallAgain(log.workerPhone)}
                        className="p-2 rounded-lg bg-[#FFA500] hover:bg-[#FF8C00] text-[#001F3F] font-bold text-xs flex items-center gap-1 cursor-pointer shadow-xs active:scale-95 transition-all"
                        title="Call Again"
                      >
                        <Phone className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">Call Again</span>
                      </button>

                      <button
                        type="button"
                        onClick={(e) => handleDeleteLog(log.id, e)}
                        className="p-2 rounded-lg hover:bg-red-50 text-gray-400 hover:text-red-500 cursor-pointer transition-colors"
                        title="Delete record"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
            </div>
          )}
        </div>

        {/* Notifications Settings */}
        <div className="bg-white rounded-2xl p-4 border border-gray-200 shadow-xs space-y-3">
          <div className="flex items-center gap-2 border-b border-gray-100 pb-2">
            <Bell className="w-4 h-4 text-[#FFA500]" />
            <h4 className="font-bold text-gray-900 text-xs uppercase tracking-wider">
              Alerts & Notifications
            </h4>
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-bold text-gray-800">Push Notifications</p>
                <p className="text-[11px] text-gray-500">Receive in-app alerts on new calls and updates</p>
              </div>
              <button
                type="button"
                onClick={() => setPushNotifs(!pushNotifs)}
                className={`w-11 h-6 flex items-center rounded-full p-1 cursor-pointer transition-colors ${
                  pushNotifs ? 'bg-[#FFA500]' : 'bg-gray-300'
                }`}
              >
                <div
                  className={`bg-white w-4 h-4 rounded-full shadow-md transform transition-transform ${
                    pushNotifs ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-bold text-gray-800">Worker Call Prompt</p>
                <p className="text-[11px] text-gray-500">Alert worker when a client taps Call Worker</p>
              </div>
              <button
                type="button"
                onClick={() => setCallAlerts(!callAlerts)}
                className={`w-11 h-6 flex items-center rounded-full p-1 cursor-pointer transition-colors ${
                  callAlerts ? 'bg-[#FFA500]' : 'bg-gray-300'
                }`}
              >
                <div
                  className={`bg-white w-4 h-4 rounded-full shadow-md transform transition-transform ${
                    callAlerts ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-bold text-gray-800">Highway SOS Alerts</p>
                <p className="text-[11px] text-gray-500">Emergency roadside dispatch priority notifications</p>
              </div>
              <button
                type="button"
                onClick={() => setSosAlerts(!sosAlerts)}
                className={`w-11 h-6 flex items-center rounded-full p-1 cursor-pointer transition-colors ${
                  sosAlerts ? 'bg-[#FFA500]' : 'bg-gray-300'
                }`}
              >
                <div
                  className={`bg-white w-4 h-4 rounded-full shadow-md transform transition-transform ${
                    sosAlerts ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>
          </div>
        </div>

        {/* Location & GPS Sharing Preferences */}
        <div className="bg-white rounded-2xl p-4 border border-gray-200 shadow-xs space-y-3">
          <div className="flex items-center gap-2 border-b border-gray-100 pb-2">
            <MapPin className="w-4 h-4 text-[#FFA500]" />
            <h4 className="font-bold text-gray-900 text-xs uppercase tracking-wider">
              Location & Service Navigation
            </h4>
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-bold text-gray-800">Detected Service Area</p>
                <p className="text-[11px] text-gray-500">
                  {userLocation.city || 'Agartala'}, {userLocation.state || 'Tripura'} ({userLocation.pincode || '799001'})
                </p>
              </div>
              <button
                onClick={onRequestLiveGps}
                className="px-2.5 py-1.5 bg-amber-50 hover:bg-amber-100 text-[#001F3F] border border-amber-300 rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer transition-all"
              >
                <Radio className="w-3.5 h-3.5 text-[#FFA500] animate-pulse" />
                <span>Re-check GPS</span>
              </button>
            </div>

            <div className="flex items-center justify-between pt-1 border-t border-gray-100">
              <div>
                <p className="text-xs font-bold text-gray-800">Auto-Share GPS on Inquiries</p>
                <p className="text-[11px] text-gray-500">Generate Google Maps pin so artisans navigate directly</p>
              </div>
              <button
                type="button"
                onClick={() => setAutoShareGps(!autoShareGps)}
                className={`w-11 h-6 flex items-center rounded-full p-1 cursor-pointer transition-colors ${
                  autoShareGps ? 'bg-[#FFA500]' : 'bg-gray-300'
                }`}
              >
                <div
                  className={`bg-white w-4 h-4 rounded-full shadow-md transform transition-transform ${
                    autoShareGps ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>
          </div>
        </div>

        {/* Share & Connect (Share App & Instagram @quickkarya) */}
        <div className="bg-white rounded-2xl p-4 border border-gray-200 shadow-xs space-y-3">
          <div className="flex items-center gap-2 border-b border-gray-100 pb-2">
            <Share2 className="w-4 h-4 text-[#FFA500]" />
            <h4 className="font-bold text-gray-900 text-xs uppercase tracking-wider">
              Share &amp; Connect
            </h4>
          </div>

          <div className="space-y-2">
            <button
              type="button"
              id="settings-share-app-btn"
              onClick={handleShareApp}
              className="w-full py-2.5 px-3 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-300 text-xs font-bold text-[#001F3F] flex items-center justify-between cursor-pointer transition-all"
            >
              <span className="flex items-center gap-2">
                <Share2 className="w-4 h-4 text-[#FFA500]" />
                <span>{shareCopied ? '✓ App Invite Link Copied!' : 'Share App with Friends'}</span>
              </span>
              <ChevronRight className="w-4 h-4 text-amber-600" />
            </button>

            <a
              id="settings-instagram-link"
              href="https://www.instagram.com/quickkarya"
              target="_blank"
              rel="noopener noreferrer"
              className="w-full py-2.5 px-3 rounded-xl bg-gradient-to-r from-[#001F3F] to-[#0B192C] hover:opacity-95 border border-[#FFA500]/40 text-xs font-bold text-white flex items-center justify-between cursor-pointer transition-all"
            >
              <span className="flex items-center gap-2">
                <span className="w-5 h-5 rounded-md bg-gradient-to-tr from-[#f58529] via-[#dd2a7b] to-[#8134af] flex items-center justify-center text-white shadow-xs shrink-0">
                  <svg
                    viewBox="0 0 24 24"
                    className="w-3.5 h-3.5"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <rect x="2" y="2" width="20" height="20" rx="5" ry="5" />
                    <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
                    <line x1="17.5" y1="6.5" x2="17.51" y2="6.5" />
                  </svg>
                </span>
                <span>Follow Instagram @quickkarya</span>
              </span>
              <ExternalLink className="w-3.5 h-3.5 text-amber-300" />
            </a>
          </div>
        </div>

        {/* Directory & App Management */}
        <div className="bg-white rounded-2xl p-4 border border-gray-200 shadow-xs space-y-3">
          <div className="flex items-center gap-2 border-b border-gray-100 pb-2">
            <Sliders className="w-4 h-4 text-[#FFA500]" />
            <h4 className="font-bold text-gray-900 text-xs uppercase tracking-wider">
              Directory & Data Cache
            </h4>
          </div>

          <div className="space-y-2">
            <button
              onClick={handleClearCache}
              disabled={clearingCache}
              className="w-full py-2.5 px-3 rounded-xl bg-gray-50 hover:bg-gray-100 border border-gray-200 text-xs font-bold text-gray-800 flex items-center justify-between cursor-pointer transition-all"
            >
              <span className="flex items-center gap-2">
                <RefreshCw className={`w-3.5 h-3.5 text-[#FFA500] ${clearingCache ? 'animate-spin' : ''}`} />
                {clearingCache ? 'Refreshing Directory...' : 'Refresh Directory & Clear Cache'}
              </span>
              <ChevronRight className="w-4 h-4 text-gray-400" />
            </button>
            {clearedNotice && (
              <p className="text-[11px] text-emerald-600 font-bold text-center">
                ✓ Directory cache refreshed and synced with Cloud Firestore!
              </p>
            )}

            <button
              onClick={onLogout}
              className="w-full py-2.5 px-3 rounded-xl bg-red-50 hover:bg-red-100 border border-red-200 text-xs font-bold text-red-600 flex items-center justify-between cursor-pointer transition-all"
            >
              <span className="flex items-center gap-2">
                <LogOut className="w-3.5 h-3.5 text-red-500" />
                Switch Account / Sign Out
              </span>
              <ChevronRight className="w-4 h-4 text-red-400" />
            </button>

            {user && onDeleteAccount && (
              !confirmingDelete ? (
                <button
                  type="button"
                  onClick={() => setConfirmingDelete(true)}
                  className="w-full py-2.5 px-3 rounded-xl bg-red-600/10 hover:bg-red-600/15 border border-red-300 text-xs font-bold text-red-700 flex items-center justify-between cursor-pointer transition-all"
                >
                  <span className="flex items-center gap-2">
                    <Trash2 className="w-3.5 h-3.5 text-red-600" />
                    Delete My Account &amp; Data
                  </span>
                  <ChevronRight className="w-4 h-4 text-red-500" />
                </button>
              ) : (
                <div className="p-3 rounded-xl bg-red-50 border border-red-300 space-y-2">
                  <p className="text-[11px] font-bold text-red-800">
                    Permanently delete your Quick Karya account, worker profile, call history, and session data?
                  </p>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={deletingAccount}
                      onClick={() => setConfirmingDelete(false)}
                      className="flex-1 py-2 rounded-lg bg-white border border-gray-300 text-xs font-bold text-gray-700 cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={deletingAccount}
                      onClick={async () => {
                        setDeletingAccount(true);
                        try {
                          await onDeleteAccount();
                        } finally {
                          setDeletingAccount(false);
                          setConfirmingDelete(false);
                        }
                      }}
                      className="flex-1 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-xs font-bold text-white cursor-pointer"
                    >
                      {deletingAccount ? 'Deleting...' : 'Confirm Delete'}
                    </button>
                  </div>
                </div>
              )
            )}
          </div>
        </div>

        {/* App Information */}
        <div className="text-center py-3 space-y-1">
          <p className="text-xs font-black text-[#001F3F] tracking-wide">Quick Karya v3.2.0</p>
          <p className="text-[11px] text-gray-500">
            Direct Artisan Call Directory • Zero Middlemen • 100% Free Contact
          </p>
          <p className="text-[10px] text-gray-400">
            Connected to Cloud Firestore (Real-time Synced)
          </p>
        </div>
      </div>
    </div>
  );
};
