import React, { useState, useEffect, useRef, useCallback } from 'react';
import { X, ChevronLeft, ChevronRight } from 'lucide-react';

interface PortfolioLightboxProps {
  photos: string[];
  initialIndex: number;
  isOpen: boolean;
  onClose: () => void;
  altPrefix?: string;
}

export const PortfolioLightbox: React.FC<PortfolioLightboxProps> = ({
  photos,
  initialIndex,
  isOpen,
  onClose,
  altPrefix = 'Work photo'
}) => {
  const safeInitial = Math.max(0, Math.min(initialIndex, Math.max(0, photos.length - 1)));
  const [currentIndex, setCurrentIndex] = useState(safeInitial);
  const [dragOffsetPx, setDragOffsetPx] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  const startXRef = useRef<number | null>(null);
  const didSwipeRef = useRef(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isOpen) {
      setCurrentIndex(Math.max(0, Math.min(initialIndex, Math.max(0, photos.length - 1))));
      setDragOffsetPx(0);
      setIsDragging(false);
      startXRef.current = null;
      didSwipeRef.current = false;
    }
  }, [isOpen, initialIndex, photos.length]);

  const goTo = useCallback(
    (nextIndex: number) => {
      if (photos.length === 0) return;
      const clamped = Math.max(0, Math.min(nextIndex, photos.length - 1));
      setCurrentIndex(clamped);
    },
    [photos.length]
  );

  const goPrev = useCallback(() => goTo(currentIndex - 1), [currentIndex, goTo]);
  const goNext = useCallback(() => goTo(currentIndex + 1), [currentIndex, goTo]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowLeft') goPrev();
      else if (e.key === 'ArrowRight') goNext();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose, goPrev, goNext]);

  if (!isOpen || photos.length === 0) return null;

  const beginDrag = (clientX: number) => {
    startXRef.current = clientX;
    didSwipeRef.current = false;
    setIsDragging(true);
  };

  const moveDrag = (clientX: number) => {
    if (startXRef.current === null) return;
    const dx = clientX - startXRef.current;
    if (Math.abs(dx) > 8) didSwipeRef.current = true;
    const atStart = currentIndex === 0 && dx > 0;
    const atEnd = currentIndex === photos.length - 1 && dx < 0;
    setDragOffsetPx(atStart || atEnd ? dx * 0.3 : dx);
  };

  const endDrag = () => {
    if (startXRef.current === null) return;
    const dx = dragOffsetPx;
    const width = containerRef.current?.clientWidth || window.innerWidth || 360;
    const threshold = Math.min(80, Math.max(45, width * 0.14));
    if (dx < -threshold && currentIndex < photos.length - 1) {
      setCurrentIndex((prev) => prev + 1);
    } else if (dx > threshold && currentIndex > 0) {
      setCurrentIndex((prev) => prev - 1);
    }
    startXRef.current = null;
    setIsDragging(false);
    setDragOffsetPx(0);
  };

  return (
    <div
      id="portfolio-lightbox-overlay"
      onClick={() => {
        if (didSwipeRef.current) {
          didSwipeRef.current = false;
          return;
        }
        onClose();
      }}
      className="fixed inset-0 z-[60] bg-black/95 flex flex-col justify-center items-center select-none overflow-hidden"
    >
      {/* Top Bar: Counter + Close Button */}
      <div
        className="absolute top-0 left-0 right-0 z-20 flex items-center justify-between px-4 py-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-3 py-1 rounded-full bg-white/15 backdrop-blur-xs text-white text-xs font-bold tracking-wide">
          {currentIndex + 1} / {photos.length}
        </div>
        <button
          type="button"
          onClick={onClose}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#FFA500] hover:bg-[#FF8C00] text-[#001F3F] text-xs font-black cursor-pointer shadow-md"
          aria-label="Close full-size image"
        >
          <X className="w-4 h-4" />
          <span>Close</span>
        </button>
      </div>

      {/* Swipeable Carousel Viewport */}
      <div
        ref={containerRef}
        className="w-full h-full flex items-center overflow-hidden touch-pan-y"
        onTouchStart={(e) => beginDrag(e.touches[0].clientX)}
        onTouchMove={(e) => moveDrag(e.touches[0].clientX)}
        onTouchEnd={endDrag}
        onTouchCancel={endDrag}
        onMouseDown={(e) => beginDrag(e.clientX)}
        onMouseMove={(e) => {
          if (isDragging) moveDrag(e.clientX);
        }}
        onMouseUp={endDrag}
        onMouseLeave={() => {
          if (isDragging) endDrag();
        }}
      >
        <div
          className={`flex h-full w-full ${
            isDragging ? '' : 'transition-transform duration-300 ease-out'
          }`}
          style={{
            transform: `translate3d(calc(${-currentIndex * 100}% + ${dragOffsetPx}px), 0, 0)`
          }}
        >
          {photos.map((uri, idx) => (
            <div
              key={`${uri.slice(0, 24)}-${idx}`}
              className="w-full h-full shrink-0 flex items-center justify-center px-4 py-16"
            >
              <img
                src={uri}
                alt={`${altPrefix} ${idx + 1}`}
                draggable={false}
                onClick={(e) => e.stopPropagation()}
                className="max-w-full max-h-[82vh] rounded-2xl object-contain border border-[#FFA500]/50 shadow-2xl"
              />
            </div>
          ))}
        </div>
      </div>

      {/* Desktop / Larger Screen Arrow Controls */}
      {photos.length > 1 && (
        <>
          <button
            type="button"
            disabled={currentIndex === 0}
            onClick={(e) => {
              e.stopPropagation();
              goPrev();
            }}
            aria-label="Previous photo"
            className="hidden sm:flex items-center justify-center w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white border border-white/20 absolute left-4 top-1/2 -translate-y-1/2 z-20 cursor-pointer disabled:opacity-30 disabled:cursor-default"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <button
            type="button"
            disabled={currentIndex === photos.length - 1}
            onClick={(e) => {
              e.stopPropagation();
              goNext();
            }}
            aria-label="Next photo"
            className="hidden sm:flex items-center justify-center w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white border border-white/20 absolute right-4 top-1/2 -translate-y-1/2 z-20 cursor-pointer disabled:opacity-30 disabled:cursor-default"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        </>
      )}

      {/* Subtle Pagination Dots */}
      {photos.length > 1 && (
        <div
          className="absolute bottom-6 left-0 right-0 z-20 flex items-center justify-center gap-1.5"
          onClick={(e) => e.stopPropagation()}
        >
          {photos.map((_, idx) => (
            <button
              key={`dot-${idx}`}
              type="button"
              onClick={() => goTo(idx)}
              aria-label={`Go to photo ${idx + 1}`}
              className={`h-1.5 rounded-full transition-all cursor-pointer ${
                idx === currentIndex ? 'w-5 bg-[#FFA500]' : 'w-1.5 bg-white/40 hover:bg-white/60'
              }`}
            />
          ))}
        </div>
      )}
    </div>
  );
};
