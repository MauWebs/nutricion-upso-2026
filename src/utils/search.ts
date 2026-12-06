import type { GuiaNutricionData, Tema, Unidad } from '../types/nutricion';

const STOPWORDS_ES = new Set([
  'a', 'al', 'algo', 'algunas', 'algunos', 'ante', 'antes', 'asi', 'aun',
  'bajo', 'bien', 'cada', 'casi', 'como', 'con', 'contra', 'cual', 'cuales',
  'cuando', 'cuanto', 'de', 'del', 'desde', 'donde', 'dos', 'durante', 'e',
  'el', 'ella', 'ellas', 'ellos', 'en', 'entre', 'era', 'es', 'esa', 'esas',
  'ese', 'eso', 'esos', 'esta', 'estaba', 'estado', 'estan', 'estar', 'estas',
  'este', 'esto', 'estos', 'explica', 'explicame', 'facil', 'fue', 'ha', 'haber',
  'hace', 'hacer', 'hacia', 'hasta', 'hay', 'hola', 'importante', 'la', 'las',
  'le', 'les', 'lo', 'los', 'mas', 'me', 'menos', 'mi', 'mientras', 'misma',
  'mismo', 'mucho', 'muy', 'nada', 'ni', 'no', 'nos', 'o', 'otra', 'otro',
  'otros', 'para', 'pero', 'poco', 'por', 'porque', 'puede', 'pueden', 'que',
  'quien', 'quiere', 'resumen', 'se', 'segun', 'ser', 'si', 'sin', 'sino',
  'sobre', 'solo', 'son', 'su', 'sus', 'tal', 'tambien', 'tan', 'tanto', 'te',
  'tener', 'tiene', 'tienen', 'toda', 'todas', 'todo', 'todos', 'tu', 'un',
  'una', 'unas', 'uno', 'unos', 'valores', 'ver', 'vez', 'y', 'ya', 'yo',
]);

export function normalizeText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9.\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function extractKeywords(query: string): string[] {
  const norm = normalizeText(query);
  if (!norm) return [];
  const tokens = norm.split(' ').filter((t) => t.length >= 2 && !STOPWORDS_ES.has(t));
  return Array.from(new Set(tokens));
}

export interface SearchMatch {
  unidad: Unidad;
  tema: Tema;
  score: number;
  snippet: string;
}

function buildSnippet(tema: Tema, keywords: string[]): string {
  if (keywords.length === 0) {
    return tema.puntos_clave[0] || tema.contenido.slice(0, 160);
  }
  const lowerContent = normalizeText(tema.contenido);
  for (const kw of keywords) {
    const idx = lowerContent.indexOf(kw);
    if (idx !== -1) {
      const start = Math.max(0, idx - 55);
      const end = Math.min(tema.contenido.length, idx + 125);
      const raw = tema.contenido.slice(start, end).replace(/\s+/g, ' ').trim();
      return `${start > 0 ? '...' : ''}${raw}${end < tema.contenido.length ? '...' : ''}`;
    }
  }
  return tema.puntos_clave[0] || tema.contenido.slice(0, 160);
}

export function searchTemasLocally(
  data: GuiaNutricionData,
  query: string,
  unidadIdFilter?: string,
): SearchMatch[] {
  const normQuery = normalizeText(query);
  const keywords = extractKeywords(query);
  if (!normQuery && !keywords.length) return [];

  const units = unidadIdFilter
    ? data.unidades.filter((u) => u.id === unidadIdFilter)
    : data.unidades;

  const results: SearchMatch[] = [];

  for (const unidad of units) {
    const normUnitTitle = normalizeText(`${unidad.numero} ${unidad.titulo}`);
    for (const tema of unidad.temas) {
      const normTitle = normalizeText(tema.titulo);
      const normParent = normalizeText(tema.temaPadre || '');
      const normPuntos = normalizeText(tema.puntos_clave.join(' '));
      const normContent = normalizeText(tema.contenido);

      let score = 0;

      // Exact phrase boost
      if (normQuery.length >= 3) {
        if (normTitle.includes(normQuery)) score += 45;
        if (normParent.includes(normQuery)) score += 20;
        if (normPuntos.includes(normQuery)) score += 16;
        if (normContent.includes(normQuery)) score += 12;
      }

      // Token-level scoring
      for (const kw of keywords) {
        if (normTitle.includes(kw)) score += 16;
        if (normParent.includes(kw)) score += 9;
        if (normUnitTitle.includes(kw)) score += 4;
        if (normPuntos.includes(kw)) score += 8;

        // Count occurrences in content (capped to avoid bias toward huge sections)
        let idx = 0;
        let count = 0;
        while ((idx = normContent.indexOf(kw, idx)) !== -1 && count < 6) {
          count++;
          idx += kw.length;
        }
        score += count * 3;
      }

      if (score > 0) {
        results.push({
          unidad,
          tema,
          score,
          snippet: buildSnippet(tema, keywords),
        });
      }
    }
  }

  return results.sort((a, b) => b.score - a.score);
}

/**
 * Selecciona los 3-4 temas más relevantes cuando la usuaria pregunta en modo "Todas las unidades",
 * o arma un contexto completo y acotado cuando eligió una unidad específica.
 */
export function buildContextForChat(
  data: GuiaNutricionData,
  query: string,
  selectedUnitId: string | 'todas',
): {
  contextText: string;
  fuentes: Array<{ unidadId: string; temaTitulo: string; paginas: string }>;
} {
  if (selectedUnitId !== 'todas') {
    const unidad = data.unidades.find((u) => u.id === selectedUnitId);
    if (!unidad) return { contextText: '', fuentes: [] };

    // Priorizar los temas que mejor coincidan con la consulta si la unidad es muy extensa (ej. Unidad 5)
    const matched = searchTemasLocally(data, query, unidad.id);
    const totalChars = unidad.temas.reduce((acc, t) => acc + t.contenido.length, 0);

    // Si la unidad entera entra holgadamente (< 26.000 chars), enviar toda la unidad para no perder detalle
    if (totalChars <= 26000) {
      const header = `=== ${unidad.numero}: ${unidad.titulo} ===\nIdeas clave:\n${unidad.ideas_clave
        .map((i) => `- ${i}`)
        .join('\n')}\n\nPara recordar:\n${unidad.para_recordar.map((i) => `- ${i}`).join('\n')}`;
      const body = unidad.temas
        .map(
          (t) =>
            `### ${t.temaPadre ? `${t.temaPadre} > ` : ''}${t.titulo} (p. ${t.paginas})\n${t.contenido}`,
        )
        .join('\n\n');

      const topSources = (matched.length > 0 ? matched.slice(0, 3) : unidad.temas.slice(0, 3).map((tema) => ({ unidad, tema }))).map(
        (m) => ({
          unidadId: unidad.id,
          temaTitulo: m.tema.titulo,
          paginas: m.tema.paginas,
        }),
      );

      return {
        contextText: `${header}\n\n${body}`,
        fuentes: topSources,
      };
    }

    // Para unidades extensas (como Unidad 4 o 5), incluir ideas clave + para recordar + top 6 temas más relevantes
    const selectedTemas =
      matched.length >= 3
        ? matched.slice(0, 6).map((m) => m.tema)
        : [
            ...matched.map((m) => m.tema),
            ...unidad.temas.filter((t) => !matched.some((m) => m.tema.id === t.id)).slice(0, 6 - matched.length),
          ];

    const header = `=== ${unidad.numero}: ${unidad.titulo} ===\nIdeas clave:\n${unidad.ideas_clave
      .map((i) => `- ${i}`)
      .join('\n')}\n\nPara recordar:\n${unidad.para_recordar.map((i) => `- ${i}`).join('\n')}`;
    const body = selectedTemas
      .map(
        (t) =>
          `### ${t.temaPadre ? `${t.temaPadre} > ` : ''}${t.titulo} (p. ${t.paginas})\n${t.contenido}`,
      )
      .join('\n\n');

    return {
      contextText: `${header}\n\n${body}`,
      fuentes: selectedTemas.slice(0, 4).map((t) => ({
        unidadId: unidad.id,
        temaTitulo: t.titulo,
        paginas: t.paginas,
      })),
    };
  }

  // Modo "Todas las unidades": filtrar localmente hasta 8 temas más relevantes + panorama de todas las unidades
  const matches = searchTemasLocally(data, query);
  const topMatches = matches.slice(0, 8);

  const overview = data.unidades
    .map(
      (u) =>
        `=== ${u.numero}: ${u.titulo} ===\nIdeas clave: ${u.ideas_clave.join(' | ')}\nPara recordar: ${u.para_recordar.join(' | ')}`,
    )
    .join('\n\n');

  if (topMatches.length > 0) {
    const detailedMatches = topMatches
      .map((m) => {
        const u = m.unidad;
        const t = m.tema;
        return `=== ${u.numero}: ${u.titulo} | Tema: ${t.temaPadre ? `${t.temaPadre} > ` : ''}${t.titulo} (p. ${t.paginas}) ===\n${t.contenido}`;
      })
      .join('\n\n---\n\n');

    return {
      contextText: `${detailedMatches}\n\n=== PANORAMA GENERAL DE LAS 8 UNIDADES ===\n${overview}`,
      fuentes: topMatches.slice(0, 4).map((m) => ({
        unidadId: m.unidad.id,
        temaTitulo: m.tema.titulo,
        paginas: m.tema.paginas,
      })),
    };
  }

  return {
    contextText: overview,
    fuentes: [],
  };
}

/**
 * Arma un contexto comprimido pero completo de una unidad para generar exámenes o flashcards.
 */
export function buildUnitContextForGeneration(unidad: Unidad, maxChars = 28000): string {
  const header = `${unidad.numero}: ${unidad.titulo}\n\nObjetivos:\n${unidad.objetivos
    .map((o) => `- ${o}`)
    .join('\n')}\n\nIdeas clave:\n${unidad.ideas_clave
    .map((i) => `- ${i}`)
    .join('\n')}\n\nPara recordar:\n${unidad.para_recordar.map((r) => `- ${r}`).join('\n')}`;

  const sections: string[] = [header];
  let currentLen = header.length;

  for (const tema of unidad.temas) {
    const block = `\n\n### ${tema.temaPadre ? `${tema.temaPadre} > ` : ''}${tema.titulo} (p. ${tema.paginas})\n${tema.contenido}`;
    if (currentLen + block.length <= maxChars) {
      sections.push(block);
      currentLen += block.length;
    } else {
      // Para unidades muy extensas (ej. U5), incluir al menos puntos clave y un extracto de cada tema restante
      const compact = `\n\n### ${tema.temaPadre ? `${tema.temaPadre} > ` : ''}${tema.titulo} (p. ${tema.paginas})\nPuntos clave: ${tema.puntos_clave.join(' | ')}\nExtracto: ${tema.contenido.slice(0, 750)}`;
      sections.push(compact);
      currentLen += compact.length;
    }
  }

  return sections.join('');
}
