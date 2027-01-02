import { useState } from 'react';
import { CATALOG, ITEMS_BY_ID, STORES, type StoreId, type WardrobeItem } from '../game/wardrobe';
import type { HUDState } from '../game/types';

interface WardrobeMenuProps {
  hud: HUDState;
  onPreview: (id: string) => void;
  onClearPreview: () => void;
  onBuy: (id: string) => void;
  onDye: (index: number) => void;
  onTrain: (kind: 'weights' | 'cardio' | 'mobility' | 'circuit') => void;
  selectedCharacter: 'diego' | 'ironman' | 'vigia';
  onSelectCharacter: (character: 'diego' | 'ironman' | 'vigia') => void;
  heroSuit: number;
  onSelectHeroSuit: (index: number) => void;
  onClose: () => void;
}

type Tab = StoreId | 'gimnasio';
const TABS: Array<{ id: Tab; label: string }> = [
  { id: 'barrio', label: 'Básico' },
  { id: 'urbano', label: 'Urbano' },
  { id: 'elegante', label: 'Lujo' },
  { id: 'barberia', label: 'Barbería' },
  { id: 'tatuajes', label: 'Tatuajes' },
  { id: 'gimnasio', label: 'Gimnasio' },
];
const SLOT_LABEL: Record<string, string> = {
  torso: 'Torso', legs: 'Piernas', shoes: 'Calzado', cap: 'Gorra', glasses: 'Lentes', watch: 'Reloj',
  chain: 'Cadena', ring: 'Anillos', earring: 'Aretes', backpack: 'Mochila', hair: 'Peinado', facial: 'Barba', tattoo: 'Tatuajes',
};

function Bar({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <div className="mb-1.5">
      <div className="flex justify-between text-[10px] uppercase tracking-wider text-white/60"><span>{label}</span><span>{value}</span></div>
      <div className="h-1.5 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full" style={{ width: `${value}%`, background: color }} /></div>
    </div>
  );
}

export function WardrobeMenu({ hud, onPreview, onClearPreview, onBuy, onDye, onTrain, selectedCharacter, onSelectCharacter, heroSuit, onSelectHeroSuit, onClose }: WardrobeMenuProps) {
  const ch = hud.character;
  const [tab, setTab] = useState<Tab>(ch.store);
  const [selected, setSelected] = useState<string | null>(null);
  const funds = hud.money + hud.bankMoney;
  const items = tab === 'gimnasio' ? [] : CATALOG.filter((i) => i.store === tab);
  const slots = [...new Set(items.map((i) => i.slot))];
  const sel = selected ? ITEMS_BY_ID[selected] : null;
  const owned = (i: WardrobeItem) => ch.owned.includes(i.id);
  const worn = (i: WardrobeItem) => (i.slot === 'tattoo' ? ch.tattoos.includes(i.id) : ch.equipped[i.slot] === i.id);

  const pick = (i: WardrobeItem) => { setSelected(i.id); onPreview(i.id); };
  const changeTab = (t: Tab) => { setTab(t); setSelected(null); onClearPreview(); };

  return (
    <div className="pointer-events-none absolute inset-0 z-[90] flex justify-end">
      <aside role="dialog" aria-label="Vestidor" className="pointer-events-auto flex h-full w-full max-w-[26rem] flex-col border-l border-fuchsia-300/25 bg-[#0e1420]/92 text-white shadow-2xl backdrop-blur-md">
        <header className="border-b border-white/10 px-4 py-3">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.3em] text-fuchsia-300">{tab === 'gimnasio' ? 'Gimnasio Iron Lima' : STORES[tab].tier}</p>
              <h2 className="text-xl font-black uppercase tracking-tight">{tab === 'gimnasio' ? 'Entrenamiento' : STORES[tab].name}</h2>
            </div>
            <div className="text-right">
              <p className="text-[10px] uppercase tracking-widest text-white/45">Fondos</p>
              <p className="text-base font-bold text-emerald-300">S/ {funds.toLocaleString('es-PE')}</p>
              <button type="button" onClick={onClose} className="mt-1 rounded-md border border-white/15 px-2 py-1 text-[10px] font-bold uppercase text-white/75 hover:bg-white/10">Cerrar · Esc</button>
            </div>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-x-4">
            <div>
              <Bar label="Músculo" value={ch.muscle} color="#f97316" />
              <Bar label="Grasa" value={ch.fat} color="#facc15" />
              <Bar label="Resistencia" value={ch.fitness} color="#38bdf8" />
            </div>
            <div>
              <Bar label="Respeto" value={ch.respect} color="#ef4444" />
              <Bar label="Atractivo" value={ch.sexAppeal} color="#ec4899" />
              <p className="text-[9px] leading-tight text-white/40">{ch.locked ? 'Estás en el Gran Mall · ' : ''}Cuenta ropa, tatuajes, peinado, cuerpo y vehículo.</p>
            </div>
          </div>
        </header>

        <section className="border-b border-white/10 bg-black/20 px-3 py-3">
          <p className="mb-2 text-[10px] font-black uppercase tracking-[0.22em] text-amber-200">Personaje jugable</p>
          <div className="grid grid-cols-3 gap-2">
            <button type="button" onClick={() => onSelectCharacter('diego')} aria-pressed={selectedCharacter === 'diego'}
              className={selectedCharacter === 'diego' ? 'rounded-lg border border-amber-300 bg-amber-300/15 px-3 py-2 text-left' : 'rounded-lg border border-white/15 px-3 py-2 text-left hover:bg-white/5'}>
              <span className="block text-xs font-black uppercase">Diego</span>
              <span className="mt-1 block text-[10px] text-white/55">Ropa y aspecto personalizables</span>
            </button>
            <button type="button" onClick={() => onSelectCharacter('ironman')} aria-pressed={selectedCharacter === 'ironman'}
              className={selectedCharacter === 'ironman' ? 'rounded-lg border border-amber-300 bg-amber-300/15 px-3 py-2 text-left' : 'rounded-lg border border-white/15 px-3 py-2 text-left hover:bg-white/5'}>
              <span className="block text-xs font-black uppercase text-amber-200">Iron Man · Mark VII</span>
              <span className="mt-1 block text-[10px] text-white/55">Armadura completa · rig jugable</span>
            </button>
            <button type="button" onClick={() => onSelectCharacter('vigia')} aria-pressed={selectedCharacter === 'vigia'}
              className={selectedCharacter === 'vigia' ? 'rounded-lg border border-sky-300 bg-sky-300/15 px-3 py-2 text-left' : 'rounded-lg border border-white/15 px-3 py-2 text-left hover:bg-white/5'}>
              <span className="block text-xs font-black uppercase text-sky-200">Vigía Nocturno</span>
              <span className="mt-1 block text-[10px] text-white/55">Cable de gancho · Espacio en el aire para columpiarte</span>
            </button>
          </div>
          {selectedCharacter === 'vigia' && (
            <div className="mt-2 flex items-center gap-2">
              <span className="text-[10px] font-black uppercase tracking-[0.18em] text-sky-200">Traje</span>
              {['Nocturno', 'Medianoche', 'Sombra'].map((name, i) => (
                <button key={name} type="button" onClick={() => onSelectHeroSuit(i)} aria-pressed={heroSuit === i}
                  className={heroSuit === i ? 'rounded-md border border-sky-300 bg-sky-300/15 px-2 py-1 text-[11px] font-bold' : 'rounded-md border border-white/15 px-2 py-1 text-[11px] hover:bg-white/5'}>
                  {name}
                </button>
              ))}
            </div>
          )}
        </section>

        <nav className="flex gap-1 overflow-x-auto border-b border-white/10 px-3 py-2" aria-label="Tiendas">
          {(ch.locked ? TABS.filter((t) => t.id === ch.store) : TABS).map((t) => (
            <button key={t.id} type="button" onClick={() => changeTab(t.id)} aria-pressed={tab === t.id}
              className={tab === t.id ? 'rounded-md bg-fuchsia-300 px-2.5 py-1 text-[11px] font-black uppercase text-slate-950' : 'rounded-md border border-white/15 px-2.5 py-1 text-[11px] text-white/70 hover:bg-white/10'}>
              {t.label}
            </button>
          ))}
        </nav>

        <div className="flex-1 overflow-y-auto px-3 py-3">
          {tab !== 'gimnasio' && (
            <div className="mb-3 flex items-center justify-between rounded-lg border border-white/15 bg-white/5 px-3 py-2">
              <div>
                <p className="text-xs font-bold">Accesorio de espalda</p>
                <p className="text-[10px] text-white/50">Puedes jugar sin mochila cuando quieras</p>
              </div>
              <button type="button" onClick={() => pick(ITEMS_BY_ID.backpack_none)}
                className="rounded-md border border-emerald-300/40 bg-emerald-300/10 px-3 py-2 text-[10px] font-black uppercase text-emerald-200 hover:bg-emerald-300/20">
                {ch.equipped.backpack === 'backpack_none' ? 'Sin mochila ✓' : 'Quitar mochila'}
              </button>
            </div>
          )}
          {tab === 'gimnasio' ? (
            <div className="space-y-3 text-sm">
              <p className="text-white/70">El gimnasio ahora tiene cuatro rutinas. Cada una aporta una mejora de juego distinta; movilidad y circuito mejoran el aguante sin modificar la apariencia del personaje.</p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <button type="button" onClick={() => onTrain('weights')} className="rounded-lg border border-orange-300/40 bg-orange-500/10 px-3 py-3 text-left hover:bg-orange-500/20">
                  <span className="font-black uppercase">🏋️ Pesas</span><span className="block text-xs text-white/60">Fuerza de juego · S/ 40</span>
                </button>
                <button type="button" onClick={() => onTrain('cardio')} className="rounded-lg border border-sky-300/40 bg-sky-500/10 px-3 py-3 text-left hover:bg-sky-500/20">
                  <span className="font-black uppercase">🏃 Cardio</span><span className="block text-xs text-white/60">Resistencia · S/ 40</span>
                </button>
                <button type="button" onClick={() => onTrain('mobility')} className="rounded-lg border border-violet-300/40 bg-violet-500/10 px-3 py-3 text-left hover:bg-violet-500/20">
                  <span className="font-black uppercase">🧘 Movilidad</span><span className="block text-xs text-white/60">Recuperación y aguante · S/ 40</span>
                </button>
                <button type="button" onClick={() => onTrain('circuit')} className="rounded-lg border border-emerald-300/40 bg-emerald-500/10 px-3 py-3 text-left hover:bg-emerald-500/20">
                  <span className="font-black uppercase">⚡ Circuito general</span><span className="block text-xs text-white/60">Aguante general · S/ 55</span>
                </button>
              </div>
              <p className="text-[11px] text-white/45">Las mejoras son de jugabilidad y se guardan con el personaje. Puedes combinar las rutinas según tu estilo de juego.</p>
            </div>
          ) : (
            <>
              {tab === 'barberia' && (
                <div className="mb-3">
                  <p className="mb-1 text-[10px] font-bold uppercase tracking-widest text-white/50">Tinte · S/ 20</p>
                  <div className="flex gap-1.5">
                    {ch.hairColors.map((hex, idx) => (
                      <button key={hex} type="button" aria-label={`Tinte ${idx + 1}`} onClick={() => onDye(idx)}
                        className={ch.hairColor === hex ? 'h-7 w-7 rounded-full ring-2 ring-fuchsia-300' : 'h-7 w-7 rounded-full ring-1 ring-white/25'}
                        style={{ background: '#' + hex.toString(16).padStart(6, '0') }} />
                    ))}
                  </div>
                  <p className="mt-1 text-[10px] text-white/40">El pelo y la barba crecen con el tiempo de juego.</p>
                </div>
              )}
              {slots.map((slot) => (
                <section key={slot} className="mb-3">
                  <p className="mb-1 text-[10px] font-bold uppercase tracking-widest text-white/50">{SLOT_LABEL[slot] ?? slot}</p>
                  <div className="grid grid-cols-2 gap-1.5">
                    {items.filter((i) => i.slot === slot).map((i) => (
                      <button key={i.id} type="button" onClick={() => pick(i)}
                        className={(selected === i.id ? 'border-fuchsia-300 bg-fuchsia-300/10 ' : 'border-white/12 hover:bg-white/5 ') + 'rounded-lg border px-2 py-2 text-left'}>
                        <span className="flex items-center gap-1.5 text-xs font-bold leading-tight">
                          {i.color !== undefined && <span className="inline-block h-3 w-3 shrink-0 rounded-full ring-1 ring-white/30" style={{ background: '#' + i.color.toString(16).padStart(6, '0') }} />}
                          {i.name}
                        </span>
                        <span className="mt-1 flex items-center justify-between text-[10px] text-white/55">
                          <span>{worn(i) && !owned(i) ? '👁 Probando' : worn(i) ? '✔ Puesto' : owned(i) ? 'Tuyo' : `S/ ${i.price}`}</span>
                          <span><span className="text-red-300">R+{i.respect}</span> <span className="text-pink-300">A+{i.appeal}</span></span>
                        </span>
                      </button>
                    ))}
                  </div>
                </section>
              ))}
            </>
          )}
        </div>

        {sel && tab !== 'gimnasio' && (
          <footer className="border-t border-white/10 bg-[#0b101a] px-4 py-3">
            <p className="text-xs text-white/60">Vista previa: <b className="text-white">{sel.name}</b></p>
            {owned(sel) ? (
              <p className="mt-1 text-xs text-emerald-300">{worn(sel) ? 'Ya lo llevas puesto.' : 'Ya es tuyo: se equipó al seleccionarlo.'}</p>
            ) : (
              <div className="mt-2 flex gap-2">
                <button type="button" disabled={funds < sel.price} onClick={() => onBuy(sel.id)}
                  className="flex-1 rounded-lg bg-emerald-300 px-3 py-2 text-xs font-black uppercase text-slate-950 disabled:opacity-40">
                  {funds < sel.price ? `Faltan S/ ${sel.price - funds}` : `Comprar · S/ ${sel.price}`}
                </button>
                <button type="button" onClick={() => { setSelected(null); onClearPreview(); }} className="rounded-lg border border-white/20 px-3 py-2 text-xs font-bold uppercase text-white/75">Quitar</button>
              </div>
            )}
          </footer>
        )}
      </aside>
    </div>
  );
}
