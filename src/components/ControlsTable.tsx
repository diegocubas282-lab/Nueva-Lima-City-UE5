const ON_FOOT: Array<[string, string]> = [
  ['Moverse', 'W A S D · Flechas'],
  ['Correr', 'Mayús'],
  ['Saltar / trepar', 'Espacio'],
  ['Disparar / atacar', 'Clic izquierdo'],
  ['Apuntar', 'Clic derecho · V'],
  ['Recargar', 'R'],
  ['Armas', '1 – 8'],
  ['Rueda de armas', 'Tab (mantener)'],
  ['Guardia / bloqueo · cubrirse', 'Q mantener (puños) · Q (otras armas)'],
  ['Cambiar hombro', 'X'],
  ['Fijar objetivo', 'G'],
  ['Cambiar estilo de combate', 'Z · Ninja / Wing Chun / Kickboxing'],
  ['Rodar / esquivar', 'C · más rápido con Ninja'],
  ['Interactuar · puertas · metro', 'E'],
  ['Subir / bajar de vehículo', 'F'],
  ['Sobornar a la policía', 'B'],
  ['Suministros', 'U'],
  ['Mapa / pausa', 'M · P · Esc'],
  ['Vestidor / gimnasio / barbería', 'O'],
  ['Rendimiento (FPS)', 'F5'],
  ['Cámara libre', 'L'],
];

const IN_CAR: Array<[string, string]> = [
  ['Acelerar', 'W · ↑'],
  ['Frenar / marcha atrás', 'S · ↓'],
  ['Girar izquierda', 'A · ←'],
  ['Girar derecha', 'D · →'],
  ['Freno de mano (derrape)', 'Espacio'],
  ['Nitro', 'Mayús'],
  ['Bocina', 'E'],
  ['Disparar', 'Clic izquierdo'],
  ['Bajar del vehículo', 'F'],
  ['Mapa / pausa', 'M · P · Esc'],
  ['Sobornar a la policía', 'B'],
  ['Mover la cámara', 'Mouse'],
  ['— AVIÓN —', ''],
  ['Acelerar / frenar', 'W / S'],
  ['Girar', 'A / D'],
  ['Subir / bajar', 'Espacio / Ctrl'],
  ['Aterrizar y bajar', 'F'],
];

/** Pantalla de controles estándar, al estilo de los menús clásicos de GTA, en español. */
export function ControlsTable({ compact = false }: { compact?: boolean }) {
  const col = (title: string, rows: Array<[string, string]>) => (
    <div className="min-w-0">
      <h3 className="mb-2 text-lg font-black uppercase tracking-widest text-fuchsia-300 drop-shadow-[0_2px_0_rgba(0,0,0,0.8)]">{title}</h3>
      <div className="divide-y divide-white/10 rounded-lg border border-cyan-300/30 bg-sky-950/60">
        {rows.map(([action, keys]) =>
          keys === '' ? (
            <div key={action} className="px-3 py-1.5 text-center text-[11px] font-black tracking-widest text-fuchsia-300">{action}</div>
          ) : (
            <div key={action} className="flex items-center justify-between gap-3 px-3 py-1.5 text-xs">
              <span className="font-bold text-pink-300">{action}</span>
              <span className="text-right font-semibold uppercase tracking-wide text-white">{keys}</span>
            </div>
          )
        )}
      </div>
    </div>
  );
  return (
    <div className={'rounded-xl border border-fuchsia-400/40 bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 p-4' + (compact ? ' max-h-[55vh] overflow-y-auto' : '')}>
      <h2 className="mb-3 text-2xl font-black uppercase italic tracking-widest text-pink-400 drop-shadow-[0_3px_0_rgba(0,0,0,0.9)]">Controles estándar</h2>
      <div className={compact ? 'grid grid-cols-1 gap-4' : 'grid grid-cols-1 gap-4 md:grid-cols-2'}>
        {col('A pie', ON_FOOT)}
        {col('En coche', IN_CAR)}
      </div>
    </div>
  );
}
