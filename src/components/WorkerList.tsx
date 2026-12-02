import React, { useState } from 'react';
import { WorkerProfile, ServiceCategory, DriverSubCategory, UserLocation } from '../types';
import { WorkerCard } from './WorkerCard';
import { ORDERED_CATEGORIES } from '../data/categories';
import { getDriverSubCategory } from '../utils/pricing';
import {
  Filter,
  Users,
  ShieldAlert,
  Sparkles,
  RefreshCw,
  Car,
  Truck,
  HardHat,
  Wrench,
  Zap,
  Hammer,
  UtensilsCrossed,
  Paintbrush,
  Flame,
  Bug,
  Shirt,
  Building2,
  Utensils
} from 'lucide-react';

interface WorkerListProps {
  workers: WorkerProfile[];
  selectedCategory: ServiceCategory | 'All';
  onSelectCategory: (category: ServiceCategory | 'All') => void;
  searchQuery?: string;
  onClearSearch?: () => void;
  userLocation?: UserLocation;
  onCallNow: (worker: WorkerProfile) => void;
  onOpenRating?: (worker: WorkerProfile) => void;
  onOpenDetails?: (worker: WorkerProfile) => void;
  onShareGps?: (worker: WorkerProfile) => void;
  onGoToRegister: () => void;
  onResetFilters: () => void;
  isLoading: boolean;
}

export const WorkerList: React.FC<WorkerListProps> = ({
  workers,
  selectedCategory,
  onSelectCategory,
  searchQuery = '',
  onClearSearch,
  userLocation,
  onCallNow,
  onOpenRating,
  onOpenDetails,
  onShareGps,
  onGoToRegister,
  onResetFilters,
  isLoading
}) => {
  const [driverSubFilter, setDriverSubFilter] = useState<DriverSubCategory>('all');

  const getCategoryIcon = (catName: string) => {
    switch (catName) {
      case 'Emergency Highway Assistance':
        return <ShieldAlert className="w-3.5 h-3.5 text-amber-600 shrink-0" />;
      case 'Plumber':
        return <Wrench className="w-3.5 h-3.5 shrink-0" />;
      case 'Electrician':
        return <Zap className="w-3.5 h-3.5 shrink-0" />;
      case 'Carpenter':
        return <Hammer className="w-3.5 h-3.5 shrink-0" />;
      case 'Cook':
        return <UtensilsCrossed className="w-3.5 h-3.5 shrink-0" />;
      case 'Painter':
        return <Paintbrush className="w-3.5 h-3.5 shrink-0" />;
      case 'Driver':
        return <Car className="w-3.5 h-3.5 shrink-0" />;
      case 'Rajmistri / Mason':
        return <HardHat className="w-3.5 h-3.5 shrink-0" />;
      case 'Labour / Helper':
        return <Users className="w-3.5 h-3.5 shrink-0" />;
      case 'Welder':
        return <Flame className="w-3.5 h-3.5 shrink-0" />;
      case 'Pest Control':
        return <Bug className="w-3.5 h-3.5 shrink-0" />;
      case 'Laundry / Clothes Wash':
        return <Shirt className="w-3.5 h-3.5 shrink-0" />;
      case 'Hotel Staff':
        return <Building2 className="w-3.5 h-3.5 shrink-0" />;
      case 'Restaurant Staff':
        return <Utensils className="w-3.5 h-3.5 shrink-0" />;
      default:
        return <Sparkles className="w-3.5 h-3.5 shrink-0" />;
    }
  };

  const trimmedQuery = searchQuery.trim().toLowerCase();
  const areaLabel = userLocation?.city
    ? `${userLocation.city}${userLocation.state ? `, ${userLocation.state}` : ''}`
    : 'your selected area';

  const getCategoryCount = (catName: ServiceCategory) =>
    workers.filter((w) => w.category === catName).length;

  // Compute counts for driver sub-categories (area-scoped registered drivers only)
  const driverWorkers = workers.filter((w) => w.category === 'Driver');
  const personalDriversCount = driverWorkers.filter(
    (w) => getDriverSubCategory(w.vehicleType, w.subRole) === 'personal'
  ).length;
  const commercialDriversCount = driverWorkers.filter(
    (w) => getDriverSubCategory(w.vehicleType, w.subRole) === 'commercial'
  ).length;
  const heavyMachineryCount = driverWorkers.filter(
    (w) => getDriverSubCategory(w.vehicleType, w.subRole) === 'heavy'
  ).length;

  // Filter area-scoped registered workers by category, driver sub-category, and search keyword
  const displayWorkers = workers.filter((worker) => {
    if (selectedCategory !== 'All' && worker.category !== selectedCategory) {
      return false;
    }
    if (selectedCategory === 'Driver' && driverSubFilter !== 'all') {
      const sub = getDriverSubCategory(worker.vehicleType, worker.subRole);
      if (sub !== driverSubFilter) return false;
    }
    if (trimmedQuery) {
      const matchesSearch =
        worker.name.toLowerCase().includes(trimmedQuery) ||
        worker.category.toLowerCase().includes(trimmedQuery) ||
        worker.city.toLowerCase().includes(trimmedQuery) ||
        (worker.state && worker.state.toLowerCase().includes(trimmedQuery)) ||
        worker.pincode.includes(trimmedQuery) ||
        (worker.workerId && worker.workerId.toLowerCase().includes(trimmedQuery)) ||
        (worker.subRole && worker.subRole.toLowerCase().includes(trimmedQuery)) ||
        (worker.vehicleType && worker.vehicleType.toLowerCase().includes(trimmedQuery)) ||
        (worker.skills && worker.skills.some((s) => s.toLowerCase().includes(trimmedQuery))) ||
        (worker.languages && worker.languages.some((l) => l.toLowerCase().includes(trimmedQuery)));
      if (!matchesSearch) return false;
    }
    return true;
  });

  return (
    <div className="space-y-3.5 pb-24">
      {/* Category Horizontal Filter Chips */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-xs px-1">
          <span className="font-bold text-gray-700 flex items-center gap-1">
            <Filter className="w-3.5 h-3.5 text-[#001F3F]" />
            Category Filter
          </span>
          {(selectedCategory !== 'All' || trimmedQuery.length > 0) && (
            <button
              onClick={() => {
                onResetFilters();
                setDriverSubFilter('all');
              }}
              className="text-[11px] text-[#001F3F] hover:text-[#001F3F] font-semibold cursor-pointer"
            >
              Reset to All
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
          {/* All Trades pill (area-scoped registered providers only) */}
          <button
            id="cat-chip-all"
            onClick={() => {
              onSelectCategory('All');
              setDriverSubFilter('all');
            }}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
              selectedCategory === 'All'
                ? 'bg-[#001F3F] text-amber-300 shadow-sm border border-[#0a2e5c]'
                : 'bg-[#FFF9E6] border border-[#FFE082] text-gray-900 hover:bg-[#FFF3CD]'
            }`}
          >
            All Trades ({workers.length})
          </button>

          {ORDERED_CATEGORIES.map((cat) => {
            const count = getCategoryCount(cat.name);
            const isSelected = selectedCategory === cat.name;
            const isEmergency = cat.name === 'Emergency Highway Assistance';
            return (
              <button
                key={cat.id}
                id={
                  isEmergency
                    ? 'cat-chip-emergency-highway'
                    : `cat-chip-${cat.name.toLowerCase().replace(/[^a-z0-9]/g, '-')}`
                }
                onClick={() => {
                  onSelectCategory(cat.name);
                  if (cat.name !== 'Driver') setDriverSubFilter('all');
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer flex items-center gap-1.5 ${
                  isSelected
                    ? 'bg-gradient-to-r from-amber-500 to-amber-600 text-[#001F3F] font-black shadow-sm border border-amber-400 ring-2 ring-amber-400/40'
                    : 'bg-[#FFF9E6] border border-[#FFE082] text-gray-900 hover:bg-[#FFF3CD]'
                }`}
              >
                {getCategoryIcon(cat.name)}
                <span>
                  {cat.name} ({count})
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* DRIVER SPECIALIZATION SUB-FILTERS (WHEN DRIVER IS SELECTED) */}
      {selectedCategory === 'Driver' && (
        <div
          id="driver-specialization-filters"
          className="bg-amber-50/60 p-2.5 rounded-2xl border border-amber-200 space-y-2 animate-in fade-in duration-200"
        >
          <div className="flex items-center justify-between text-xs px-1">
            <span className="font-bold text-[#001F3F] flex items-center gap-1.5 text-[11px]">
              <Truck className="w-3.5 h-3.5 text-[#FFA500]" />
              Driver Specialization / Vehicle Category:
            </span>
            {driverSubFilter !== 'all' && (
              <button
                onClick={() => setDriverSubFilter('all')}
                className="text-[10px] text-[#001F3F] font-bold hover:underline cursor-pointer"
              >
                Show All ({driverWorkers.length})
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
            {/* All Drivers */}
            <button
              id="driver-subfilter-all"
              type="button"
              onClick={() => setDriverSubFilter('all')}
              className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-all cursor-pointer flex items-center gap-1.5 ${
                driverSubFilter === 'all'
                  ? 'bg-[#001F3F] text-white shadow-xs'
                  : 'bg-white border border-amber-200 text-[#001F3F] hover:bg-amber-100/60'
              }`}
            >
              <span>All Drivers</span>
              <span
                className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${
                  driverSubFilter === 'all'
                    ? 'bg-white/20 text-white'
                    : 'bg-amber-100 text-[#001F3F]'
                }`}
              >
                {driverWorkers.length}
              </span>
            </button>

            {/* Category A: Personal & Family */}
            <button
              id="driver-subfilter-personal"
              type="button"
              onClick={() => setDriverSubFilter('personal')}
              className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-all cursor-pointer flex items-center gap-1.5 ${
                driverSubFilter === 'personal'
                  ? 'bg-[#001F3F] text-white shadow-xs'
                  : 'bg-white border border-amber-200 text-[#001F3F] hover:bg-amber-100/60'
              }`}
            >
              <Car className="w-3.5 h-3.5 text-[#FFA500]" />
              <span>Personal &amp; Family Car</span>
              <span
                className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${
                  driverSubFilter === 'personal'
                    ? 'bg-white/20 text-white'
                    : 'bg-amber-100 text-[#001F3F]'
                }`}
              >
                {personalDriversCount}
              </span>
            </button>

            {/* Category B: Commercial Freight & Trucks */}
            <button
              id="driver-subfilter-commercial"
              type="button"
              onClick={() => setDriverSubFilter('commercial')}
              className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-all cursor-pointer flex items-center gap-1.5 ${
                driverSubFilter === 'commercial'
                  ? 'bg-[#001F3F] text-white shadow-xs'
                  : 'bg-white border border-amber-200 text-[#001F3F] hover:bg-amber-100/60'
              }`}
            >
              <Truck className="w-3.5 h-3.5 text-[#FFA500]" />
              <span>Commercial Freight &amp; Trucks</span>
              <span
                className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${
                  driverSubFilter === 'commercial'
                    ? 'bg-white/20 text-white'
                    : 'bg-amber-100 text-[#001F3F]'
                }`}
              >
                {commercialDriversCount}
              </span>
            </button>

            {/* Category C: Heavy Machinery & Earthmovers */}
            <button
              id="driver-subfilter-heavy"
              type="button"
              onClick={() => setDriverSubFilter('heavy')}
              className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-all cursor-pointer flex items-center gap-1.5 ${
                driverSubFilter === 'heavy'
                  ? 'bg-[#001F3F] text-white shadow-xs'
                  : 'bg-white border border-amber-200 text-[#001F3F] hover:bg-amber-100/60'
              }`}
            >
              <HardHat className="w-3.5 h-3.5 text-amber-600" />
              <span>Heavy Machinery &amp; Earthmovers</span>
              <span
                className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${
                  driverSubFilter === 'heavy'
                    ? 'bg-white/20 text-white'
                    : 'bg-amber-100 text-[#001F3F]'
                }`}
              >
                {heavyMachineryCount}
              </span>
            </button>
          </div>
        </div>
      )}

      {/* Loading state */}
      {isLoading && (
        <div className="py-12 flex flex-col items-center justify-center text-[#001F3F] gap-2">
          <RefreshCw className="w-6 h-6 animate-spin" />
          <span className="text-xs font-semibold">Updating nearest providers...</span>
        </div>
      )}

      {/* Workers List */}
      {!isLoading && displayWorkers.length > 0 && (
        <div className="space-y-2">
          <div className="flex items-center justify-between px-1 text-[11px]">
            <span className="font-bold text-[#001F3F] uppercase tracking-wide">
              {selectedCategory === 'All' ? 'Nearby Registered Artisans' : selectedCategory} ({displayWorkers.length}) • {areaLabel}
            </span>
          </div>
          {displayWorkers.map((worker) => (
            <WorkerCard
              key={worker.id}
              worker={worker}
              onCallNow={onCallNow}
              onOpenRating={onOpenRating}
              onOpenDetails={onOpenDetails}
              onShareGps={onShareGps}
            />
          ))}
        </div>
      )}

      {/* Empty State */}
      {!isLoading && displayWorkers.length === 0 && (
        <div
          id="no-workers-found-state"
          className="bg-white rounded-2xl p-6 border border-gray-200 text-center space-y-3 shadow-xs my-4"
        >
          <div className="w-12 h-12 bg-amber-50 text-[#001F3F] rounded-full flex items-center justify-center mx-auto">
            <Users className="w-6 h-6" />
          </div>
          <div>
            <h3 className="text-base font-bold text-gray-900">
              {selectedCategory === 'All'
                ? 'No Registered Workers Found'
                : `0 Registered Artisans in ${selectedCategory}`}
            </h3>
            <p className="text-xs text-gray-500 mt-1 max-w-xs mx-auto">
              {selectedCategory === 'Driver' && driverSubFilter !== 'all'
                ? 'No drivers found under this specific specialization in your area. Try switching to "All Drivers".'
                : selectedCategory === 'All'
                ? `No registered service providers found matching your search or area filter in ${areaLabel}. Only verified artisans are listed.`
                : `Currently 0 registered service providers found in ${selectedCategory} for ${areaLabel}. Only verified artisans are listed.`}
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-2 pt-2">
            {selectedCategory === 'Driver' && driverSubFilter !== 'all' ? (
              <button
                onClick={() => setDriverSubFilter('all')}
                className="w-full sm:w-auto px-4 py-2 bg-[#001F3F] hover:bg-[#002d5c] text-white text-xs font-semibold rounded-xl cursor-pointer shadow-xs"
              >
                View All Drivers ({driverWorkers.length})
              </button>
            ) : (
              <>
                {(selectedCategory !== 'All' || trimmedQuery.length > 0) && (
                  <button
                    onClick={() => {
                      setDriverSubFilter('all');
                      if (onClearSearch) onClearSearch();
                      onResetFilters();
                    }}
                    className="w-full sm:w-auto px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-semibold rounded-xl cursor-pointer"
                  >
                    Reset Filters
                  </button>
                )}
                <button
                  onClick={onGoToRegister}
                  className="w-full sm:w-auto px-4 py-2 bg-[#001F3F] hover:bg-[#002d5c] text-white text-xs font-semibold rounded-xl cursor-pointer shadow-xs"
                >
                  Register as First Worker Here
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
