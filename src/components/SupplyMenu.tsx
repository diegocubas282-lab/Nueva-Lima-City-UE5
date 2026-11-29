import { useEffect } from 'react';
import { Crosshair, HeartPulse, PackagePlus, ShieldCheck, X } from 'lucide-react';
import type { SupplyItemId } from '../game/types';

export interface SupplyCatalogItem {
  id: SupplyItemId;
  shortcut: string;
  title: string;
  subtitle: string;
  cost: number;
  icon: typeof HeartPulse;
  accentClass: string;
}

export const SUPPLY_CATALOG: SupplyCatalogItem[] = [
  {
    id: 'medkit',
    shortcut: '1',
    title: 'Botiquín de Campo',
    subtitle: '+50 Salud inmediata',
    cost: 80,
    icon: HeartPulse,
    accentClass: 'text-emerald-400',
  },
  {
    id: 'vest',
    shortcut: '2',
    title: 'Chaleco Balístico Kevlar',
    subtitle: '+60 Blindaje táctico',
    cost: 120,
    icon: ShieldCheck,
    accentClass: 'text-sky-400',
  },
  {
    id: 'ammo',
    shortcut: '3',
    title: 'Caja de Munición Mixta',
    subtitle: '+2 cargadores para todo tu arsenal',
    cost: 100,
    icon: Crosshair,
    accentClass: 'text-amber-400',
  },
  {
    id: 'tactical_pack',
    shortcut: '4',
    title: 'Paquete Táctico Completo',
    subtitle: '+40 Salud, +60 Blindaje y +2 cargadores',
    cost: 250,
    icon: PackagePlus,
    accentClass: 'text-violet-300',
  },
];

interface SupplyMenuProps {
  money: number;
  bankMoney: number;
  health: number;
  maxHealth: number;
  armor: number;
  maxArmor: number;
  inCombatCooldown?: boolean;
  onBuyItem: (id: SupplyItemId) => void;
  onClose: () => void;
}

export function SupplyMenu({
  money,
  bankMoney,
  health,
  maxHealth,
  armor,
  maxArmor,
  onBuyItem,
  onClose,
}: SupplyMenuProps) {
  const totalFunds = money + bankMoney;

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape' || e.code === 'KeyU') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
        return;
      }
      if (e.code === 'Digit1') {
        e.preventDefault();
        onBuyItem('medkit');
      } else if (e.code === 'Digit2') {
        e.preventDefault();
        onBuyItem('vest');
      } else if (e.code === 'Digit3') {
        e.preventDefault();
        onBuyItem('ammo');
      } else if (e.code === 'Digit4') {
        e.preventDefault();
        onBuyItem('tactical_pack');
      }
    };
    window.addEventListener('keydown', handleKey, true);
    return () => window.removeEventListener('keydown', handleKey, true);
  }, [onBuyItem, onClose]);

  const isAtMax = (id: SupplyItemId) => {
    if (id === 'medkit') return health >= maxHealth;
    if (id === 'vest') return armor >= maxArmor;
    return false;
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Menú de Suministros Tácticos"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="pointer-events-auto absolute inset-0 z-40 flex items-center justify-center bg-black/55 p-4"
    >
      <div className="w-full max-w-lg rounded-xl border border-white/15 bg-[#0b101b]/96 p-5 text-slate-100 shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-white/10 pb-3.5">
          <div>
            <p className="text-[11px] font-semibold tracking-wider text-amber-400 uppercase">
              Logística Táctica · Lima 2026
            </p>
            <h2 className="font-display mt-0.5 text-xl font-bold text-white">
              Suministros de Campo
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar menú de suministros"
            className="rounded-lg border border-white/12 bg-white/5 p-1.5 text-slate-300 transition-colors hover:bg-white/12 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2 text-xs">
          <div className="flex items-center gap-3">
            <span className="text-slate-400">
              Disponible:{' '}
              <strong className="font-mono-tabular text-emerald-400">S/ {totalFunds}</strong>
            </span>
            <span className="text-slate-600">·</span>
            <span className="font-mono-tabular text-slate-300">
              Salud {health}/{maxHealth}
            </span>
            <span className="text-slate-600">·</span>
            <span className="font-mono-tabular text-sky-300">
              Blindaje {armor}/{maxArmor}
            </span>
          </div>
          <span className="text-[11px] text-slate-400">[U] / [Esc] Cerrar</span>
        </div>

        <div className="mt-4 space-y-2.5">
          {SUPPLY_CATALOG.map((item) => {
            const Icon = item.icon;
            const affordable = totalFunds >= item.cost;
            const maxed = isAtMax(item.id);
            const disabled = !affordable || maxed;

            return (
              <button
                key={item.id}
                type="button"
                disabled={disabled}
                onClick={() => onBuyItem(item.id)}
                className={`flex w-full items-center justify-between gap-3 rounded-lg border p-3 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400 ${
                  disabled
                    ? 'cursor-not-allowed border-white/8 bg-white/[0.02] opacity-55'
                    : 'cursor-pointer border-white/12 bg-white/[0.04] hover:border-amber-400/50 hover:bg-amber-400/10'
                }`}
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-[#111827]">
                    <Icon className={`h-5 w-5 ${item.accentClass}`} />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="rounded border border-white/15 bg-white/5 px-1.5 py-0.5 font-mono-tabular text-[10px] font-semibold text-slate-300">
                        {item.shortcut}
                      </span>
                      <span className="text-sm font-semibold text-white">{item.title}</span>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-400">{item.subtitle}</p>
                  </div>
                </div>

                <div className="shrink-0 text-right">
                  <div
                    className={`font-mono-tabular text-sm font-bold ${
                      affordable ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                  >
                    S/ {item.cost}
                  </div>
                  <div className="text-[10px] text-slate-400">
                    {maxed ? 'Al máximo' : affordable ? 'Comprar' : 'Sin fondos'}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        <div className="mt-4 flex items-center justify-between border-t border-white/10 pt-3 text-[11px] text-slate-400">
          <span>Usa las teclas 1–4 para compra rápida sin soltar el combate.</span>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border border-white/15 bg-white/5 px-3 py-1 font-medium text-slate-200 hover:bg-white/10"
          >
            Volver al juego
          </button>
        </div>
      </div>
    </div>
  );
}
