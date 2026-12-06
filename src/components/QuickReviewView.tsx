import { useState } from 'react';
import {
  EXAM_ALERTS,
  FLASHCARDS,
  GUIA_DATA,
  KEY_FIGURES,
  type Flashcard,
} from '../data/studyData';
import { GeminiError, generateFlashcards } from '../services/gemini';
import { BackButton } from './PolarisIllustrations';

export function QuickReviewView({ onBack }: { onBack: () => void }) {
  const [tab, setTab] = useState<'cards' | 'cifras'>('cards');
  const [deck, setDeck] = useState<Flashcard[]>(FLASHCARDS);
  const [fcIdx, setFcIdx] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [selectedUnitId, setSelectedUnitId] = useState<string>(GUIA_DATA.unidades[0]?.id ?? '1');
  const [isGenerating, setIsGenerating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const card = deck[fcIdx] || deck[0];

  const move = (d: number) => {
    setFlipped(false);
    setFcIdx((fcIdx + d + deck.length) % deck.length);
  };

  const handleGenerateAiCards = async () => {
    const unit = GUIA_DATA.unidades.find((u) => u.id === selectedUnitId) ?? GUIA_DATA.unidades[0];
    setIsGenerating(true);
    setErrorMsg(null);
    try {
      const { cards } = await generateFlashcards({ unidad: unit });
      if (cards && cards.length > 0) {
        setDeck(
          cards.map((c) => ({
            unit: `${unit.numero} · ${c.categoria}`,
            q: c.frente,
            a: c.dorso,
          })),
        );
        setFcIdx(0);
        setFlipped(false);
      }
    } catch (err) {
      const isMissing = err instanceof GeminiError && err.code === 'MISSING_KEY';
      setErrorMsg(
        isMissing
          ? 'La creación de tarjetas con IA no está habilitada aquí; tenés todas las tarjetas del apunte disponibles.'
          : 'No pudimos generar tarjetas en este momento. Probá nuevamente en unos segundos.',
      );
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <div>
      <BackButton title="Repaso rápido" onBack={onBack} />

      <div className="inline-flex bg-[#e6e6e6] p-0.5 rounded-[8px] mb-3">
        <button
          type="button"
          onClick={() => setTab('cards')}
          className={`border-0 px-3 py-1.5 text-[12px] rounded-[6px] cursor-pointer ${
            tab === 'cards' ? 'bg-white text-[#303030] font-semibold shadow-xs' : 'bg-transparent text-[#616161] font-medium'
          }`}
        >
          Tarjetas ({deck.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('cifras')}
          className={`border-0 px-3 py-1.5 text-[12px] rounded-[6px] cursor-pointer ${
            tab === 'cifras' ? 'bg-white text-[#303030] font-semibold shadow-xs' : 'bg-transparent text-[#616161] font-medium'
          }`}
        >
          Cifras y alertas
        </button>
      </div>

      {tab === 'cards' ? (
        <div>
          <div className="propiendo-card p-3 mb-2.5 flex items-center justify-between gap-2">
            <select
              aria-label="Unidad para tarjetas"
              value={selectedUnitId}
              onChange={(e) => setSelectedUnitId(e.target.value)}
              className="flex-1 min-w-0 rounded-[8px] border border-[#dcdcdc] bg-white px-2.5 py-1.5 text-[12px] text-[#303030]"
            >
              {GUIA_DATA.unidades.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.numero}: {u.titulo}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={isGenerating}
              onClick={handleGenerateAiCards}
              className="Polaris-Button Polaris-Button--pressable Polaris-Button--variantSecondary Polaris-Button--sizeMedium Polaris-Button--textAlignCenter shrink-0"
            >
              <span className="Polaris-Text--root Polaris-Text--bodySm Polaris-Text--medium">
                {isGenerating ? 'Creando…' : 'IA (8)'}
              </span>
            </button>
          </div>

          {errorMsg && (
            <div className="mb-2.5 px-3 py-2 bg-[#fdf3f4] border border-[#f4c0bd] rounded-[8px] text-[12px] text-[#7c0a19]">
              {errorMsg}
            </div>
          )}

          <div
            role="button"
            tabIndex={0}
            onClick={() => setFlipped((f) => !f)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') setFlipped((f) => !f);
            }}
            className="propiendo-card px-4 py-6 min-h-[210px] flex flex-col justify-center text-center cursor-pointer"
          >
            <div className="text-[11.5px] font-semibold text-[#616161] mb-2">{card.unit}</div>
            <div className="text-[15.5px] leading-[22px] font-semibold text-[#303030]">{card.q}</div>
            {flipped ? (
              <div className="mt-2.5 text-[13.5px] leading-[20px] text-[#4a4a4a]">{card.a}</div>
            ) : (
              <div className="mt-3.5 text-[11.5px] text-[#8a8a8a]">Tocá la tarjeta para ver la respuesta</div>
            )}
          </div>

          <div className="flex items-center justify-between gap-2 mt-2.5">
            <button
              type="button"
              onClick={() => move(-1)}
              className="Polaris-Button Polaris-Button--pressable Polaris-Button--variantSecondary Polaris-Button--sizeMedium Polaris-Button--textAlignCenter"
            >
              <span className="Polaris-Text--root Polaris-Text--bodySm Polaris-Text--medium">← Anterior</span>
            </button>
            <span className="text-[12px] text-[#616161] tabular-nums">
              {fcIdx + 1} / {deck.length}
            </span>
            <button
              type="button"
              onClick={() => move(1)}
              className="Polaris-Button Polaris-Button--pressable Polaris-Button--variantSecondary Polaris-Button--sizeMedium Polaris-Button--textAlignCenter"
            >
              <span className="Polaris-Text--root Polaris-Text--bodySm Polaris-Text--medium">Siguiente →</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <div className="propiendo-card">
            <div className="px-4 pt-4 pb-2">
              <h3 className="m-0 text-[13.5px] font-semibold text-[#303030]">Cifras clave de examen</h3>
            </div>
            {KEY_FIGURES.map(([k, v]) => (
              <div key={k} className="px-4 py-2.5 border-b border-[#f1f1f1] last:border-b-0 flex justify-between gap-3 text-[12.5px]">
                <span className="text-[#616161]">{k}</span>
                <span className="text-[#303030] font-semibold text-right tabular-nums">{v}</span>
              </div>
            ))}
          </div>

          <div className="propiendo-card p-4 summary-body text-[13px] leading-[1.5]">
            <h3>Ojo: alertas clínicas de examen</h3>
            <ul>
              {EXAM_ALERTS.map((a) => (
                <li key={a.title}>
                  <strong>{a.title}:</strong> {a.detail}
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}
