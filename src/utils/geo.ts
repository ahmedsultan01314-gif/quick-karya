// Haversine formula to compute great-circle distance between two points in km
export function calculateDistanceKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371; // Earth's radius in kilometers
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10; // 1 decimal place
}

export function formatDistance(km: number | undefined): string {
  if (km === undefined || isNaN(km)) return 'Nearby';
  if (km < 1) {
    const meters = Math.round(km * 1000);
    return `${meters} m away`;
  }
  return `${km.toFixed(1)} km away`;
}

// Well-known Indian city / regional centers for fallback coordinates and manual search
export interface CityCoord {
  city: string;
  state: string;
  pincode: string;
  lat: number;
  lng: number;
}

export const KNOWN_LOCATIONS: CityCoord[] = [
  { city: 'Agartala', state: 'Tripura', pincode: '799001', lat: 23.8315, lng: 91.2868 },
  { city: 'Bengaluru', state: 'Karnataka', pincode: '560001', lat: 12.9716, lng: 77.5946 },
  { city: 'Delhi', state: 'Delhi', pincode: '110001', lat: 28.6139, lng: 77.209 },
  { city: 'Mumbai', state: 'Maharashtra', pincode: '400001', lat: 19.076, lng: 72.8777 },
  { city: 'Kolkata', state: 'West Bengal', pincode: '700001', lat: 22.5726, lng: 88.3639 },
  { city: 'Hyderabad', state: 'Telangana', pincode: '500001', lat: 17.385, lng: 78.4867 },
  { city: 'Pune', state: 'Maharashtra', pincode: '411001', lat: 18.5204, lng: 73.8567 },
  { city: 'Chennai', state: 'Tamil Nadu', pincode: '600001', lat: 13.0827, lng: 80.2707 },
  { city: 'Guwahati', state: 'Assam', pincode: '781001', lat: 26.1445, lng: 91.7362 },
  { city: 'Jaipur', state: 'Rajasthan', pincode: '302001', lat: 26.9124, lng: 75.7873 },
];

export function lookupCityCoords(query: string): CityCoord | null {
  const clean = query.trim().toLowerCase();
  if (!clean) return null;

  // Direct match by city name or pincode
  const match = KNOWN_LOCATIONS.find(
    (item) =>
      item.city.toLowerCase() === clean ||
      item.pincode === clean ||
      clean.includes(item.city.toLowerCase()) ||
      clean.includes(item.state.toLowerCase())
  );
  return match || null;
}

export interface AreaScopeTarget {
  city?: string;
  state?: string;
  pincode?: string;
  latitude?: number | null;
  longitude?: number | null;
  isLiveGps?: boolean;
}

function isValidCoord(lat: unknown, lng: unknown): lat is number {
  return (
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    isFinite(lat) &&
    isFinite(lng) &&
    lat !== 0 &&
    lng !== 0
  );
}

const GENERIC_AREA_NAMES = new Set([
  'current location',
  'current area',
  'select area',
  'your area',
  'unknown',
  'india'
]);

/**
 * Determine whether a registered worker belongs to the selected location/area
 * (matching city/state/pincode or within local GPS proximity radius).
 */
export function isWorkerInSelectedArea(
  worker: {
    city?: string;
    state?: string;
    pincode?: string;
    latitude?: number | null;
    longitude?: number | null;
  },
  area?: AreaScopeTarget | null
): boolean {
  if (!area) return true;

  const rawCity = (area.city || '').trim().toLowerCase();
  const areaCity = rawCity && !GENERIC_AREA_NAMES.has(rawCity) ? rawCity : '';
  const areaState = (area.state || '').trim().toLowerCase();
  const areaPin = (area.pincode || '').trim();

  const wCity = (worker.city || '').trim().toLowerCase();
  const wState = (worker.state || '').trim().toLowerCase();
  const wPin = (worker.pincode || '').trim();

  if (!areaCity && !areaState && !areaPin && !isValidCoord(area.latitude, area.longitude)) {
    return true;
  }

  // 1. Direct City / Town / State / Pincode prefix match
  if (areaCity) {
    if (
      (wCity && (wCity.includes(areaCity) || areaCity.includes(wCity))) ||
      (wState && (wState === areaCity || wState.includes(areaCity)))
    ) {
      return true;
    }
  }

  if (areaPin.length >= 3 && wPin.length >= 3 && wPin.slice(0, 3) === areaPin.slice(0, 3)) {
    return true;
  }

  // 2. Proximity radius check only when worker has explicit coordinates
  if (
    isValidCoord(area.latitude, area.longitude) &&
    isValidCoord(worker.latitude, worker.longitude)
  ) {
    const dist = calculateDistanceKm(
      area.latitude,
      area.longitude,
      worker.latitude,
      worker.longitude
    );
    const radiusKm = area.isLiveGps ? 60 : 50;
    if (dist <= radiusKm) {
      return true;
    }
  }

  // 3. Fallback when live GPS only resolved a state (no matching city/coords)
  if (area.isLiveGps && !areaCity && areaState && wState && wState === areaState) {
    return true;
  }

  return false;
}

/**
 * Scope a list of registered workers to the selected area, compute distanceKm,
 * and sort nearest-first (or rating-first if coordinates unavailable).
 */
export function scopeWorkersByArea<
  T extends {
    city?: string;
    state?: string;
    pincode?: string;
    latitude?: number | null;
    longitude?: number | null;
    rating?: number;
    reviewCount?: number;
    distanceKm?: number;
  }
>(workers: T[], area?: AreaScopeTarget | null): T[] {
  const hasAreaCoords = Boolean(area && isValidCoord(area.latitude, area.longitude));

  return workers
    .filter((w) => isWorkerInSelectedArea(w, area))
    .map((w) => {
      if (hasAreaCoords && isValidCoord(w.latitude, w.longitude)) {
        return {
          ...w,
          distanceKm: calculateDistanceKm(
            area!.latitude!,
            area!.longitude!,
            w.latitude,
            w.longitude
          )
        };
      }
      return w;
    })
    .sort((a, b) => {
      if (typeof a.distanceKm === 'number' && typeof b.distanceKm === 'number') {
        return a.distanceKm - b.distanceKm;
      }
      return (b.rating || 0) - (a.rating || 0) || (b.reviewCount || 0) - (a.reviewCount || 0);
    });
}

