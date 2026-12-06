import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppProvider } from '@shopify/polaris';
import esTranslations from '@shopify/polaris/locales/es.json';
import { FLASHCARDS, GUIA_DATA, KEY_FIGURES, QUIZ_DATA, TRACKS } from './data/studyData';
import {
  AiFloatingOverlay,
  type ActiveStudyContext,
} from './components/AiFloatingOverlay';
import {
  AudiosIllustration,
  QuickReviewIllustration,
  QuizIllustration,
  SummariesIllustration,
} from './components/PolarisIllustrations';
import { AudioView } from './components/AudioView';
import { QuickReviewView } from './components/QuickReviewView';
import { QuizView } from './components/QuizView';
import { SummariesView } from './components/SummariesView';

type ViewName = 'home' | 'audios' | 'resumenes' | 'quiz' | 'repaso';

interface SavedAudioState {
  idx: number;
  done: Record<string, boolean>;
  times: Record<string, number>;
  speed: number;
}

interface SpeechChunk {
  text: string;
  startSec: number;
  endSec: number;
}

function splitTrackChunks(script: string, totalDuration: number): SpeechChunk[] {
  const sentences = script
    .replace(/\s+/g, ' ')
    .trim()
    .split(/(?<=[.!?])\s+/)
    .filter(Boolean);

  const grouped: string[] = [];
  let buf = '';
  for (const s of sentences) {
    if ((buf + ' ' + s).trim().length <= 175) {
      buf = buf ? `${buf} ${s}` : s;
    } else {
      if (buf) grouped.push(buf);
      buf = s;
    }
  }
  if (buf) grouped.push(buf);
  if (grouped.length === 0) return [];

  const totalChars = grouped.reduce((acc, g) => acc + g.length, 0) || 1;
  let cursor = 0;
  return grouped.map((text) => {
    const dur = (text.length / totalChars) * totalDuration;
    const chunk = { text, startSec: cursor, endSec: cursor + dur };
    cursor += dur;
    return chunk;
  });
}

function pickSpanishVoice(): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices();
  return (
    voices.find((v) => v.lang.toLowerCase().startsWith('es-ar')) ??
    voices.find((v) => v.lang.toLowerCase().startsWith('es-419')) ??
    voices.find((v) => v.lang.toLowerCase().startsWith('es')) ??
    null
  );
}

export default function App() {
  const [view, setView] = useState<ViewName>('home');
  const [activeStudyContext, setActiveStudyContext] = useState<ActiveStudyContext | null>(null);
  const [saved, setSaved] = useState<SavedAudioState>(() => {
    try {
      const raw = localStorage.getItem('nutri_react_v1');
      if (raw) return JSON.parse(raw) as SavedAudioState;
    } catch {
      // ignore storage parse error
    }
    return { idx: 0, done: {}, times: {}, speed: 1 };
  });

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(() => {
    const t = TRACKS[0];
    return t ? 0 : 0;
  });
  const [autoNext, setAutoNext] = useState(true);

  const savedRef = useRef(saved);
  savedRef.current = saved;
  const autoNextRef = useRef(autoNext);
  autoNextRef.current = autoNext;
  const isPlayingRef = useRef(isPlaying);
  isPlayingRef.current = isPlaying;

  const speechSessionRef = useRef(0);
  const currentChunkIdxRef = useRef(0);
  const tickTimerRef = useRef<number | null>(null);

  const durations = useMemo(() => {
    const map: Record<string, number> = {};
    TRACKS.forEach((t) => {
      map[t.id] = t.estimatedSec;
    });
    return map;
  }, []);

  const activeTrack = TRACKS[saved.idx] || TRACKS[0];
  const duration = activeTrack.estimatedSec;

  const activeChunks = useMemo(
    () => splitTrackChunks(activeTrack.script, activeTrack.estimatedSec),
    [activeTrack],
  );
  const activeChunksRef = useRef(activeChunks);
  activeChunksRef.current = activeChunks;

  const persist = useCallback((next: SavedAudioState) => {
    savedRef.current = next;
    setSaved(next);
    try {
      localStorage.setItem('nutri_react_v1', JSON.stringify(next));
    } catch {
      // ignore
    }
  }, []);

  const stopTimerAndSpeech = useCallback(() => {
    speechSessionRef.current += 1;
    if (tickTimerRef.current !== null) {
      window.clearInterval(tickTimerRef.current);
      tickTimerRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }, []);

  useEffect(() => {
    const resumeAt = savedRef.current.times[activeTrack.id] || 0;
    if (resumeAt > 0 && resumeAt < duration - 2) {
      setCurrentTime(resumeAt);
    } else {
      setCurrentTime(0);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    return () => stopTimerAndSpeech();
  }, [stopTimerAndSpeech]);

  const navigate = (nextView: ViewName, push = true) => {
    setView(nextView);
    if (nextView !== 'resumenes') {
      setActiveStudyContext(null);
    }
    window.scrollTo({ top: 0 });
    if (push) window.history.pushState({ view: nextView }, '', `#${nextView}`);
  };

  useEffect(() => {
    const onPop = (e: PopStateEvent) => {
      const target = (e.state as { view?: ViewName } | null)?.view || 'home';
      setView(target);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const startSpeakingFromChunk = useCallback(
    (trackIdx: number, startChunkIdx: number) => {
      const t = TRACKS[trackIdx] || TRACKS[0];
      const chunks = splitTrackChunks(t.script, t.estimatedSec);
      stopTimerAndSpeech();

      if (chunks.length === 0) return;

      const safeChunkIdx = Math.max(0, Math.min(chunks.length - 1, startChunkIdx));
      currentChunkIdxRef.current = safeChunkIdx;
      const sessionId = speechSessionRef.current;

      setIsPlaying(true);
      setCurrentTime(chunks[safeChunkIdx].startSec);

      tickTimerRef.current = window.setInterval(() => {
        setCurrentTime((prev) => {
          const chunk = chunks[currentChunkIdxRef.current];
          const maxT = chunk ? chunk.endSec : t.estimatedSec;
          const nextT = Math.min(maxT, prev + 0.5 * (savedRef.current.speed || 1));
          if (Math.floor(nextT) % 3 === 0) {
            persist({
              ...savedRef.current,
              times: { ...savedRef.current.times, [t.id]: nextT },
            });
          }
          return nextT;
        });
      }, 500);

      const speakAt = (cIdx: number) => {
        if (sessionId !== speechSessionRef.current) return;
        if (cIdx >= chunks.length) {
          stopTimerAndSpeech();
          setIsPlaying(false);
          const updated: SavedAudioState = {
            ...savedRef.current,
            done: { ...savedRef.current.done, [t.id]: true },
            times: { ...savedRef.current.times, [t.id]: 0 },
          };
          persist(updated);
          if (autoNextRef.current && trackIdx < TRACKS.length - 1) {
            const nextState = { ...updated, idx: trackIdx + 1 };
            persist(nextState);
            startSpeakingFromChunk(trackIdx + 1, 0);
          } else {
            setCurrentTime(0);
          }
          return;
        }

        currentChunkIdxRef.current = cIdx;
        setCurrentTime(chunks[cIdx].startSec);

        if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
        const utter = new SpeechSynthesisUtterance(chunks[cIdx].text);
        const voice = pickSpanishVoice();
        if (voice) utter.voice = voice;
        utter.lang = voice?.lang || 'es-AR';
        utter.rate = savedRef.current.speed || 1;
        utter.onend = () => {
          if (sessionId === speechSessionRef.current) {
            speakAt(cIdx + 1);
          }
        };
        utter.onerror = () => {
          if (sessionId === speechSessionRef.current) {
            stopTimerAndSpeech();
            setIsPlaying(false);
          }
        };
        window.speechSynthesis.speak(utter);
      };

      speakAt(safeChunkIdx);
    },
    [persist, stopTimerAndSpeech],
  );

  const findChunkForTime = (chunks: SpeechChunk[], timeSec: number): number => {
    const found = chunks.findIndex((c) => timeSec >= c.startSec && timeSec < c.endSec);
    return found >= 0 ? found : 0;
  };

  const loadTrack = (idx: number, shouldPlay: boolean) => {
    const t = TRACKS[idx] || TRACKS[0];
    const nextState: SavedAudioState = { ...savedRef.current, idx };
    persist(nextState);
    const resumeAt = nextState.times[t.id] || 0;
    const validResume = resumeAt > 0 && resumeAt < t.estimatedSec - 2 ? resumeAt : 0;
    setCurrentTime(validResume);

    if (shouldPlay) {
      const chunks = splitTrackChunks(t.script, t.estimatedSec);
      const startChunk = findChunkForTime(chunks, validResume);
      startSpeakingFromChunk(idx, startChunk);
    } else {
      stopTimerAndSpeech();
      setIsPlaying(false);
    }
  };

  const togglePlay = () => {
    if (isPlayingRef.current) {
      stopTimerAndSpeech();
      setIsPlaying(false);
    } else {
      const startChunk = findChunkForTime(activeChunksRef.current, currentTime);
      startSpeakingFromChunk(savedRef.current.idx, startChunk);
    }
  };

  const selectTrack = (idx: number) => {
    if (idx === savedRef.current.idx) togglePlay();
    else loadTrack(idx, true);
  };

  const skip = (sec: number) => {
    const nextT = Math.max(0, Math.min(duration, currentTime + sec));
    setCurrentTime(nextT);
    if (isPlayingRef.current) {
      const targetChunk = findChunkForTime(activeChunksRef.current, nextT);
      startSpeakingFromChunk(savedRef.current.idx, targetChunk);
    }
  };

  const seekPct = (pct: number) => {
    const target = Math.max(0, Math.min(duration, (pct / 100) * duration));
    setCurrentTime(target);
    if (isPlayingRef.current) {
      const targetChunk = findChunkForTime(activeChunksRef.current, target);
      startSpeakingFromChunk(savedRef.current.idx, targetChunk);
    }
  };

  const changeSpeed = (s: number) => {
    persist({ ...savedRef.current, speed: s });
    if (isPlayingRef.current) {
      startSpeakingFromChunk(savedRef.current.idx, currentChunkIdxRef.current);
    }
  };

  return (
    <AppProvider i18n={esTranslations}>
      {/* TopBar Negro Polaris */}
      <header className="sticky top-0 z-50 h-14 bg-[#131314] flex items-center justify-center px-4">
        <div className="w-full max-w-[460px] flex items-center justify-between gap-3">
          <span className="text-[15px] leading-5 font-semibold text-white truncate">
            Nutrición · Enfermería UPSO
          </span>
          {(isPlaying || currentTime > 0) && (
            <button
              type="button"
              onClick={togglePlay}
              className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-[8px] bg-[#303030] border border-white/15 text-[#e3e3e3] text-[11.5px] font-[550] max-w-[170px] shrink-0 cursor-pointer"
            >
              <span>{isPlaying ? '❚❚' : '▶'}</span>
              <span className="truncate">{activeTrack.title}</span>
            </button>
          )}
        </div>
      </header>

      <main className="w-full max-w-[460px] mx-auto px-4 pt-4 pb-20">
        {view === 'home' && (
          <div>
            <div className="pb-3.5">
              <h1 className="propiendo-page-title">Material de estudio</h1>
              <p className="propiendo-page-subtitle">
                Nutrición · Carrera de Enfermería · UPSO 2026
              </p>
            </div>

            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => navigate('audios')}
                className="propiendo-card border-0 w-full px-4 py-3.5 flex items-center gap-4 text-left cursor-pointer hover:bg-[#fafafa] active:bg-[#f5f5f5] transition-colors"
              >
                <AudiosIllustration />
                <div className="flex-1 min-w-0">
                  <h2 className="m-0 text-[14.5px] leading-5 font-semibold text-[#303030]">Audios</h2>
                  <p className="m-0 mt-0.5 text-[12px] leading-4 text-[#616161]">
                    {TRACKS.length} unidades narradas para escuchar
                  </p>
                </div>
                <svg viewBox="0 0 20 20" className="w-4 h-4 fill-[#8a8a8a] shrink-0">
                  <path
                    fillRule="evenodd"
                    d="M7.72 14.53a.75.75 0 0 1 0-1.06l3.47-3.47-3.47-3.47a.75.75 0 0 1 1.06-1.06l4 4a.75.75 0 0 1 0 1.06l-4 4a.75.75 0 0 1-1.06 0Z"
                  />
                </svg>
              </button>

              <button
                type="button"
                onClick={() => navigate('resumenes')}
                className="propiendo-card border-0 w-full px-4 py-3.5 flex items-center gap-4 text-left cursor-pointer hover:bg-[#fafafa] active:bg-[#f5f5f5] transition-colors"
              >
                <SummariesIllustration />
                <div className="flex-1 min-w-0">
                  <h2 className="m-0 text-[14.5px] leading-5 font-semibold text-[#303030]">Resúmenes</h2>
                  <p className="m-0 mt-0.5 text-[12px] leading-4 text-[#616161]">
                    Las {TRACKS.length} unidades claras y ordenadas
                  </p>
                </div>
                <svg viewBox="0 0 20 20" className="w-4 h-4 fill-[#8a8a8a] shrink-0">
                  <path
                    fillRule="evenodd"
                    d="M7.72 14.53a.75.75 0 0 1 0-1.06l3.47-3.47-3.47-3.47a.75.75 0 0 1 1.06-1.06l4 4a.75.75 0 0 1 0 1.06l-4 4a.75.75 0 0 1-1.06 0Z"
                  />
                </svg>
              </button>

              <button
                type="button"
                onClick={() => navigate('quiz')}
                className="propiendo-card border-0 w-full px-4 py-3.5 flex items-center gap-4 text-left cursor-pointer hover:bg-[#fafafa] active:bg-[#f5f5f5] transition-colors"
              >
                <QuizIllustration />
                <div className="flex-1 min-w-0">
                  <h2 className="m-0 text-[14.5px] leading-5 font-semibold text-[#303030]">Multiple Choice</h2>
                  <p className="m-0 mt-0.5 text-[12px] leading-4 text-[#616161]">
                    {QUIZ_DATA.length} preguntas tipo parcial y simulacros IA
                  </p>
                </div>
                <svg viewBox="0 0 20 20" className="w-4 h-4 fill-[#8a8a8a] shrink-0">
                  <path
                    fillRule="evenodd"
                    d="M7.72 14.53a.75.75 0 0 1 0-1.06l3.47-3.47-3.47-3.47a.75.75 0 0 1 1.06-1.06l4 4a.75.75 0 0 1 0 1.06l-4 4a.75.75 0 0 1-1.06 0Z"
                  />
                </svg>
              </button>

              <button
                type="button"
                onClick={() => navigate('repaso')}
                className="propiendo-card border-0 w-full px-4 py-3.5 flex items-center gap-4 text-left cursor-pointer hover:bg-[#fafafa] active:bg-[#f5f5f5] transition-colors"
              >
                <QuickReviewIllustration />
                <div className="flex-1 min-w-0">
                  <h2 className="m-0 text-[14.5px] leading-5 font-semibold text-[#303030]">Repaso rápido</h2>
                  <p className="m-0 mt-0.5 text-[12px] leading-4 text-[#616161]">
                    {FLASHCARDS.length} tarjetas y {KEY_FIGURES.length} cifras clave
                  </p>
                </div>
                <svg viewBox="0 0 20 20" className="w-4 h-4 fill-[#8a8a8a] shrink-0">
                  <path
                    fillRule="evenodd"
                    d="M7.72 14.53a.75.75 0 0 1 0-1.06l3.47-3.47-3.47-3.47a.75.75 0 0 1 1.06-1.06l4 4a.75.75 0 0 1 0 1.06l-4 4a.75.75 0 0 1-1.06 0Z"
                  />
                </svg>
              </button>
            </div>
          </div>
        )}

        {view === 'audios' && (
          <AudioView
            onBack={() => navigate('home')}
            currentIdx={saved.idx}
            isPlaying={isPlaying}
            currentTime={currentTime}
            duration={duration}
            durations={durations}
            doneMap={saved.done}
            speed={saved.speed || 1}
            autoNext={autoNext}
            onSelectTrack={selectTrack}
            onTogglePlay={togglePlay}
            onSkip={skip}
            onPrev={() => loadTrack((saved.idx - 1 + TRACKS.length) % TRACKS.length, isPlaying)}
            onNext={() => loadTrack((saved.idx + 1) % TRACKS.length, isPlaying)}
            onSeek={seekPct}
            onChangeSpeed={changeSpeed}
            onToggleAutoNext={setAutoNext}
          />
        )}

        {view === 'resumenes' && (
          <SummariesView
            onBack={() => navigate('home')}
            onContextChange={setActiveStudyContext}
          />
        )}
        {view === 'quiz' && <QuizView onBack={() => navigate('home')} />}
        {view === 'repaso' && <QuickReviewView onBack={() => navigate('home')} />}
      </main>

      <AiFloatingOverlay
        guiaData={GUIA_DATA}
        activeContext={activeStudyContext}
      />
    </AppProvider>
  );
}
