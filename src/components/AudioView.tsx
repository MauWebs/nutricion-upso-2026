import { useState } from 'react';
import { TRACKS } from '../data/studyData';
import { BackButton } from './PolarisIllustrations';

interface AudioViewProps {
  onBack: () => void;
  currentIdx: number;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  durations: Record<string, number>;
  doneMap: Record<string, boolean>;
  speed: number;
  autoNext: boolean;
  onSelectTrack: (idx: number) => void;
  onTogglePlay: () => void;
  onSkip: (sec: number) => void;
  onPrev: () => void;
  onNext: () => void;
  onSeek: (pct: number) => void;
  onChangeSpeed: (s: number) => void;
  onToggleAutoNext: (val: boolean) => void;
}

function fmtTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '--:--';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function AudioView({
  onBack,
  currentIdx,
  isPlaying,
  currentTime,
  duration,
  durations,
  doneMap,
  speed,
  autoNext,
  onSelectTrack,
  onTogglePlay,
  onSkip,
  onPrev,
  onNext,
  onSeek,
  onChangeSpeed,
  onToggleAutoNext,
}: AudioViewProps) {
  const [notesOpen, setNotesOpen] = useState(false);
  const track = TRACKS[currentIdx] || TRACKS[0];
  const pct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    <div>
      <BackButton title="Audios" onBack={onBack} />

      <div className="flex flex-col gap-3">
        <div className="propiendo-card">
          <div className="p-4">
            <div className="text-[11.5px] font-[550] text-[#616161] mb-1">{track.unit}</div>
            <h2 className="m-0 text-[16px] leading-[21px] font-semibold text-[#303030]">{track.title}</h2>

            <div className="mt-3.5">
              <input
                type="range"
                className="p-range"
                min={0}
                max={100}
                step={0.1}
                value={pct}
                aria-label="Progreso del audio"
                onChange={(e) => onSeek(parseFloat(e.target.value))}
                style={{
                  background: `linear-gradient(to right, #303030 ${pct}%, #ebebeb ${pct}%)`,
                }}
              />
              <div className="flex justify-between mt-1.5 text-[11.5px] text-[#616161] tabular-nums font-medium">
                <span>{fmtTime(currentTime)}</span>
                <span>{fmtTime(duration)}</span>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 mt-3.5">
              <button
                type="button"
                className="Polaris-Button Polaris-Button--pressable Polaris-Button--variantSecondary Polaris-Button--sizeMedium Polaris-Button--textAlignCenter"
                onClick={() => onSkip(-15)}
              >
                <span className="Polaris-Text--root Polaris-Text--bodySm Polaris-Text--medium">-15s</span>
              </button>

              <button
                type="button"
                className="Polaris-Button Polaris-Button--pressable Polaris-Button--variantSecondary Polaris-Button--sizeMedium Polaris-Button--textAlignCenter Polaris-Button--iconOnly"
                onClick={onPrev}
                aria-label="Tema anterior"
              >
                <span className="Polaris-Button__Icon">
                  <span className="Polaris-Icon">
                    <svg viewBox="0 0 20 20" className="Polaris-Icon__Svg">
                      <path d="M5 4.5a.75.75 0 0 1 .75.75v9.5a.75.75 0 0 1-1.5 0v-9.5A.75.75 0 0 1 5 4.5Zm10.3.18a.75.75 0 0 1 .45.69v9.26a.75.75 0 0 1-1.2.6l-6.17-4.63a.75.75 0 0 1 0-1.2l6.17-4.63a.75.75 0 0 1 .75-.09Z" />
                    </svg>
                  </span>
                </span>
              </button>

              <button
                type="button"
                className="Polaris-Button Polaris-Button--pressable Polaris-Button--variantPrimary Polaris-Button--sizeLarge Polaris-Button--textAlignCenter flex-1 max-w-[150px]"
                onClick={onTogglePlay}
              >
                <span className="Polaris-Text--root Polaris-Text--bodySm Polaris-Text--semibold">
                  {isPlaying ? '❚❚ Pausar' : '▶ Escuchar'}
                </span>
              </button>

              <button
                type="button"
                className="Polaris-Button Polaris-Button--pressable Polaris-Button--variantSecondary Polaris-Button--sizeMedium Polaris-Button--textAlignCenter Polaris-Button--iconOnly"
                onClick={onNext}
                aria-label="Siguiente tema"
              >
                <span className="Polaris-Button__Icon">
                  <span className="Polaris-Icon">
                    <svg viewBox="0 0 20 20" className="Polaris-Icon__Svg">
                      <path d="M15 4.5a.75.75 0 0 0-.75.75v9.5a.75.75 0 0 0 1.5 0v-9.5A.75.75 0 0 0 15 4.5ZM4.7 4.68a.75.75 0 0 0-.45.69v9.26a.75.75 0 0 0 1.2.6l6.17-4.63a.75.75 0 0 0 0-1.2L5.45 4.77a.75.75 0 0 0-.75-.09Z" />
                    </svg>
                  </span>
                </span>
              </button>

              <button
                type="button"
                className="Polaris-Button Polaris-Button--pressable Polaris-Button--variantSecondary Polaris-Button--sizeMedium Polaris-Button--textAlignCenter"
                onClick={() => onSkip(15)}
              >
                <span className="Polaris-Text--root Polaris-Text--bodySm Polaris-Text--medium">+15s</span>
              </button>
            </div>
          </div>

          <div className="px-4 py-2.5 border-t border-[#f1f1f1] flex items-center justify-between gap-2">
            <div className="inline-flex bg-[#f1f1f1] p-0.5 rounded-[8px]">
              {[0.85, 1, 1.15, 1.25].map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => onChangeSpeed(s)}
                  className={`border-0 px-2 py-1 text-[11.5px] rounded-[6px] cursor-pointer tabular-nums ${
                    speed === s
                      ? 'bg-white text-[#303030] font-semibold shadow-xs'
                      : 'bg-transparent text-[#616161] font-medium'
                  }`}
                >
                  {s}x
                </button>
              ))}
            </div>

            <label className="inline-flex items-center gap-1.5 text-[12px] text-[#616161] cursor-pointer">
              <input
                type="checkbox"
                checked={autoNext}
                onChange={(e) => onToggleAutoNext(e.target.checked)}
                className="accent-[#1a1a1a] w-3.5 h-3.5 cursor-pointer"
              />
              <span>Auto-siguiente</span>
            </label>
          </div>

          <div className="px-4 py-2.5 border-t border-[#f1f1f1]">
            <button
              type="button"
              onClick={() => setNotesOpen((v) => !v)}
              aria-expanded={notesOpen}
              className="border-0 bg-transparent p-0 w-full flex items-center justify-between cursor-pointer text-[12.5px] font-[550] text-[#303030]"
            >
              <span>Puntos clave</span>
              <svg
                viewBox="0 0 20 20"
                className={`w-4 h-4 fill-[#616161] transition-transform ${notesOpen ? 'rotate-180' : ''}`}
              >
                <path
                  fillRule="evenodd"
                  d="M5.72 8.47a.75.75 0 0 1 1.06 0l3.47 3.47 3.47-3.47a.75.75 0 1 1 1.06 1.06l-4 4a.75.75 0 0 1-1.06 0l-4-4a.75.75 0 0 1 0-1.06Z"
                />
              </svg>
            </button>

            {notesOpen && (
              <div className="mt-2 px-3 py-2.5 bg-[#f7f7f7] rounded-[8px] text-[12px] leading-[1.5] text-[#4a4a4a]">
                <ul className="m-0 pl-4 flex flex-col gap-1 list-disc">
                  {track.notes.map((n, i) => (
                    <li key={i}>{n}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>

        <div className="propiendo-card">
          {TRACKS.map((t, i) => {
            const active = i === currentIdx;
            const done = !!doneMap[t.id];
            const dur = durations[t.id] ? fmtTime(durations[t.id]) : '--:--';
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => onSelectTrack(i)}
                className={`border-0 border-b border-[#f1f1f1] last:border-b-0 w-full px-4 py-3 flex items-center justify-between gap-3 text-left cursor-pointer transition-colors ${
                  active ? 'bg-[#f7f7f7]' : 'bg-white hover:bg-[#fafafa]'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <span
                    className={`w-5 text-center text-[12px] font-semibold tabular-nums shrink-0 ${
                      done ? 'text-[#4a8254]' : active ? 'text-[#303030]' : 'text-[#8a8a8a]'
                    }`}
                  >
                    {done ? '✓' : i + 1}
                  </span>
                  <span className="text-[13px] font-[550] text-[#303030] truncate">
                    {t.unit} · {t.title}
                  </span>
                </div>
                <span className="text-[12px] text-[#616161] tabular-nums shrink-0">{dur}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
