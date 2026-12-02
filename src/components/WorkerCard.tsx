import React, { useState } from 'react';
import { WorkerProfile } from '../types';
import { Phone, Star, ShieldCheck, MapPin, Zap, Image as ImageIcon } from 'lucide-react';
import { formatDistance } from '../utils/geo';

interface WorkerCardProps {
  worker: WorkerProfile;
  onCallNow: (worker: WorkerProfile) => void;
  onOpenRating?: (worker: WorkerProfile) => void;
  onOpenDetails?: (worker: WorkerProfile) => void;
  onShareGps?: (worker: WorkerProfile) => void;
}

export const WorkerCard: React.FC<WorkerCardProps> = ({
  worker,
  onCallNow,
  onOpenRating,
  onOpenDetails,
  onShareGps
}) => {
  const isEmergency = worker.category === 'Emergency Highway Assistance';
  const portfolioCount = worker.workPhotos?.length || 0;

  const initials = worker.name
    .split(' ')
    .map((n) => n[0])
    .filter(Boolean)
    .slice(0, 2)
    .join('')
    .toUpperCase();

  const [imgError, setImgError] = useState(false);

  const handleCardClick = (e: React.MouseEvent) => {
    const target = e.target as HTMLElement;
    if (target.closest('button')) return;
    if (onOpenDetails) onOpenDetails(worker);
  };

  return (
    <div
      id={`worker-card-${worker.id}`}
      onClick={handleCardClick}
      className={`rounded-2xl bg-white border transition-all duration-200 overflow-hidden shadow-xs hover:shadow-md cursor-pointer ${
        isEmergency
          ? 'border-amber-400/80 ring-1 ring-amber-300/40 bg-gradient-to-b from-amber-50/20 to-white'
          : 'border-gray-200 hover:border-[#FFA500]/50'
      }`}
    >
      {/* Compact Emergency Highway Assistance Strip */}
      {isEmergency && (
        <div className="bg-gradient-to-r from-[#001F3F] to-[#002d5c] text-white text-[10px] font-bold px-2.5 py-0.5 flex items-center justify-between tracking-wide">
          <span className="flex items-center gap-1">
            <Zap className="w-3 h-3 fill-white text-white" />
            24/7 HIGHWAY RESPONSE
          </span>
          <span className="bg-white/20 text-white px-1.5 rounded text-[9px]">ON CALL</span>
        </div>
      )}

      <div className="p-2.5 space-y-2">
        {/* Compact Header Row: 44px Avatar + Details + Inline Rating Pill */}
        <div className="flex items-center gap-2.5">
          {(() => {
            const avatarUrl = worker.photo || worker.avatar || worker.avatarUrl || worker.photoUrl;
            return (
              <div
                id={`worker-avatar-${worker.id}`}
                className="relative shrink-0 w-11 h-11 rounded-full bg-[#001F3F] text-amber-300 flex items-center justify-center font-black text-sm shadow-sm border-2 border-[#FFA500] overflow-hidden"
              >
                {avatarUrl && !imgError ? (
                  <img
                    src={avatarUrl}
                    alt={worker.name}
                    referrerPolicy="no-referrer"
                    className="w-full h-full rounded-full object-cover"
                    onError={() => setImgError(true)}
                  />
                ) : (
                  <span>{initials || 'WK'}</span>
                )}
                {worker.available && (
                  <span
                    title="Available Now"
                    className="absolute bottom-0 right-0 w-3 h-3 bg-[#FFA500] border-2 border-white rounded-full z-10"
                  />
                )}
              </div>
            );
          })()}

          <div className="flex-1 min-w-0">
            {/* Name + Verified + Compact Rating Pill */}
            <div className="flex items-center justify-between gap-1.5">
              <div className="flex items-center gap-1 min-w-0">
                <h3 className="font-bold text-gray-900 text-[13px] truncate leading-tight">
                  {worker.name}
                </h3>
                {(worker.isVerified ?? worker.verified) && (
                  <span
                    id={`verified-badge-${worker.id}`}
                    title="Quick Karya Verified Artisan"
                    className="inline-flex items-center gap-0.5 px-1 py-0.2 rounded-full bg-amber-100/80 text-[#001F3F] text-[9px] font-bold border border-amber-300 shrink-0"
                  >
                    <ShieldCheck className="w-2.5 h-2.5 text-[#FFA500]" />
                  </span>
                )}
              </div>

              <div className="inline-flex items-center gap-0.5 px-1.5 py-0.5 bg-amber-50 border border-amber-200/80 rounded-md text-amber-900 text-[11px] font-bold shrink-0">
                <Star className="w-3 h-3 fill-amber-400 text-amber-500" />
                <span>{(worker.rating || 5.0).toFixed(1)}</span>
                {(worker.reviewCount || 0) > 0 && (
                  <span className="text-[10px] text-gray-500 font-normal">({worker.reviewCount})</span>
                )}
              </div>
            </div>

            {/* Single-line Category / SubRole / Experience */}
            <p className="text-[11px] text-gray-600 truncate mt-0.5 leading-tight">
              <span className="font-bold text-[#001F3F]">{worker.category}</span>
              {worker.subRole ? ` • ${worker.subRole}` : ''}
              {` • ${worker.experience} yrs exp`}
            </p>

            {/* Single-line Location + Distance + Optional Portfolio Count */}
            <div className="flex items-center justify-between gap-1.5 text-[11px] text-gray-500 mt-0.5">
              <div className="flex items-center gap-1 min-w-0">
                <MapPin className="w-3 h-3 text-[#FFA500] shrink-0" />
                <span className="truncate">
                  {worker.city}{worker.state ? `, ${worker.state}` : ''}
                </span>
                {worker.distanceKm !== undefined && (
                  <span
                    id={`worker-distance-${worker.id}`}
                    className="px-1.5 py-0.2 rounded bg-amber-100/80 text-[#001F3F] font-bold text-[10px] shrink-0"
                  >
                    {formatDistance(worker.distanceKm)}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {portfolioCount > 0 && (
                  <span className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded bg-blue-50 text-[#001F3F] border border-blue-200 text-[10px] font-bold">
                    <ImageIcon className="w-2.5 h-2.5 text-[#FFA500]" />
                    {portfolioCount}
                  </span>
                )}
                <span className="text-[10px] font-bold text-[#001F3F]">View ›</span>
              </div>
            </div>
          </div>
        </div>

        {/* Compact Single 3-Button Action Row: Call | GPS Pin | Rate */}
        <div className="pt-1.5 border-t border-gray-100 grid grid-cols-3 gap-1.5">
          <button
            type="button"
            id={`call-now-btn-${worker.id}`}
            onClick={(e) => {
              e.stopPropagation();
              onCallNow(worker);
            }}
            className="py-1.5 px-2 rounded-lg font-black text-[11px] flex items-center justify-center gap-1 bg-[#FFA500] hover:bg-[#FF8C00] active:bg-[#e07b00] text-[#001F3F] shadow-xs transition-all active:scale-[0.98] cursor-pointer"
          >
            <Phone className="w-3 h-3 fill-current text-[#001F3F]" />
            <span>Call</span>
          </button>

          <button
            type="button"
            id={`share-gps-btn-${worker.id}`}
            onClick={(e) => {
              e.stopPropagation();
              if (onShareGps) {
                onShareGps(worker);
              } else {
                onCallNow(worker);
              }
            }}
            className="py-1.5 px-2 rounded-lg font-bold text-[11px] flex items-center justify-center gap-1 bg-[#001F3F] hover:bg-[#002d5c] text-white border border-[#FFA500]/60 shadow-xs transition-all active:scale-[0.98] cursor-pointer"
          >
            <MapPin className="w-3 h-3 text-[#FFA500]" />
            <span>GPS Pin</span>
          </button>

          <button
            type="button"
            id={`rate-artisan-btn-${worker.id}`}
            onClick={(e) => {
              e.stopPropagation();
              if (onOpenRating) onOpenRating(worker);
            }}
            className="py-1.5 px-2 rounded-lg font-bold text-[11px] flex items-center justify-center gap-1 bg-amber-50 hover:bg-amber-100 text-[#001F3F] border border-[#FFA500] shadow-xs transition-all active:scale-[0.98] cursor-pointer"
          >
            <Star className="w-3 h-3 fill-amber-400 text-amber-500" />
            <span>Rate</span>
          </button>
        </div>
      </div>
    </div>
  );
};
