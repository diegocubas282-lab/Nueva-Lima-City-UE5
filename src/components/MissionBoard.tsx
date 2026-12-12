import { useMemo, useState } from 'react';
import { X, MapPin, Route, Package, ShieldAlert, Compass, CheckCircle2 } from 'lucide-react';
import { MISSION_CATALOG, type MissionCategory } from '../game/missions';

interface MissionBoardProps {
  onClose: () => void;
  onSelect: (missionId: string) => void;
  activeMissionId?: string | null;
}

const CATEGORY_LABELS: Record<MissionCategory, string> = {
  historia: 'Historia', conduccion: 'Conducción', logistica: 'Logística', exploracion: 'Exploración',
};

const CATEGORY_ICONS = {
  historia: ShieldAlert, conduccion: Route, logistica: Package, exploracion: Compass,
};

export function MissionBoard({ onClose, onSelect, activeMissionId }: MissionBoardProps) {
  const [category, setCategory] = useState<MissionCategory | 'todas'>('todas');
  const [selectedId, setSelectedId] = useState(MISSION_CATALOG[0]?.id ?? '');
  const missions = useMemo(
    () => MISSION_CATALOG.filter((mission) => category === 'todas' || mission.category === category),
    [category],
  );
  const selected = missions.find((mission) => mission.id === selectedId) ?? missions[0];

  return (
    <div className="pointer-events-auto absolute inset-0 z-[80] flex items-center justify-center bg-slate-950/75 p-3 backdrop-blur-md sm:p-6" role="dialog" aria-modal="true" aria-label="Panel de misiones">
      <section className="flex max-h-[min(820px,94dvh)] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#0b1220] text-slate-100 shadow-2xl">
        <header className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <div><p className="text-[10px] font-bold uppercase tracking-[0.24em] text-amber-300">Nueva Lima City</p><h2 className="mt-1 text-xl font-bold">Centro de misiones</h2><p className="mt-1 text-xs text-slate-400">Selecciona un encargo y revisa sus etapas antes de iniciarlo.</p></div>
          <button onClick={onClose} className="rounded-lg border border-white/10 p-2 text-slate-300 hover:bg-white/10" aria-label="Cerrar panel"><X size={19}/></button>
        </header>
        <nav className="flex gap-2 overflow-x-auto border-b border-white/10 px-4 py-3">
          {(['todas', 'historia', 'conduccion', 'logistica', 'exploracion'] as const).map((item) => (
            <button key={item} onClick={() => setCategory(item)} className={`shrink-0 rounded-lg px-3 py-2 text-xs font-semibold transition ${category === item ? 'bg-amber-400 text-slate-950' : 'bg-white/5 text-slate-300 hover:bg-white/10'}`}>
              {item === 'todas' ? 'Todas' : CATEGORY_LABELS[item]}
            </button>
          ))}
        </nav>
        <div className="grid min-h-0 flex-1 grid-cols-1 md:grid-cols-[0.9fr_1.1fr]">
          <div className="min-h-0 space-y-2 overflow-y-auto border-b border-white/10 p-3 md:border-b-0 md:border-r">
            {missions.map((mission) => {
              const Icon = CATEGORY_ICONS[mission.category];
              const active = selected?.id === mission.id;
              return <button key={mission.id} onClick={() => setSelectedId(mission.id)} className={`w-full rounded-xl border p-3 text-left transition ${active ? 'border-amber-300/60 bg-amber-300/10' : 'border-white/10 bg-white/[0.03] hover:bg-white/[0.07]'}`}>
                <div className="flex items-start gap-3"><span className="rounded-lg bg-white/10 p-2 text-amber-200"><Icon size={17}/></span><span className="min-w-0 flex-1"><span className="block text-sm font-semibold">{mission.title}</span><span className="mt-1 block text-[11px] text-slate-400">{mission.district}</span></span><span className="text-[10px] text-slate-400">{mission.difficulty}</span></div>
                {activeMissionId === mission.id && <span className="mt-2 inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-300"><CheckCircle2 size={12}/> Encargo activo</span>}
              </button>;
            })}
          </div>
          {selected ? <article className="flex min-h-0 flex-col p-5">
            <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-widest text-amber-300"><MapPin size={13}/>{selected.district}</div>
            <h3 className="mt-3 text-2xl font-bold">{selected.title}</h3>
            <p className="mt-2 text-sm leading-6 text-slate-300">{selected.description}</p>
            <div className="mt-3 rounded-lg border border-amber-300/20 bg-amber-300/5 p-3"><p className="text-[10px] font-bold uppercase tracking-widest text-amber-200">{selected.act} · MISIÓN {selected.number}/100</p><p className="mt-2 text-[10px] font-bold uppercase tracking-widest text-slate-400">Personajes</p><p className="mt-1 text-xs text-slate-300">{selected.cast.join(' · ')}</p></div>
            <div className="mt-5 flex items-center justify-between"><h4 className="text-xs font-bold uppercase tracking-widest text-slate-400">Etapas del encargo</h4><span className="text-xs text-slate-400">{selected.stages.length} etapas</span></div>
            <ol className="mt-3 space-y-3 overflow-y-auto pr-1">
              {selected.stages.map((stage, index) => <li key={stage.title} className="flex gap-3"><span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-amber-300/30 bg-amber-300/10 text-xs font-bold text-amber-200">{index + 1}</span><span><strong className="block text-sm">{stage.title}</strong><span className="mt-1 block text-xs leading-5 text-slate-400">{stage.description}</span></span></li>)}
            </ol>
            <div className="mt-4 rounded-lg border border-white/10 bg-black/20 p-3"><p className="text-[10px] font-bold uppercase tracking-widest text-amber-200">Cinemática de inicio</p><div className="mt-2 space-y-1">{selected.introScene.map((line, index) => <p key={index} className="text-xs leading-5 text-slate-300">{line}</p>)}</div><p className="mt-3 text-[10px] font-bold uppercase tracking-widest text-emerald-200">Cinemática de cierre</p><div className="mt-2 space-y-1">{selected.outroScene.map((line, index) => <p key={index} className="text-xs leading-5 text-slate-300">{line}</p>)}</div></div>
            <div className="mt-auto flex items-center justify-between gap-3 border-t border-white/10 pt-4"><span className="text-xs text-slate-400">Dificultad: {selected.difficulty}</span><button onClick={() => onSelect(selected.id)} className="rounded-lg bg-amber-400 px-5 py-2.5 text-sm font-bold text-slate-950 transition hover:bg-amber-300">Iniciar misión</button></div>
          </article> : <div className="p-6 text-sm text-slate-400">No hay misiones en esta categoría.</div>}
        </div>
      </section>
    </div>
  );
}
