import React, { useState, useEffect } from 'react';
import { WorkerProfile, WorkerReview } from '../types';
import { Star, Phone, MapPin, Briefcase, ShieldCheck, X, MessageSquare, Image as ImageIcon, ArrowRight } from 'lucide-react';
import { fetchReviewsForWorker, sanitizeWorkPhotos } from '../firebase';

interface WorkerDetailModalProps {
  worker: WorkerProfile | null;
  isOpen: boolean;
  onClose: () => void;
  onCallWorker: (worker: WorkerProfile) => void;
  onOpenRating: (worker: WorkerProfile) => void;
}

export const WorkerDetailModal: React.FC<WorkerDetailModalProps> = ({
  worker,
  isOpen,
  onClose,
  onCallWorker,
  onOpenRating
}) => {
  const [reviews, setReviews] = useState<WorkerReview[]>([]);
  const [loadingReviews, setLoadingReviews] = useState<boolean>(false);
  const [lightboxPhotoUri, setLightboxPhotoUri] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen && worker) {
      setLoadingReviews(true);
      fetchReviewsForWorker(worker.id)
        .then((data) => setReviews(data))
        .catch(() => setReviews([]))
        .finally(() => setLoadingReviews(false));
    } else {
      setLightboxPhotoUri(null);
    }
  }, [isOpen, worker]);

  if (!isOpen || !worker) return null;

  const portfolioPhotos = sanitizeWorkPhotos(worker.workPhotos);

  const initials = worker.name
    .split(' ')
    .map((n) => n[0])
    .filter(Boolean)
    .slice(0, 2)
    .join('')
    .toUpperCase() || 'WK';

  return (
    <div
      id="worker-detail-overlay"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-xs p-4 overflow-y-auto"
    >
      <div
        id="worker-detail-card"
        className="w-full max-w-md bg-[#0B192C] rounded-3xl shadow-2xl overflow-hidden border border-[#0a2e5c] flex flex-col max-h-[90vh] animate-in fade-in zoom-in-95 duration-200"
      >
        {/* Top Header */}
        <div className="bg-gradient-to-r from-[#001428] via-[#001F3F] to-[#002b57] p-5 text-white relative border-b border-[#0a2e5c]">
          <button
            onClick={onClose}
            className="absolute top-4 right-4 bg-black/40 hover:bg-black/60 text-amber-300 hover:text-white p-1.5 rounded-full cursor-pointer transition-colors"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="flex items-center gap-4">
            {/* Worker Avatar / Photo inside Circular Frame with Orange Rim */}
            <div className="relative shrink-0 w-18 h-18 rounded-full bg-[#001F3F] border-2 border-[#FFA500] shadow-md overflow-hidden flex items-center justify-center">
              {(() => {
                const avatarUrl = worker.photo || worker.avatar || worker.avatarUrl || worker.photoUrl;
                return avatarUrl ? (
                  <img
                    src={avatarUrl}
                    alt={worker.name}
                    referrerPolicy="no-referrer"
                    className="w-full h-full rounded-full object-cover"
                    onError={(e) => {
                      (e.currentTarget as HTMLElement).style.display = 'none';
                    }}
                  />
                ) : (
                  <span className="font-black text-xl text-amber-300">{initials}</span>
                );
              })()}
            </div>

            {/* Title Info */}
            <div className="flex-1 min-w-0 pr-6">
              <div className="flex items-center gap-1.5 flex-wrap">
                <h3 className="text-lg font-bold truncate text-white">{worker.name}</h3>
                {(worker.isVerified ?? worker.verified) && (
                  <span className="inline-flex items-center gap-1 bg-amber-400/20 border border-amber-400/50 text-[#FFD700] text-[10px] font-bold px-1.5 py-0.5 rounded-full">
                    <ShieldCheck className="w-3 h-3 text-[#FFD700]" />
                    Verified
                  </span>
                )}
              </div>
              <p className="text-xs text-[#FFD700] mt-0.5 font-medium">
                {worker.category} {worker.subRole ? `• ${worker.subRole}` : ''}
              </p>
              <div className="flex items-center gap-2 mt-2">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-400/20 text-amber-300 font-bold text-xs border border-amber-400/40">
                  <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                  {(worker.rating || 5.0).toFixed(1)}
                </span>
                <span className="text-[11px] text-slate-300">
                  ({worker.reviewCount || 0} reviews)
                </span>
                <span className="text-[11px] px-1.5 py-0.5 bg-[#002d5c] border border-[#1e4d8c] rounded text-[#FFD700] font-mono text-[10px]">
                  {worker.workerId || `QK-${worker.id.slice(-5).toUpperCase()}`}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Scrollable Details Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4 text-white">
          {/* Key Facts Grid */}
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="p-2.5 rounded-xl bg-[#001428] border border-[#0a2e5c] flex items-center gap-2">
              <Briefcase className="w-4 h-4 text-[#FFA500] shrink-0" />
              <div>
                <span className="text-slate-400 text-[10px] block">Experience</span>
                <span className="font-bold text-white">{worker.experience} Years</span>
              </div>
            </div>
            <div className="p-2.5 rounded-xl bg-[#001428] border border-[#0a2e5c] flex items-center gap-2">
              <MapPin className="w-4 h-4 text-[#FFA500] shrink-0" />
              <div className="min-w-0">
                <span className="text-slate-400 text-[10px] block">Location</span>
                <span className="font-bold text-white truncate block">
                  {worker.city}, {worker.state || 'India'}
                </span>
              </div>
            </div>
          </div>

          {/* Service Rates & Direct Call Guarantee */}
          <div className="p-3 bg-[#001428] border border-[#FFA500]/30 rounded-2xl flex items-center justify-between">
            <div>
              <span className="text-[11px] text-amber-300 font-bold block">Service Charges</span>
              <span className="text-xs text-slate-300">
                100% Free Directory • Fair rate agreed upon call
              </span>
            </div>
            <span className="px-2.5 py-1 bg-[#FFA500] text-[#001F3F] rounded-lg text-xs font-black shrink-0 shadow-xs">
              Direct Contact
            </span>
          </div>

          {/* Skills Breakdown */}
          {worker.skills && worker.skills.length > 0 && (
            <div>
              <h4 className="text-xs font-bold text-slate-200 mb-2">Skills & Specialties</h4>
              <div className="flex flex-wrap gap-1.5">
                {worker.skills.map((skill, i) => (
                  <span
                    key={i}
                    className="text-xs px-2.5 py-1 rounded-lg bg-[#002b54] text-amber-300 font-medium border border-[#1e4d8c]"
                  >
                    {skill}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Work Photos / Portfolio Gallery */}
          <div className="pt-2 border-t border-[#0a2e5c]">
            <div className="flex items-center justify-between mb-2">
              <h4 className="text-sm font-bold text-white flex items-center gap-1.5">
                <ImageIcon className="w-4 h-4 text-[#FFA500]" />
                <span>Work Photos / Portfolio ({portfolioPhotos.length})</span>
              </h4>
              {portfolioPhotos.length > 0 && (
                <span className="text-[10px] text-amber-300 font-medium">Tap photo to enlarge</span>
              )}
            </div>

            {portfolioPhotos.length === 0 ? (
              <div className="p-3.5 bg-[#001428] rounded-2xl border border-dashed border-[#1e4d8c] text-center">
                <p className="text-xs text-slate-300 font-medium">
                  No work photos uploaded yet by this artisan.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-2">
                {portfolioPhotos.map((uri, idx) => (
                  <button
                    key={`${uri.slice(0, 24)}-${idx}`}
                    type="button"
                    onClick={() => setLightboxPhotoUri(uri)}
                    className="aspect-[4/3] rounded-xl overflow-hidden border border-[#FFA500]/50 bg-[#001428] hover:border-[#FFD700] transition-all cursor-pointer group"
                    title="View full-size photo"
                  >
                    <img
                      src={uri}
                      alt={`${worker.name} work sample ${idx + 1}`}
                      className="w-full h-full object-contain group-hover:scale-105 transition-transform"
                    />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Customer Reviews Section */}
          <div className="pt-2 border-t border-[#0a2e5c]">
            <div className="flex items-center justify-between mb-3">
              <div>
                <h4 className="text-sm font-bold text-white flex items-center gap-1.5">
                  <MessageSquare className="w-4 h-4 text-amber-400" />
                  Customer Reviews & Ratings
                </h4>
                <p className="text-[11px] text-slate-300 flex items-center gap-1 mt-0.5">
                  <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400 shrink-0" />
                  <span>{(worker.rating || 5.0).toFixed(1)} average from {worker.reviewCount || 0} customer reviews</span>
                </p>
              </div>
              <button
                onClick={() => onOpenRating(worker)}
                className="py-1 px-2.5 bg-[#002b54] hover:bg-[#003d7a] text-amber-300 border border-[#FFA500]/50 rounded-lg text-xs font-bold cursor-pointer transition-colors shadow-xs inline-flex items-center gap-1"
              >
                <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                <span>Rate Artisan</span>
              </button>
            </div>

            {loadingReviews ? (
              <div className="py-6 text-center text-xs text-slate-400">Loading reviews...</div>
            ) : reviews.length === 0 ? (
              <div className="p-4 bg-[#001428] rounded-2xl text-center border border-[#0a2e5c] space-y-2">
                <p className="text-xs text-slate-300">
                  No written reviews yet for this artisan.
                </p>
                <button
                  onClick={() => onOpenRating(worker)}
                  className="inline-flex items-center gap-1 text-xs font-bold text-amber-400 hover:text-amber-300 hover:underline cursor-pointer"
                >
                  <span>Be the first to submit a review</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <div className="space-y-2.5 max-h-52 overflow-y-auto pr-1">
                {reviews.map((rev) => (
                  <div
                    key={rev.id}
                    className="p-3 bg-[#001428] rounded-xl border border-[#0a2e5c] space-y-1 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-white">{rev.customerName}</span>
                      <div className="flex items-center gap-0.5">
                        {[1, 2, 3, 4, 5].map((s) => (
                          <Star
                            key={s}
                            className={`w-3 h-3 ${
                              s <= rev.rating
                                ? 'fill-amber-400 text-amber-400'
                                : 'text-slate-600'
                            }`}
                          />
                        ))}
                      </div>
                    </div>
                    {rev.comment && (
                      <p className="text-slate-300 text-xs italic">
                        &quot;{rev.comment}&quot;
                      </p>
                    )}
                    <span className="text-[10px] text-slate-400 block">
                      {new Date(rev.createdAt).toLocaleDateString()}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Bottom Actions Bar */}
        <div className="p-4 bg-[#001428] border-t border-[#0a2e5c] flex items-center gap-2">
          <button
            onClick={() => onOpenRating(worker)}
            className="flex-1 py-3 px-3 bg-[#002b54] hover:bg-[#003d7a] text-amber-300 font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 transition-all cursor-pointer border-2 border-[#FFA500]/60 hover:border-[#FFA500] shadow-xs active:scale-[0.98]"
          >
            <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
            <span>Rate Artisan</span>
          </button>
          <button
            onClick={() => {
              onClose();
              onCallWorker(worker);
            }}
            className="flex-1 py-3 px-3 bg-[#FFA500] hover:bg-[#FF8C00] active:bg-[#e07b00] text-[#001F3F] font-black text-xs rounded-xl flex items-center justify-center gap-1.5 transition-all cursor-pointer shadow-md active:scale-[0.98]"
          >
            <Phone className="w-3.5 h-3.5 fill-current" />
            <span>Call Worker</span>
          </button>
        </div>
      </div>

      {/* Full-Size Portfolio Lightbox Overlay */}
      {lightboxPhotoUri && (
        <div
          id="portfolio-lightbox-overlay"
          onClick={() => setLightboxPhotoUri(null)}
          className="fixed inset-0 z-[60] bg-black/95 flex items-center justify-center p-4"
        >
          <button
            type="button"
            onClick={() => setLightboxPhotoUri(null)}
            className="absolute top-4 right-4 p-2 rounded-full bg-white/15 hover:bg-white/25 text-white cursor-pointer"
            aria-label="Close full-size image"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={lightboxPhotoUri}
            alt="Full size artisan work photo"
            onClick={(e) => e.stopPropagation()}
            className="max-w-full max-h-[85vh] rounded-2xl object-contain border border-[#FFA500]/50 shadow-2xl"
          />
        </div>
      )}
    </div>
  );
};
