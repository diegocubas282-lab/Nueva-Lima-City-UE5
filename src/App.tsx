import { useEffect, useRef, useState } from 'react';
import { GameHUD } from './components/GameHUD';
import { MusicPlayer } from './components/MusicPlayer';
import { WardrobeMenu } from './components/WardrobeMenu';
import { soundEngine } from './game/audio';
import { NuevaLimaEngine } from './game/engine';
import type { HUDState, MarketItemId, PlayerAppearance, WeaponId, WeatherMode } from './game/types';

type ActiveView = 'prototype';

const INITIAL_HUD: HUDState = {
  started: false,
  gameOver: false,
  playerCharacter: 'diego',
  heroSuit: 0,
  weather: 'panza_de_burro',
  health: 100,
  maxHealth: 100,
  armor: 50,
  maxArmor: 100,
  stamina: 100,
  hunger: 100,
  nitro: 100,
  money: 450,
  bankMoney: 1200,
  wanted: 0,
  wantedTierLabel: 'Sin Búsqueda',
  wantedCooldownProgress: 0,
  hasPoliceLineOfSight: false,
  inCover: false,
  isSwimming: false,
  freeCamera: false,
  score: 0,
  kills: 0,
  missionsCompleted: 0,
  inVehicle: false,
  vehicleName: '',
  vehicleSpeedKmh: 0,
  vehicleHp: 100,
  isDrifting: false,
  currentWeaponId: 'pistol',
  weapons: [],
  isReloading: false,
  reloadProgress: 0,
  isAiming: false,
  aimTargetEnemy: false,
  aimTargetLabel: null,
  shoulderSide: 'right',
  softLockEnabled: true,
  weaponHudVisible: false,
  weaponWheelOpen: false,
  supplyMenuOpen: false,
  marketMenuOpen: false,
  marketMenuRestaurant: false,
  wardrobeOpen: false,
  character: { muscle: 25, fat: 30, fitness: 30, respect: 10, sexAppeal: 10, store: 'barrio', locked: false, equipped: {}, tattoos: [], owned: [], previewing: false, hairColor: 0, hairColors: [] },
  robbery: null,
  pauseMenuOpen: false,
  cinematicActive: false,
  cinematicCaption: '',
  cinematicSubtitle: '',
  cinematicFade: 0,
  timeOfDayHours: 15.5,
  autoTimeCycle: true,
  radioStation: 'off',
  surfaceLabel: 'Asfalto Seco',
  waypoint: null,
  timeDilation: 1,
  insideInteriorName: null,
  crosshairSpread: 0,
  hitMarkerAlpha: 0,
  interactionPrompt: null,
  bannerMessage: null,
  notifications: [],
  mission: null,
  missionDistance: 0,
  muted: false,
  playerX: 65,
  playerZ: -595,
  playerYaw: Math.PI,
  camYaw: Math.PI,
  blips: [],
  districtName: 'San Martín de Porres · Lima Norte',
  trafficPhase: 'Hora Punta · Congestión Media',
  factionControl: 'Serenazgo Lima Norte · Vigilancia',
};

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<NuevaLimaEngine | null>(null);
  const [hud, setHud] = useState<HUDState>(INITIAL_HUD);
  const [activeView, setActiveView] = useState<ActiveView>('prototype');
  const [engineError, setEngineError] = useState<string | null>(null);

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;
    let engine: NuevaLimaEngine | null = null;
    try {
      engine = new NuevaLimaEngine(el, setHud);
      engineRef.current = engine;
      setEngineError(null);
    } catch (error) {
      console.error('No se pudo iniciar el motor 3D de Nueva Lima City:', error);
      setEngineError(error instanceof Error ? error.message : 'No se pudo inicializar WebGL.');
    }
    return () => {
      engine?.dispose();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (activeView !== 'prototype' || hud.gameOver) {
      if (document.pointerLockElement) {
        document.exitPointerLock?.();
      }
    }
  }, [activeView, hud.gameOver]);

  // Un botón que conserva el foco se vuelve a activar con Espacio o Enter,
  // que son teclas del juego (p. ej., saltar reiniciaba la partida).
  useEffect(() => {
    const releaseFocus = (event: MouseEvent) => {
      (event.target as Element).closest?.('button')?.blur();
    };
    window.addEventListener('click', releaseFocus);
    return () => window.removeEventListener('click', releaseFocus);
  }, []);

  const handleStart = () => {
    setActiveView('prototype');
    engineRef.current?.start();
    soundEngine.playIntroRock();
  };

  const handleRestart = () => {
    setActiveView('prototype');
    engineRef.current?.restart();
  };

  const handleSelectWeapon = (id: WeaponId) => {
    engineRef.current?.selectWeapon(id);
  };

  const handleWeatherChange = (mode: WeatherMode) => {
    engineRef.current?.setWeather(mode);
  };

  return (
    <div className="relative h-dvh min-h-[420px] w-full overflow-hidden bg-[#080d16]">
      {hud.started && <MusicPlayer />}

      {/* Persistent Three.js WebGL Viewport */}
      <div ref={mountRef} className="absolute inset-0 h-full w-full" />

      {/* Top Navigation Bar (Strict 3-Zone Contract) */}
      <header className={!hud.started ? 'hidden' : 'absolute inset-x-0 top-0 z-50 flex min-h-12 flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-white/10 bg-slate-950/80 px-3 py-2 shadow-[0_8px_30px_rgba(0,0,0,0.25)] backdrop-blur-xl sm:px-5'}>
        {/* Zone 1: Brand Wordmark */}
        <button
          type="button"
          onClick={() => setActiveView('prototype')}
          className="font-display shrink-0 whitespace-nowrap text-sm font-bold tracking-wide text-white sm:text-base"
        >
          Nueva Lima City
        </button>

        {/* Zone 2: Concise Single-Line Navigation Links */}


        {/* Zone 3: Single Primary Action */}
        <div className="flex items-center shrink-0">
          {activeView !== 'prototype' ? (
            <button
              type="button"
              onClick={() => setActiveView('prototype')}
              className="shrink-0 whitespace-nowrap rounded-lg bg-amber-400 px-3.5 py-2 text-xs font-bold text-slate-950 shadow-lg shadow-amber-950/20 transition-colors hover:bg-amber-300"
            >
              Volver al 3D
            </button>
          ) : !hud.started ? (
            <button
              type="button"
              onClick={handleStart}
              className="rounded-md bg-amber-400 px-3.5 py-1.5 text-xs font-bold text-slate-950 transition-colors hover:bg-amber-300 whitespace-nowrap shrink-0"
            >
              Iniciar partida
            </button>
          ) : (
            <button
              type="button"
              onClick={handleRestart}
              className="shrink-0 whitespace-nowrap rounded-lg border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-white/10"
            >
              Reiniciar
            </button>
          )}
        </div>
      </header>

      {/* 3D Playable Prototype HUD OR UE5 Engineering Panels */}
      {engineError ? (
        <div role="alert" className="absolute inset-0 z-40 flex items-center justify-center bg-[#090d16] p-6 text-slate-100">
          <div className="max-w-xl rounded-xl border border-rose-400/30 bg-[#111827] p-7 shadow-2xl">
            <p className="text-xs font-semibold uppercase tracking-widest text-rose-300">Error de inicialización gráfica</p>
            <h1 className="mt-2 text-2xl font-bold">No se pudo cargar el mundo 3D</h1>
            <p className="mt-3 text-sm leading-6 text-slate-300">El navegador no pudo crear el contexto WebGL 2 necesario para el juego. Actualiza el navegador y los controladores gráficos, activa la aceleración por hardware y vuelve a cargar la página.</p>
            <p className="mt-3 break-words rounded bg-black/30 p-3 font-mono text-xs text-rose-200">{engineError}</p>
            <button type="button" onClick={() => window.location.reload()} className="mt-5 rounded-lg bg-amber-400 px-5 py-2 text-sm font-bold text-slate-950">Volver a intentar</button>
          </div>
        </div>
      ) : (
        <GameHUD
          hud={hud}
          onStart={handleStart}
          onRestart={handleRestart}
          onSkipCinematic={() => engineRef.current?.skipCinematic()}
          onSelectWeapon={handleSelectWeapon}
          onSetWeaponWheelOpen={(open) => engineRef.current?.setWeaponWheelOpen(open)}
          onSetSupplyMenuOpen={(open) => engineRef.current?.setSupplyMenuOpen(open)}
          onSetPauseMenuOpen={(open) => engineRef.current?.setPauseMenuOpen(open)}
          onSetWaypoint={(wp) => engineRef.current?.setWaypoint(wp)}
          onSetTimeOfDay={(h) => engineRef.current?.setTimeOfDay(h)}
          onSetAutoTimeCycle={(a) => engineRef.current?.setAutoTimeCycle(a)}
          onSetRadioStation={(s) => engineRef.current?.setRadioStation(s)}
          onBuySupplyItem={(itemId) => engineRef.current?.buySupplyItem(itemId)}
          onBuyMarketItem={(itemId: MarketItemId, payment) => engineRef.current?.buyMarketItem(itemId, payment)}
          onCloseMarket={() => engineRef.current?.setMarketMenuOpen(false)}
          onCustomizePlayer={(appearance: PlayerAppearance) => engineRef.current?.customizePlayer(appearance)}
          onToggleShoulderSide={() => engineRef.current?.toggleShoulderSide()}
          onToggleSoftLock={() => engineRef.current?.toggleSoftLock()}
          onWeatherChange={handleWeatherChange}
          onToggleMute={() => engineRef.current?.toggleMute()}
          onToggleFreeCamera={() => engineRef.current?.toggleFreeCamera()}
          onResetCamera={() => engineRef.current?.resetCamera()}
          onDepositBank={() => engineRef.current?.depositBank()}
          onBribePolice={() => engineRef.current?.bribePolice()}
          onSelectMission={(id) => engineRef.current?.startMissionFromBoard(id)}
        />
      )}
      {hud.wardrobeOpen && (
        <WardrobeMenu
          hud={hud}
          onPreview={(id) => engineRef.current?.wardrobePreview(id)}
          onClearPreview={() => engineRef.current?.wardrobeClearPreview()}
          onBuy={(id) => engineRef.current?.wardrobeBuy(id)}
          onDye={(i) => engineRef.current?.wardrobeDye(i)}
          onTrain={(k) => engineRef.current?.wardrobeTrain(k)}
          selectedCharacter={hud.playerCharacter}
          onSelectCharacter={(character) => engineRef.current?.selectPlayerCharacter(character)}
          heroSuit={hud.heroSuit}
          onSelectHeroSuit={(i) => engineRef.current?.selectHeroSuit(i)}
          onClose={() => engineRef.current?.setWardrobeOpen(false)}
        />
      )}
    </div>
  );
}
