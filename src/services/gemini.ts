import type { ChatMensaje, FlashcardItem, PreguntaExamen, Tema, Unidad } from '../types/nutricion';
import { buildUnitContextForGeneration } from '../utils/search';

export const GEMINI_MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-flash-lite-latest',
  'gemini-3-flash-preview',
  'gemini-3.8-flash',
  'gemini-3.5-flash',
  'gemini-flash-latest',
  'gemini-3.1-flash-lite',
  'gemini-3.1-flash-lite-preview',
  'gemini-3.7-flash',
  'gemini-3.6-flash',
  'gemini-3.1-pro-preview',
  'gemini-pro-latest',
  'gemma-4-31b-it',
  'gemma-4-26b-a4b-it',
] as const;

export type GeminiModel = (typeof GEMINI_MODELS)[number];

export const STRICT_SYSTEM_PROMPT =
  'Sos un tutor de estudio de Nutrición para Enfermería (UPSO 2026). Respondé SIEMPRE en español rioplatense claro, priorizando el material provisto de la cátedra y citando la unidad o tema. Formateá siempre las respuestas para lectura rápida: usá encabezados Markdown (`#`, `##`, `###`), listas claras con guiones (`- `) y resaltá valores clave, siglas, fórmulas o términos centrales entre comillas invertidas como `50–60%`, `PCR` o `LATCH < 9`.';

export class GeminiError extends Error {
  status?: number;
  code?: string;
  constructor(message: string, status?: number, code?: string) {
    super(message);
    this.name = 'GeminiError';
    this.status = status;
    this.code = code;
  }
}

function getApiKey(): string {
  const key = import.meta.env.VITE_GEMINI_API_KEY;
  return typeof key === 'string' ? key.trim() : '';
}

export type GeminiContentPart =
  | { text: string }
  | { inlineData: { mimeType: string; data: string } };

interface GeminiContent {
  role: 'user' | 'model';
  parts: GeminiContentPart[];
}

export interface ChatImageInput {
  mimeType: string;
  base64Data: string;
}

interface CallGeminiOptions {
  contents: GeminiContent[];
  systemInstruction?: string;
  temperature?: number;
  responseMimeType?: 'text/plain' | 'application/json';
  responseSchema?: Record<string, unknown>;
}

export interface GeminiResult {
  text: string;
  modelUsed: GeminiModel;
  fallbackUsed: boolean;
  attemptedModels: GeminiModel[];
}

function shouldFallbackToNextModel(
  status: number,
  errStatus?: string,
  errMessage?: string,
): boolean {
  if (
    status === 404 ||
    status === 408 ||
    status === 429 ||
    status === 500 ||
    status === 502 ||
    status === 503 ||
    status === 504
  ) {
    return true;
  }
  const hay = `${errStatus || ''} ${errMessage || ''}`.toUpperCase();
  return (
    hay.includes('RESOURCE_EXHAUSTED') ||
    hay.includes('OVERLOADED') ||
    hay.includes('UNAVAILABLE') ||
    hay.includes('RATE_LIMIT') ||
    hay.includes('QUOTA') ||
    hay.includes('EXHAUSTED') ||
    hay.includes('LIMIT') ||
    hay.includes('TOO MANY REQUESTS') ||
    hay.includes('HIGH DEMAND') ||
    hay.includes('NOT_FOUND') ||
    hay.includes('MODEL') ||
    hay.includes('DEADLINE')
  );
}

function isInvalidKeyError(status: number, errMessage?: string): boolean {
  const msg = (errMessage || '').toUpperCase();
  if (status === 401) return true;
  if (
    status === 403 &&
    (msg.includes('API_KEY') || msg.includes('API KEY') || msg.includes('PERMISSION'))
  ) {
    return true;
  }
  return status === 400 && (msg.includes('API_KEY') || msg.includes('API KEY'));
}

function buildPayloadForModel(
  model: GeminiModel,
  options: CallGeminiOptions,
): Record<string, unknown> {
  const sysText = options.systemInstruction || STRICT_SYSTEM_PROMPT;
  const isGemma = model.startsWith('gemma-');

  if (isGemma) {
    // Gemma ignora systemInstruction nativo y responseSchema en algunos endpoints: inyectamos contexto en el primer turno
    const gemmaContents: GeminiContent[] = options.contents.map((c, idx) => {
      if (idx === 0 && c.role === 'user') {
        return {
          role: 'user',
          parts: [{ text: `${sysText}\n\n` }, ...c.parts],
        };
      }
      return c;
    });
    return {
      contents: gemmaContents,
      generationConfig: {
        temperature: options.temperature ?? 0.3,
      },
    };
  }

  return {
    systemInstruction: {
      parts: [{ text: sysText }],
    },
    contents: options.contents,
    generationConfig: {
      temperature: options.temperature ?? 0.3,
      ...(options.responseMimeType ? { responseMimeType: options.responseMimeType } : {}),
      ...(options.responseSchema ? { responseSchema: options.responseSchema } : {}),
    },
  };
}

export async function callGeminiWithFallback(options: CallGeminiOptions): Promise<GeminiResult> {
  const apiKey = getApiKey();
  if (!apiKey) {
    throw new GeminiError(
      'El asistente de estudio con IA no está disponible en este momento.',
      401,
      'MISSING_KEY',
    );
  }

  const attemptedModels: GeminiModel[] = [];
  let lastFallbackError = false;

  for (let i = 0; i < GEMINI_MODELS.length; i++) {
    const model = GEMINI_MODELS[i];
    attemptedModels.push(model);

    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(
      apiKey,
    )}`;

    const body = buildPayloadForModel(model, options);

    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 12000);

    let response: Response;
    try {
      response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
    } catch {
      window.clearTimeout(timeoutId);
      lastFallbackError = true;
      continue;
    }
    window.clearTimeout(timeoutId);

    if (response.ok) {
      const json = (await response.json()) as {
        candidates?: Array<{
          content?: { parts?: Array<{ text?: string }> };
          finishReason?: string;
        }>;
      };
      const candidate = json.candidates?.[0];
      const text =
        candidate?.content?.parts
          ?.map((p) => p.text || '')
          .join('')
          .trim() || '';

      const badFinish =
        candidate?.finishReason === 'SAFETY' ||
        candidate?.finishReason === 'RECITATION' ||
        candidate?.finishReason === 'BLOCKLIST' ||
        candidate?.finishReason === 'PROHIBITED_CONTENT';

      if (!text || text.length < 2 || badFinish) {
        lastFallbackError = true;
        continue;
      }

      return {
        text,
        modelUsed: model,
        fallbackUsed: i > 0,
        attemptedModels,
      };
    }

    let errStatus = '';
    let errMessage = `Error HTTP ${response.status}`;
    try {
      const errJson = (await response.json()) as {
        error?: { status?: string; message?: string; code?: number };
      };
      errStatus = errJson.error?.status || '';
      errMessage = errJson.error?.message || errMessage;
    } catch {
      // Non-JSON error body
    }

    if (isInvalidKeyError(response.status, errMessage)) {
      throw new GeminiError(
        'El asistente de estudio con IA no está disponible en este momento.',
        response.status,
        'INVALID_KEY',
      );
    }

    if (shouldFallbackToNextModel(response.status, errStatus, errMessage)) {
      lastFallbackError = true;
      continue;
    }

    lastFallbackError = true;
    continue;
  }

  throw new GeminiError(
    lastFallbackError
      ? 'El asistente de estudio está con mucha demanda en este momento. Esperá unos segundos y volvé a intentar.'
      : 'No pudimos conectar con el asistente de estudio en este momento. Verificá tu conexión a internet.',
    429,
    'ALL_MODELS_EXHAUSTED',
  );
}

function stripJsonFences(raw: string): string {
  return raw
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
}

export async function summarizeTopicWithAI(
  unidad: Unidad,
  tema: Tema,
): Promise<GeminiResult> {
  const prompt = `Armá un resumen de estudio claro y práctico para enfermería sobre este tema del apunte.
Requisitos del formato:
- Incluí una explicación sencilla con palabras cotidianas (sin perder rigor clínico).
- Si el tema tiene clasificaciones, valores o comparaciones, armá una tabla o cuadro comparativo en Markdown bien ordenado.
- Cerrá con 3 a 4 puntos clave para el cuidado enfermero y citá explícitamente "${unidad.numero}: ${unidad.titulo}".

MATERIAL DEL APUNTE (${unidad.numero} — ${tema.titulo}, pág. ${tema.paginas}):
${tema.contenido}`;

  return callGeminiWithFallback({
    systemInstruction: STRICT_SYSTEM_PROMPT,
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    temperature: 0.25,
  });
}

export async function askTutorChat(params: {
  question: string;
  history: ChatMensaje[];
  contextText: string;
  scopeLabel: string;
  images?: ChatImageInput[];
}): Promise<GeminiResult> {
  const systemWithContext = `${STRICT_SYSTEM_PROMPT}

Ámbito actual de lectura: ${params.scopeLabel}.
Reglas de respuesta:
1. Respondé de forma directa, clara y completa exactamente lo que pregunta la estudiante sobre el texto o el tema de Nutrición UPSO.
2. Estructurá siempre con estética editorial muy limpia y aireada: arrancá con un título grande (#), separá bloques con subtítulos (## y ###), dejá líneas en blanco entre cada párrafo y cada sección, mantené párrafos cortos (máximo 2–3 renglones), usá listas con guiones (-) para enumerar puntos, separadores (---) si dividís temas grandes, y resaltá cifras/siglas/palabras clave con comillas invertidas (\`0,8 a 1 g/kg/día\`, \`Ley 27.642\`, \`Bristol 3–4\`).
3. Basate prioritariamente en el material de la cátedra provisto abajo y citá la unidad o tema cuando corresponda.
4. Si pregunta algo que no aparece literal en los fragmentos de abajo pero es conocimiento básico de enfermería/nutrición necesario para que entienda su duda, explicale con claridad indicando qué parte está en el apunte y qué parte es explicación de apoyo, sin inventar cifras falsas ni esquivar su pregunta.

--- MATERIAL DE LA CÁTEDRA PROVISTO ---
${params.contextText}
--- FIN DEL MATERIAL ---`;

  const recentHistory: GeminiContent[] = params.history
    .filter((m) => !m.error && m.text.trim())
    .slice(-8)
    .map((m) => ({
      role: m.role === 'user' ? 'user' : 'model',
      parts: [{ text: m.text }],
    }));

  const currentParts: GeminiContentPart[] = [];
  if (params.question.trim()) {
    currentParts.push({ text: params.question.trim() });
  } else if (params.images && params.images.length > 0) {
    currentParts.push({
      text: 'Analizá la imagen adjunta y explicala en relación con el programa de Nutrición para Enfermería UPSO.',
    });
  }

  params.images?.forEach((img) => {
    currentParts.push({
      inlineData: { mimeType: img.mimeType, data: img.base64Data },
    });
  });

  recentHistory.push({
    role: 'user',
    parts: currentParts,
  });

  return callGeminiWithFallback({
    systemInstruction: systemWithContext,
    contents: recentHistory,
    temperature: 0.3,
  });
}

export async function generateExamQuestions(params: {
  unidad: Unidad;
  cantidad: 5 | 10;
}): Promise<{ preguntas: PreguntaExamen[] }> {
  const context = buildUnitContextForGeneration(params.unidad);
  const casosMin = params.cantidad === 10 ? 4 : 2;

  const prompt = `Generá exactamente ${params.cantidad} preguntas multiple choice basadas ÚNICAMENTE en el material de ${params.unidad.numero} (${params.unidad.titulo}) provisto abajo.
Reglas:
1. Incluí al menos ${casosMin} casos clínicos cortos reales de enfermería (ej. guardia, internación, consultorio de APS, control domiciliario) y el resto conceptuales/valores clave.
2. Cada pregunta debe tener 4 opciones claras y plausibles, con una sola respuesta correcta (indiceCorrecto entre 0 y 3).
3. En "explicacion", justificá por qué la correcta es correcta y por qué las demás no corresponden, basándote fielmente en el apunte.
4. En "cita", indicá la unidad y el tema exacto del apunte (ej. "${params.unidad.numero} — Nombre del tema").

MATERIAL DE LA CÁTEDRA:
${context}`;

  const schema = {
    type: 'OBJECT',
    properties: {
      preguntas: {
        type: 'ARRAY',
        items: {
          type: 'OBJECT',
          properties: {
            id: { type: 'INTEGER' },
            tipo: { type: 'STRING', enum: ['conceptual', 'caso_clinico'] },
            enunciado: { type: 'STRING' },
            opciones: {
              type: 'ARRAY',
              items: { type: 'STRING' },
            },
            indiceCorrecto: { type: 'INTEGER' },
            explicacion: { type: 'STRING' },
            cita: { type: 'STRING' },
          },
          required: ['id', 'tipo', 'enunciado', 'opciones', 'indiceCorrecto', 'explicacion', 'cita'],
        },
      },
    },
    required: ['preguntas'],
  };

  const res = await callGeminiWithFallback({
    systemInstruction: STRICT_SYSTEM_PROMPT,
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    temperature: 0.3,
    responseMimeType: 'application/json',
    responseSchema: schema,
  });

  let parsed: { preguntas?: PreguntaExamen[] };
  try {
    parsed = JSON.parse(stripJsonFences(res.text)) as { preguntas?: PreguntaExamen[] };
  } catch {
    throw new GeminiError('No pudimos interpretar las preguntas generadas. Probá generar el examen de nuevo.');
  }

  const valid = (parsed.preguntas || [])
    .filter(
      (q) =>
        q &&
        typeof q.enunciado === 'string' &&
        Array.isArray(q.opciones) &&
        q.opciones.length >= 2 &&
        typeof q.indiceCorrecto === 'number',
    )
    .slice(0, params.cantidad)
    .map((q, idx) => ({
      id: idx + 1,
      tipo: q.tipo === 'caso_clinico' ? ('caso_clinico' as const) : ('conceptual' as const),
      enunciado: q.enunciado,
      opciones: q.opciones.slice(0, 4),
      indiceCorrecto: Math.min(Math.max(0, Math.round(q.indiceCorrecto)), q.opciones.length - 1),
      explicacion: q.explicacion || 'Revisá el apartado correspondiente del apunte.',
      cita: q.cita || `${params.unidad.numero}: ${params.unidad.titulo}`,
    }));

  if (valid.length === 0) {
    throw new GeminiError('No se generaron preguntas válidas. Intentá nuevamente.');
  }

  return {
    preguntas: valid,
  };
}

export async function generateFlashcards(params: {
  unidad: Unidad;
}): Promise<{ cards: FlashcardItem[] }> {
  const context = buildUnitContextForGeneration(params.unidad);

  const prompt = `Generá exactamente 8 flashcards de estudio para repasar lo más importante de ${params.unidad.numero} (${params.unidad.titulo}) usando SOLO el material provisto.
Reglas:
1. Cada tarjeta tiene:
   - "frente": un concepto clave, sigla, escala, valor de referencia o ley (corto, directo, ideal para recordar en el celular).
   - "dorso": explicación breve, precisa y práctica para enfermería (2 a 4 oraciones o puntos concretos con los valores exactos del apunte).
   - "categoria": etiqueta corta (ej. "Escala", "Valor de referencia", "Ley", "Concepto", "Cuidado enfermero").
   - "cita": "${params.unidad.numero} — Nombre del tema".
2. Cubrí los temas centrales y los bloques "Para recordar" de la unidad.

MATERIAL DE LA CÁTEDRA:
${context}`;

  const schema = {
    type: 'OBJECT',
    properties: {
      flashcards: {
        type: 'ARRAY',
        items: {
          type: 'OBJECT',
          properties: {
            id: { type: 'INTEGER' },
            frente: { type: 'STRING' },
            dorso: { type: 'STRING' },
            categoria: { type: 'STRING' },
            cita: { type: 'STRING' },
          },
          required: ['id', 'frente', 'dorso', 'categoria', 'cita'],
        },
      },
    },
    required: ['flashcards'],
  };

  const res = await callGeminiWithFallback({
    systemInstruction: STRICT_SYSTEM_PROMPT,
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    temperature: 0.3,
    responseMimeType: 'application/json',
    responseSchema: schema,
  });

  let parsed: { flashcards?: FlashcardItem[] };
  try {
    parsed = JSON.parse(stripJsonFences(res.text)) as { flashcards?: FlashcardItem[] };
  } catch {
    throw new GeminiError('No pudimos interpretar las flashcards generadas. Probá nuevamente.');
  }

  const cards = (parsed.flashcards || [])
    .filter((c) => c && typeof c.frente === 'string' && typeof c.dorso === 'string')
    .slice(0, 8)
    .map((c, idx) => ({
      id: idx + 1,
      frente: c.frente,
      dorso: c.dorso,
      categoria: c.categoria || 'Concepto',
      cita: c.cita || `${params.unidad.numero}: ${params.unidad.titulo}`,
    }));

  if (cards.length === 0) {
    throw new GeminiError('No se generaron tarjetas válidas. Intentá nuevamente.');
  }

  return {
    cards,
  };
}
