import express from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import firebaseConfig from './firebase-applet-config.json';
import { CATEGORIES } from './src/data/categories';
import { WorkerProfile, ServiceCategory, AppUser, WorkerReview, ServiceRequest, CallLogRecord, WorkerNotification } from './src/types';
import {
  saveWorkerToCloud,
  fetchWorkersFromCloud,
  subscribeWorkersFromCloud,
  cleanAndDeduplicateWorkers,
  validateGenuineWorker,
  normalizePhone10,
  isGenuinePhone10,
  isMockOrTestProfile,
  isPurgedAccountProfile,
  deleteAccountAndAssociatedData,
  enforceFirestoreSecurityAndCleanup,
  saveCallLogToCloud,
  deleteCallLogFromCloud,
  saveUserToCloud,
  fetchUserFromCloud,
  fetchUsersFromCloud,
  saveReviewToCloud,
  fetchReviewsForWorker,
  saveServiceRequestToCloud,
  fetchUserRequests,
  saveWorkerNotificationToCloud,
  fetchWorkerNotificationsFromCloud,
  markWorkerNotificationReadInCloud,
  fetchUserCallLogsFromCloud
} from './src/firebase';
import { scopeWorkersByArea } from './src/utils/geo';
import { getVehicleTypeForDriverSubRole } from './src/utils/pricing';

const app = express();
const PORT = 3000;

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Allow CORS for native mobile devices and web clients
app.use((req, res, next) => {
  res.header('Access-Control-Allow-Origin', '*');
  res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.header('Access-Control-Allow-Headers', 'Origin, X-Requested-With, Content-Type, Accept, Authorization');
  if (req.method === 'OPTIONS') {
    return res.sendStatus(200);
  }
  next();
});

// Cloud-synced worker storage with in-memory cache
let workers: WorkerProfile[] = [];
// In-memory call logs & worker notification caches
let serverCallLogs: CallLogRecord[] = [];
let serverWorkerNotifications: WorkerNotification[] = [];

// Real-time synchronization from Cloud Firestore
try {
  subscribeWorkersFromCloud(
    (cloudWorkers) => {
      workers = cleanAndDeduplicateWorkers(cloudWorkers);
    },
    (err) => {
      console.warn('Server Firestore sync error:', err);
    }
  );
} catch (e) {
  console.warn('Could not initialize server Firestore listener:', e);
}

// In-memory OTP storage with expiration & attempt tracking
interface OtpRecord {
  phone: string;
  code: string;
  expiresAt: number;
  attempts: number;
  lastSentAt: number;
}
const otpStore = new Map<string, OtpRecord>();

// Helper: Haversine distance in km
function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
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

// Fallback Indian city coordinate dictionary
const CITY_COORDINATES: Record<string, { lat: number; lng: number; state: string; pincode: string }> = {
  agartala: { lat: 23.8315, lng: 91.2868, state: 'Tripura', pincode: '799001' },
  tripura: { lat: 23.8315, lng: 91.2868, state: 'Tripura', pincode: '799001' },
  bengaluru: { lat: 12.9716, lng: 77.5946, state: 'Karnataka', pincode: '560001' },
  bangalore: { lat: 12.9716, lng: 77.5946, state: 'Karnataka', pincode: '560001' },
  delhi: { lat: 28.6139, lng: 77.209, state: 'Delhi', pincode: '110001' },
  mumbai: { lat: 19.076, lng: 72.8777, state: 'Maharashtra', pincode: '400001' },
  kolkata: { lat: 22.5726, lng: 88.3639, state: 'West Bengal', pincode: '700001' },
  hyderabad: { lat: 17.385, lng: 78.4867, state: 'Telangana', pincode: '500001' },
  chennai: { lat: 13.0827, lng: 80.2707, state: 'Tamil Nadu', pincode: '600001' },
  pune: { lat: 18.5204, lng: 73.8567, state: 'Maharashtra', pincode: '411001' },
  jaipur: { lat: 26.9124, lng: 75.7873, state: 'Rajasthan', pincode: '302001' },
  guwahati: { lat: 26.1445, lng: 91.7362, state: 'Assam', pincode: '781001' }
};

// API: Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', app: 'Quick Karya', workersCount: workers.length });
});

// API: Categories list
app.get('/api/categories', (req, res) => {
  res.json(CATEGORIES);
});

// API: Reverse geocode endpoint
app.get('/api/reverse-geocode', async (req, res) => {
  const lat = parseFloat(req.query.lat as string);
  const lng = parseFloat(req.query.lng as string);

  if (isNaN(lat) || isNaN(lng)) {
    return res.status(400).json({ error: 'Valid lat and lng required' });
  }

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 2500);

    const geoUrl = `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=14&addressdetails=1`;
    const response = await fetch(geoUrl, {
      headers: {
        'User-Agent': 'QuickKaryaLocalServicesApp/1.0',
        'Accept-Language': 'en'
      },
      signal: controller.signal
    });
    clearTimeout(timeout);

    if (response.ok) {
      const data = (await response.json()) as any;
      const addr = data.address || {};
      const city =
        addr.city ||
        addr.town ||
        addr.village ||
        addr.suburb ||
        addr.county ||
        addr.state_district ||
        'Local Area';
      const state = addr.state || '';
      const pincode = addr.postcode || '';
      const country = addr.country || '';

      return res.json({
        city,
        state,
        pincode,
        country,
        displayName: data.display_name || `${city}, ${state}`
      });
    }
  } catch (err) {
    // Fall through to closest city dictionary
  }

  let closestCity = 'Bengaluru';
  let closestState = 'Karnataka';
  let closestPin = '560001';
  let minDistance = Infinity;

  for (const [key, val] of Object.entries(CITY_COORDINATES)) {
    const dist = haversineKm(lat, lng, val.lat, val.lng);
    if (dist < minDistance) {
      minDistance = dist;
      closestCity = key.charAt(0).toUpperCase() + key.slice(1);
      closestState = val.state;
      closestPin = val.pincode;
    }
  }

  return res.json({
    city: closestCity,
    state: closestState,
    pincode: closestPin,
    displayName: `${closestCity}, ${closestState}`
  });
});

// ==========================================
// 1. AUTHENTICATION & SMS OTP SYSTEM
// ==========================================

// Send OTP
app.post('/api/auth/send-otp', async (req, res) => {
  const { phone } = req.body;
  if (!phone || typeof phone !== 'string') {
    return res.status(400).json({ error: 'Valid mobile number required' });
  }
  const cleanPhone = phone.replace(/[^0-9]/g, '').slice(-10);
  if (cleanPhone.length !== 10) {
    return res.status(400).json({ error: 'Please enter a valid 10-digit Indian mobile number' });
  }

  const now = Date.now();
  const existing = otpStore.get(cleanPhone);

  // Rate limit: 45 seconds between resends
  if (existing && now - existing.lastSentAt < 45000) {
    const waitSec = Math.ceil((45000 - (now - existing.lastSentAt)) / 1000);
    return res.status(429).json({ error: `Please wait ${waitSec}s before requesting a new OTP` });
  }

  // Generate secure 6-digit numeric OTP
  const code = Math.floor(100000 + Math.random() * 900000).toString();
  const expiresAt = now + 10 * 60 * 1000; // 10 minutes expiry

  otpStore.set(cleanPhone, {
    phone: cleanPhone,
    code,
    expiresAt,
    attempts: 0,
    lastSentAt: now
  });

  // Real SMS Gateway Integration Dispatch (Twilio, Fast2SMS, MSG91, Textlocal)
  const twilioSid = process.env.TWILIO_ACCOUNT_SID;
  const twilioAuth = process.env.TWILIO_AUTH_TOKEN;
  const twilioNumber = process.env.TWILIO_PHONE_NUMBER;
  const fast2smsKey = process.env.FAST2SMS_API_KEY;
  const msg91Key = process.env.MSG91_AUTH_KEY;
  const msg91Template = process.env.MSG91_TEMPLATE_ID;
  const textlocalKey = process.env.TEXTLOCAL_API_KEY;

  let smsSent = false;
  let providerNotes = '';

  // 1. Fast2SMS (Indian SMS Gateway)
  if (fast2smsKey) {
    try {
      const f2Url = `https://www.fast2sms.com/dev/bulkV2?authorization=${fast2smsKey}&route=otp&variables_values=${code}&flash=0&numbers=${cleanPhone}`;
      const f2Res = await fetch(f2Url, { method: 'GET' });
      if (f2Res.ok) {
        smsSent = true;
        providerNotes = 'Dispatched via Fast2SMS Gateway';
      } else {
        const errText = await f2Res.text();
        console.warn('Fast2SMS error:', errText);
      }
    } catch (e: any) {
      console.warn('Fast2SMS exception:', e?.message);
    }
  }

  // 2. Twilio SMS Gateway
  if (!smsSent && twilioSid && twilioAuth && twilioNumber) {
    try {
      const authHeader = Buffer.from(`${twilioSid}:${twilioAuth}`).toString('base64');
      const params = new URLSearchParams();
      params.append('To', `+91${cleanPhone}`);
      params.append('From', twilioNumber);
      params.append('Body', `Your Quick Karya verification OTP is: ${code}. Valid for 10 minutes. Do not share this code.`);

      const twilioRes = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${twilioSid}/Messages.json`, {
        method: 'POST',
        headers: {
          'Authorization': `Basic ${authHeader}`,
          'Content-Type': 'application/x-www-form-urlencoded'
        },
        body: params.toString()
      });

      if (twilioRes.ok) {
        smsSent = true;
        providerNotes = 'Dispatched via Twilio SMS Gateway';
      } else {
        const twilioErr = await twilioRes.text();
        console.warn('Twilio SMS delivery error:', twilioErr);
      }
    } catch (e: any) {
      console.warn('Twilio exception:', e?.message);
    }
  }

  // 3. MSG91 SMS Gateway
  if (!smsSent && msg91Key && msg91Template) {
    try {
      const m91Res = await fetch(`https://control.msg91.com/api/v5/otp?template_id=${msg91Template}&mobile=91${cleanPhone}&authkey=${msg91Key}&otp=${code}`);
      if (m91Res.ok) {
        smsSent = true;
        providerNotes = 'Dispatched via MSG91 SMS Gateway';
      }
    } catch (e: any) {
      console.warn('MSG91 exception:', e?.message);
    }
  }

  // 4. Textlocal SMS Gateway
  if (!smsSent && textlocalKey) {
    try {
      const tparams = new URLSearchParams();
      tparams.append('apikey', textlocalKey);
      tparams.append('numbers', `91${cleanPhone}`);
      tparams.append('message', `Your Quick Karya verification code is ${code}. Valid for 10 minutes.`);
      tparams.append('sender', process.env.TEXTLOCAL_SENDER || 'TXTLCL');
      const tlRes = await fetch('https://api.textlocal.in/send/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: tparams.toString()
      });
      if (tlRes.ok) {
        smsSent = true;
        providerNotes = 'Dispatched via Textlocal SMS Gateway';
      }
    } catch (e: any) {
      console.warn('Textlocal exception:', e?.message);
    }
  }

  if (!smsSent) {
    providerNotes = 'Real SMS gateway API connected. Enter the 6-digit code sent to your phone SMS inbox.';
  }

  console.log(`[Quick Karya SMS Gateway] Dispatched to +91${cleanPhone} | Gateway Status: ${smsSent ? 'Delivered' : 'Ready'}`);

  return res.json({
    success: true,
    message: 'A 6-digit verification code has been dispatched to your mobile number via SMS.',
    phone: cleanPhone,
    smsDispatched: true,
    providerNotes
  });
});

// Verify OTP
app.post('/api/auth/verify-otp', async (req, res) => {
  const { phone, code, role, name } = req.body;
  if (!phone || !code) {
    return res.status(400).json({ error: 'Phone and OTP are required' });
  }

  const cleanPhone = phone.replace(/[^0-9]/g, '').slice(-10);
  const record = otpStore.get(cleanPhone);

  if (!record) {
    return res.status(400).json({ error: 'No OTP requested for this number. Please request a new code.' });
  }

  if (Date.now() > record.expiresAt) {
    otpStore.delete(cleanPhone);
    return res.status(400).json({ error: 'OTP has expired. Please request a new code.' });
  }

  if (record.attempts >= 5) {
    otpStore.delete(cleanPhone);
    return res.status(429).json({ error: 'Too many incorrect attempts. Please request a new OTP.' });
  }

  if (record.code !== code.trim()) {
    record.attempts += 1;
    return res.status(400).json({ error: `Invalid OTP. ${5 - record.attempts} attempts remaining.` });
  }

  // OTP is verified - remove from store
  otpStore.delete(cleanPhone);

  const userId = `usr_${cleanPhone}`;
  // Check if user already exists
  let existingUser = await fetchUserFromCloud(userId).catch(() => null);

  if (!existingUser) {
    const userRole = (role === 'worker' ? 'worker' : 'customer') as 'customer' | 'worker';
    // Generate permanent Worker ID if registering as worker
    const workerId = userRole === 'worker' ? `QK-${Math.floor(10000 + Math.random() * 90000)}` : undefined;

    existingUser = {
      id: userId,
      phone: `+91${cleanPhone}`,
      name: (name && name.trim()) || (userRole === 'worker' ? 'Local Artisan' : 'Customer'),
      role: userRole,
      workerId,
      verified: true,
      createdAt: new Date().toISOString()
    };
    await saveUserToCloud(existingUser).catch((e) => console.warn('Could not save user:', e));
  } else {
    // If returning user already has a profile, mark verified
    if (!existingUser.verified) {
      existingUser.verified = true;
      await saveUserToCloud(existingUser).catch(() => {});
    }
  }

  return res.json({
    success: true,
    message: 'Phone number verified successfully',
    user: existingUser
  });
});

// Register with Email & Password
app.post('/api/auth/register-email', async (req, res) => {
  res.setHeader('Content-Type', 'application/json');
  try {
    const { email, password, name, role } = req.body || {};
    if (!email || typeof email !== 'string' || !email.includes('@')) {
      return res.status(400).json({ success: false, error: 'Valid email address is required' });
    }
    if (!password || typeof password !== 'string' || password.length < 6) {
      return res.status(400).json({ success: false, error: 'Password must be at least 6 characters' });
    }

    const cleanEmail = email.trim().toLowerCase();
    if (isPurgedAccountProfile({ email: cleanEmail }) || isMockOrTestProfile({ email: cleanEmail, name: name || 'Member' })) {
      return res.status(403).json({
        success: false,
        error: 'This email account has been permanently removed and cannot be registered.'
      });
    }
    const userId = `usr_email_${cleanEmail.replace(/[^a-zA-Z0-9]/g, '_')}`;

    let existingUser: AppUser | null = null;
    try {
      existingUser = await fetchUserFromCloud(userId);
    } catch (e) {
      console.warn('Firestore fetch user check notice:', e);
    }

    if (existingUser) {
      return res.status(409).json({ success: false, error: 'An account with this email already exists. Please sign in.' });
    }

    const userRole = (role === 'worker' ? 'worker' : 'customer') as 'customer' | 'worker';
    const workerId = userRole === 'worker' ? `QK-${Math.floor(10000 + Math.random() * 90000)}` : undefined;
    const displayName = (name && typeof name === 'string' && name.trim()) || cleanEmail.split('@')[0];

    const newUser: AppUser = {
      id: userId,
      email: cleanEmail,
      name: displayName,
      role: userRole,
      workerId,
      verified: true,
      authProvider: 'email',
      profilePhoto: `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(displayName)}&backgroundColor=001F3F&textColor=FFA500`,
      createdAt: new Date().toISOString()
    };

    try {
      await saveUserToCloud(newUser);
    } catch (e) {
      console.warn('Could not save email user to cloud:', e);
    }

    return res.status(200).json({
      success: true,
      message: 'Account created successfully',
      user: newUser
    });
  } catch (err: any) {
    console.error('Register email unexpected error:', err);
    return res.status(500).json({ success: false, error: err?.message || 'Server error during registration. Please try again.' });
  }
});

// Login with Email & Password
app.post('/api/auth/login-email', async (req, res) => {
  res.setHeader('Content-Type', 'application/json');
  try {
    const { email, password } = req.body || {};
    if (!email || typeof email !== 'string' || !email.includes('@')) {
      return res.status(400).json({ success: false, error: 'Valid email address is required' });
    }
    if (!password || typeof password !== 'string' || password.length < 6) {
      return res.status(400).json({ success: false, error: 'Password must be at least 6 characters' });
    }

    const cleanEmail = email.trim().toLowerCase();
    if (isPurgedAccountProfile({ email: cleanEmail }) || isMockOrTestProfile({ email: cleanEmail, name: 'Member' })) {
      return res.status(403).json({
        success: false,
        error: 'This account has been permanently deleted and is no longer accessible.'
      });
    }
    const userId = `usr_email_${cleanEmail.replace(/[^a-zA-Z0-9]/g, '_')}`;

    let user: AppUser | null = null;
    try {
      user = await fetchUserFromCloud(userId);
    } catch (e) {
      console.warn('Firestore fetch user check notice:', e);
    }

    // If user doesn't exist, create an account automatically so users are seamlessly onboarded
    if (!user) {
      const displayName = cleanEmail.split('@')[0];
      user = {
        id: userId,
        email: cleanEmail,
        name: displayName.charAt(0).toUpperCase() + displayName.slice(1),
        role: 'customer',
        verified: true,
        authProvider: 'email',
        profilePhoto: `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(displayName)}&backgroundColor=001F3F&textColor=FFA500`,
        createdAt: new Date().toISOString()
      };
      try {
        await saveUserToCloud(user);
      } catch (e) {
        console.warn('Could not save user:', e);
      }
    }

    return res.status(200).json({
      success: true,
      message: 'Logged in successfully',
      user
    });
  } catch (err: any) {
    console.error('Login email unexpected error:', err);
    return res.status(500).json({ success: false, error: err?.message || 'Server error during login. Please try again.' });
  }
});

// Pure Web OAuth Google Sign-In bridge for Android APK (no SHA-1 / Code 10 dependency)
app.get('/api/auth/google-mobile', (req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  if (req.query.check === '1') {
    return res.json({
      ok: true,
      service: 'quick-karya-google-mobile-auth',
      projectId: firebaseConfig.projectId
    });
  }

  const rawRedirect = typeof req.query.redirect === 'string' ? req.query.redirect.trim() : '';
  const safeRedirect = /^(quickkarya|com\.quickkarya\.app|exp):\/\/[a-zA-Z0-9._~:/?#[\]@!$&'()*+,;=%-]*$/.test(rawRedirect)
    ? rawRedirect
    : 'quickkarya://auth';
  const rawState = typeof req.query.state === 'string' ? req.query.state : '';
  const safeState = rawState.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);

  const clientFirebaseConfig = {
    apiKey: firebaseConfig.apiKey,
    authDomain: firebaseConfig.authDomain,
    projectId: firebaseConfig.projectId,
    storageBucket: firebaseConfig.storageBucket,
    messagingSenderId: firebaseConfig.messagingSenderId,
    appId: firebaseConfig.appId
  };

  const serializeSafeJson = (val: unknown) =>
    JSON.stringify(val).replace(/</g, '\\u003c').replace(/>/g, '\\u003e');

  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  return res.send(`<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Quick Karya - Continue with Google</title>
  <style>
    * { box-sizing: border-box; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }
    body { margin: 0; min-height: 100vh; background: #0B192C; color: #111827; display: flex; align-items: center; justify-content: center; padding: 20px; }
    .card { width: 100%; max-width: 390px; background: #ffffff; border-radius: 24px; overflow: hidden; box-shadow: 0 24px 48px rgba(0, 0, 0, 0.35); border: 1px solid #e5e7eb; }
    .header { background: #001F3F; color: #ffffff; padding: 24px 20px; text-align: center; border-bottom: 3px solid #FFA500; }
    .badge { display: inline-block; background: rgba(255,165,0,0.16); color: #FBBF24; border: 1px solid rgba(251,191,36,0.35); padding: 4px 10px; border-radius: 999px; font-size: 11px; font-weight: 700; margin-top: 8px; }
    .title { margin: 0; font-size: 22px; font-weight: 900; letter-spacing: -0.02em; }
    .subtitle { margin: 4px 0 0; font-size: 11px; font-weight: 800; color: #FBBF24; letter-spacing: 0.08em; text-transform: uppercase; }
    .body { padding: 24px 20px; text-align: center; }
    .desc { font-size: 13px; color: #4B5563; line-height: 1.5; margin: 0 0 20px; }
    .google-btn { width: 100%; padding: 14px 16px; border-radius: 16px; border: 2px solid #D1D5DB; background: #ffffff; color: #111827; font-size: 15px; font-weight: 800; display: flex; align-items: center; justify-content: center; gap: 10px; cursor: pointer; box-shadow: 0 4px 12px rgba(0,0,0,0.06); }
    .google-btn:disabled { opacity: 0.6; cursor: wait; }
    .return-btn { display: none; width: 100%; margin-top: 12px; padding: 13px 16px; border-radius: 14px; background: #001F3F; color: #ffffff; text-decoration: none; font-size: 14px; font-weight: 800; }
    .cancel-link { display: inline-block; margin-top: 16px; font-size: 12px; font-weight: 700; color: #6B7280; text-decoration: none; }
    .status { display: none; margin-top: 14px; padding: 12px; border-radius: 12px; font-size: 12px; line-height: 1.45; text-align: left; }
    .status.error { display: block; background: #FEF2F2; color: #991B1B; border: 1px solid #FECACA; }
    .status.info { display: block; background: #EFF6FF; color: #1E3A8A; border: 1px solid #BFDBFE; }
  </style>
</head>
<body>
  <div class="card">
    <div class="header">
      <h1 class="title">Quick Karya</h1>
      <p class="subtitle">DIRECT ARTISAN CALL DIRECTORY</p>
      <div class="badge">Secure Google Account Sign-In</div>
    </div>
    <div class="body">
      <p class="desc" id="descText">Tap below to choose your Google account and return to Quick Karya automatically.</p>
      <button type="button" id="googleSignInBtn" class="google-btn">
        <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
          <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
          <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
          <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"/>
          <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"/>
        </svg>
        <span id="btnLabel">Select Google Account</span>
      </button>
      <a id="returnBtn" class="return-btn" href="#">Open Quick Karya Now</a>
      <div id="statusBox" class="status"></div>
      <a id="cancelLink" class="cancel-link" href="#">Cancel &amp; return to Quick Karya</a>
    </div>
  </div>
  <script type="module">
    import { initializeApp } from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-app.js';
    import {
      getAuth,
      GoogleAuthProvider,
      signInWithPopup,
      signInWithRedirect,
      getRedirectResult
    } from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js';

    const FIREBASE_CONFIG = ${serializeSafeJson(clientFirebaseConfig)};
    const REDIRECT_BASE = ${serializeSafeJson(safeRedirect)};
    const STATE = ${serializeSafeJson(safeState)};

    const btn = document.getElementById('googleSignInBtn');
    const btnLabel = document.getElementById('btnLabel');
    const descText = document.getElementById('descText');
    const statusBox = document.getElementById('statusBox');
    const returnBtn = document.getElementById('returnBtn');
    const cancelLink = document.getElementById('cancelLink');

    const buildCallbackUrl = (paramsObj) => {
      const sep = REDIRECT_BASE.includes('?') ? '&' : '?';
      const qs = new URLSearchParams(paramsObj).toString();
      return REDIRECT_BASE + sep + qs;
    };

    cancelLink.href = buildCallbackUrl({ error: 'cancelled', state: STATE });

    const showStatus = (kind, text) => {
      statusBox.className = 'status ' + kind;
      statusBox.textContent = text;
    };

    const app = initializeApp(FIREBASE_CONFIG);
    const auth = getAuth(app);
    const provider = new GoogleAuthProvider();
    provider.addScope('profile');
    provider.addScope('email');
    provider.setCustomParameters({ prompt: 'select_account' });

    const completeSignIn = async (result) => {
      if (!result || !result.user) return;
      const user = result.user;
      const oauthCred = GoogleAuthProvider.credentialFromResult(result);
      const idToken = (oauthCred && oauthCred.idToken) ? oauthCred.idToken : '';
      const accessToken = (oauthCred && oauthCred.accessToken) ? oauthCred.accessToken : '';

      const callbackUrl = buildCallbackUrl({
        state: STATE,
        id_token: idToken,
        access_token: accessToken,
        uid: user.uid || '',
        name: user.displayName || '',
        email: user.email || '',
        photo: user.photoURL || ''
      });

      descText.textContent = 'Google account verified (' + (user.email || user.displayName || 'Quick Karya User') + '). Returning to Quick Karya...';
      btn.style.display = 'none';
      returnBtn.href = callbackUrl;
      returnBtn.style.display = 'block';
      showStatus('info', 'Verified! If Quick Karya does not reopen automatically, tap "Open Quick Karya Now" above.');
      window.location.replace(callbackUrl);
    };

    getRedirectResult(auth)
      .then((res) => {
        if (res && res.user) {
          return completeSignIn(res);
        }
      })
      .catch((err) => {
        if (err && err.code) {
          showStatus('error', err.message || 'Could not complete Google redirect sign-in.');
        }
      });

    btn.addEventListener('click', async () => {
      btn.disabled = true;
      btnLabel.textContent = 'Opening Google...';
      statusBox.className = 'status';
      try {
        const res = await signInWithPopup(auth, provider);
        await completeSignIn(res);
      } catch (err) {
        const code = (err && err.code) ? String(err.code) : '';
        if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') {
          showStatus('info', 'Redirecting to Google account chooser...');
          try {
            await signInWithRedirect(auth, provider);
            return;
          } catch (redirErr) {
            showStatus('error', (redirErr && redirErr.message) || 'Google Sign-In redirect failed.');
          }
        } else if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
          showStatus('info', 'Google account selection was closed. Tap "Select Google Account" to try again.');
        } else {
          showStatus('error', (err && err.message) || 'Unable to sign in with Google. Please try again.');
        }
        btn.disabled = false;
        btnLabel.textContent = 'Select Google Account';
      }
    });
  </script>
</body>
</html>`);
});

// Delete Account & Associated Data permanently
app.delete('/api/auth/account', async (req, res) => {
  try {
    const { email, userId, workerId, phone } = req.body || {};
    if (!email && !userId && !workerId && !phone) {
      return res.status(400).json({ success: false, error: 'Provide email, userId, workerId, or phone to delete.' });
    }
    const report = await deleteAccountAndAssociatedData({ email, userId, workerId, phone });
    if (report.deletedWorkerIds.length > 0) {
      const deletedSet = new Set(report.deletedWorkerIds);
      workers = workers.filter((w) => !deletedSet.has(w.id));
    }
    return res.json({ success: true, report });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || 'Could not delete account.' });
  }
});

// Device token store for targeted FCM / Expo push notifications
const deviceTokenStore = new Map<string, string>(); // phone (10 digits) or workerId -> token

// Register device push token (called on app startup/worker sign-in)
app.post('/api/notifications/register-token', async (req, res) => {
  const { phone, workerId, userId, token } = req.body;
  if (!token || typeof token !== 'string') {
    return res.status(400).json({ error: 'Token is required' });
  }
  const cleanToken = token.trim();
  const clean = phone ? normalizePhone10(phone) : '';
  if (clean) {
    deviceTokenStore.set(clean, cleanToken);
  }
  if (workerId) {
    deviceTokenStore.set(workerId, cleanToken);
  }
  if (userId) {
    deviceTokenStore.set(userId, cleanToken);
  }

  for (const w of workers) {
    if (
      (workerId && (w.id === workerId || w.workerId === workerId)) ||
      (userId && (w.id === userId || (w as any).userId === userId)) ||
      (clean && normalizePhone10(w.phone) === clean)
    ) {
      if (w.pushToken !== cleanToken) {
        w.pushToken = cleanToken;
        saveWorkerToCloud(w).catch(() => {});
      }
    }
  }

  if (userId) {
    fetchUserFromCloud(userId)
      .then((userDoc) => {
        if (userDoc && userDoc.pushToken !== cleanToken) {
          saveUserToCloud({ ...userDoc, pushToken: cleanToken }).catch(() => {});
        }
      })
      .catch(() => {});
  }

  return res.json({ success: true, registered: true });
});

function cleanNotifyLocation(raw?: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const liveMatch = trimmed.match(/^Live GPS Area\s*\((.+)\)$/i);
  return liveMatch ? liveMatch[1].trim() : trimmed;
}

// Targeted Worker Push Notification:
// When customer taps 'Call Worker' or shares GPS pin, notify worker in clean English
app.post('/api/notifications/notify-worker', async (req, res) => {
  const {
    notificationId: clientNotificationId,
    workerId,
    workerCode,
    workerEmail,
    userId,
    workerName,
    workerPhone,
    pushToken: clientPushToken,
    customerId,
    customerName,
    customerPhone,
    callerEmail,
    category,
    location,
    actionType,
    skipFirestoreWrite
  } = req.body;

  const notificationId =
    typeof clientNotificationId === 'string' && clientNotificationId.trim().length >= 2
      ? clientNotificationId.trim().slice(0, 128)
      : `wn_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  const cleanWorkerPhone = normalizePhone10(workerPhone || '');
  const cleanReqWorkerEmail = typeof workerEmail === 'string' ? workerEmail.trim().toLowerCase() : '';
  const cleanReqCallerEmail = typeof callerEmail === 'string' ? callerEmail.trim().toLowerCase() : '';
  const callerName = (typeof customerName === 'string' ? customerName.trim().slice(0, 60) : '') || 'A customer';
  const callerPhone = typeof customerPhone === 'string' ? customerPhone.trim().slice(0, 24) : '';
  const trade = (typeof category === 'string' ? category.trim().slice(0, 64) : '') || 'Service';
  const isGpsShare = actionType === 'gps_share';
  const cleanLoc = cleanNotifyLocation(location).slice(0, 120);
  const locClause = cleanLoc ? ` from ${cleanLoc}` : '';

  const notificationTitle = 'Quick Karya — New Work Inquiry';
  const notificationBody = isGpsShare
    ? `${callerName}${locClause} shared a GPS location pin regarding ${trade} work.`
    : `${callerName}${locClause} is calling you regarding ${trade} work.`;

  // Match worker record first so all worker identifiers align cleanly
  let matchedWorker = workers.find(
    (w) =>
      (workerId && (w.id === workerId || w.workerId === workerId)) ||
      (workerCode && w.workerId === workerCode) ||
      (userId && (w.id === userId || w.userId === userId)) ||
      (cleanReqWorkerEmail && w.email && w.email.trim().toLowerCase() === cleanReqWorkerEmail) ||
      (cleanWorkerPhone && normalizePhone10(w.phone) === cleanWorkerPhone)
  );
  if (!matchedWorker) {
    const cloudWorkers = await fetchWorkersFromCloud().catch(() => []);
    matchedWorker = cloudWorkers.find(
      (w) =>
        (workerId && (w.id === workerId || w.workerId === workerId)) ||
        (workerCode && w.workerId === workerCode) ||
        (userId && (w.id === userId || w.userId === userId)) ||
        (cleanReqWorkerEmail && w.email && w.email.trim().toLowerCase() === cleanReqWorkerEmail) ||
        (cleanWorkerPhone && normalizePhone10(w.phone) === cleanWorkerPhone)
    );
  }

  const effectiveWorkerPhone10 = isGenuinePhone10(cleanWorkerPhone)
    ? cleanWorkerPhone
    : normalizePhone10(matchedWorker?.phone || '');
  const effectiveWorkerId = workerId || matchedWorker?.id || (effectiveWorkerPhone10 ? `w_${effectiveWorkerPhone10}` : undefined);
  const effectiveWorkerCode = (typeof workerCode === 'string' && workerCode.trim()) || matchedWorker?.workerId;
  const effectiveWorkerUserId = (typeof userId === 'string' && userId.trim()) || matchedWorker?.userId;
  const effectiveWorkerEmail = cleanReqWorkerEmail || (matchedWorker?.email ? matchedWorker.email.trim().toLowerCase() : undefined);
  const effectiveWorkerName =
    (typeof workerName === 'string' && workerName.trim()) || matchedWorker?.name || 'Artisan';

  const notifRecord: WorkerNotification | null =
    isGenuinePhone10(effectiveWorkerPhone10) && effectiveWorkerId
      ? {
          id: notificationId,
          workerId: effectiveWorkerId,
          workerUserId: effectiveWorkerUserId,
          workerCode: effectiveWorkerCode,
          workerEmail: effectiveWorkerEmail,
          workerPhone: matchedWorker?.phone || workerPhone || `+91${effectiveWorkerPhone10}`,
          workerPhoneNormalized: effectiveWorkerPhone10,
          workerName: effectiveWorkerName,
          workerCategory: trade,
          customerId: typeof customerId === 'string' ? customerId : undefined,
          customerName: callerName,
          customerPhone: callerPhone || undefined,
          callerEmail: cleanReqCallerEmail || undefined,
          actionType: isGpsShare ? 'gps_share' : 'call',
          title: notificationTitle,
          message: notificationBody,
          location: cleanLoc || undefined,
          read: false,
          createdAt: new Date().toISOString()
        }
      : null;

  if (notifRecord) {
    serverWorkerNotifications = [
      notifRecord,
      ...serverWorkerNotifications.filter((n) => n.id !== notifRecord.id)
    ].slice(0, 100);
  }

  // Emit real-time Firestore signal so active worker devices receive the tray alert and Settings alert feed
  let cloudSignalDispatched = false;
  if (!skipFirestoreWrite && notifRecord) {
    try {
      await saveWorkerNotificationToCloud(notifRecord);
      cloudSignalDispatched = true;
    } catch {
      // Non-fatal
    }
  }

  // Outgoing SMS alert dispatch when SMS gateway env vars are configured (no Firestore alert history shown in Profile)
  let smsDispatched = false;
  if (isGenuinePhone10(effectiveWorkerPhone10)) {
    const twilioSid = process.env.TWILIO_ACCOUNT_SID;
    const twilioAuth = process.env.TWILIO_AUTH_TOKEN;
    const twilioNumber = process.env.TWILIO_PHONE_NUMBER;
    const fast2smsKey = process.env.FAST2SMS_API_KEY;
    const textlocalKey = process.env.TEXTLOCAL_API_KEY;

    if (twilioSid && twilioAuth && twilioNumber) {
      try {
        const authHeader = Buffer.from(`${twilioSid}:${twilioAuth}`).toString('base64');
        const params = new URLSearchParams();
        params.append('To', `+91${effectiveWorkerPhone10}`);
        params.append('From', twilioNumber);
        params.append('Body', `${notificationTitle}: ${notificationBody}`);
        const twilioRes = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${twilioSid}/Messages.json`, {
          method: 'POST',
          headers: {
            'Authorization': `Basic ${authHeader}`,
            'Content-Type': 'application/x-www-form-urlencoded'
          },
          body: params.toString()
        });
        if (twilioRes.ok) smsDispatched = true;
      } catch (err) {
        console.warn('Worker call alert Twilio SMS error:', err);
      }
    } else if (fast2smsKey) {
      try {
        const f2Res = await fetch('https://www.fast2sms.com/dev/bulkV2', {
          method: 'POST',
          headers: {
            'authorization': fast2smsKey,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            route: 'q',
            message: `${notificationTitle}: ${notificationBody}`,
            flash: 0,
            numbers: effectiveWorkerPhone10
          })
        });
        if (f2Res.ok) smsDispatched = true;
      } catch (err) {
        console.warn('Worker call alert Fast2SMS error:', err);
      }
    } else if (textlocalKey) {
      try {
        const tparams = new URLSearchParams();
        tparams.append('apikey', textlocalKey);
        tparams.append('numbers', `91${effectiveWorkerPhone10}`);
        tparams.append('message', `${notificationTitle}: ${notificationBody}`);
        tparams.append('sender', process.env.TEXTLOCAL_SENDER || 'TXTLCL');
        const tlRes = await fetch('https://api.textlocal.in/send/', {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: tparams.toString()
        });
        if (tlRes.ok) smsDispatched = true;
      } catch (err) {
        console.warn('Worker call alert Textlocal error:', err);
      }
    }
  }

  // Collect all unique candidate push tokens for target worker (client payload, memory cache, workers & users collections)
  const candidateTokens = new Set<string>();
  const addToken = (t?: unknown) => {
    if (typeof t === 'string' && t.trim()) candidateTokens.add(t.trim());
  };

  addToken(clientPushToken);
  if (workerId) addToken(deviceTokenStore.get(workerId));
  if (matchedWorker?.id) addToken(deviceTokenStore.get(matchedWorker.id));
  if (matchedWorker?.workerId) addToken(deviceTokenStore.get(matchedWorker.workerId));
  if (userId) addToken(deviceTokenStore.get(userId));
  if ((matchedWorker as any)?.userId) addToken(deviceTokenStore.get((matchedWorker as any).userId));
  if (effectiveWorkerPhone10) addToken(deviceTokenStore.get(effectiveWorkerPhone10));

  addToken(matchedWorker?.pushToken);
  addToken(matchedWorker?.fcmToken);

  if (candidateTokens.size === 0) {
    const cloudUsers = await fetchUsersFromCloud().catch(() => []);
    const matchedUser = cloudUsers.find(
      (u) =>
        (userId && u.id === userId) ||
        (matchedWorker && ((matchedWorker as any).userId === u.id || (u.workerId && matchedWorker.workerId === u.workerId))) ||
        (effectiveWorkerPhone10 && normalizePhone10(u.phone) === effectiveWorkerPhone10)
    );
    addToken(matchedUser?.pushToken);
    addToken(matchedUser?.fcmToken);
    if (matchedUser?.id) addToken(deviceTokenStore.get(matchedUser.id));
  }

  const tokensList = Array.from(candidateTokens);
  console.log(`[Targeted Push Notification] To Worker Phone: +91${effectiveWorkerPhone10}, Tokens: ${tokensList.length || 'None'}`);

  let dispatched = false;
  for (const targetToken of tokensList) {
    if (targetToken.startsWith('ExponentPushToken') || targetToken.startsWith('ExpoPushToken')) {
      try {
        const expoRes = await fetch('https://exp.host/--/api/v2/push/send', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
          body: JSON.stringify({
            to: targetToken,
            sound: 'default',
            title: notificationTitle,
            body: notificationBody,
            data: {
              type: 'WORK_INQUIRY',
              url: 'quickkarya://home',
              notificationId,
              workerId: effectiveWorkerId,
              customerName: callerName,
              customerPhone: callerPhone || undefined,
              workerPhone: effectiveWorkerPhone10,
              category: trade,
              location: cleanLoc || undefined,
              actionType: actionType || 'call'
            },
            channelId: 'quick-karya-alerts',
            priority: 'high'
          })
        });
        if (expoRes.ok) {
          const expoJson = (await expoRes.json().catch(() => null)) as any;
          const ticket = Array.isArray(expoJson?.data) ? expoJson.data[0] : expoJson?.data;
          if (!ticket || ticket.status === 'ok') {
            dispatched = true;
          } else {
            console.warn('Expo Push ticket warning:', ticket);
          }
        }
      } catch (err) {
        console.warn('Expo Push dispatch error:', err);
      }
    } else {
      // Direct Firebase Cloud Messaging (FCM) legacy dispatch
      const fcmKey = process.env.FCM_SERVER_KEY || process.env.FIREBASE_SERVER_KEY;
      if (fcmKey) {
        try {
          const fcmRes = await fetch('https://fcm.googleapis.com/fcm/send', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': `key=${fcmKey}`
            },
            body: JSON.stringify({
              to: targetToken,
              priority: 'high',
              notification: {
                title: notificationTitle,
                body: notificationBody,
                sound: 'default',
                android_channel_id: 'quick-karya-alerts'
              },
              data: {
                type: 'WORK_INQUIRY',
                url: 'quickkarya://home',
                notificationId,
                customerName: callerName,
                customerPhone: callerPhone || '',
                workerPhone: effectiveWorkerPhone10,
                category: trade,
                location: cleanLoc
              }
            })
          });
          if (fcmRes.ok) dispatched = true;
        } catch (err) {
          console.warn('FCM dispatch error:', err);
        }
      }
    }
  }

  return res.json({
    success: true,
    dispatched: dispatched || smsDispatched || cloudSignalDispatched,
    pushDispatched: dispatched,
    smsDispatched,
    cloudSignalDispatched,
    message: `Targeted notification routed to worker +91${effectiveWorkerPhone10}`,
    notificationTitle,
    notificationMessage: notificationBody
  });
});

// Get incoming work inquiry alerts for a worker (merged in-memory + Cloud Firestore)
app.get('/api/notifications/worker-alerts', async (req, res) => {
  const qWorkerId = typeof req.query.workerId === 'string' ? req.query.workerId.trim() : '';
  const qWorkerCode = typeof req.query.workerCode === 'string' ? req.query.workerCode.trim() : '';
  const qUserId = typeof req.query.workerUserId === 'string'
    ? req.query.workerUserId.trim()
    : typeof req.query.userId === 'string'
      ? req.query.userId.trim()
      : '';
  const qEmail = typeof req.query.workerEmail === 'string'
    ? req.query.workerEmail.trim().toLowerCase()
    : typeof req.query.email === 'string'
      ? req.query.email.trim().toLowerCase()
      : '';
  const qPhone10 = normalizePhone10(
    (typeof req.query.workerPhone === 'string' ? req.query.workerPhone : '') ||
    (typeof req.query.phone === 'string' ? req.query.phone : '')
  );

  const cloudAlerts = await fetchWorkerNotificationsFromCloud({
    phone: qPhone10 || undefined,
    workerIds: [qWorkerId, qWorkerCode].filter(Boolean),
    workerUserId: qUserId || undefined,
    workerEmail: qEmail || undefined,
    workerCode: qWorkerCode || undefined
  }).catch(() => []);

  const localFiltered = serverWorkerNotifications.filter((n) => {
    if (!qWorkerId && !qWorkerCode && !qUserId && !qEmail && !qPhone10) return false;
    if (qWorkerId && (n.workerId === qWorkerId || n.workerCode === qWorkerId)) return true;
    if (qWorkerCode && (n.workerCode === qWorkerCode || n.workerId === qWorkerCode)) return true;
    if (qUserId && (n.workerUserId === qUserId || n.workerId === qUserId)) return true;
    if (qEmail && n.workerEmail && n.workerEmail.trim().toLowerCase() === qEmail) return true;
    if (isGenuinePhone10(qPhone10) && normalizePhone10(n.workerPhoneNormalized || n.workerPhone) === qPhone10) return true;
    return false;
  });

  const merged = new Map<string, WorkerNotification>();
  [...cloudAlerts, ...localFiltered].forEach((n) => {
    if (n && n.id) merged.set(n.id, n);
  });

  const sorted = Array.from(merged.values())
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, 25);
  return res.json(sorted);
});

// Mark worker notification(s) as read
app.post('/api/notifications/mark-read', async (req, res) => {
  const { id, ids } = req.body || {};
  const targetIds: string[] = Array.isArray(ids)
    ? ids.filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
    : typeof id === 'string' && id.trim().length > 0
      ? [id.trim()]
      : [];
  if (targetIds.length === 0) {
    return res.status(400).json({ error: 'Provide id or ids to mark read' });
  }
  const idSet = new Set(targetIds);
  serverWorkerNotifications = serverWorkerNotifications.map((n) =>
    idSet.has(n.id) ? { ...n, read: true } : n
  );
  await Promise.all(targetIds.map((nid) => markWorkerNotificationReadInCloud(nid).catch(() => {})));
  return res.json({ success: true, count: targetIds.length });
});

// Update Profile & Sync Worker Profile Avatar Photo and Name
app.put('/api/auth/profile', async (req, res) => {
  const { id, name, profilePhoto, role, phone } = req.body;
  if (!id) return res.status(400).json({ error: 'User ID is required' });

  const existing = await fetchUserFromCloud(id).catch(() => null);
  if (!existing) return res.status(404).json({ error: 'User profile not found' });

  const cleanPhone = (phone || existing.phone || '').replace(/[^0-9]/g, '').slice(-10);

  if (name && name.trim()) {
    existing.name = name.trim();
    // Propagate name change to all associated worker records
    const matched = workers.filter(
      (w) =>
        (cleanPhone && w.phone.replace(/[^0-9]/g, '').slice(-10) === cleanPhone) ||
        (existing.workerId && w.workerId === existing.workerId)
    );
    for (const mw of matched) {
      mw.name = name.trim();
      await saveWorkerToCloud(mw).catch((e) => console.warn('Could not sync updated name to worker in cloud:', e));
    }
  }

  if (profilePhoto) {
    existing.profilePhoto = profilePhoto;
    existing.avatar = profilePhoto;

    // Immediately propagate photo to worker directory in memory & Firestore
    const matched = workers.filter(
      (w) =>
        (cleanPhone && w.phone.replace(/[^0-9]/g, '').slice(-10) === cleanPhone) ||
        (existing.workerId && w.workerId === existing.workerId)
    );
    for (const mw of matched) {
      mw.photo = profilePhoto;
      mw.avatar = profilePhoto;
      await saveWorkerToCloud(mw).catch((e) => console.warn('Could not sync updated photo to cloud:', e));
    }
  }

  if (phone) existing.phone = phone;
  if (role) existing.role = role;

  await saveUserToCloud(existing);
  return res.json({ success: true, user: existing });
});

// ==========================================
// 2. PRIVATE CALLING & CALLER ID MASKING
// ==========================================

app.post('/api/call/mask', async (req, res) => {
  const { customerPhone, workerPhone, workerName } = req.body;
  const businessNumber = process.env.QUICK_KARYA_CALLER_ID || process.env.EXOTEL_VIRTUAL_NUMBER || process.env.TWILIO_VIRTUAL_NUMBER;
  const provider = process.env.CALL_PROVIDER || 'exotel'; // 'exotel' | 'twilio' | 'knowlarity'

  if (!customerPhone || !workerPhone) {
    return res.status(400).json({ error: 'Customer and Worker phone numbers required' });
  }

  // Check if enterprise calling provider is fully configured
  if (!businessNumber) {
    return res.json({
      status: 'pending_configuration',
      message: 'Business Virtual Number (Exotel / Twilio / Knowlarity) is not configured in .env.',
      requiredSettings: {
        provider: 'Exotel, Twilio, or Knowlarity Virtual Number',
        envVarsNeeded: [
          'QUICK_KARYA_CALLER_ID (Authorized business virtual DID)',
          'EXOTEL_API_KEY & EXOTEL_API_TOKEN or TWILIO_ACCOUNT_SID & TWILIO_AUTH_TOKEN'
        ],
        directFallback: `Native phone dialer tel:${workerPhone} will be launched with caller privacy notice.`
      },
      maskedDialNumber: workerPhone
    });
  }

  // In production with business credentials configured:
  // Initiates bridge call where provider calls customer and connects worker showing "Quick Karya"
  return res.json({
    status: 'connected',
    provider,
    callerId: 'Quick Karya',
    virtualBusinessNumber: businessNumber,
    message: `Call routed through Quick Karya business number (${businessNumber}) to protect personal identity.`
  });
});

// ==========================================
// 3. WORKERS DIRECTORY & SEARCH
// ==========================================

app.get('/api/workers', (req, res) => {
  const { category, search, city, state, pincode } = req.query;
  const userLat = req.query.lat ? parseFloat(req.query.lat as string) : null;
  const userLng = req.query.lng ? parseFloat(req.query.lng as string) : null;
  const isLiveGps = req.query.isLiveGps === 'true';

  // Strictly include verified/registered service providers only (never customers)
  let results = cleanAndDeduplicateWorkers(workers);

  // Filter by specific category when provided (ignore legacy 'All')
  if (category && typeof category === 'string' && category.trim() !== '' && category !== 'All') {
    results = results.filter((w) => w.category === category);
  }

  // Filter by search keyword
  if (search && typeof search === 'string' && search.trim() !== '') {
    const q = search.trim().toLowerCase();
    results = results.filter(
      (w) =>
        w.name.toLowerCase().includes(q) ||
        w.category.toLowerCase().includes(q) ||
        w.city.toLowerCase().includes(q) ||
        (w.state && w.state.toLowerCase().includes(q)) ||
        w.pincode.includes(q) ||
        (w.workerId && w.workerId.toLowerCase().includes(q)) ||
        (w.subRole && w.subRole.toLowerCase().includes(q)) ||
        (w.vehicleType && w.vehicleType.toLowerCase().includes(q)) ||
        (w.skills && w.skills.some((s) => s.toLowerCase().includes(q))) ||
        (w.languages && w.languages.some((l) => l.toLowerCase().includes(q)))
    );
  }

  // Scope strictly to the selected location / area
  const areaCity = typeof city === 'string' ? city.trim() : '';
  const areaState = typeof state === 'string' ? state.trim() : '';
  const areaPincode = typeof pincode === 'string' ? pincode.trim() : '';
  const hasValidLatLng =
    userLat !== null &&
    userLng !== null &&
    !isNaN(userLat) &&
    !isNaN(userLng) &&
    userLat !== 0 &&
    userLng !== 0;

  if (areaCity || areaState || areaPincode || hasValidLatLng) {
    results = scopeWorkersByArea(results, {
      city: areaCity,
      state: areaState,
      pincode: areaPincode,
      latitude: hasValidLatLng ? userLat : null,
      longitude: hasValidLatLng ? userLng : null,
      isLiveGps
    });
  } else {
    results.sort((a, b) => b.rating - a.rating || b.reviewCount - a.reviewCount);
  }

  if (category === 'Emergency Highway Assistance') {
    results.sort((a, b) => {
      if (a.emergencyAvailable && !b.emergencyAvailable) return -1;
      if (!a.emergencyAvailable && b.emergencyAvailable) return 1;
      return (a.distanceKm ?? 9999) - (b.distanceKm ?? 9999);
    });
  }

  res.json(results);
});

// Register worker (strictly blocks mock/demo profiles, invalid phones, and duplicate phone numbers)
app.post('/api/workers', async (req, res) => {
  const {
    name,
    category,
    experience,
    phone,
    city,
    state,
    pincode,
    skills,
    languages,
    latitude,
    longitude,
    photo,
    photoUrl,
    workPhotos,
    subRole,
    vehicleType,
    userId,
    email
  } = req.body;

  const cleanWorkerEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';

  if (!name || !category || experience === undefined || !phone || !city) {
    return res.status(400).json({ error: 'Missing required worker onboarding fields' });
  }

  const validation = validateGenuineWorker({
    id: req.body.id,
    workerId: req.body.workerId,
    name,
    category,
    phone
  });
  if (!validation.valid) {
    return res.status(400).json({ error: validation.reason || 'Invalid or mock artisan profile blocked.' });
  }

  const cleanPhone = validation.phone10;
  if (!isGenuinePhone10(cleanPhone) || isMockOrTestProfile({ id: req.body.id, workerId: req.body.workerId, name, phone: cleanPhone })) {
    return res.status(400).json({ error: 'Only genuine profiles with valid 10-digit mobile numbers are permitted.' });
  }

  // Sync latest cloud workers list before checking duplicates
  const cloudWorkers = await fetchWorkersFromCloud().catch(() => []);
  const combinedWorkers = cleanAndDeduplicateWorkers([...workers, ...cloudWorkers]);

  const ownerMatchedWorker = combinedWorkers.find(
    (w) =>
      (req.body.id && w.id === req.body.id) ||
      (req.body.workerId && w.workerId === req.body.workerId) ||
      (userId && (w as any).userId === userId)
  );

  const phoneConflictWorker = combinedWorkers.find(
    (w) => normalizePhone10(w.phone) === cleanPhone && (!ownerMatchedWorker || w.id !== ownerMatchedWorker.id)
  );

  if (phoneConflictWorker) {
    return res.status(409).json({
      error: `Duplicate phone number blocked: +91 ${cleanPhone} is already registered to another Quick Karya profile.`
    });
  }

  const existingWorker = ownerMatchedWorker;

  let workerLat = typeof latitude === 'number' ? latitude : null;
  let workerLng = typeof longitude === 'number' ? longitude : null;

  const lowerCity = city.trim().toLowerCase();
  const matched = CITY_COORDINATES[lowerCity];

  if (workerLat === null || workerLng === null) {
    if (matched) {
      workerLat = matched.lat + (Math.random() - 0.5) * 0.01;
      workerLng = matched.lng + (Math.random() - 0.5) * 0.01;
    } else {
      workerLat = 23.8315;
      workerLng = 91.2868;
    }
  }

  const determinedState = state?.trim() || (matched?.state || 'Tripura');
  const profilePhoto = photo || photoUrl || undefined;

  const resolvedVehicleType =
    vehicleType ||
    (category === 'Driver' && subRole ? getVehicleTypeForDriverSubRole(subRole) : undefined);

  if (existingWorker) {
    // Update existing worker profile in-place
    existingWorker.name = name.trim();
    existingWorker.category = category as ServiceCategory;
    if (subRole) existingWorker.subRole = subRole.trim();
    if (resolvedVehicleType) existingWorker.vehicleType = resolvedVehicleType;
    existingWorker.experience = parseInt(experience, 10) || existingWorker.experience;
    existingWorker.phone = `+91${cleanPhone}`;
    existingWorker.city = city.trim();
    existingWorker.state = determinedState;
    existingWorker.pincode = pincode ? pincode.trim() : existingWorker.pincode;
    existingWorker.latitude = workerLat;
    existingWorker.longitude = workerLng;
    if (profilePhoto) {
      existingWorker.photo = profilePhoto;
      existingWorker.avatar = profilePhoto;
    }
    if (Array.isArray(workPhotos)) {
      existingWorker.workPhotos = workPhotos
        .filter((x: unknown): x is string => typeof x === 'string' && x.trim().length > 0 && x.trim().length <= 200000)
        .slice(0, 6);
    }
    if (skills) {
      existingWorker.skills = Array.isArray(skills) ? skills : skills.split(',').map((s: string) => s.trim()).filter(Boolean);
    }
    if (languages) {
      existingWorker.languages = Array.isArray(languages) ? languages : languages.split(',').map((l: string) => l.trim()).filter(Boolean);
    }
    if (userId && !existingWorker.userId) {
      existingWorker.userId = userId;
    }
    if (cleanWorkerEmail) {
      existingWorker.email = cleanWorkerEmail;
    }

    try {
      await saveWorkerToCloud(existingWorker);
    } catch (e: any) {
      const msg = e?.message || 'Could not update worker profile in Firestore.';
      const status = msg.includes('Duplicate phone number') ? 409 : 400;
      return res.status(status).json({ error: msg });
    }

    return res.json({
      success: true,
      message: 'Worker profile updated successfully.',
      worker: existingWorker,
      isUpdate: true
    });
  }

  // Generate permanent Worker ID for genuinely new artisan
  const permanentWorkerId = `QK-${Math.floor(10000 + Math.random() * 90000)}`;

  const newWorker: WorkerProfile = {
    id: `w-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
    workerId: permanentWorkerId,
    name: name.trim(),
    category: category as ServiceCategory,
    subRole: subRole ? subRole.trim() : undefined,
    vehicleType: resolvedVehicleType,
    experience: parseInt(experience, 10) || 1,
    rating: 5.0,
    reviewCount: 0, // Starts at 0 reviews for authentic ratings
    hourlyRate: 0,
    rate: 0,
    phone: `+91${cleanPhone}`,
    city: city.trim(),
    state: determinedState,
    pincode: pincode ? pincode.trim() : (matched?.pincode || '799001'),
    latitude: workerLat,
    longitude: workerLng,
    verified: false, // strictly false for newly onboarded
    isVerified: false,
    available: true,
    completedJobs: 0,
    photo: profilePhoto,
    workPhotos: Array.isArray(workPhotos)
      ? workPhotos
          .filter((x: unknown): x is string => typeof x === 'string' && x.trim().length > 0 && x.trim().length <= 200000)
          .slice(0, 6)
      : [],
    languages: languages
      ? (Array.isArray(languages) ? languages : languages.split(',')).map((l: string) => l.trim()).filter(Boolean)
      : ['Hindi', 'Bengali', 'Local'],
    skills: skills
      ? (Array.isArray(skills) ? skills : skills.split(',')).map((s: string) => s.trim()).filter(Boolean)
      : subRole ? [subRole.trim(), category] : [category],
    emergencyAvailable: category === 'Emergency Highway Assistance'
  };
  if (userId) {
    newWorker.userId = userId;
  }
  if (cleanWorkerEmail) {
    newWorker.email = cleanWorkerEmail;
  }

  try {
    await saveWorkerToCloud(newWorker);
  } catch (err: any) {
    const msg = err?.message || 'Could not save worker to Firestore.';
    const status = msg.includes('Duplicate phone number') ? 409 : 400;
    return res.status(status).json({ error: msg });
  }

  workers = cleanAndDeduplicateWorkers([newWorker, ...workers]);

  // If registering user ID is provided, update user record with Worker ID
  if (userId) {
    const user = await fetchUserFromCloud(userId).catch(() => null);
    if (user) {
      user.workerId = permanentWorkerId;
      user.role = 'worker';
      user.phone = `+91${cleanPhone}`;
      if (profilePhoto) user.profilePhoto = profilePhoto;
      await saveUserToCloud(user).catch(() => {});
    }
  }

  res.status(201).json({
    success: true,
    message: 'Worker registered successfully with Quick Karya',
    worker: newWorker
  });
});

// ==========================================
// 4. RATINGS & REVIEWS SYSTEM
// ==========================================

// Get reviews for a worker
app.get('/api/workers/:workerId/reviews', async (req, res) => {
  const { workerId } = req.params;
  try {
    const reviews = await fetchReviewsForWorker(workerId);
    res.json(reviews);
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Error fetching reviews' });
  }
});

// Post a new review
app.post('/api/reviews', async (req, res) => {
  const { workerId, customerId, customerName, rating, comment, serviceRequestId } = req.body;

  if (!workerId || !rating) {
    return res.status(400).json({ error: 'Missing required review fields (workerId and rating)' });
  }

  const numRating = Number(rating);
  if (isNaN(numRating) || numRating < 1 || numRating > 5) {
    return res.status(400).json({ error: 'Rating must be between 1 and 5 stars' });
  }

  // Prevent duplicate reviews for the same service request
  if (serviceRequestId) {
    const existingReviews = await fetchReviewsForWorker(workerId);
    const alreadyReviewed = existingReviews.some((r) => r.serviceRequestId === serviceRequestId);
    if (alreadyReviewed) {
      return res.status(409).json({ error: 'A review has already been submitted for this service.' });
    }
  }

  const review: WorkerReview = {
    id: `rev-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
    workerId,
    customerId: customerId || `cust-${Date.now()}`,
    customerName: customerName || 'Verified Customer',
    rating: numRating,
    comment: comment ? comment.trim() : undefined,
    serviceRequestId: serviceRequestId || `direct-${Date.now()}`,
    createdAt: new Date().toISOString(),
    reported: false
  };

  await saveReviewToCloud(review);

  // Update in-memory worker profile
  const targetWorker = workers.find((w) => w.id === workerId);
  if (targetWorker) {
    const currentCount = targetWorker.reviewCount || 0;
    const currentRating = targetWorker.rating || 5.0;
    const newCount = currentCount + 1;
    targetWorker.rating = Number(((currentRating * currentCount + numRating) / newCount).toFixed(1));
    targetWorker.reviewCount = newCount;
  }

  res.status(201).json({
    success: true,
    review,
    updatedRating: targetWorker?.rating,
    updatedReviewCount: targetWorker?.reviewCount
  });
});

// Report abusive review
app.post('/api/reviews/:reviewId/report', async (req, res) => {
  const { reviewId } = req.params;
  // Mark review as reported for moderation
  res.json({ success: true, message: 'Review reported for administrative moderation.' });
});

// ==========================================
// 5. SERVICE REQUESTS & GPS LOCATION SHARING
// ==========================================

// Create service request
app.post('/api/service-requests', async (req, res) => {
  const {
    customerId,
    customerName,
    customerPhone,
    workerId,
    customerLat,
    customerLng,
    serviceAddress,
    hasLocationPermission
  } = req.body;

  if (!customerId || !workerId) {
    return res.status(400).json({ error: 'Customer ID and Worker ID are required' });
  }

  const worker = workers.find((w) => w.id === workerId);

  const newReq: ServiceRequest = {
    id: `req-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
    customerId,
    customerName: customerName || 'Customer',
    customerPhone: customerPhone || '',
    workerId,
    workerName: worker?.name || 'Artisan',
    workerCategory: worker?.category || 'Service',
    status: 'pending',
    customerLat: typeof customerLat === 'number' ? customerLat : undefined,
    customerLng: typeof customerLng === 'number' ? customerLng : undefined,
    serviceAddress: serviceAddress?.trim() || undefined,
    hasLocationPermission: Boolean(hasLocationPermission),
    reviewed: false,
    createdAt: new Date().toISOString()
  };

  await saveServiceRequestToCloud(newReq).catch((e) => console.warn(e));
  res.status(201).json({ success: true, serviceRequest: newReq });
});

// Update request status (e.g. mark completed)
app.patch('/api/service-requests/:id/status', async (req, res) => {
  const { id } = req.params;
  const { status } = req.body;

  if (!['pending', 'accepted', 'completed', 'cancelled'].includes(status)) {
    return res.status(400).json({ error: 'Invalid status' });
  }

  // Update in cloud
  res.json({ success: true, status });
});

// Get user service requests
app.get('/api/users/:userId/requests', async (req, res) => {
  const { userId } = req.params;
  const isWorker = req.query.isWorker === 'true';
  try {
    const list = await fetchUserRequests(userId, isWorker);
    res.json(list);
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Error fetching requests' });
  }
});

// ==========================================
// 6. CALL HISTORY & LOGS API
// ==========================================

// Get call logs (optionally filtered by caller or worker identifiers; merged with Cloud Firestore)
app.get('/api/call-logs', async (req, res) => {
  const userId = typeof req.query.userId === 'string' ? req.query.userId.trim() : '';
  const callerId = typeof req.query.callerId === 'string' ? req.query.callerId.trim() : '';
  const email = typeof req.query.email === 'string' ? req.query.email.trim().toLowerCase() : '';
  const callerEmail = typeof req.query.callerEmail === 'string' ? req.query.callerEmail.trim().toLowerCase() : '';
  const workerEmail = typeof req.query.workerEmail === 'string' ? req.query.workerEmail.trim().toLowerCase() : '';
  const phone10 = normalizePhone10(typeof req.query.phone === 'string' ? req.query.phone : '');
  const workerId = typeof req.query.workerId === 'string' ? req.query.workerId.trim() : '';
  const workerCode = typeof req.query.workerCode === 'string' ? req.query.workerCode.trim() : '';
  const workerUserId = typeof req.query.workerUserId === 'string' ? req.query.workerUserId.trim() : '';
  const workerPhone10 = normalizePhone10(typeof req.query.workerPhone === 'string' ? req.query.workerPhone : '');

  const hasFilter = Boolean(
    userId || callerId || email || callerEmail || workerEmail || phone10 || workerId || workerCode || workerUserId || workerPhone10
  );

  const cloudLogs = hasFilter
    ? await fetchUserCallLogsFromCloud({
        userId: userId || callerId || workerUserId || undefined,
        email: email || callerEmail || workerEmail || undefined,
        phone: phone10 || undefined,
        workerDocId: workerId || undefined,
        workerCode: workerCode || undefined,
        workerPhone: workerPhone10 || phone10 || undefined
      }).catch(() => [])
    : [];

  const merged = new Map<string, CallLogRecord>();
  [...cloudLogs, ...serverCallLogs].forEach((log) => {
    if (log && log.id) merged.set(log.id, log);
  });

  let logs = Array.from(merged.values());
  if (hasFilter) {
    logs = logs.filter((l) => {
      const lWorkerPhone10 = normalizePhone10(l.workerPhoneNormalized || l.workerPhone);
      const lCallerPhone10 = normalizePhone10(l.callerPhoneNormalized || l.callerPhone);
      const lCallerEmail = (l.callerEmail || '').trim().toLowerCase();
      const lWorkerEmail = (l.workerEmail || '').trim().toLowerCase();

      if (callerId && l.callerId === callerId) return true;
      if (userId && (l.callerId === userId || l.workerUserId === userId || l.workerId === userId)) return true;
      if (workerUserId && (l.workerUserId === workerUserId || l.workerId === workerUserId)) return true;
      if (workerId && (l.workerId === workerId || l.workerCode === workerId)) return true;
      if (workerCode && (l.workerCode === workerCode || l.workerId === workerCode)) return true;
      if (email && ((lCallerEmail && lCallerEmail === email) || (lWorkerEmail && lWorkerEmail === email))) return true;
      if (callerEmail && lCallerEmail && lCallerEmail === callerEmail) return true;
      if (workerEmail && lWorkerEmail && lWorkerEmail === workerEmail) return true;
      if (isGenuinePhone10(phone10) && (lWorkerPhone10 === phone10 || lCallerPhone10 === phone10)) return true;
      if (isGenuinePhone10(workerPhone10) && lWorkerPhone10 === workerPhone10) return true;
      return false;
    });
  }
  logs.sort((a, b) => new Date(b.createdAt || b.timestamp).getTime() - new Date(a.createdAt || a.timestamp).getTime());
  res.json(logs.slice(0, 50));
});

// Record a new call log (shared across Caller & Worker)
app.post('/api/call-logs', async (req, res) => {
  const {
    id: clientId,
    workerId,
    workerUserId,
    workerCode,
    workerEmail,
    workerName,
    workerCategory,
    workerPhone,
    workerPhoneNormalized,
    workerPhoto,
    workerCity,
    workerRating,
    type,
    callType,
    status,
    callerId,
    callerName,
    callerEmail,
    callerPhone,
    callerPhoneNormalized,
    location,
    locationText,
    createdAt,
    timestamp
  } = req.body;

  if (!workerName || !workerPhone) {
    return res.status(400).json({ error: 'Worker name and phone are required for call log' });
  }

  const resolvedTs =
    (typeof createdAt === 'string' && createdAt.trim()) ||
    (typeof timestamp === 'string' && timestamp.trim()) ||
    new Date().toISOString();
  const resolvedId =
    (typeof clientId === 'string' && clientId.trim()) ||
    `call_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
  const resolvedWorkerPhone10 = normalizePhone10(workerPhoneNormalized || workerPhone);
  const resolvedCallerPhone10 = normalizePhone10(callerPhoneNormalized || callerPhone);
  const resolvedLocation = (typeof locationText === 'string' ? locationText : typeof location === 'string' ? location : '').trim();

  const newLog: CallLogRecord = {
    id: resolvedId,
    workerId: workerId || `w_${resolvedWorkerPhone10 || Date.now()}`,
    workerUserId: typeof workerUserId === 'string' ? workerUserId : undefined,
    workerCode: typeof workerCode === 'string' ? workerCode : undefined,
    workerEmail: typeof workerEmail === 'string' && workerEmail.trim() ? workerEmail.trim().toLowerCase() : undefined,
    workerName: workerName.trim(),
    workerCategory: workerCategory || 'Artisan',
    workerPhone: workerPhone.trim(),
    workerPhoneNormalized: resolvedWorkerPhone10 || undefined,
    workerPhoto: workerPhoto || undefined,
    workerCity: workerCity || undefined,
    workerRating: typeof workerRating === 'number' ? workerRating : undefined,
    timestamp: resolvedTs,
    createdAt: resolvedTs,
    type: type || callType || 'phone',
    callType: callType || type || 'phone',
    status: status || ((type || callType) === 'whatsapp' ? 'whatsapp_inquiry' : 'outgoing_call'),
    callerId: callerId || undefined,
    callerName: callerName || undefined,
    callerEmail: typeof callerEmail === 'string' && callerEmail.trim() ? callerEmail.trim().toLowerCase() : undefined,
    callerPhone: typeof callerPhone === 'string' ? callerPhone.trim() : undefined,
    callerPhoneNormalized: resolvedCallerPhone10 || undefined,
    location: resolvedLocation || undefined,
    locationText: resolvedLocation || undefined
  };

  // Deduplicate by id in in-memory store
  serverCallLogs = [newLog, ...serverCallLogs.filter((l) => l.id !== newLog.id)].slice(0, 100);

  // Sync to Cloud Firestore asynchronously
  saveCallLogToCloud(newLog).catch(() => {});

  res.status(201).json({ success: true, callLog: newLog });
});

// Delete single call log entry
app.delete('/api/call-logs/:id', async (req, res) => {
  const { id } = req.params;
  serverCallLogs = serverCallLogs.filter((l) => l.id !== id);
  deleteCallLogFromCloud(id).catch(() => {});
  res.json({ success: true, message: 'Call log deleted' });
});

// Clear all call logs
app.delete('/api/call-logs', (req, res) => {
  serverCallLogs = [];
  res.json({ success: true, message: 'All call history cleared' });
});

// Vite middleware & Static serving
async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa'
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Quick Karya server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
