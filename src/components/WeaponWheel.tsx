import { useEffect, useState } from 'react';
import {
  Crosshair,
  Flame,
  Hammer,
  PackagePlus,
  Rocket,
  ShieldAlert,
  Sparkles,
  Target,
  Zap,
} from 'lucide-react';
import type { WeaponCategoryId, WeaponId, WeaponState } from '../game/types';
import { WEAPONS_BY_ID, WEAPON_WHEEL_CATEGORIES } from '../game/weapons';

interface WeaponWheelProps {
  currentWeaponId: WeaponId;
  weapons: WeaponState[];
  inVehicle: boolean;
  onSelectWeapon: (id: WeaponId) => void;
  onOpenSupplyMenu: () => void;
  onClose: () => void;
}

function getCategoryIcon(categoryId: WeaponCategoryId) {
  switch (categoryId) {
    case 'melee':
      return Hammer;
    case 'pistol':
      return Crosshair;
    case 'smg':
      return Zap;
    case 'shotgun':
      return ShieldAlert;
    case 'rifle':
      return Target;
    case 'sniper':
      return Sparkles;
    case 'heavy':
      return Rocket;
    case 'throwable':
      return Flame;
  }
}

export function WeaponWheel({
  currentWeaponId,
  weapons,
  inVehicle,
  onSelectWeapon,
  onOpenSupplyMenu,
  onClose,
}: WeaponWheelProps) {
  const initialCatIndex = Math.max(
    0,
    WEAPON_WHEEL_CATEGORIES.findIndex((c) => c.weaponIds.includes(currentWeaponId))
  );
  const [activeIndex, setActiveIndex] = useState<number>(initialCatIndex);

  useEffect(() => {
    const idx = WEAPON_WHEEL_CATEGORIES.findIndex((c) => c.weaponIds.includes(currentWeaponId));
    if (idx >= 0) setActiveIndex(idx);
  }, [currentWeaponId]);

  const activeCategory = WEAPON_WHEEL_CATEGORIES[activeIndex];
  const activeWeaponId = activeCategory.weaponIds.includes(currentWeaponId)
    ? currentWeaponId
    : activeCategory.weaponIds[0];
  const activeSpec = WEAPONS_BY_ID[activeWeaponId];
  const activeState = weapons.find((w) => w.id === activeWeaponId);
  const variantPos = Math.max(0, activeCategory.weaponIds.indexOf(activeWeaponId)) + 1;

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dx = e.clientX - cx;
    const dy = e.clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist < 32) return;

    // Top sector = index 0, moving clockwise (8 sectors of 45° each)
    let angleDeg = (Math.atan2(dy, dx) * 180) / Math.PI + 90;
    if (angleDeg < 0) angleDeg += 360;
    const idx = Math.floor(((angleDeg + 22.5) % 360) / 45);
    if (idx !== activeIndex) {
      setActiveIndex(idx);
      const nextCat = WEAPON_WHEEL_CATEGORIES[idx];
      const preferred = nextCat.weaponIds.includes(currentWeaponId)
        ? currentWeaponId
        : nextCat.weaponIds[0];
      onSelectWeapon(preferred);
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (activeCategory.weaponIds.length <= 1) return;
    const idx = activeCategory.weaponIds.indexOf(activeWeaponId);
    const dir = e.deltaY > 0 ? 1 : -1;
    const nextIdx =
      (idx + dir + activeCategory.weaponIds.length) % activeCategory.weaponIds.length;
    onSelectWeapon(activeCategory.weaponIds[nextIdx]);
  };

  const size = 390;
  const cx = size / 2;
  const cy = size / 2;
  const innerR = 78;
  const outerR = 178;

  const describeSector = (idx: number) => {
    const startDeg = idx * 45 - 90 - 22.5;
    const endDeg = startDeg + 45;
    const gap = 1.6;
    const a1 = ((startDeg + gap) * Math.PI) / 180;
    const a2 = ((endDeg - gap) * Math.PI) / 180;
    const x1o = cx + Math.cos(a1) * outerR;
    const y1o = cy + Math.sin(a1) * outerR;
    const x2o = cx + Math.cos(a2) * outerR;
    const y2o = cy + Math.sin(a2) * outerR;
    const x2i = cx + Math.cos(a2) * innerR;
    const y2i = cy + Math.sin(a2) * innerR;
    const x1i = cx + Math.cos(a1) * innerR;
    const y1i = cy + Math.sin(a1) * innerR;
    return `M ${x1o} ${y1o} A ${outerR} ${outerR} 0 0 1 ${x2o} ${y2o} L ${x2i} ${y2i} A ${innerR} ${innerR} 0 0 0 ${x1i} ${y1i} Z`;
  };

  return (
    <div
      onMouseMove={handleMouseMove}
      onWheel={handleWheel}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="pointer-events-auto absolute inset-0 z-30 flex items-center justify-center bg-black/45"
    >
      <div className="relative flex flex-col items-center">
        <div className="relative h-[390px] w-[390px] select-none">
          <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="block">
            {WEAPON_WHEEL_CATEGORIES.map((cat, idx) => {
              const isSelected = idx === activeIndex;
              const catWeaponId = cat.weaponIds.includes(currentWeaponId)
                ? currentWeaponId
                : cat.weaponIds[0];
              const spec = WEAPONS_BY_ID[catWeaponId];
              const disabledInCar = inVehicle && !spec.driveByAllowed;

              return (
                <path
                  key={cat.id}
                  d={describeSector(idx)}
                  fill={isSelected ? 'rgba(245, 158, 11, 0.28)' : 'rgba(11, 16, 27, 0.90)'}
                  stroke={isSelected ? '#fbbf24' : 'rgba(255, 255, 255, 0.16)'}
                  strokeWidth={isSelected ? 2 : 1}
                  className={`cursor-pointer transition-colors ${disabledInCar ? 'opacity-50' : ''}`}
                  onClick={() => {
                    onSelectWeapon(catWeaponId);
                    onClose();
                  }}
                />
              );
            })}
          </svg>

          {/* Radial Category Icons & Labels */}
          {WEAPON_WHEEL_CATEGORIES.map((cat, idx) => {
            const angleRad = ((idx * 45 - 90) * Math.PI) / 180;
            const r = (innerR + outerR) / 2;
            const lx = cx + Math.cos(angleRad) * r;
            const ly = cy + Math.sin(angleRad) * r;
            const isSelected = idx === activeIndex;
            const catWeaponId = cat.weaponIds.includes(currentWeaponId)
              ? currentWeaponId
              : cat.weaponIds[0];
            const spec = WEAPONS_BY_ID[catWeaponId];
            const st = weapons.find((w) => w.id === catWeaponId);
            const Icon = getCategoryIcon(cat.id);

            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => {
                  onSelectWeapon(catWeaponId);
                  onClose();
                }}
                style={{ left: `${lx}px`, top: `${ly}px` }}
                className="absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center text-center"
              >
                <Icon
                  className={`h-4 w-4 ${isSelected ? 'text-amber-300' : 'text-slate-300'}`}
                />
                <span
                  className={`mt-1 text-[10px] font-semibold leading-none whitespace-nowrap ${
                    isSelected ? 'text-white' : 'text-slate-300'
                  }`}
                >
                  {spec.shortName}
                </span>
                <span className="font-mono-tabular mt-0.5 text-[9px] text-slate-400">
                  {spec.magSize === 0 ? '∞' : `${st?.ammoInMag ?? 0}/${st?.reserveAmmo ?? 0}`}
                </span>
              </button>
            );
          })}

          {/* Center Weapon Info & Stats Card */}
          <div className="pointer-events-none absolute left-1/2 top-1/2 flex h-[140px] w-[140px] -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center rounded-full border border-white/15 bg-[#0b101b]/95 px-3 text-center">
            <span className="text-[9px] font-semibold tracking-wider text-amber-400 uppercase">
              {activeCategory.label}
              {activeCategory.weaponIds.length > 1
                ? ` (${variantPos}/${activeCategory.weaponIds.length})`
                : ''}
            </span>
            <span className="mt-0.5 text-xs font-bold leading-tight text-white">
              {activeSpec.name}
            </span>
            <span className="font-mono-tabular mt-0.5 text-[11px] font-semibold text-sky-300">
              {activeSpec.magSize === 0
                ? 'Cuerpo a cuerpo'
                : `${activeState?.ammoInMag ?? 0} / ${activeState?.reserveAmmo ?? 0}`}
            </span>

            <div className="mt-2 w-full space-y-1 px-1">
              {[
                ['Daño', activeSpec.damageScore, 'bg-rose-400'],
                ['Cad.', activeSpec.rateScore, 'bg-amber-400'],
                ['Prec.', activeSpec.accuracyScore, 'bg-sky-400'],
              ].map(([label, val, color]) => (
                <div key={String(label)} className="flex items-center gap-1.5 text-[9px]">
                  <span className="w-7 text-left text-slate-400">{label}</span>
                  <div className="h-1 flex-1 overflow-hidden rounded-full bg-slate-800">
                    <div
                      className={`h-full ${String(color)}`}
                      style={{ width: `${Number(val)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
          <div className="rounded-md border border-white/12 bg-[#0b101b]/92 px-3 py-1.5 text-[11px] text-slate-300">
            Tiempo Bala (0.25x) · Rueda del mouse cambia variante · Suelta Tab
          </div>
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenSupplyMenu();
            }}
            className="flex items-center gap-1.5 rounded-md border border-emerald-400/50 bg-[#0b101b]/95 px-3 py-1.5 text-[11px] font-semibold text-emerald-300 transition-colors hover:bg-emerald-500/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-400"
          >
            <PackagePlus className="h-3.5 w-3.5" />
            <span>Suministros [U]</span>
          </button>
        </div>
      </div>
    </div>
  );
}
