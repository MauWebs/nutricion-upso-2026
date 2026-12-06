import rawUnidadesData from './unidades.json';
import type { GuiaNutricionData, Tema, Unidad } from '../types/nutricion';

export const GUIA_DATA = rawUnidadesData as unknown as GuiaNutricionData;

export interface AudioTrack {
  id: string;
  unit: string;
  title: string;
  notes: string[];
  script: string;
  estimatedSec: number;
}

export interface QuizQuestion {
  q: string;
  opts: string[];
  ans: number;
  exp: string;
}

export interface Flashcard {
  unit: string;
  q: string;
  a: string;
}

function buildTrackScript(u: Unidad): string {
  const parts: string[] = [
    `${u.numero}. ${u.titulo}.`,
    u.objetivos.length > 0 ? `Objetivos clave: ${u.objetivos.join(' ')}` : '',
    u.ideas_clave.length > 0 ? `Ideas principales: ${u.ideas_clave.join(' ')}` : '',
    u.para_recordar.length > 0
      ? `Puntos centrales para recordar en el parcial: ${u.para_recordar.join(' ')}`
      : '',
    u.cierre ? `Cierre clínico: ${u.cierre}` : '',
  ];
  return parts.filter(Boolean).join(' ');
}

export const TRACKS: AudioTrack[] = GUIA_DATA.unidades.map((u) => {
  const script = buildTrackScript(u);
  const estimatedSec = Math.max(45, Math.round(script.length / 14));
  return {
    id: `u-${u.id}`,
    unit: u.numero,
    title: u.titulo,
    notes: u.para_recordar,
    script,
    estimatedSec,
  };
});

export interface SummaryUnitItem {
  id: string;
  numero: string;
  title: string;
  sub: string;
  unidad: Unidad;
  temas: Tema[];
}

export const SUMMARIES: SummaryUnitItem[] = GUIA_DATA.unidades.map((u) => ({
  id: u.id,
  numero: u.numero,
  title: `${u.numero}: ${u.titulo}`,
  sub: `${u.temas.length} temas · ${u.ideas_clave[0] || ''}`,
  unidad: u,
  temas: u.temas,
}));

export const QUIZ_DATA: QuizQuestion[] = [
  {
    q: 'Según las leyes de Escudero, ¿cuál es la distribución porcentual de macronutrientes que corresponde a la Ley de la Armonía en el adulto sano?',
    opts: [
      'A) HC 35–40%, grasas 35–40%, proteínas 20–25% del VCT.',
      'B) HC 50–60%, grasas 25–30%, proteínas 10–15% del VCT.',
      'C) HC 70%, grasas 15%, proteínas 15% del VCT.',
      'D) HC 40–45%, grasas 40–45%, proteínas 10–15% del VCT.',
    ],
    ans: 1,
    exp: 'La Ley de la Armonía en el adulto sano establece 50 a 60% de hidratos de carbono, 25 a 30% de grasas y 10 a 15% de proteínas del valor calórico total (VCT); la ley rectora que subordina a las demás es la adecuación.',
  },
  {
    q: 'En relación con las definiciones técnicas del módulo inicial, ¿qué afirmación distingue correctamente alimentación de nutrición?',
    opts: [
      'A) La alimentación es biológica e involuntaria; la nutrición depende exclusivamente de hábitos culturales.',
      'B) Ambos procesos son voluntarios y modificables por la educación alimentaria.',
      'C) La alimentación es voluntaria, consciente y educable; la nutrición es involuntaria, inconsciente y biológica.',
      'D) La nutrición ocurre en el supermercado y la alimentación ocurre a nivel celular.',
    ],
    ans: 2,
    exp: 'La alimentación comprende elegir, preparar e ingerir alimentos (educable); la nutrición abarca procesos celulares e involuntarios como digestión, absorción, metabolismo y excreción.',
  },
  {
    q: 'En la clasificación NOVA de alimentos, ¿qué grupo presenta asociación dosis-respuesta directa con las enfermedades crónicas no transmisibles (ECNT)?',
    opts: [
      'A) Grupo 1 (alimentos sin procesar o mínimamente procesados).',
      'B) Grupo 2 (ingredientes culinarios procesados).',
      'C) Grupo 3 (alimentos procesados).',
      'D) Grupo 4 (productos ultraprocesados).',
    ],
    ans: 3,
    exp: 'Los ultraprocesados (Grupo 4 NOVA) se elaboran con formulaciones industriales de sustancias derivadas de alimentos y aditivos, y muestran asociación dosis-respuesta con ECNT.',
  },
  {
    q: 'Un paciente adulto sano requiere cálculo orientativo de ingesta proteica diaria e hidratación basal. ¿Qué rangos corresponden según la Unidad 2?',
    opts: [
      'A) Proteínas 0,8 a 1 g/kg/día e hidratación 30 a 35 mL/kg/día.',
      'B) Proteínas 2,5 a 3 g/kg/día e hidratación 15 mL/kg/día.',
      'C) Proteínas 0,4 g/kg/día e hidratación 60 mL/kg/día.',
      'D) Proteínas 1,8 g/kg/día solo con albúmina sérica baja.',
    ],
    ans: 0,
    exp: 'En el adulto sano se indican 0,8 a 1 g/kg/día de proteínas (aumenta en cicatrización, embarazo, vejez y ejercicio) y 30 a 35 mL/kg/día de líquidos. Además, la albúmina no debe interpretarse como marcador nutricional aislado.',
  },
  {
    q: '¿Qué combinación dietética favorece la absorción de hierro no hemínico durante la educación alimentaria de enfermería?',
    opts: [
      'A) Consumir infusiones de té inmediatamente después del almuerzo.',
      'B) Combinar fuentes de hierro con vitamina C o factor cárnico.',
      'C) Acompañar alimentos vegetales con calcio concentrado y fitatos.',
      'D) Tomar leche entera junto con suplementos orales de hierro.',
    ],
    ans: 1,
    exp: 'La vitamina C y el factor cárnico potencian la absorción del hierro, mientras que el calcio, los taninos (té/café) y los fitatos la inhiben.',
  },
  {
    q: 'Con respecto a los hidratos de carbono y la fibra alimentaria en el adulto:',
    opts: [
      'A) La fibra soluble acelera el tránsito y no influye sobre glucemia ni lípidos.',
      'B) Un índice glucémico menor a 55 es alto y debe restringirse.',
      'C) Se recomienda un mínimo de 25 g/día de fibra con aumento gradual y líquidos.',
      'D) El requerimiento mínimo se cubre sin diferenciar fibra soluble de insoluble.',
    ],
    ans: 2,
    exp: 'La meta mínima de fibra es de 25 g/día aumentando en forma gradual junto con líquidos: la soluble regula glucemia y colesterol, y la insoluble acelera el tránsito intestinal.',
  },
  {
    q: 'Respecto de la lactogénesis y la evaluación del amamantamiento con la escala LATCH, ¿qué conducta es correcta?',
    opts: [
      'A) Cronometrar tomas de exactamente 10 minutos por pecho para evitar grietas.',
      'B) Asumir que el dolor sostenido durante toda la toma es esperable al inicio.',
      'C) Evaluar LATCH de 0 a 10; un puntaje menor a 9 indica necesidad de mayor apoyo.',
      'D) Calentar leche extraída o fórmula en microondas para agilizar la toma.',
    ],
    ans: 2,
    exp: 'La grasa aumenta hacia el final de la toma (no se debe cronometrar); el dolor sostenido no es normal y en LATCH (0 a 10), un puntaje < 9 requiere apoyo activo en lactancia.',
  },
  {
    q: 'Al preparar fórmula infantil en polvo de manera segura en internación o domicilio, ¿cuál es la temperatura mínima recomendada del agua para reconstitución?',
    opts: [
      'A) Agua tibia de red a 37 °C sin hervir.',
      'B) Agua a 70 °C o más, respetando dilución exacta y descartando sobrantes.',
      'C) Agua helada para conservar las vitaminas.',
      'D) Reconstitución a temperatura ambiente en microondas.',
    ],
    ans: 1,
    exp: 'La fórmula en polvo no es estéril: requiere agua a ≥ 70 °C para inactivar patógenos como Cronobacter, dilución exacta, descartar sobrantes y nunca usar microondas.',
  },
  {
    q: 'En alimentación complementaria infantil y prevención de síndrome urémico hemolítico (SUH), ¿qué indicación corresponde?',
    opts: [
      'A) Iniciar a los 4 meses incorporando miel para mejorar la palatabilidad.',
      'B) Evitar carne picada hasta los 5 años y no dar miel ni leche de vaca entera al menor de 1 año.',
      'C) Incorporar sal y azúcar desde el sexto mes para estimular el apetito.',
      'D) Retrasar todos los alimentos potencialmente alergénicos hasta los 3 años.',
    ],
    ans: 1,
    exp: 'La alimentación complementaria inicia a los 6 meses con hierro/zinc y alérgenos tempranos; miel, sal, azúcar y leche de vaca entera se desaconsejan y la carne picada se evita hasta los 5 años por riesgo de SUH.',
  },
  {
    q: 'En la persona adulta mayor, ¿cuál es el rango proteico diario recomendado y qué puntaje de MNA-SF activa criterios GLIM de desnutrición?',
    opts: [
      'A) 0,6 g/kg/día y MNA-SF menor o igual a 14.',
      'B) 1,0 a 1,2 g/kg/día (1,2 a 1,5 con enfermedad) y MNA-SF menor o igual a 11.',
      'C) 0,8 g/kg/día y MNA-SF mayor a 12.',
      'D) 2,0 g/kg/día sin distinción de función renal ni textura IDDSI.',
    ],
    ans: 1,
    exp: 'La persona mayor requiere mayor aporte proteico (1,0–1,2 g/kg/día y 1,2–1,5 si cursa enfermedad), distribución de 25–30 g/comida, y un cribado MNA-SF ≤ 11 activa criterios GLIM.',
  },
  {
    q: 'En la valoración antropométrica y metabólica de ECNT (Unidad 4), ¿qué umbral orienta riesgo cardiometabólico en Latinoamérica para síndrome metabólico?',
    opts: [
      'A) Cintura ≥ 94 cm en varones / ≥ 88 cm en mujeres (3 de 5 criterios).',
      'B) Solo un IMC menor a 18,5 kg/m².',
      'C) Índice cintura-talla menor a 0,30.',
      'D) Sodio dietético mínimo de 4500 mg/día en plan DASH.',
    ],
    ans: 0,
    exp: 'El síndrome metabólico requiere 3 de 5 criterios (en Latinoamérica cintura ≥ 94 cm en varones / ≥ 88 cm en mujeres); el índice cintura-talla ≥ 0,5 y pantorrilla < 31 cm complementan al IMC.',
  },
  {
    q: 'De acuerdo con la Escala de heces de Bristol (Unidad 5), ¿qué tipos corresponden a evacuaciones normales y qué signo exige aviso médico inmediato?',
    opts: [
      'A) Tipos 1 y 2 son normales; presencia de fibra sin digerir exige aviso.',
      'B) Tipos 6 y 7 son normales; tipo 4 indica constipación funcional.',
      'C) Tipos 3 y 4 son normales (1–2 constipación; 6–7 diarrea); melena exige aviso inmediato.',
      'D) Solo el tipo 1 es normal en adultos mayores.',
    ],
    ans: 2,
    exp: 'Bristol 3 y 4 son heces normales; 1 y 2 reflejan constipación y 6 y 7 diarrea. La melena (heces negras alquitranadas) es signo de alarma que obliga a aviso inmediato.',
  },
  {
    q: 'Antes de interpretar albúmina o prealbúmina como marcadores nutricionales en un paciente internado, ¿qué laboratorio debe evaluarse primero y por qué?',
    opts: [
      'A) Hemoglobina glucosilada, porque define el aporte calórico inmediato.',
      'B) Proteína C reactiva (PCR), porque la inflamación reduce las proteínas viscerales independientemente de la nutrición.',
      'C) Sodio urinario únicamente.',
      'D) Colesterol total, porque descarta riesgo de realimentación.',
    ],
    ans: 1,
    exp: 'Las proteínas viscerales (albúmina, prealbúmina) descienden como reactantes negativos ante inflamación/estrés: se interpreta primero la PCR y la tendencia evolutiva.',
  },
  {
    q: 'En el riesgo de síndrome de realimentación en un paciente con desnutrición grave o ayuno prolongado, ¿qué electrolitos deben vigilarse antes y cada 12 h durante los primeros 3 días?',
    opts: [
      'A) Calcio, sodio y cloro.',
      'B) Hierro, ferritina y vitamina B12.',
      'C) Fósforo, potasio y magnesio.',
      'D) Únicamente glucosa en orina.',
    ],
    ans: 2,
    exp: 'La reintroducción abrupta de hidratos de carbono libera insulina e ingresa electrolitos a la célula, provocando hipofosfatemia, hipopotasemia e hipomagnesemia potencialmente fatales.',
  },
  {
    q: '¿Cuál de las siguientes situaciones debe despertar sospecha de sangrado digestivo oculto y derivación diagnóstica prioritaria (Unidad 5)?',
    opts: [
      'A) Anemia ferropénica en un varón adulto o en una mujer posmenopáusica.',
      'B) Consumo habitual de vitamina C con legumbres.',
      'C) Deposiciones Bristol tipo 3 dos veces al día.',
      'D) Índice glucémico bajo en desayuno.',
    ],
    ans: 0,
    exp: 'La anemia ferropénica en varón adulto o mujer posmenopáusica sin pérdida menstrual habitual obliga a sospechar y descartar sangrado digestivo.',
  },
  {
    q: 'En la atención centrada en la persona con trastornos de la conducta alimentaria (TCA) o espectro autista (Unidad 7), ¿qué intervención de enfermería es adecuada?',
    opts: [
      'A) Usar peso público frente al grupo y forzar textura sin anticipación.',
      'B) En TCA grave usar siempre la escala subjetiva de hambre como única guía.',
      'C) Evitar el estigma de peso, aplicar pesaje a ciegas cuando corresponda, y en autismo descartar dolor primero y reducir estímulos.',
      'D) Ignorar la selectividad alimentaria como mero capricho conductual.',
    ],
    ans: 2,
    exp: 'El estigma de peso enferma y no motiva (indicar pesaje a ciegas y lenguaje respetuoso); en TCA grave la interocepción está alterada; en autismo la selectividad responde a procesamiento sensorial o dolor, que debe descartarse primero.',
  },
];

export const FLASHCARDS: Flashcard[] = GUIA_DATA.unidades.flatMap((u) => {
  const recCards = u.para_recordar.map((item, idx) => {
    const colonPos = item.indexOf(':');
    if (colonPos > 3 && colonPos < 48) {
      return {
        unit: u.numero,
        q: item.slice(0, colonPos).trim(),
        a: item.slice(colonPos + 1).trim(),
      };
    }
    return {
      unit: u.numero,
      q: `${u.titulo} · Clave ${idx + 1}`,
      a: item,
    };
  });
  return recCards;
});

export const KEY_FIGURES: Array<[string, string]> = [
  ['Armonía Escudero (HC / Grasas / Prot.)', '50–60% / 25–30% / 10–15% VCT'],
  ['Proteína adulto sano vs. persona mayor', '0,8–1 vs. 1,0–1,2 g/kg/día'],
  ['Proteína adulto mayor enfermo', '1,2 a 1,5 g/kg/día (25–30 g/comida)'],
  ['Hidratación basal adulto', '30 a 35 mL/kg/día'],
  ['Meta líquidos persona mayor (M / V)', '1,6 L (mujeres) / 2,0 L (varones)'],
  ['Fibra mínima en adulto', '≥ 25 g/día (aumento gradual + agua)'],
  ['Grasas saturadas / Trans industriales', '< 10% VCT / < 1% VCT'],
  ['IG alto / medio / bajo', '> 70 / 56–69 / < 55'],
  ['CG alta / media / baja', '> 20 / 11–19 / < 10'],
  ['Lactogénesis II · Escala LATCH', '30–72 h · 0–10 (< 9 más apoyo)'],
  ['Agua para fórmula infantil en polvo', '≥ 70 °C (sin microondas)'],
  ['Alimentación compl. / Carne picada SUH', 'Inicio 6 meses / evitar < 5 años'],
  ['Exceso de peso (ENNyS2 adultos / 5–17a)', '67,9% / 41,1%'],
  ['HTA / Diabetes (adultos ARG)', '46,6% / 14% (42,8% sin dx)'],
  ['DASH sodio · Síndrome metabólico cintura', '2300 mg/día · 94/88 cm'],
  ['Bristol normal · Realimentación P/K/Mg', 'Tipos 3–4 · Previo y c/12 h × 3 d'],
];

export const EXAM_ALERTS: Array<{ title: string; detail: string }> = [
  {
    title: 'Albúmina y proteínas viscerales',
    detail: 'Nunca interpretarlas aisladas: mirar primero la PCR porque descienden por inflamación/estrés.',
  },
  {
    title: 'Anemia ferropénica inesperada',
    detail: 'En varón adulto o mujer posmenopáusica sospechar siempre sangrado digestivo oculto.',
  },
  {
    title: 'Lactancia materna y dolor',
    detail: 'El dolor sostenido NO es normal; no cronometrar tomas porque la grasa aumenta al final (calostro rico en IgA).',
  },
  {
    title: 'Alimentación complementaria e higiene',
    detail: 'Evitar miel, sal, azúcar y leche de vaca entera; evitar carne picada hasta los 5 años por prevención de SUH.',
  },
  {
    title: 'MNA-SF y GLIM en persona mayor',
    detail: 'Puntaje MNA-SF ≤ 11 activa criterios GLIM; pantorrilla < 31 cm sugiere pérdida muscular (escala IDDSI 0–7 para texturas).',
  },
  {
    title: 'Trastornos alimentarios y autismo',
    detail: 'Usar pesaje a ciegas si corresponde (el estigma enferma); en selectividad autista descartar dolor físico primero.',
  },
];
