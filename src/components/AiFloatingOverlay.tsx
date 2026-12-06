import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
  type FormEvent,
  type MouseEvent as ReactMouseEvent,
} from 'react';
import { createPortal } from 'react-dom';
import { askTutorChat, GeminiError, type ChatImageInput } from '../services/gemini';
import type { ChatMensaje, GuiaNutricionData, Tema, Unidad } from '../types/nutricion';
import { buildContextForChat } from '../utils/search';

export interface ActiveStudyContext {
  unidad: Unidad;
  tema?: Tema | null;
}

interface FloatingAttachment {
  id: string;
  name: string;
  mimeType: string;
  base64Data: string;
  previewUrl: string;
}

interface FloatingMessage {
  id: string;
  role: 'user' | 'assistant';
  text?: string;
  images?: FloatingAttachment[];
  error?: boolean;
}

interface BrowserSpeechRecognitionAlternative {
  transcript: string;
}

interface BrowserSpeechRecognitionResult {
  isFinal: boolean;
  [index: number]: BrowserSpeechRecognitionAlternative;
}

interface BrowserSpeechRecognitionEvent {
  resultIndex: number;
  results: ArrayLike<BrowserSpeechRecognitionResult>;
}

interface BrowserSpeechRecognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: BrowserSpeechRecognitionEvent) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionConstructor = new () => BrowserSpeechRecognition;

interface DocumentPictureInPictureApi {
  window: Window | null;
  requestWindow: (options?: {
    width?: number;
    height?: number;
    disallowReturnToOpener?: boolean;
  }) => Promise<Window>;
}

function getSpeechRecognitionCtor(): SpeechRecognitionConstructor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

function getDocumentPipApi(): DocumentPictureInPictureApi | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    documentPictureInPicture?: DocumentPictureInPictureApi;
  };
  return win.documentPictureInPicture ?? null;
}

function readFileAsAttachment(file: File): Promise<FloatingAttachment | null> {
  return new Promise((resolve) => {
    if (!file.type.startsWith('image/')) {
      resolve(null);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      if (!result || commaIdx < 0) {
        resolve(null);
        return;
      }
      resolve({
        id: `img-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        name: file.name,
        mimeType: file.type,
        base64Data: result.slice(commaIdx + 1),
        previewUrl: result,
      });
    };
    reader.onerror = () => resolve(null);
    reader.readAsDataURL(file);
  });
}

function speakSpanishReply(text: string) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  window.speechSynthesis.cancel();
  const clean = text.replace(/\*\*/g, '').replace(/[#`]/g, '').trim();
  if (!clean) return;
  const utter = new SpeechSynthesisUtterance(clean.slice(0, 600));
  const voices = window.speechSynthesis.getVoices();
  const voice =
    voices.find((v) => v.lang.toLowerCase().startsWith('es-ar')) ??
    voices.find((v) => v.lang.toLowerCase().startsWith('es'));
  if (voice) utter.voice = voice;
  utter.lang = voice?.lang || 'es-AR';
  utter.rate = 1.05;
  window.speechSynthesis.speak(utter);
}

const FONT_STACK =
  'Inter, -apple-system, BlinkMacSystemFont, "San Francisco", "Segoe UI", Roboto, "Helvetica Neue", sans-serif';

function toCleanPlainText(raw: string): string {
  return raw
    .replace(/\r\n/g, '\n')
    .replace(/```[\s\S]*?```/g, (block) => block.replace(/```[^\n]*\n?|```/g, ''))
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^>\s+/gm, '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

const WELCOME_MSG: FloatingMessage = {
  id: 'welcome',
  role: 'assistant',
  text: 'Listo para ayudarte con los apuntes de Nutrición UPSO, fórmulas o dudas del parcial. ¿Qué vemos?',
};

interface AiFloatingOverlayProps {
  guiaData: GuiaNutricionData;
  activeContext?: ActiveStudyContext | null;
}

export function AiFloatingOverlay({ guiaData, activeContext }: AiFloatingOverlayProps) {
  const [isMinimized, setIsMinimized] = useState(true);
  const [isPinned, setIsPinned] = useState(false);
  const [inputMode, setInputMode] = useState<'text' | 'voice'>('text');
  const [messages, setMessages] = useState<FloatingMessage[]>([WELCOME_MSG]);
  const [textDraft, setTextDraft] = useState('');
  const [pendingImages, setPendingImages] = useState<FloatingAttachment[]>([]);
  const [isDraggingImage, setIsDraggingImage] = useState(false);
  const [isSending, setIsSending] = useState(false);

  // Estado de voz
  const [micEnabled, setMicEnabled] = useState(false);
  const [micWarning, setMicWarning] = useState(false);
  const [interimTranscript, setInterimTranscript] = useState('');
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);

  // Arrastre por header & PiP
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });
  const [pipContainer, setPipContainer] = useState<HTMLElement | null>(null);
  const pipWindowRef = useRef<Window | null>(null);

  const dragStateRef = useRef<{
    dragging: boolean;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  }>({ dragging: false, startX: 0, startY: 0, origX: 0, origY: 0 });

  const titlePressRef = useRef<{ x: number; y: number } | null>(null);
  const titleExpandedAtRef = useRef(0);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const threadEndRef = useRef<HTMLDivElement | null>(null);
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);

  const messagesRef = useRef(messages);
  messagesRef.current = messages;
  const activeContextRef = useRef(activeContext);
  activeContextRef.current = activeContext;
  const inputModeRef = useRef(inputMode);
  inputModeRef.current = inputMode;

  useEffect(() => {
    threadEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, isSending, interimTranscript, isMinimized]);

  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      const ds = dragStateRef.current;
      if (!ds.dragging) return;
      setDragOffset({
        x: ds.origX + (e.clientX - ds.startX),
        y: ds.origY + (e.clientY - ds.startY),
      });
    };
    const onUp = () => {
      dragStateRef.current.dragging = false;
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, []);

  const stopRecognition = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore stop errors
      }
      recognitionRef.current = null;
    }
    setMicEnabled(false);
    setInterimTranscript('');
  }, []);

  useEffect(() => {
    return () => {
      stopRecognition();
      if (pipWindowRef.current && !pipWindowRef.current.closed) {
        pipWindowRef.current.close();
      }
    };
  }, [stopRecognition]);

  const sendQuestionToAI = useCallback(
    async (rawText: string, attachedImages: FloatingAttachment[] = [], speakReply = false) => {
      const question = rawText.trim();
      if (!question && attachedImages.length === 0) return;

      const userEntry: FloatingMessage = {
        id: `usr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        role: 'user',
        text: question || undefined,
        images: attachedImages.length > 0 ? attachedImages : undefined,
      };

      const prevHistory: ChatMensaje[] = messagesRef.current
        .filter((m) => m.id !== 'welcome' && !m.error && m.text)
        .map((m) => ({
          id: m.id,
          role: m.role,
          text: m.text || '',
        }));

      setMessages((prev) => [...prev, userEntry]);
      setIsSending(true);

      try {
        const ctxNow = activeContextRef.current;
        const unitId = ctxNow?.unidad.id ?? 'todas';
        const { contextText } = buildContextForChat(
          guiaData,
          question || 'resumen nutrición',
          'todas',
        );

        let fullContext = contextText;
        let scopeLabel = 'Todo el programa (8 unidades)';

        if (ctxNow?.tema) {
          const t = ctxNow.tema;
          const u = ctxNow.unidad;
          scopeLabel = `${u.numero} — Tema abierto en pantalla: ${t.titulo}`;
          fullContext = `=== TEMA QUE LA ESTUDIANTE TIENE ABIERTO EN PANTALLA (${u.numero}: ${u.titulo} | ${t.titulo}, pág. ${t.paginas}) ===\n${t.contenido}\n\n[Para recordar de ${u.numero}]\n${u.para_recordar
            .map((r) => `- ${r}`)
            .join('\n')}\n\n=== OTROS FRAGMENTOS RELEVANTES DEL PROGRAMA ===\n${contextText}`;
        } else if (ctxNow?.unidad) {
          const unitSearch = buildContextForChat(guiaData, question || ctxNow.unidad.titulo, unitId);
          scopeLabel = `${ctxNow.unidad.numero}: ${ctxNow.unidad.titulo}`;
          fullContext = `${unitSearch.contextText}\n\n=== RESTO DEL PROGRAMA ===\n${contextText}`;
        }

        const imageInputs: ChatImageInput[] = attachedImages.map((img) => ({
          mimeType: img.mimeType,
          base64Data: img.base64Data,
        }));

        const res = await askTutorChat({
          question,
          history: prevHistory,
          contextText: fullContext,
          scopeLabel,
          images: imageInputs,
        });

        setMessages((prev) => [
          ...prev,
          {
            id: `ast-${Date.now()}`,
            role: 'assistant',
            text: toCleanPlainText(res.text),
          },
        ]);

        if (speakReply || inputModeRef.current === 'voice') {
          speakSpanishReply(res.text);
        }
      } catch (err) {
        const isMissing = err instanceof GeminiError && err.code === 'MISSING_KEY';
        const errMsg = isMissing
          ? 'Todavía falta configurar la clave VITE_GEMINI_API_KEY en el archivo .env para responder preguntas con IA.'
          : 'No pude obtener respuesta en este momento tras probar los modelos disponibles. Probá reformular tu pregunta en unos segundos.';

        setMessages((prev) => [
          ...prev,
          {
            id: `err-${Date.now()}`,
            role: 'assistant',
            text: errMsg,
            error: true,
          },
        ]);
      } finally {
        setIsSending(false);
      }
    },
    [guiaData],
  );

  const handleTextSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (isSending) return;
    const clean = textDraft.trim();
    if (!clean && pendingImages.length === 0) return;
    const imgs = [...pendingImages];
    setTextDraft('');
    setPendingImages([]);
    void sendQuestionToAI(clean, imgs, false);
  };

  const handleFilesSelected = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const converted = await Promise.all(Array.from(files).slice(0, 4).map(readFileAsAttachment));
    const valid = converted.filter((x): x is FloatingAttachment => x !== null);
    if (valid.length > 0) {
      setPendingImages((prev) => [...prev, ...valid].slice(0, 4));
    }
  };

  const handleFileInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    void handleFilesSelected(e.target.files);
    e.target.value = '';
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDraggingImage(false);
    void handleFilesSelected(e.dataTransfer.files);
  };

  const startVoiceListening = useCallback(async () => {
    const Ctor = getSpeechRecognitionCtor();

    // Desbloquear audio TTS en móviles iOS/Android dentro del gesto táctil del usuario
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        const unlock = new SpeechSynthesisUtterance('');
        unlock.volume = 0;
        window.speechSynthesis.speak(unlock);
      } catch {
        // ignore unlock errors
      }
    }

    // Solicitar permiso explícito del micrófono en dispositivos móviles antes de abrir SpeechRecognition
    if (typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        stream.getTracks().forEach((track) => track.stop());
      } catch (permErr) {
        const errName = permErr instanceof Error ? permErr.name : '';
        const denied = errName === 'NotAllowedError' || errName === 'PermissionDeniedError';
        setMicWarning(true);
        setMicEnabled(false);
        setMessages((prev) => [
          ...prev,
          {
            id: `mic-perm-${Date.now()}`,
            role: 'assistant',
            text: denied
              ? 'El navegador bloqueó el permiso del micrófono. Tocá el ícono del candado o configuración junto a la URL en tu celular, permití "Micrófono" y volvé a tocar el botón de voz (o seguí escribiendo por chat).'
              : 'No se detectó micrófono disponible o estás accediendo sin HTTPS seguro. Podés usar el chat escrito sin problema.',
            error: true,
          },
        ]);
        return;
      }
    }

    if (!Ctor) {
      setMicWarning(true);
      setMicEnabled(false);
      setMessages((prev) => [
        ...prev,
        {
          id: `mic-nosupp-${Date.now()}`,
          role: 'assistant',
          text: 'Tu navegador móvil no soporta dictado directo en voz web; podés usar el dictado del teclado del celular en el campo "Pregunta lo que sea...".',
          error: true,
        },
      ]);
      return;
    }

    stopRecognition();
    try {
      const recog = new Ctor();
      recog.lang = 'es-AR';
      recog.continuous = true;
      recog.interimResults = true;

      recog.onresult = (event) => {
        let interim = '';
        let finalText = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const piece = event.results[i][0]?.transcript || '';
          if (event.results[i].isFinal) {
            finalText += `${piece} `;
          } else {
            interim += piece;
          }
        }
        setInterimTranscript(interim.trim());
        if (finalText.trim()) {
          setInterimTranscript('');
          void sendQuestionToAI(finalText.trim(), [], true);
        }
      };

      recog.onerror = (ev) => {
        setMicWarning(true);
        setMicEnabled(false);
        if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
          setMessages((prev) => [
            ...prev,
            {
              id: `mic-err-${Date.now()}`,
              role: 'assistant',
              text: 'Habilitá el permiso de micrófono en la configuración del navegador de tu celular para usar el modo voz.',
              error: true,
            },
          ]);
        }
      };

      recog.onend = () => {
        setMicEnabled(false);
      };

      recognitionRef.current = recog;
      recog.start();
      setMicWarning(false);
      setMicEnabled(true);
    } catch {
      setMicWarning(true);
      setMicEnabled(false);
    }
  }, [sendQuestionToAI, stopRecognition]);

  const toggleMic = () => {
    if (micEnabled) {
      stopRecognition();
    } else {
      void startVoiceListening();
    }
  };

  const switchToVoiceModeAndListen = () => {
    setInputMode('voice');
    setMoreMenuOpen(false);
    void startVoiceListening();
  };

  const switchToTextMode = () => {
    stopRecognition();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setMoreMenuOpen(false);
    setInputMode('text');
  };

  const handlePinOrPip = async () => {
    if (pipContainer && pipWindowRef.current && !pipWindowRef.current.closed) {
      pipWindowRef.current.close();
      setPipContainer(null);
      setIsPinned(false);
      return;
    }

    const pipApi = getDocumentPipApi();
    if (pipApi) {
      try {
        const pipWin = await pipApi.requestWindow({ width: 412, height: 536 });
        pipWindowRef.current = pipWin;
        document.querySelectorAll('link[rel="stylesheet"], style').forEach((el) => {
          pipWin.document.head.appendChild(el.cloneNode(true));
        });
        pipWin.document.body.style.margin = '0';
        pipWin.document.body.style.background = '#131314';
        const mount = pipWin.document.createElement('div');
        mount.style.width = '100%';
        mount.style.height = '100vh';
        pipWin.document.body.appendChild(mount);
        pipWin.addEventListener('pagehide', () => {
          setPipContainer(null);
          setIsPinned(false);
          pipWindowRef.current = null;
        });
        setPipContainer(mount);
        setIsPinned(true);
        return;
      } catch {
        // Fallback a fijar posición en pantalla
      }
    }

    setIsPinned((prev) => {
      const next = !prev;
      if (next) setDragOffset({ x: 0, y: 0 });
      return next;
    });
  };

  const handleHeaderMouseDown = (e: ReactMouseEvent<HTMLDivElement>) => {
    if (isPinned || pipContainer) return;
    if ((e.target as HTMLElement).closest('button')) return;
    dragStateRef.current = {
      dragging: true,
      startX: e.clientX,
      startY: e.clientY,
      origX: dragOffset.x,
      origY: dragOffset.y,
    };
  };

  const isInPip = pipContainer !== null;
  const effectiveMinimized = !isInPip && isMinimized;
  const hasSubmitContent = textDraft.trim().length > 0 || pendingImages.length > 0;

  const dialogNode = (
    <div
      role="dialog"
      aria-label="Inteligencia Artificial"
      aria-modal={false}
      onDragOver={(e) => {
        e.preventDefault();
        if (!effectiveMinimized) setIsDraggingImage(true);
      }}
      onDragLeave={() => setIsDraggingImage(false)}
      onDrop={handleDrop}
      className={
        isInPip
          ? 'relative w-full h-full bg-[#131314] flex flex-col overflow-hidden select-none'
          : `fixed z-[20050] flex flex-col rounded-[8px] border-0 shadow-[0_8px_24px_rgba(0,0,0,0.42)] overflow-hidden select-none inset-x-[12px] mx-auto w-auto max-w-[436px] bottom-[calc(12px+env(safe-area-inset-bottom,0px))] sm:inset-x-auto sm:mx-0 sm:right-[20px] sm:bottom-[20px] sm:w-[412px] ${
              effectiveMinimized
                ? 'h-[34px] bg-[#303030]'
                : 'h-[min(548px,calc(100dvh-76px))] sm:h-[min(536px,calc(100vh-32px))] bg-[#131314]'
            }`
      }
      style={
        isInPip
          ? {
              width: '100%',
              height: '100%',
              fontFamily: FONT_STACK,
              fontWeight: 450,
              fontFeatureSettings: '"calt" 0',
            }
          : {
              transform:
                dragOffset.x !== 0 || dragOffset.y !== 0
                  ? `translate3d(${dragOffset.x}px, ${dragOffset.y}px, 0)`
                  : undefined,
              contain: 'layout style paint',
              fontFamily: FONT_STACK,
              fontWeight: 450,
              fontFeatureSettings: '"calt" 0',
            }
      }
    >
      <input
        ref={fileInputRef}
        accept="image/*"
        multiple
        onChange={handleFileInputChange}
        className="hidden"
        type="file"
      />

      {!isInPip && (
        <div
          onMouseDown={handleHeaderMouseDown}
          onDoubleClick={() => {
            if (Date.now() - titleExpandedAtRef.current < 500) return;
            setMoreMenuOpen(false);
            setIsMinimized((prev) => !prev);
          }}
          className={`h-[34px] px-[10px] flex items-center justify-between shrink-0 cursor-grab active:cursor-grabbing ${
            effectiveMinimized ? 'bg-[#303030]' : 'bg-[#202124]'
          }`}
        >
          <div
            onMouseDown={(event) => {
              titlePressRef.current = { x: event.clientX, y: event.clientY };
            }}
            onClick={(event) => {
              if (!effectiveMinimized) return;
              const press = titlePressRef.current;
              const moved = press
                ? Math.abs(event.clientX - press.x) > 4 || Math.abs(event.clientY - press.y) > 4
                : false;
              if (moved) return;
              titleExpandedAtRef.current = Date.now();
              setIsMinimized(false);
            }}
            onDoubleClick={(event) => {
              if (Date.now() - titleExpandedAtRef.current < 500) {
                event.stopPropagation();
              }
            }}
            title={effectiveMinimized ? 'Desplegar' : undefined}
            className={`flex items-center gap-[8px] min-w-0 ${effectiveMinimized ? 'cursor-pointer' : ''}`}
          >
            <span className="text-[12.5px] font-[450] text-[#E3E3E3] tracking-[0.005em] truncate">
              Inteligencia Artificial
            </span>
          </div>

          <div className="flex items-center gap-[6px] shrink-0">
            {!effectiveMinimized && (
              <div className="relative flex items-center group">
                <button
                  type="button"
                  aria-label="Fijar en pantalla"
                  onClick={() => {
                    void handlePinOrPip();
                  }}
                  className={`border-0 p-[3px] rounded-[4px] flex items-center justify-center cursor-pointer ${
                    isPinned
                      ? 'bg-[#333537] text-[#A8C7FA]'
                      : 'bg-[#202124] text-[#E3E3E3] hover:bg-[#333537]'
                  }`}
                >
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 16 16"
                    aria-hidden="true"
                    className="w-[16px] h-[16px] block shrink-0"
                    fill="none"
                  >
                    <path
                      fill="currentColor"
                      d="M7 13H13V3H3V9H1V3A2 2 0 0 1 3 1H13A2 2 0 0 1 15 3V13A2 2 0 0 1 13 15H7Z"
                    />
                    <path
                      d="M8 5V8H11M8 8L11 5"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    <rect x="1" y="10" width="5" height="5" rx="1" fill="currentColor" />
                  </svg>
                </button>
                <div
                  role="tooltip"
                  className="pointer-events-none opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity duration-150 absolute top-full right-0 mt-[6px] z-30 whitespace-nowrap border-0 rounded-full bg-[#333537] px-[10px] py-[4px] text-[11px] leading-[14px] font-[450] text-white shadow-[0_4px_12px_rgba(0,0,0,0.45)]"
                >
                  Fijar en pantalla
                </div>
              </div>
            )}

            {effectiveMinimized ? (
              <button
                type="button"
                title="Maximizar"
                aria-label="Maximizar Inteligencia Artificial"
                onClick={() => setIsMinimized(false)}
                className="border-0 bg-[#303030] p-[3px] rounded-[4px] text-[#E3E3E3] hover:bg-[#424242] flex items-center justify-center cursor-pointer"
              >
                <svg
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                  className="w-[16px] h-[16px]"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="3"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 15l6-6 6 6" />
                </svg>
              </button>
            ) : (
              <button
                type="button"
                title="Minimizar"
                aria-label="Minimizar Inteligencia Artificial"
                onClick={() => {
                  setMoreMenuOpen(false);
                  setIsMinimized(true);
                }}
                className="border-0 bg-[#202124] p-[3px] rounded-[4px] text-[#E3E3E3] hover:bg-[#333537] flex items-center justify-center cursor-pointer"
              >
                <svg
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                  className="w-[16px] h-[16px]"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="3"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            )}
          </div>
        </div>
      )}

      {!effectiveMinimized && (
        <>
          {isDraggingImage && (
            <div className="pointer-events-none absolute inset-x-0 top-[34px] bottom-0 z-20 flex items-center justify-center bg-[#131314]/85 border-2 border-dashed border-[#A8C7FA] m-2 rounded-[10px] text-[12.5px] text-[#A8C7FA]">
              Soltá una imagen del apunte para consultarla
            </div>
          )}

          <div className="mx-[10px] mt-[8px] rounded-[12px] bg-[#131314] flex flex-1 min-h-0 flex-col overflow-hidden">
            <div className="flex-1 overflow-y-auto px-[12px] py-[12px] flex flex-col gap-[12px] select-text">
              {messages.map((item) =>
                item.role === 'user' ? (
                  <div
                    key={item.id}
                    className="self-end max-w-[85%] flex flex-col items-end gap-[6px]"
                  >
                    {item.images && item.images.length > 0 && (
                      <div className="flex flex-wrap justify-end gap-1.5">
                        {item.images.map((img) => (
                          <img
                            key={img.id}
                            src={img.previewUrl}
                            alt={img.name}
                            className="h-[68px] w-[68px] rounded-[8px] object-cover border border-[#333537]"
                          />
                        ))}
                      </div>
                    )}
                    {item.text && (
                      <div className="rounded-[16px] rounded-tr-[4px] bg-[#F0F4F9] px-[12px] py-[7px] text-[12.5px] leading-[1.45] text-[#303030] whitespace-pre-wrap">
                        {item.text}
                      </div>
                    )}
                  </div>
                ) : (
                  <div key={item.id} className="flex flex-col gap-[6px]">
                    <div
                      className={`text-[12.5px] leading-[1.55] whitespace-pre-wrap ${
                        item.error ? 'text-[#f6aea9]' : 'text-[#CECECE]'
                      }`}
                    >
                      {item.text}
                    </div>
                  </div>
                ),
              )}

              {micEnabled && interimTranscript && (
                <div className="self-end max-w-[85%] rounded-[16px] rounded-tr-[4px] bg-[#F0F4F9]/90 px-[12px] py-[7px] text-[12.5px] leading-[1.45] text-[#303030] whitespace-pre-wrap">
                  {interimTranscript}
                </div>
              )}

              {isSending && (
                <div className="text-[12px] text-[#9AA0A6] flex items-center gap-2">
                  <span className="inline-block w-1.5 h-1.5 rounded-full bg-[#A8C7FA] animate-pulse" />
                  <span>Buscando en los apuntes…</span>
                </div>
              )}

              <div ref={threadEndRef} />
            </div>
          </div>

          {pendingImages.length > 0 && (
            <div className="px-[12px] pt-[6px] bg-[#131314] shrink-0 flex flex-wrap gap-1.5">
              {pendingImages.map((img) => (
                <div key={img.id} className="relative">
                  <img
                    src={img.previewUrl}
                    alt={img.name}
                    className="h-[44px] w-[44px] rounded-[6px] object-cover border border-[#333537]"
                  />
                  <button
                    type="button"
                    aria-label="Quitar imagen"
                    onClick={() =>
                      setPendingImages((prev) => prev.filter((x) => x.id !== img.id))
                    }
                    className="absolute -top-1 -right-1 h-4 w-4 rounded-full bg-[#202124] border border-[#333537] text-white text-[10px] leading-none flex items-center justify-center cursor-pointer"
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
          )}

          <div
            className={`px-[12px] pt-[10px] pb-[14px] flex bg-[#131314] relative shrink-0 ${
              inputMode === 'text'
                ? 'items-end gap-[8px]'
                : 'items-center justify-center gap-[10px]'
            }`}
          >
            {inputMode === 'text' ? (
              <>
                <form
                  role="region"
                  aria-label="Enviar consulta"
                  onSubmit={handleTextSubmit}
                  className="pointer-events-auto relative flex h-[42px] w-full min-w-0 items-center justify-between gap-1.5 rounded-full border-0 bg-[#333537] pl-4 pr-[6px]"
                >
                  <input
                    aria-label="Pregunta lo que sea..."
                    placeholder="Pregunta lo que sea..."
                    className="w-full border-0 bg-transparent font-[inherit] focus:outline-none pr-2 text-[13px] text-white placeholder:text-[#9AA0A6]"
                    type="text"
                    value={textDraft}
                    onChange={(e) => setTextDraft(e.target.value)}
                  />
                  <div className="flex shrink-0 items-center gap-1.5 text-[#C4C7C5]">
                    <button
                      type="button"
                      aria-label="Agregar archivos y más"
                      title="Agregar archivos y más"
                      onClick={() => fileInputRef.current?.click()}
                      className="flex cursor-pointer items-center justify-center rounded-full border-0 p-0 select-none h-[30px] w-[30px] bg-[#333537] text-[#C4C7C5] hover:bg-[#414346] hover:text-white"
                    >
                      <svg
                        width="16"
                        height="16"
                        viewBox="0 0 16 16"
                        aria-hidden="true"
                        className="block h-[16px] w-[16px]"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                      >
                        <path d="M8 4V12M4 8H12" />
                      </svg>
                    </button>

                    {hasSubmitContent && (
                      <button
                        type="submit"
                        disabled={isSending}
                        aria-label="Enviar mensaje"
                        title="Enviar mensaje"
                        className="flex shrink-0 items-center justify-center rounded-full border-0 p-0 shadow-sm select-none h-[30px] w-[30px] cursor-pointer bg-[#A8C7FA] text-[#041E49] hover:bg-[#B8D2FB] disabled:opacity-50"
                      >
                        <svg
                          width="16"
                          height="16"
                          viewBox="0 0 16 16"
                          aria-hidden="true"
                          className="block h-[16px] w-[16px]"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        >
                          <path d="M8 12V4M4 8L8 4L12 8" />
                        </svg>
                      </button>
                    )}
                  </div>
                </form>

                <button
                  type="button"
                  aria-label="Activar modo voz"
                  title="Activar modo voz"
                  onClick={switchToVoiceModeAndListen}
                  className="relative border-0 w-[42px] h-[42px] rounded-full flex items-center justify-center cursor-pointer shrink-0 bg-[#333537] text-white hover:bg-[#414346]"
                >
                  <svg viewBox="0 0 24 24" aria-hidden="true" className="w-[22px] h-[22px]" fill="currentColor">
                    <path d="M12 14c1.66 0 3-1.34 3-3V5c0-1.66-1.34-3-3-3S9 3.34 9 5v6c0 1.66 1.34 3 3 3zm5.3-3c0 3-2.54 5.1-5.3 5.1S6.7 14 6.7 11H5c0 3.41 2.72 6.23 6 6.72V21h2v-3.28c3.28-.48 6-3.3 6-6.72h-1.7z" />
                  </svg>
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  aria-label={micEnabled ? 'Silenciar micrófono' : 'Activar micrófono'}
                  aria-pressed={micEnabled}
                  onClick={toggleMic}
                  className={`relative border-0 w-[56px] h-[42px] rounded-full flex items-center justify-center cursor-pointer ${
                    micEnabled
                      ? 'bg-[#A8C7FA] text-[#041E49] hover:bg-[#B8D2FB]'
                      : 'bg-[#333537] text-white hover:bg-[#414346]'
                  }`}
                >
                  <svg viewBox="0 0 24 24" aria-hidden="true" className="w-[24px] h-[24px]" fill="currentColor">
                    <path d="M12 14c1.66 0 3-1.34 3-3V5c0-1.66-1.34-3-3-3S9 3.34 9 5v6c0 1.66 1.34 3 3 3zm5.3-3c0 3-2.54 5.1-5.3 5.1S6.7 14 6.7 11H5c0 3.41 2.72 6.23 6 6.72V21h2v-3.28c3.28-.48 6-3.3 6-6.72h-1.7z" />
                  </svg>
                  {micWarning && !micEnabled && (
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      viewBox="0 0 12 16"
                      aria-hidden="true"
                      className="pointer-events-none absolute -top-[3px] -right-[1px] w-[12px] h-[16px]"
                    >
                      <path
                        fill="#fbbc04"
                        d="M6,0h0c3.3,0,6,2.7,6,6v4c0,3.3-2.7,6-6,6h0c-3.3,0-6-2.7-6-6v-4C0,2.7,2.7,0,6,0Z"
                      />
                      <path fill="#131314" d="M5,9V3h2v6h-2ZM5,13v-2h2v2h-2Z" />
                    </svg>
                  )}
                </button>

                <button
                  type="button"
                  aria-label="Más opciones de reunión"
                  aria-expanded={moreMenuOpen}
                  onClick={() => setMoreMenuOpen((prev) => !prev)}
                  className="border-0 w-[42px] h-[42px] rounded-full bg-[#333537] text-white hover:bg-[#414346] flex items-center justify-center cursor-pointer"
                >
                  <svg viewBox="0 0 20 20" aria-hidden="true" className="w-[20px] h-[20px]" fill="currentColor">
                    <path d="M10 6c-1.103 0-2-.897-2-2s.897-2 2-2 2 .897 2 2-.897 2-2 2zm0 2c1.103 0 2 .897 2 2s-.897 2-2 2-2-.897-2-2 .897-2 2-2zm0 6c1.103 0 2 .897 2 2s-.897 2-2 2-2-.897-2-2 .897-2 2-2z" />
                  </svg>
                </button>

                <button
                  type="button"
                  title="Finalizar llamada y pasar a chat"
                  aria-label="Finalizar llamada y pasar a chat"
                  onClick={switchToTextMode}
                  className="border-0 w-[56px] h-[42px] rounded-full bg-[#DC362E] hover:bg-[#E24840] text-white flex items-center justify-center cursor-pointer"
                >
                  <svg
                    viewBox="0 0 20 20"
                    aria-hidden="true"
                    fill="currentColor"
                    style={{ width: '20px', height: '20px', transform: 'rotate(135deg)', marginTop: '4px' }}
                  >
                    <path d="m7.876 6.976-.534-2.67a1.5 1.5 0 0 0-1.471-1.206h-3.233c-.86 0-1.576.727-1.537 1.586.461 10.161 5.499 14.025 14.415 14.413.859.037 1.584-.676 1.584-1.535v-3.235a1.5 1.5 0 0 0-1.206-1.471l-2.67-.534a1.5 1.5 0 0 0-1.636.8l-.488.975c-2 0-5-3-5-5l.975-.488c.606-.302.934-.972.801-1.635z" />
                  </svg>
                </button>
              </>
            )}

            {moreMenuOpen && (
              <div className="absolute left-1/2 -translate-x-1/2 bottom-[62px] w-[224px] rounded-[12px] border-0 bg-[#333537] shadow-[0_8px_24px_rgba(0,0,0,0.45)] p-[4px] z-[10] flex flex-col gap-[2px]">
                <button
                  type="button"
                  onClick={switchToTextMode}
                  className="border-0 w-full text-left px-[10px] py-[8px] rounded-[8px] bg-[#333537] hover:bg-[#414346] text-white text-[12.5px] cursor-pointer"
                >
                  Escribir mensaje
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMoreMenuOpen(false);
                    fileInputRef.current?.click();
                  }}
                  className="border-0 w-full text-left px-[10px] py-[8px] rounded-[8px] bg-[#333537] hover:bg-[#414346] text-white text-[12.5px] cursor-pointer"
                >
                  Subir imagen
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMessages([WELCOME_MSG]);
                    setMoreMenuOpen(false);
                  }}
                  className="border-0 w-full text-left px-[10px] py-[8px] rounded-[8px] bg-[#333537] hover:bg-[#414346] text-white text-[12.5px] cursor-pointer"
                >
                  Limpiar conversación
                </button>
              </div>
            )}

            {!isInPip && (
              <svg
                viewBox="0 0 12 12"
                aria-hidden="true"
                className="pointer-events-none absolute left-[4px] bottom-[4px] w-[12px] h-[12px] text-[#747775]"
                fill="none"
              >
                <line x1="2" y1="3" x2="9" y2="10" stroke="currentColor" strokeWidth="1" strokeLinecap="round" />
                <line x1="2" y1="7" x2="5" y2="10" stroke="currentColor" strokeWidth="1" strokeLinecap="round" />
              </svg>
            )}
          </div>
        </>
      )}
    </div>
  );

  return createPortal(dialogNode, pipContainer ?? document.body);
}
