interface OpeningCinematicProps {
  caption: string;
  subtitle?: string;
  /** 0..1: oscurecimiento (fundido a negro entre planos). */
  fade?: number;
  onSkip: () => void;
}

/** Separa «Nombre: «texto»» para destacar quién habla. */
function splitSpeaker(caption: string): { speaker: string; line: string } | null {
  const m = caption.match(/^([^:]{2,48}):\s*«([\s\S]+)»\.?$/);
  return m ? { speaker: m[1].trim(), line: m[2].trim() } : null;
}

export function OpeningCinematic({ caption, subtitle, fade = 0, onSkip }: OpeningCinematicProps) {
  const spoken = splitSpeaker(caption);
  return (
    <div className="pointer-events-none absolute inset-0 z-30 flex flex-col justify-between overflow-hidden">
      {/* Subtle cinematic grade: edge falloff, top haze and restrained film texture. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-0"
        style={{
          backgroundImage:
            'radial-gradient(ellipse at center, transparent 38%, rgba(3, 7, 15, 0.56) 100%), linear-gradient(180deg, rgba(8, 15, 28, 0.20), transparent 24%, transparent 76%, rgba(4, 8, 16, 0.24))',
        }}
      />
      {/* Fundido a negro entre planos */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-[5] bg-black" style={{ opacity: fade }} />
      {/* Top Cinematic Letterbox Bar */}
      <div className="relative z-10 flex h-16 items-center justify-between border-b border-white/10 bg-[#060910]/90 px-6 pt-2 backdrop-blur-sm">
        <span className="font-mono-tabular text-[11px] font-semibold tracking-widest text-amber-400 uppercase">
          Prólogo · El regreso de Diego
        </span>
        <span className="text-[11px] text-slate-400">{subtitle || 'Secuencia de Apertura'}</span>
      </div>

      {/* Bottom Cinematic Letterbox Bar with Narrative Caption & Skip */}
      <div className="pointer-events-auto relative z-10 flex min-h-24 items-center justify-between gap-4 border-t border-white/10 bg-[#060910]/90 px-6 py-4 backdrop-blur-sm">
        <div className="min-h-[3rem] max-w-3xl">
          {spoken ? (
            <>
              <p className="font-mono-tabular text-[11px] font-bold tracking-widest text-amber-400 uppercase">{spoken.speaker}</p>
              <p className="font-display text-lg font-semibold italic text-white">«{spoken.line}»</p>
            </>
          ) : (
            <p className="font-display text-lg font-bold text-white">{caption}</p>
          )}
        </div>
        <button
          type="button"
          onClick={onSkip}
          className="shrink-0 rounded-lg border border-amber-400/60 bg-amber-400 px-4 py-2 text-xs font-bold text-slate-950 transition-colors hover:bg-amber-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400"
        >
          Saltar [Espacio]
        </button>
      </div>
    </div>
  );
}
