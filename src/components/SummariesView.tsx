import { useEffect, useState } from 'react';
import { SUMMARIES } from '../data/studyData';
import { GeminiError, summarizeTopicWithAI } from '../services/gemini';
import type { BloqueTema, Tema, Unidad } from '../types/nutricion';
import { BackButton } from './PolarisIllustrations';
import { RichMarkdown } from './RichMarkdown';

function renderBloque(b: BloqueTema, idx: number) {
  if (b.tipo === 'subtitulo' && (b.titulo || b.texto)) {
    return <h3 key={idx}>{b.titulo ?? b.texto}</h3>;
  }
  if (b.tipo === 'parrafo' && b.texto) {
    return <p key={idx}>{b.texto}</p>;
  }
  if (b.tipo === 'lista') {
    return (
      <div key={idx}>
        {b.titulo && <h3>{b.titulo}</h3>}
        {b.items && b.items.length > 0 && (
          <ul>
            {b.items.map((li, i) => (
              <li key={i}>{li}</li>
            ))}
          </ul>
        )}
      </div>
    );
  }
  if (b.tipo === 'caja') {
    return (
      <div
        key={idx}
        className="bg-[#f7f7f7] border-l-[3px] border-[#303030] px-2.5 py-2 rounded-r-[8px] text-[12px] text-[#4a4a4a] my-2"
      >
        {b.titulo && <div className="font-semibold text-[#303030] mb-1">{b.titulo}</div>}
        {b.texto && <div>{b.texto}</div>}
        {b.items && b.items.length > 0 && (
          <ul className="mt-1 mb-0">
            {b.items.map((li, i) => (
              <li key={i}>{li}</li>
            ))}
          </ul>
        )}
      </div>
    );
  }
  return null;
}

export function SummariesView({
  onBack,
  onContextChange,
}: {
  onBack: () => void;
  onContextChange?: (ctx: { unidad: Unidad; tema?: Tema | null } | null) => void;
}) {
  const [selectedUnitIdx, setSelectedUnitIdx] = useState<number | null>(null);
  const [selectedTemaIdx, setSelectedTemaIdx] = useState<number | null>(null);
  const [aiSummaries, setAiSummaries] = useState<Record<string, string>>({});
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  useEffect(() => {
    if (!onContextChange) return;
    if (selectedUnitIdx === null) {
      onContextChange(null);
      return;
    }
    const unitItem = SUMMARIES[selectedUnitIdx];
    const tema =
      selectedTemaIdx !== null ? unitItem.temas[selectedTemaIdx] ?? null : null;
    onContextChange({ unidad: unitItem.unidad, tema });
  }, [onContextChange, selectedTemaIdx, selectedUnitIdx]);

  if (selectedUnitIdx === null) {
    return (
      <div>
        <BackButton title="Resúmenes" onBack={onBack} />
        <div className="propiendo-card">
          {SUMMARIES.map((s, i) => (
            <button
              key={s.id}
              type="button"
              onClick={() => {
                setSelectedUnitIdx(i);
                setSelectedTemaIdx(null);
                setAiError(null);
                window.scrollTo({ top: 0 });
              }}
              className="border-0 border-b border-[#f1f1f1] last:border-b-0 bg-white hover:bg-[#fafafa] w-full px-4 py-3 flex items-center justify-between gap-3 text-left cursor-pointer transition-colors"
            >
              <div className="min-w-0">
                <div className="text-[13px] font-[550] text-[#303030]">{s.title}</div>
                <div className="text-[11.5px] text-[#616161] truncate">{s.sub}</div>
              </div>
              <svg viewBox="0 0 20 20" className="w-4 h-4 fill-[#8a8a8a] shrink-0">
                <path
                  fillRule="evenodd"
                  d="M7.72 14.53a.75.75 0 0 1 0-1.06l3.47-3.47-3.47-3.47a.75.75 0 0 1 1.06-1.06l4 4a.75.75 0 0 1 0 1.06l-4 4a.75.75 0 0 1-1.06 0Z"
                />
              </svg>
            </button>
          ))}
        </div>
      </div>
    );
  }

  const currentUnit = SUMMARIES[selectedUnitIdx];

  if (selectedTemaIdx === null) {
    return (
      <div>
        <BackButton title={currentUnit.numero} onBack={() => setSelectedUnitIdx(null)} />

        <div className="propiendo-card p-4 summary-body text-[13px] leading-[1.58] text-[#303030] mb-3">
          <h3>{currentUnit.unidad.titulo}</h3>
          {currentUnit.unidad.objetivos.length > 0 && (
            <>
              <h3>Objetivos de la unidad</h3>
              <ul>
                {currentUnit.unidad.objetivos.map((obj, idx) => (
                  <li key={idx}>{obj}</li>
                ))}
              </ul>
            </>
          )}
          {currentUnit.unidad.para_recordar.length > 0 && (
            <div className="bg-[#f7f7f7] border-l-[3px] border-[#303030] px-2.5 py-2 rounded-r-[8px] text-[12px] text-[#4a4a4a] my-2">
              <div className="font-semibold text-[#303030] mb-1">Para recordar</div>
              <ul className="mb-0">
                {currentUnit.unidad.para_recordar.map((rec, idx) => (
                  <li key={idx}>{rec}</li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <div className="propiendo-card">
          {currentUnit.temas.map((tema, idx) => (
            <button
              key={tema.id}
              type="button"
              onClick={() => {
                setSelectedTemaIdx(idx);
                setAiError(null);
                window.scrollTo({ top: 0 });
              }}
              className="border-0 border-b border-[#f1f1f1] last:border-b-0 bg-white hover:bg-[#fafafa] w-full px-4 py-3 flex items-center justify-between gap-3 text-left cursor-pointer transition-colors"
            >
              <div className="min-w-0">
                <div className="text-[13px] font-[550] text-[#303030]">
                  {idx + 1}. {tema.titulo}
                </div>
                <div className="text-[11.5px] text-[#616161] truncate">
                  Pág. {tema.paginas}
                  {tema.tablas.length > 0 ? ` · ${tema.tablas.length} tabla(s)` : ''}
                </div>
              </div>
              <svg viewBox="0 0 20 20" className="w-4 h-4 fill-[#8a8a8a] shrink-0">
                <path
                  fillRule="evenodd"
                  d="M7.72 14.53a.75.75 0 0 1 0-1.06l3.47-3.47-3.47-3.47a.75.75 0 0 1 1.06-1.06l4 4a.75.75 0 0 1 0 1.06l-4 4a.75.75 0 0 1-1.06 0Z"
                />
              </svg>
            </button>
          ))}
        </div>

        <div className="flex justify-between gap-2 mt-3">
          <button
            type="button"
            className="Polaris-Button Polaris-Button--pressable Polaris-Button--variantSecondary Polaris-Button--sizeMedium Polaris-Button--textAlignCenter"
            onClick={() => {
              setSelectedUnitIdx((selectedUnitIdx - 1 + SUMMARIES.length) % SUMMARIES.length);
              window.scrollTo({ top: 0 });
            }}
          >
            <span className="Polaris-Text--root Polaris-Text--bodySm Polaris-Text--medium">← Anterior</span>
          </button>
          <button
            type="button"
            className="Polaris-Button Polaris-Button--pressable Polaris-Button--variantSecondary Polaris-Button--sizeMedium Polaris-Button--textAlignCenter"
            onClick={() => {
              setSelectedUnitIdx((selectedUnitIdx + 1) % SUMMARIES.length);
              window.scrollTo({ top: 0 });
            }}
          >
            <span className="Polaris-Text--root Polaris-Text--bodySm Polaris-Text--medium">Siguiente →</span>
          </button>
        </div>
      </div>
    );
  }

  const currentTema: Tema = currentUnit.temas[selectedTemaIdx];

  const handleSummarizeWithAI = async () => {
    setAiLoading(true);
    setAiError(null);
    try {
      const res = await summarizeTopicWithAI(currentUnit.unidad, currentTema);
      setAiSummaries((prev) => ({ ...prev, [currentTema.id]: res.text }));
    } catch (err) {
      const isMissing = err instanceof GeminiError && err.code === 'MISSING_KEY';
      setAiError(
        isMissing
          ? 'El resumen automático no está habilitado en este entorno todavía.'
          : 'No pudimos generar el resumen en este momento. Intentá nuevamente en unos segundos.',
      );
    } finally {
      setAiLoading(false);
    }
  };

  return (
    <div>
      <BackButton title={currentTema.titulo} onBack={() => setSelectedTemaIdx(null)} />

      <div className="propiendo-card p-4 summary-body text-[13px] leading-[1.58] text-[#303030]">
        <div className="flex items-center justify-between gap-2 pb-2.5 mb-3 border-b border-[#f1f1f1]">
          <span className="text-[11.5px] font-[550] text-[#616161]">
            {currentUnit.numero} · Pág. {currentTema.paginas}
          </span>
          <button
            type="button"
            disabled={aiLoading}
            onClick={handleSummarizeWithAI}
            className="Polaris-Button Polaris-Button--pressable Polaris-Button--variantSecondary Polaris-Button--sizeMedium Polaris-Button--textAlignCenter"
          >
            <span className="Polaris-Text--root Polaris-Text--bodySm Polaris-Text--medium">
              {aiLoading ? 'Resumiendo…' : 'Resumir con IA'}
            </span>
          </button>
        </div>

        {aiError && (
          <div className="bg-[#fdf3f4] border-l-[3px] border-[#c70a24] px-2.5 py-2 rounded-r-[8px] text-[12px] text-[#7c0a19] mb-3">
            {aiError}
          </div>
        )}

        {aiSummaries[currentTema.id] && (
          <div className="bg-[#f4f7fb] border-l-[3px] border-[#2B8A7E] px-3 py-2.5 rounded-r-[8px] text-[12.5px] text-[#303030] mb-3">
            <h3 className="mb-2">Resumen para estudio rápido</h3>
            <RichMarkdown content={aiSummaries[currentTema.id]} variant="light" />
          </div>
        )}

        {currentTema.bloques && currentTema.bloques.length > 0
          ? currentTema.bloques.map((b, idx) => renderBloque(b, idx))
          : currentTema.contenido
              .split('\n\n')
              .filter(Boolean)
              .map((p, idx) => <p key={idx}>{p}</p>)}

        {currentTema.tablas &&
          currentTema.tablas.map((t, tIdx) => (
            <div key={tIdx}>
              {t.titulo && <h3>{t.titulo}</h3>}
              <div className="summary-table-wrap">
                <table className="summary-table">
                  <thead>
                    <tr>
                      {t.columnas.map((col, cIdx) => (
                        <th key={cIdx}>{col}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {t.filas.map((fila, fIdx) => (
                      <tr key={fIdx}>
                        {fila.map((cell, cIdx) => (
                          <td key={cIdx}>{cell}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
      </div>

      <div className="flex justify-between gap-2 mt-3">
        <button
          type="button"
          className="Polaris-Button Polaris-Button--pressable Polaris-Button--variantSecondary Polaris-Button--sizeMedium Polaris-Button--textAlignCenter"
          onClick={() => {
            setSelectedTemaIdx(
              (selectedTemaIdx - 1 + currentUnit.temas.length) % currentUnit.temas.length,
            );
            setAiError(null);
            window.scrollTo({ top: 0 });
          }}
        >
          <span className="Polaris-Text--root Polaris-Text--bodySm Polaris-Text--medium">← Anterior</span>
        </button>
        <button
          type="button"
          className="Polaris-Button Polaris-Button--pressable Polaris-Button--variantSecondary Polaris-Button--sizeMedium Polaris-Button--textAlignCenter"
          onClick={() => {
            setSelectedTemaIdx((selectedTemaIdx + 1) % currentUnit.temas.length);
            setAiError(null);
            window.scrollTo({ top: 0 });
          }}
        >
          <span className="Polaris-Text--root Polaris-Text--bodySm Polaris-Text--medium">Siguiente →</span>
        </button>
      </div>
    </div>
  );
}
