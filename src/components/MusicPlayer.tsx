import { useEffect, useRef, useState } from 'react';
import type { ChangeEvent } from 'react';
import { ListMusic, Maximize2, Minimize2, Music2, Pause, Play, Repeat, Shuffle, SkipBack, SkipForward, Upload, Volume2 } from 'lucide-react';

interface Track {
  id: string;
  name: string;
  url: string;
  size: number;
}

export function MusicPlayer() {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const autoplayRef = useRef(false);
  const tracksForCleanupRef = useRef<Track[]>([]);
  const [playlist, setPlaylist] = useState<Track[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [volume, setVolume] = useState(0.55);
  const [shuffle, setShuffle] = useState(false);
  const [repeatAll, setRepeatAll] = useState(true);
  const [expanded, setExpanded] = useState(false);
  const [minimized, setMinimized] = useState(false);
  const [error, setError] = useState('');
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);

  const currentTrack = playlist[currentIndex] ?? null;

  useEffect(() => {
    const audio = audioRef.current;
    if (audio) audio.volume = volume;
  }, [volume]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.pause();
    audio.src = currentTrack?.url ?? '';
    audio.load();
    setCurrentTime(0);
    setDuration(0);
    setPlaying(false);
    if (autoplayRef.current && currentTrack) {
      autoplayRef.current = false;
      audio.play().then(() => setPlaying(true)).catch(() => {
        setError('No se pudo reproducir esta pista. Prueba con otro archivo MP3.');
        setPlaying(false);
      });
    }
  }, [currentTrack?.url]);

  useEffect(() => () => {
    tracksForCleanupRef.current.forEach((track) => URL.revokeObjectURL(track.url));
  }, []);

  const addTracks = (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    if (!files.length) return;
    const valid = files.filter((file) =>
      file.type.startsWith('audio/') || /\.(mp3|wav|ogg|m4a|aac|flac)$/i.test(file.name)
    );
    const rejected = files.length - valid.length;
    const additions = valid.map((file) => ({
      id: `${file.name}-${file.size}-${file.lastModified}-${Math.random().toString(36).slice(2)}`,
      name: file.name,
      url: URL.createObjectURL(file),
      size: file.size,
    }));
    if (additions.length) {
      tracksForCleanupRef.current.push(...additions);
      if (!playlist.length) setCurrentIndex(0);
      setPlaylist((old) => [...old, ...additions]);
      setError(rejected ? `${rejected} archivo(s) no eran de audio y se omitieron.` : '');
      setExpanded(true);
    } else {
      setError('Selecciona archivos de audio compatibles.');
    }
    event.target.value = '';
  };

  const togglePlayback = async () => {
    const audio = audioRef.current;
    if (!audio || !currentTrack) return;
    setError('');
    if (audio.paused) {
      try {
        await audio.play();
        setPlaying(true);
      } catch {
        setError('No se pudo reproducir esta pista. Prueba con otro archivo.');
      }
    } else {
      audio.pause();
      setPlaying(false);
    }
  };

  const moveTrack = (direction: -1 | 1) => {
    if (!playlist.length) return;
    let next = currentIndex + direction;
    if (shuffle && playlist.length > 1) {
      do { next = Math.floor(Math.random() * playlist.length); } while (next === currentIndex);
    } else if (repeatAll) {
      next = (next + playlist.length) % playlist.length;
    } else {
      next = Math.max(0, Math.min(playlist.length - 1, next));
    }
    if (next !== currentIndex) {
      autoplayRef.current = playing;
      setCurrentIndex(next);
    }
  };

  const handleEnded = () => {
    if (shuffle && playlist.length > 1) {
      let next = currentIndex;
      while (next === currentIndex) next = Math.floor(Math.random() * playlist.length);
      autoplayRef.current = true;
      setCurrentIndex(next);
    } else if (currentIndex < playlist.length - 1) {
      autoplayRef.current = true;
      setCurrentIndex((index) => index + 1);
    } else if (repeatAll && playlist.length > 1) {
      autoplayRef.current = true;
      setCurrentIndex(0);
    } else {
      setPlaying(false);
    }
  };

  const selectTrack = (index: number) => {
    if (index === currentIndex) {
      if (!playing) void togglePlayback();
      return;
    }
    autoplayRef.current = true;
    setCurrentIndex(index);
    setError('');
  };

  const formatTime = (seconds: number) => {
    if (!Number.isFinite(seconds)) return '0:00';
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${String(secs).padStart(2, '0')}`;
  };

  return (
    <section className={`pointer-events-auto fixed left-1/2 top-[3.5rem] z-35 ${minimized ? "w-[min(250px,calc(100vw-1rem))]" : "w-[min(320px,calc(100vw-1rem))]"} -translate-x-1/2 rounded-2xl border border-white/15 bg-[#101827]/90 p-2.5 text-slate-100 shadow-[0_18px_50px_rgba(0,0,0,0.38)] backdrop-blur-xl`}>
      {minimized ? (
        <div className="flex min-w-0 items-center gap-2">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-400/15 text-amber-300"><Music2 size={16} /></div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[11px] font-medium text-slate-100">{currentTrack?.name ?? 'Radio personal'}</p>
            <p className="text-[9px] text-slate-400">{playing ? 'Reproduciendo' : 'En pausa'} · {playlist.length} pistas</p>
          </div>
          <button type="button" onClick={() => void togglePlayback()} disabled={!currentTrack} aria-label={playing ? 'Pausar música' : 'Reproducir música'} className="rounded-lg bg-amber-400 p-2 text-slate-950 disabled:opacity-40">{playing ? <Pause size={14} /> : <Play size={14} />}</button>
          <button type="button" onClick={() => setMinimized(false)} aria-label="Restaurar reproductor" title="Restaurar reproductor" className="rounded-lg p-2 text-slate-300 hover:bg-white/10"><Maximize2 size={14} /></button>
        </div>
      ) : (
        <>
      <div className="flex min-w-0 items-center gap-2">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-400/15 text-amber-300">
          <Music2 size={18} />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-amber-300">Radio personal</p>
          <p className="truncate text-xs font-medium text-slate-100" title={currentTrack?.name}>
            {currentTrack?.name ?? 'Añade canciones a tu lista'}
          </p>
          <p className="text-[10px] text-slate-400">{playlist.length} {playlist.length === 1 ? 'canción' : 'canciones'}</p>
        </div>
        <button type="button" onClick={() => moveTrack(-1)} disabled={!playlist.length} aria-label="Pista anterior" className="rounded-lg p-2 text-slate-300 hover:bg-white/10 disabled:opacity-35"><SkipBack size={15} /></button>
        <button type="button" onClick={() => void togglePlayback()} disabled={!currentTrack} aria-label={playing ? 'Pausar música' : 'Reproducir música'} className="rounded-xl bg-amber-400 p-2.5 text-slate-950 shadow-lg shadow-amber-950/20 hover:bg-amber-300 disabled:opacity-40">{playing ? <Pause size={16} /> : <Play size={16} />}</button>
        <button type="button" onClick={() => moveTrack(1)} disabled={!playlist.length} aria-label="Siguiente pista" className="rounded-lg p-2 text-slate-300 hover:bg-white/10 disabled:opacity-35"><SkipForward size={15} /></button>
        <label className="cursor-pointer rounded-lg bg-white/10 p-2 text-slate-200 hover:bg-white/15" title="Añadir varias canciones">
          <Upload size={15} />
          <input className="sr-only" type="file" accept="audio/*,.mp3,.wav,.ogg,.m4a,.aac,.flac" multiple onChange={addTracks} />
        </label>
        <button type="button" onClick={() => setExpanded((value) => !value)} aria-expanded={expanded} aria-label={expanded ? 'Ocultar lista' : 'Mostrar lista'} className="rounded-lg p-2 text-slate-300 hover:bg-white/10"><ListMusic size={16} /></button>
        <button type="button" onClick={() => { setExpanded(false); setMinimized(true); }} aria-label="Minimizar reproductor" title="Minimizar reproductor" className="rounded-lg p-2 text-slate-300 hover:bg-white/10"><Minimize2 size={15} /></button>
      </div>

      {currentTrack && (
        <div className="mt-2 flex items-center gap-2">
          <span className="w-9 text-right font-mono text-[9px] tabular-nums text-slate-400">{formatTime(currentTime)}</span>
          <input aria-label="Progreso de la canción" className="h-1 min-w-0 flex-1 cursor-pointer accent-amber-400" type="range" min="0" max={Math.max(1, duration)} step="0.1" value={Math.min(currentTime, duration || 0)} onChange={(event) => { if (audioRef.current) { audioRef.current.currentTime = Number(event.target.value); setCurrentTime(Number(event.target.value)); } }} />
          <span className="w-9 font-mono text-[9px] tabular-nums text-slate-400">{formatTime(duration)}</span>
        </div>
      )}

      {expanded && (
        <div className="mt-2 border-t border-white/10 pt-2">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <button type="button" onClick={() => setShuffle((value) => !value)} aria-pressed={shuffle} className={`rounded-lg p-1.5 ${shuffle ? 'bg-sky-400/20 text-sky-200' : 'text-slate-400 hover:bg-white/10'}`} title="Aleatorio"><Shuffle size={14} /></button>
              <button type="button" onClick={() => setRepeatAll((value) => !value)} aria-pressed={repeatAll} className={`rounded-lg p-1.5 ${repeatAll ? 'bg-sky-400/20 text-sky-200' : 'text-slate-400 hover:bg-white/10'}`} title="Repetir lista"><Repeat size={14} /></button>
              <span className="text-[10px] text-slate-400">{shuffle ? 'Aleatorio' : 'En orden'} · {repeatAll ? 'Repetir lista' : 'Una pasada'}</span>
            </div>
            <div className="flex items-center gap-2">
              <Volume2 size={13} className="text-slate-400" />
              <input aria-label="Volumen de música" className="h-1 w-20 accent-amber-400" type="range" min="0" max="1" step="0.01" value={volume} onChange={(event) => setVolume(Number(event.target.value))} />
              <span className="w-7 text-right font-mono text-[9px] text-slate-400">{Math.round(volume * 100)}%</span>
            </div>
          </div>
          <div className="max-h-36 space-y-1 overflow-y-auto pr-1">
            {playlist.map((track, index) => (
              <button key={track.id} type="button" onClick={() => selectTrack(index)} className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition-colors ${index === currentIndex ? 'bg-amber-400/15 text-amber-100' : 'text-slate-300 hover:bg-white/5'}`}>
                <span className="w-5 shrink-0 text-center font-mono text-[10px] text-slate-500">{index === currentIndex && playing ? '♫' : String(index + 1).padStart(2, '0')}</span>
                <span className="min-w-0 flex-1 truncate">{track.name}</span>
                <span className="shrink-0 text-[9px] text-slate-500">{(track.size / 1048576).toFixed(1)} MB</span>
              </button>
            ))}
            {!playlist.length && <p className="px-2 py-3 text-center text-[11px] text-slate-500">Usa el botón de subir para añadir varias canciones.</p>}
          </div>
        </div>
      )}
      {error && <p role="alert" className="mt-2 text-[10px] text-rose-300">{error}</p>}
        </>
      )}
      <audio ref={audioRef} onEnded={handleEnded} onTimeUpdate={(event) => setCurrentTime(event.currentTarget.currentTime)} onLoadedMetadata={(event) => setDuration(event.currentTarget.duration || 0)} onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} />
    </section>
  );
}
