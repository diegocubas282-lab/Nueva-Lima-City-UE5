import { useEffect, useState } from 'react';
import { ControlsTable } from './ControlsTable';
import {
  Camera,
  ChevronDown,
  ChevronUp,
  CloudRain,
  CloudSun,
  Crosshair,
  DoorOpen,
  Landmark,
  Map,
  PackagePlus,
  RotateCcw,
  Shield,
  SlidersHorizontal,
  Sun,
  Volume2,
  VolumeX,
  Waves,
  UserRound,
} from 'lucide-react';
import { WEAPONS_BY_ID } from '../game/weapons';
import type {
  HUDState,
  MarketItemId,
  PaymentMethod,
  MapWaypoint,
  RadioStationId,
  SupplyItemId,
  WeaponId,
  WeatherMode,
  PlayerAppearance,
} from '../game/types';
import { Minimap } from './Minimap';
import { OpeningCinematic } from './OpeningCinematic';
import { PauseMapMenu } from './PauseMapMenu';
import { SupplyMenu } from './SupplyMenu';
import { WeaponWheel } from './WeaponWheel';
import { MissionBoard } from './MissionBoard';
import { MarketMenu } from './MarketMenu';

interface GameHUDProps {
  hud: HUDState;
  onStart: () => void;
  onRestart: () => void;
  onSkipCinematic: () => void;
  onSelectWeapon: (id: WeaponId) => void;
  onSetWeaponWheelOpen: (open: boolean) => void;
  onSetSupplyMenuOpen: (open: boolean) => void;
  onSetPauseMenuOpen: (open: boolean) => void;
  onSetWaypoint: (wp: MapWaypoint | null) => void;
  onSetTimeOfDay: (hours: number) => void;
  onSetAutoTimeCycle: (auto: boolean) => void;
  onSetRadioStation: (station: RadioStationId) => void;
  onBuySupplyItem: (itemId: SupplyItemId) => void;
  onBuyMarketItem: (itemId: MarketItemId, payment: PaymentMethod) => void;
  onCloseMarket: () => void;
  onCustomizePlayer: (appearance: PlayerAppearance) => void;
  onToggleShoulderSide: () => void;
  onToggleSoftLock: () => void;
  onWeatherChange: (mode: WeatherMode) => void;
  onToggleMute: () => void;
  onToggleFreeCamera: () => void;
  onResetCamera: () => void;
  onDepositBank: () => void;
  onBribePolice: () => void;
  onSelectMission: (missionId: string) => void;
}

function readSavedAppearanceColor(field: keyof PlayerAppearance, fallback: string): string {
  try {
    const saved = JSON.parse(localStorage.getItem('nueva-lima-player-appearance-v1') ?? '{}') as Partial<PlayerAppearance>;
    const value = saved[field];
    return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 0xffffff
      ? `#${value.toString(16).padStart(6, '0')}`
      : fallback;
  } catch {
    return fallback;
  }
}

function formatClock(hours: number): string {
  const h = Math.floor(((hours % 24) + 24) % 24);
  const m = Math.floor((hours - Math.floor(hours)) * 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function GameHUD({
  hud,
  onStart,
  onRestart,
  onSkipCinematic,
  onSelectWeapon,
  onSetWeaponWheelOpen,
  onSetSupplyMenuOpen,
  onSetPauseMenuOpen,
  onSetWaypoint,
  onSetTimeOfDay,
  onSetAutoTimeCycle,
  onSetRadioStation,
  onBuySupplyItem,
  onBuyMarketItem,
  onCloseMarket,
  onCustomizePlayer,
  onToggleShoulderSide,
  onToggleSoftLock,
  onWeatherChange,
  onToggleMute,
  onToggleFreeCamera,
  onResetCamera,
  onDepositBank,
  onBribePolice,
  onSelectMission,
}: GameHUDProps) {
  const [toolsOpen, setToolsOpen] = useState(false);
  const [starFlashOn, setStarFlashOn] = useState(true);
  const [missionBoardOpen, setMissionBoardOpen] = useState(false);
  const [menuScreen, setMenuScreen] = useState<'main' | 'start' | 'load' | 'options'>('main');
  const [customizerOpen, setCustomizerOpen] = useState(false);
  const [jacketColor, setJacketColor] = useState(() => readSavedAppearanceColor('jacket', '#647078'));
  const [pantsColor, setPantsColor] = useState(() => readSavedAppearanceColor('pants', '#34495e'));
  const [shoesColor, setShoesColor] = useState(() => readSavedAppearanceColor('shoes', '#d6d4cc'));
  const [skinColor, setSkinColor] = useState(() => readSavedAppearanceColor('skin', '#e0a578'));
  const [hairColor, setHairColor] = useState(() => readSavedAppearanceColor('hair', '#181512'));

  useEffect(() => {
    if (!hud.started || hud.gameOver || hud.cinematicActive) return;
    const handleMissionShortcut = (event: KeyboardEvent) => {
      if (event.code === 'KeyJ' && !event.repeat) {
        event.preventDefault();
        setMissionBoardOpen((open) => !open);
      } else if (event.code === 'Escape' && missionBoardOpen) {
        event.preventDefault();
        event.stopPropagation();
        setMissionBoardOpen(false);
      }
    };
    window.addEventListener('keydown', handleMissionShortcut, true);
    return () => window.removeEventListener('keydown', handleMissionShortcut, true);
  }, [hud.started, hud.gameOver, hud.cinematicActive, missionBoardOpen]);

  const activeWeaponSpec = WEAPONS_BY_ID[hud.currentWeaponId];
  const activeWeaponState = hud.weapons.find((w) => w.id === hud.currentWeaponId);

  // Crisp stepped flash on Wanted Stars when player breaks Police Line of Sight
  useEffect(() => {
    if (hud.wanted <= 0 || hud.hasPoliceLineOfSight) {
      setStarFlashOn(true);
      return;
    }
    const id = window.setInterval(() => {
      setStarFlashOn((s) => !s);
    }, 360);
    return () => window.clearInterval(id);
  }, [hud.wanted, hud.hasPoliceLineOfSight]);

  // Main menu layered over the live 3D preview of Lima.
  if (!hud.started) {
    const menuButton = 'group flex w-full items-center gap-4 border-l-2 border-transparent px-5 py-3 text-left text-base font-semibold uppercase tracking-[0.16em] text-white/85 transition-all duration-200 hover:border-amber-300 hover:bg-white/10 hover:pl-7 hover:text-white focus-visible:border-amber-300 focus-visible:bg-white/10';
    const backButton = 'rounded-md border border-white/20 bg-white/5 px-5 py-2.5 text-xs font-bold uppercase tracking-widest text-white/80 transition hover:bg-white/10 hover:text-white';

    return (
      <div className="pointer-events-none absolute inset-0 z-30 overflow-hidden text-white">
        <div className="absolute inset-0 bg-gradient-to-r from-[#05070c]/95 via-[#080b12]/75 to-[#080b12]/15" />
        <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-black/25" />
        <div className="absolute -left-24 top-1/4 h-[32rem] w-[32rem] rounded-full bg-amber-500/10 blur-[110px]" />
        <div className="relative flex h-full min-h-[420px] flex-col justify-between p-6 sm:p-10 lg:p-14">
          <header className="flex items-start justify-between gap-4">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.42em] text-amber-300 sm:text-xs">Un mundo abierto inspirado en Lima, Perú</p>
              <h1 className="font-display mt-2 text-4xl font-bold uppercase leading-none tracking-tight text-white drop-shadow-[0_4px_18px_rgba(0,0,0,0.7)] sm:text-6xl lg:text-7xl">NUEVA LIMA <span className="text-amber-300">CITY</span></h1>
              <p className="mt-3 text-[10px] font-semibold uppercase tracking-[0.3em] text-white/55 sm:text-xs">Lima Metropolitana · Callao · 2026</p>
            </div>
            <div className="hidden border border-white/15 bg-black/25 px-3 py-2 text-right backdrop-blur sm:block">
              <p className="text-[9px] uppercase tracking-[0.25em] text-white/45">Edición</p>
              <p className="font-display text-sm font-bold tracking-widest text-white">NLC · OPEN WORLD</p>
            </div>
          </header>

          <div className="pointer-events-auto w-full max-w-sm pb-3">
            {menuScreen === 'main' && <>
              <p className="mb-4 text-[10px] font-bold uppercase tracking-[0.35em] text-amber-300/90">Menú principal</p>
              <nav aria-label="Menú principal" className="space-y-1">
                <button type="button" onClick={() => setMenuScreen('start')} className={menuButton}><span className="text-amber-300">01</span><span>Iniciar</span><span className="ml-auto text-xs text-white/35">›</span></button>
                <button type="button" onClick={() => setMenuScreen('options')} className={menuButton}><span className="text-amber-300">02</span><span>Opciones</span><span className="ml-auto text-xs text-white/35">›</span></button>
              </nav>
            </>}

            {menuScreen === 'start' && <section aria-labelledby="start-menu-title">
              <p id="start-menu-title" className="mb-4 text-[10px] font-bold uppercase tracking-[0.35em] text-amber-300/90">Iniciar partida</p>
              <div className="space-y-1">
                <button type="button" onClick={onStart} className={menuButton}><span className="text-amber-300">01</span><span>Nueva partida</span><span className="ml-auto text-xs text-white/35">›</span></button>
                <button type="button" onClick={() => setMenuScreen('load')} className={menuButton}><span className="text-amber-300">02</span><span>Cargar partida</span><span className="ml-auto text-xs text-white/35">›</span></button>
              </div>
              <button type="button" onClick={() => setMenuScreen('main')} className={backButton + ' mt-6'}>← Volver</button>
            </section>}

            {menuScreen === 'load' && <section aria-labelledby="load-menu-title" className="border border-white/15 bg-black/35 p-5 backdrop-blur-md">
              <p id="load-menu-title" className="text-[10px] font-bold uppercase tracking-[0.35em] text-amber-300">Cargar partida</p>
              <p className="mt-4 text-sm font-semibold text-white">No hay partidas guardadas</p>
              <p className="mt-2 text-xs leading-6 text-white/60">El sistema de guardado y carga todavía no está habilitado en esta versión.</p>
              <button type="button" onClick={() => setMenuScreen('start')} className={backButton + ' mt-5'}>← Volver</button>
            </section>}

            {menuScreen === 'options' && <section aria-labelledby="options-menu-title" className="border border-white/15 bg-black/35 p-5 backdrop-blur-md">
              <p id="options-menu-title" className="text-[10px] font-bold uppercase tracking-[0.35em] text-amber-300">Opciones</p>
              <div className="mt-4 space-y-3 text-xs">
                <div className="flex items-center justify-between border-b border-white/10 pb-2"><span className="text-white/65">Gráficos</span><span className="font-semibold text-white">Automático</span></div>
                <div className="flex items-center justify-between border-b border-white/10 pb-2"><span className="text-white/65">Pantalla</span><span className="font-semibold text-white">Ventana adaptable</span></div>
                <ControlsTable compact />
              </div>
              <p className="mt-3 text-[10px] leading-5 text-white/40">Los ajustes avanzados de audio, vídeo y controles estarán disponibles en una próxima actualización.</p>
              <button type="button" onClick={() => setMenuScreen('main')} className={backButton + ' mt-5'}>← Volver</button>
            </section>}
          </div>

          <footer className="flex flex-wrap items-end justify-between gap-3 border-t border-white/15 pt-4 text-[9px] font-semibold uppercase tracking-[0.22em] text-white/45 sm:text-[10px]">
            <span>Explora · Conduce · Descubre Lima</span><span>Proyecto en desarrollo · Nueva Lima Studio</span>
          </footer>
        </div>
      </div>
    );
  }

  // Game Over Overlay
  if (hud.gameOver) {
    return (
      <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center bg-black/60 p-6">
        <div className="pointer-events-auto max-w-md rounded-xl border border-rose-500/30 bg-[#0b101b]/95 p-7 text-center">
          <h2 className="font-display text-3xl font-bold text-rose-400">Fuera de Combate</h2>
          <p className="mt-2 text-sm text-slate-300">
            Puntaje acumulado: <span className="font-mono-tabular font-bold text-white">{hud.score}</span> ·
            Misiones: <span className="font-mono-tabular font-bold text-white">{hud.missionsCompleted}</span>
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Tu dinero en cuenta bancaria (S/ {hud.bankMoney}) permanece seguro.
          </p>
          <button
            type="button"
            onClick={onRestart}
            className="mt-6 rounded-lg bg-white px-6 py-2.5 text-sm font-semibold text-slate-950 transition-colors hover:bg-slate-200"
          >
            Volver a jugar
          </button>
        </div>
      </div>
    );
  }

  // Opening Cinematic Overlay (letterbox + skip)
  if (hud.cinematicActive) {
    return <OpeningCinematic caption={hud.cinematicCaption} subtitle={hud.cinematicSubtitle} fade={hud.cinematicFade} onSkip={onSkipCinematic} />;
  }

  const gapSpread = Math.max(3, 6 + hud.crosshairSpread + (hud.isAiming ? -3 : 0));
  const reticleDotColor = hud.aimTargetEnemy ? 'bg-rose-500' : 'bg-white';
  const reticleTickColor = hud.aimTargetEnemy ? 'bg-rose-500' : 'bg-white/85';
  const showCrosshairTicks =
    hud.inVehicle || hud.isAiming || hud.crosshairSpread > 1.2 || hud.aimTargetEnemy;

  return (
    <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
      <button type="button" onClick={() => setMissionBoardOpen(true)} className="pointer-events-auto absolute right-4 top-28 rounded-lg border border-amber-300/35 bg-[#0b101b]/90 px-3 py-2 text-xs font-bold text-amber-200 shadow-lg backdrop-blur hover:bg-amber-300/15">Misiones [J]</button>
      {missionBoardOpen && <MissionBoard onClose={() => setMissionBoardOpen(false)} onSelect={(id) => { onSelectMission(id); setMissionBoardOpen(false); }} activeMissionId={hud.mission?.missionKey ?? null} />}
      {/* 1. TOP-LEFT: Discrete Contextual Notifications, Status Badges & Compact Mission */}
      <div className="absolute left-4 top-16 flex max-w-xs flex-col gap-1.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <div className="rounded-md border border-white/12 bg-[#0b101b]/88 px-2.5 py-1 text-xs font-semibold text-white">
            {hud.insideInteriorName ?? hud.districtName}
          </div>
          {hud.insideInteriorName && (
            <span className="flex items-center gap-1 rounded-md border border-amber-400/35 bg-[#0b101b]/90 px-2 py-1 text-[11px] font-medium text-amber-300">
              <DoorOpen className="h-3 w-3" />
              Interior
            </span>
          )}
          <span className={`rounded-md border px-2 py-1 text-[11px] font-medium ${hud.hunger < 15 ? 'border-amber-400/45 bg-[#0b101b]/90 text-amber-300' : 'border-white/12 bg-[#0b101b]/88 text-white/75'}`}>
            🍽️ Saciedad {hud.hunger}%
          </span>
          {hud.inCover && (
            <span className="flex items-center gap-1 rounded-md border border-amber-400/35 bg-[#0b101b]/90 px-2 py-1 text-[11px] font-medium text-amber-300">
              <Shield className="h-3 w-3" />
              Cobertura
            </span>
          )}
          {hud.isSwimming && (
            <span className="flex items-center gap-1 rounded-md border border-cyan-400/35 bg-[#0b101b]/90 px-2 py-1 text-[11px] font-medium text-cyan-300">
              <Waves className="h-3 w-3" />
              Nado
            </span>
          )}
          {hud.freeCamera && (
            <span className="flex items-center gap-1 rounded-md border border-sky-400/35 bg-[#0b101b]/90 px-2 py-1 text-[11px] font-medium text-sky-300">
              <Camera className="h-3 w-3" />
              Cámara Libre [L]
            </span>
          )}
        </div>

        {/* Lima 2026 Realpolitik faction, 24h clock & dynamic traffic/surface */}
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 rounded-md border border-white/10 bg-[#0b101b]/82 px-2.5 py-1 text-[10px] text-slate-300">
          <span className="font-mono-tabular font-semibold text-amber-300">
            {formatClock(hud.timeOfDayHours)}
          </span>
          <span className="text-slate-600">·</span>
          <span className="font-medium text-sky-300">{hud.factionControl}</span>
          <span className="text-slate-600">·</span>
          <span className="text-slate-400">
            {hud.inVehicle ? hud.surfaceLabel : hud.trafficPhase}
          </span>
        </div>

        {/* Contextual notification feed */}
        {hud.notifications.map((n) => (
          <div
            key={n.id}
            className={`rounded-md border px-2.5 py-1 text-[11px] font-medium bg-[#0b101b]/88 ${
              n.accent === 'warning'
                ? 'border-amber-400/40 text-amber-200'
                : n.accent === 'success'
                ? 'border-emerald-400/40 text-emerald-200'
                : 'border-white/10 text-slate-200'
            }`}
          >
            {n.text}
          </div>
        ))}

        {/* Compact Active Mission Tracker */}
        {hud.mission && (
          <div className={`rounded-xl border ${hud.mission.type === 'home' ? 'border-sky-400/35 shadow-[0_8px_32px_rgba(14,165,233,0.12)]' : 'border-white/10'} bg-[#0b101b]/88 px-3 py-2 text-[11px] shadow-lg backdrop-blur-xl`}>
            <div className="flex items-center justify-between gap-3">
              <span className={`font-semibold ${hud.mission.type === 'home' ? 'text-sky-200' : 'text-amber-300'}`}>{hud.mission.title}</span>
              <span className="font-mono-tabular text-slate-300">{hud.missionDistance} m</span>
            </div>
            <p className="mt-1 text-[10px] leading-relaxed text-slate-300">{hud.mission.description}</p>
            {hud.mission.stageCount && hud.mission.stageCount > 1 && <div className="mt-2"><div className="mb-1 flex items-center justify-between text-[10px] text-amber-200"><span>Etapa {((hud.mission.stageIndex ?? 0) + 1)} de {hud.mission.stageCount}</span><span>{hud.mission.stageTitle}</span></div><div className="h-1 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-amber-300 transition-all" style={{ width: `${(((hud.mission.stageIndex ?? 0) + 1) / hud.mission.stageCount) * 100}%` }} /></div></div>}
            <div className="mt-1 flex items-center gap-2 text-[10px] text-slate-400">
              <span>S/ {hud.mission.reward}</span>
              {hud.mission.type === 'home' && <span className="text-sky-300">· Objetivo principal · Punto de guardado</span>}
              {hud.mission.type === 'courier' && <span className="text-sky-300">· Entrega en vehículo</span>}
              {hud.mission.type === 'checkpoint' && <span className="text-cyan-300">· Punto de control</span>}
              {hud.mission.type === 'eliminate' && (
                <span className="text-rose-400">· Objetivos: {hud.mission.remainingTargets}</span>
              )}
            </div>
          </div>
        )}
      </div>

      {/* 2. TOP-RIGHT: Cash (Soles), Wanted Stars (Flashing when out of LoS), & Reactive Weapon/Ammo */}
      <div className="absolute right-4 top-16 flex flex-col items-end gap-1.5">
        <div className="flex items-center gap-3 rounded-md border border-white/12 bg-[#0b101b]/88 px-3 py-1.5 text-xs">
          <span className="font-mono-tabular font-bold text-emerald-400">S/ {hud.money}</span>
          <span className="text-slate-600">|</span>
          <span className="font-mono-tabular text-sky-400">Banca / Digital S/ {hud.bankMoney}</span>
        </div>

        {hud.wanted > 0 && (
          <div className="flex flex-col items-end rounded-md border border-amber-500/35 bg-[#0b101b]/90 px-3 py-1.5 text-xs">
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-medium text-slate-300">
                {hud.hasPoliceLineOfSight ? hud.wantedTierLabel : 'Fuera de visión · Enfriando'}
              </span>
              <span
                className={`font-mono-tabular text-sm tracking-wider transition-opacity duration-150 ${
                  starFlashOn ? 'opacity-100 text-amber-400' : 'opacity-25 text-amber-300'
                }`}
              >
                {'★'.repeat(hud.wanted)}
                <span className="text-slate-600">{'★'.repeat(6 - hud.wanted)}</span>
              </span>
            </div>
            {!hud.hasPoliceLineOfSight && (
              <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-slate-800">
                <div
                  className="h-full bg-emerald-400 transition-[width] duration-100"
                  style={{ width: `${Math.round(hud.wantedCooldownProgress * 100)}%` }}
                />
              </div>
            )}
          </div>
        )}

        {/* Weapon & Ammo Pill — ONLY visible when drawing, aiming, firing, reloading, or wheel open */}
        {hud.weaponHudVisible && (
          <div className="flex items-center gap-2.5 rounded-md border border-white/15 bg-[#0b101b]/90 px-3 py-1.5 text-xs">
            <span className="font-semibold text-white">{activeWeaponSpec.name}</span>
            <span className="font-mono-tabular text-amber-300">
              {activeWeaponSpec.magSize === 0
                ? '∞'
                : `${activeWeaponState?.ammoInMag ?? 0} / ${activeWeaponState?.reserveAmmo ?? 0}`}
            </span>
          </div>
        )}
      </div>

      {/* 3. BOTTOM-LEFT: Rotating Radar Minimap + Police Vision Cones + GPS + Base Health/Armor/Stamina Bars */}
      <div className="absolute bottom-4 left-4 flex items-end gap-2.5">
        <Minimap
          playerX={hud.playerX}
          playerZ={hud.playerZ}
          playerYaw={hud.playerYaw}
          camYaw={hud.camYaw}
          wanted={hud.wanted}
          health={hud.health}
          maxHealth={hud.maxHealth}
          armor={hud.armor}
          maxArmor={hud.maxArmor}
          stamina={hud.stamina}
          nitro={hud.nitro}
          inVehicle={hud.inVehicle}
          mission={hud.mission}
          waypoint={hud.waypoint}
          blips={hud.blips}
        />

        {hud.inVehicle && (
          <div className="rounded-lg border border-white/15 bg-[#0b101b]/90 px-3 py-2 text-xs">
            <div className="text-[11px] text-slate-400">{hud.vehicleName}</div>
            <div className="font-mono-tabular text-lg font-bold leading-tight text-cyan-300">
              {hud.vehicleSpeedKmh} <span className="text-[11px] font-normal text-slate-400">km/h</span>
            </div>
            <div className="mt-0.5 flex items-center gap-2 text-[10px] text-slate-400">
              <span>Chasis {hud.vehicleHp}%</span>
              {hud.isDrifting && <span className="font-semibold text-amber-300">· DERRAPE</span>}
            </div>
          </div>
        )}
      </div>

      {/* 4. CENTER: Minimalist White Dot Reticle (Turns Red on Enemy) + Hitmarker */}
      {!hud.freeCamera &&
        !hud.isSwimming &&
        !hud.weaponWheelOpen &&
        !hud.supplyMenuOpen &&
        !hud.pauseMenuOpen &&
        !hud.cinematicActive && (
        <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
          <div className="relative h-14 w-14">
            <span
              className={`absolute left-1/2 top-1/2 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full transition-colors duration-75 ${reticleDotColor}`}
            />
            {showCrosshairTicks && (
              <>
                <span
                  className={`absolute left-1/2 h-2 w-0.5 -translate-x-1/2 ${reticleTickColor}`}
                  style={{ top: `calc(50% - ${gapSpread + 8}px)` }}
                />
                <span
                  className={`absolute left-1/2 h-2 w-0.5 -translate-x-1/2 ${reticleTickColor}`}
                  style={{ top: `calc(50% + ${gapSpread}px)` }}
                />
                <span
                  className={`absolute top-1/2 h-0.5 w-2 -translate-y-1/2 ${reticleTickColor}`}
                  style={{ left: `calc(50% - ${gapSpread + 8}px)` }}
                />
                <span
                  className={`absolute top-1/2 h-0.5 w-2 -translate-y-1/2 ${reticleTickColor}`}
                  style={{ left: `calc(50% + ${gapSpread}px)` }}
                />
              </>
            )}
            {hud.hitMarkerAlpha > 0.05 && (
              <Crosshair
                className="absolute left-1/2 top-1/2 h-6 w-6 -translate-x-1/2 -translate-y-1/2 rotate-45 text-rose-400"
                style={{ opacity: hud.hitMarkerAlpha }}
              />
            )}
          </div>
          {hud.aimTargetLabel && (
            <div
              className={`mt-1 text-center text-[10px] font-medium whitespace-nowrap ${
                hud.aimTargetEnemy ? 'text-rose-400' : 'text-slate-200'
              }`}
            >
              {hud.aimTargetLabel}
            </div>
          )}
        </div>
      )}

      {/* Sniper Scope Frame Vignette when aiming M24-Lima */}
      {hud.isAiming &&
        hud.currentWeaponId === 'sniper' &&
        !hud.freeCamera &&
        !hud.weaponWheelOpen &&
        !hud.supplyMenuOpen && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div className="h-[70vmin] w-[70vmin] rounded-full border-2 border-white/35 shadow-[0_0_0_9999px_rgba(6,9,16,0.72)]" />
        </div>
      )}

      {/* Center Contextual Prompt / Reload Indicator */}
      {(hud.interactionPrompt || hud.isReloading) && !hud.weaponWheelOpen && !hud.supplyMenuOpen && (
        <div className="absolute bottom-16 left-1/2 flex -translate-x-1/2 flex-col items-center gap-1.5">
          {hud.isReloading && (
            <div className="rounded-md border border-amber-400/35 bg-[#0b101b]/92 px-3 py-1 text-xs text-amber-300">
              Recargando {activeWeaponSpec.shortName}... {Math.round(hud.reloadProgress * 100)}%
            </div>
          )}
          {hud.interactionPrompt && (
            <div className="rounded-md border border-white/25 bg-[#0b101b]/92 px-3.5 py-1.5 text-xs font-semibold text-white">
              {hud.interactionPrompt}
            </div>
          )}
        </div>
      )}

      {/* 5. WEAPON WHEEL OVERLAY (Tab Hold / Bullet Time) */}
      {hud.weaponWheelOpen && !hud.supplyMenuOpen && (
        <WeaponWheel
          currentWeaponId={hud.currentWeaponId}
          weapons={hud.weapons}
          inVehicle={hud.inVehicle}
          onSelectWeapon={onSelectWeapon}
          onOpenSupplyMenu={() => onSetSupplyMenuOpen(true)}
          onClose={() => onSetWeaponWheelOpen(false)}
        />
      )}

      {/* 5B. DEDICATED SUMINISTROS MODAL (z-40) */}
      {hud.supplyMenuOpen && (
        <SupplyMenu
          money={hud.money}
          bankMoney={hud.bankMoney}
          health={hud.health}
          maxHealth={hud.maxHealth}
          armor={hud.armor}
          maxArmor={hud.maxArmor}
          onBuyItem={onBuySupplyItem}
          onClose={() => onSetSupplyMenuOpen(false)}
        />
      )}

      {hud.robbery && (
        <div className="pointer-events-none absolute left-1/2 top-24 z-40 w-[min(90vw,24rem)] -translate-x-1/2 rounded-xl border border-amber-300/35 bg-[#0b101b]/95 p-4 text-white shadow-2xl backdrop-blur">
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs font-black uppercase tracking-widest text-amber-200">{hud.robbery.label}</p>
            <span className="font-mono text-sm font-bold text-white">{hud.robbery.secondsLeft.toFixed(1)} s</span>
          </div>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-white/10">
            <div className="h-full rounded-full bg-amber-300 transition-[width]" style={{ width: `${Math.max(0, Math.min(1, hud.robbery.progress)) * 100}%` }} />
          </div>
          <p className="mt-2 text-[10px] text-white/60">Mantente dentro del área marcada para completar el evento.</p>
        </div>
      )}
      {customizerOpen && (
        <div className="pointer-events-auto absolute inset-0 z-[96] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <section role="dialog" aria-modal="true" aria-labelledby="customizer-title" className="w-full max-w-xl rounded-2xl border border-fuchsia-300/25 bg-[#101722] p-5 text-white shadow-2xl">
            <header className="mb-5 flex items-center justify-between">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.3em] text-fuchsia-300">Nueva Lima City · Vestidor</p>
                <h2 id="customizer-title" className="mt-1 text-2xl font-black uppercase">Personaliza tu personaje</h2>
                <p className="mt-1 text-xs text-white/55">Cambia la ropa, el tono de piel y el cabello</p>
              </div>
              <button type="button" onClick={() => setCustomizerOpen(false)} className="rounded-lg border border-white/15 px-3 py-2 text-xs font-bold hover:bg-white/10">Cerrar</button>
            </header>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {([
                ['Casaca / polo', jacketColor, setJacketColor],
                ['Pantalón', pantsColor, setPantsColor],
                ['Zapatillas', shoesColor, setShoesColor],
                ['Tono de piel', skinColor, setSkinColor],
                ['Cabello', hairColor, setHairColor],
              ] as const).map(([label, value, setter]) => (
                <label key={label} className="flex items-center justify-between rounded-xl border border-white/10 bg-white/[0.04] px-3 py-3 text-sm">
                  <span>{label}</span>
                  <input aria-label={label} type="color" value={value} onChange={(event) => setter(event.target.value)} className="h-9 w-14 cursor-pointer rounded border-0 bg-transparent" />
                </label>
              ))}
            </div>
            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <button type="button" onClick={() => { setJacketColor('#647078'); setPantsColor('#34495e'); setShoesColor('#d6d4cc'); setSkinColor('#e0a578'); setHairColor('#181512'); }} className="rounded-lg border border-white/15 px-4 py-2 text-xs font-bold text-white/75 hover:bg-white/10">Restablecer</button>
              <button type="button" onClick={() => { onCustomizePlayer({ jacket: Number.parseInt(jacketColor.slice(1),16), pants: Number.parseInt(pantsColor.slice(1),16), shoes: Number.parseInt(shoesColor.slice(1),16), skin: Number.parseInt(skinColor.slice(1),16), hair: Number.parseInt(hairColor.slice(1),16) }); setCustomizerOpen(false); }} className="rounded-lg bg-fuchsia-300 px-5 py-2 text-xs font-black uppercase text-slate-950 hover:bg-fuchsia-200">Aplicar y guardar</button>
            </div>
            <p className="mt-3 text-[10px] text-white/40">Los cambios se guardan en este dispositivo y se mantienen al volver a iniciar el juego.</p>
          </section>
        </div>
      )}
      {hud.marketMenuOpen && (
        <MarketMenu
          money={hud.money}
          bankMoney={hud.bankMoney}
          onBuyItem={onBuyMarketItem}
          onClose={onCloseMarket}
          restaurant={hud.marketMenuRestaurant}
        />
      )}

      {/* 5C. FULL-SCREEN PAUSE & INTERACTIVE GPS MAP MENU [M] / [P] / [Esc] */}
      {hud.pauseMenuOpen && !hud.supplyMenuOpen && (
        <PauseMapMenu
          hud={hud}
          onClose={() => onSetPauseMenuOpen(false)}
          onSetWaypoint={onSetWaypoint}
          onSetTimeOfDay={onSetTimeOfDay}
          onSetAutoTimeCycle={onSetAutoTimeCycle}
          onWeatherChange={onWeatherChange}
          onToggleShoulderSide={onToggleShoulderSide}
          onToggleSoftLock={onToggleSoftLock}
          onSetRadioStation={onSetRadioStation}
          onToggleMute={onToggleMute}
          onOpenSupplyMenu={() => {
            onSetPauseMenuOpen(false);
            onSetSupplyMenuOpen(true);
          }}
        />
      )}

      {/* 6. BOTTOM-RIGHT: Compact Collapsible Utility Drawer */}
      <div className="pointer-events-auto absolute bottom-4 right-4 flex flex-col items-end gap-2">
        {toolsOpen && (
          <div className="w-80 rounded-xl border border-white/15 bg-[#0b101b]/94 p-3 text-xs shadow-2xl">
            <div className="mb-2 text-[11px] font-semibold text-slate-400">Clima de Lima</div>
            <div className="grid grid-cols-3 gap-1 rounded-md bg-white/5 p-0.5">
              <button
                type="button"
                onClick={() => onWeatherChange('panza_de_burro')}
                className={`flex items-center justify-center gap-1 rounded px-2 py-1 text-[11px] font-medium transition-colors ${
                  hud.weather === 'panza_de_burro'
                    ? 'bg-slate-200 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <CloudSun className="h-3.5 w-3.5" />
                <span>Panza</span>
              </button>
              <button
                type="button"
                onClick={() => onWeatherChange('garua_nocturna')}
                className={`flex items-center justify-center gap-1 rounded px-2 py-1 text-[11px] font-medium transition-colors ${
                  hud.weather === 'garua_nocturna'
                    ? 'bg-sky-400 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <CloudRain className="h-3.5 w-3.5" />
                <span>Garúa</span>
              </button>
              <button
                type="button"
                onClick={() => onWeatherChange('verano_costa_verde')}
                className={`flex items-center justify-center gap-1 rounded px-2 py-1 text-[11px] font-medium transition-colors ${
                  hud.weather === 'verano_costa_verde'
                    ? 'bg-amber-400 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Sun className="h-3.5 w-3.5" />
                <span>Verano</span>
              </button>
            </div>

            <div className="mt-2.5 grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => onSetWeaponWheelOpen(true)}
                className="rounded border border-white/12 bg-white/5 px-2.5 py-1.5 text-[11px] font-medium text-amber-300 hover:bg-white/10"
              >
                Rueda Armas [Tab]
              </button>
              <button
                type="button"
                onClick={onToggleShoulderSide}
                className="rounded border border-white/12 bg-white/5 px-2.5 py-1.5 text-[11px] font-medium text-slate-200 hover:bg-white/10"
              >
                Hombro: {hud.shoulderSide === 'right' ? 'Der.' : 'Izq.'} [X]
              </button>
              <button
                type="button"
                onClick={onToggleSoftLock}
                className={`rounded border px-2.5 py-1.5 text-[11px] font-medium ${
                  hud.softLockEnabled
                    ? 'border-sky-400/50 bg-sky-400/15 text-sky-200'
                    : 'border-white/12 bg-white/5 text-slate-300'
                }`}
              >
                Soft Lock: {hud.softLockEnabled ? 'ON' : 'OFF'} [G]
              </button>
              <button
                type="button"
                onClick={() => { setToolsOpen(false); setCustomizerOpen(true); }}
                disabled={!hud.started || hud.gameOver}
                className="col-span-2 flex items-center justify-center gap-1 rounded border border-fuchsia-400/35 bg-fuchsia-500/10 px-2.5 py-1.5 text-[11px] font-medium text-fuchsia-200 hover:bg-fuchsia-500/20 disabled:opacity-40"
              >
                <UserRound className="h-3.5 w-3.5" />
                <span>Personalizar personaje</span>
              </button>
              <button
                type="button"
                onClick={onToggleFreeCamera}
                className={`flex items-center justify-center gap-1 rounded border px-2.5 py-1.5 text-[11px] font-medium ${
                  hud.freeCamera
                    ? 'border-sky-400 bg-sky-400/20 text-sky-200'
                    : 'border-white/12 bg-white/5 text-slate-200 hover:bg-white/10'
                }`}
              >
                <Camera className="h-3.5 w-3.5" />
                <span>Cámara Libre [L]</span>
              </button>
              <button
                type="button"
                onClick={onDepositBank}
                className="flex items-center justify-center gap-1 rounded border border-white/12 bg-white/5 px-2.5 py-1.5 text-[11px] font-medium text-slate-200 hover:bg-white/10"
              >
                <Landmark className="h-3.5 w-3.5 text-sky-400" />
                <span>Depositar</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setToolsOpen(false);
                  onSetSupplyMenuOpen(true);
                }}
                className="flex items-center justify-center gap-1 rounded border border-emerald-400/35 bg-emerald-500/10 px-2.5 py-1.5 text-[11px] font-medium text-emerald-200 hover:bg-emerald-500/20"
              >
                <PackagePlus className="h-3.5 w-3.5 text-emerald-300" />
                <span>Suministros [U]</span>
              </button>
              <button
                type="button"
                onClick={onBribePolice}
                disabled={hud.wanted === 0}
                className="col-span-2 rounded border border-white/12 bg-white/5 px-2.5 py-1.5 text-[11px] font-medium text-amber-300 hover:bg-white/10 disabled:opacity-40"
              >
                Sobornar Unidad [B]
              </button>
            </div>
          </div>
        )}

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setToolsOpen(false);
              onSetPauseMenuOpen(!hud.pauseMenuOpen);
            }}
            disabled={!hud.started || hud.gameOver}
            aria-pressed={hud.pauseMenuOpen}
            title="Abrir Mapa GPS y Pausa [M]"
            className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 ${
              hud.pauseMenuOpen
                ? 'border-sky-400 bg-sky-500/25 text-sky-200'
                : 'border-sky-400/45 bg-[#0b101b]/92 text-sky-300 hover:bg-sky-500/15 hover:text-sky-200'
            }`}
          >
            <Map className="h-3.5 w-3.5" />
            <span>Mapa [M]</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setToolsOpen(false);
              onSetSupplyMenuOpen(!hud.supplyMenuOpen);
            }}
            disabled={!hud.started || hud.gameOver}
            aria-pressed={hud.supplyMenuOpen}
            title="Abrir menú independiente de Suministros [U]"
            className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-400 ${
              hud.supplyMenuOpen
                ? 'border-emerald-400 bg-emerald-500/25 text-emerald-200'
                : 'border-emerald-400/45 bg-[#0b101b]/92 text-emerald-300 hover:bg-emerald-500/15 hover:text-emerald-200'
            }`}
          >
            <PackagePlus className="h-3.5 w-3.5" />
            <span>Suministros [U]</span>
          </button>
          <button
            type="button"
            onClick={onResetCamera}
            title="Restablecer cámara"
            className="rounded-lg border border-white/15 bg-[#0b101b]/90 p-2 text-slate-300 hover:text-white"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onToggleMute}
            title={hud.muted ? 'Activar audio' : 'Silenciar audio'}
            className="rounded-lg border border-white/15 bg-[#0b101b]/90 p-2 text-slate-300 hover:text-white"
          >
            {hud.muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
          </button>
          <button
            type="button"
            onClick={() => setToolsOpen((o) => !o)}
            className="flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#0b101b]/90 px-3 py-1.5 text-xs font-medium text-slate-200 hover:text-white"
          >
            <SlidersHorizontal className="h-3.5 w-3.5 text-amber-400" />
            <span>Opciones · [Tab] Rueda</span>
            {toolsOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>
    </div>
  );
}
