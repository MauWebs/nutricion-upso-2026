export interface TablaDatos {
  titulo?: string;
  columnas: string[];
  filas: string[][];
}

export type VarianteCaja =
  | 'entender'
  | 'importa'
  | 'central'
  | 'retener'
  | 'alarma'
  | 'etapa'
  | 'nota';

export interface BloqueTema {
  tipo: 'parrafo' | 'lista' | 'caja' | 'subtitulo';
  titulo?: string;
  varianteCaja?: VarianteCaja;
  texto?: string;
  items?: string[];
}

export interface Tema {
  id: string;
  unidadId: string;
  titulo: string;
  temaPadre: string | null;
  esSubtema: boolean;
  paginas: string;
  contenido: string;
  puntos_clave: string[];
  bloques: BloqueTema[];
  tablas: TablaDatos[];
}

export interface Unidad {
  id: string;
  numero: string;
  titulo: string;
  color: string;
  objetivos: string[];
  ideas_clave: string[];
  para_recordar: string[];
  cierre: string;
  temas: Tema[];
}

export interface GuiaNutricionData {
  materia: string;
  carrera: string;
  ciclo: string;
  profesores: {
    titular: string;
    auxiliar: string;
  };
  introduccion: {
    titulo: string;
    parrafos: string[];
    notaImportante: string[];
  };
  unidades: Unidad[];
}

export type TabId = 'temario' | 'chat' | 'examen' | 'flashcards';

export interface PreguntaExamen {
  id: number;
  tipo: 'conceptual' | 'caso_clinico';
  enunciado: string;
  opciones: string[];
  indiceCorrecto: number;
  explicacion: string;
  cita: string;
}

export interface FlashcardItem {
  id: number;
  frente: string;
  dorso: string;
  categoria: string;
  cita: string;
}

export interface ChatMensaje {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  fuentes?: Array<{ unidadId: string; temaTitulo: string; paginas: string }>;
  error?: boolean;
}
