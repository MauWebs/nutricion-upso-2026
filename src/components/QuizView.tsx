import { useState } from 'react';
import { GUIA_DATA, QUIZ_DATA, type QuizQuestion } from '../data/studyData';
import { GeminiError, generateExamQuestions } from '../services/gemini';
import { BackButton } from './PolarisIllustrations';

const LETTERS = ['A', 'B', 'C', 'D'];

export function QuizView({ onBack }: { onBack: () => void }) {
  const [questions, setQuestions] = useState<QuizQuestion[]>(QUIZ_DATA);
  const [selectedUnitId, setSelectedUnitId] = useState<string>(GUIA_DATA.unidades[0]?.id ?? '1');
  const [idx, setIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [isGenerating, setIsGenerating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const reset = () => {
    setIdx(0);
    setAnswers({});
  };

  const handleGenerateUnitQuiz = async () => {
    const unit = GUIA_DATA.unidades.find((u) => u.id === selectedUnitId) ?? GUIA_DATA.unidades[0];
    setIsGenerating(true);
    setErrorMsg(null);
    try {
      const { preguntas } = await generateExamQuestions({ unidad: unit, cantidad: 5 });
      if (preguntas && preguntas.length > 0) {
        const mapped: QuizQuestion[] = preguntas.map((p) => ({
          q: p.enunciado,
          opts: p.opciones.map((o, i) => `${LETTERS[i] ?? i + 1}) ${o.replace(/^[A-D]\)\s*/i, '')}`),
          ans: p.indiceCorrecto,
          exp: p.cita ? `${p.explicacion} (${p.cita})` : p.explicacion,
        }));
        setQuestions(mapped);
        setIdx(0);
        setAnswers({});
      } else {
        setErrorMsg('No se pudieron generar preguntas nuevas. Podés seguir con el cuestionario base.');
      }
    } catch (err) {
      const isMissing = err instanceof GeminiError && err.code === 'MISSING_KEY';
      setErrorMsg(
        isMissing
          ? 'La generación automática por unidad no está habilitada aquí; podés practicar con las 16 preguntas base.'
          : 'No pudimos generar un nuevo simulacro ahora. Intentá de nuevo en unos segundos.',
      );
    } finally {
      setIsGenerating(false);
    }
  };

  if (idx >= questions.length) {
    const okCount = questions.filter((q, i) => answers[i] === q.ans).length;
    const pct = Math.round((okCount / questions.length) * 100);
    return (
      <div>
        <BackButton title="Multiple Choice" onBack={onBack} />
        <div className="propiendo-card p-4">
          <h2 className="m-0 mb-1.5 text-[16px] font-semibold text-[#303030]">
            Resultado: {okCount} / {questions.length} ({pct}%)
          </h2>
          <p className="propiendo-page-subtitle mb-4">
            {pct >= 70 ? '¡Muy bien preparada para el parcial!' : 'Conviene repasar los temas donde fallaste.'}
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="Polaris-Button Polaris-Button--pressable Polaris-Button--variantPrimary Polaris-Button--sizeMedium Polaris-Button--textAlignCenter"
              onClick={reset}
            >
              <span className="Polaris-Text--root Polaris-Text--bodySm Polaris-Text--semibold">Volver a intentar</span>
            </button>
            <button
              type="button"
              className="Polaris-Button Polaris-Button--pressable Polaris-Button--variantSecondary Polaris-Button--sizeMedium Polaris-Button--textAlignCenter"
              onClick={() => {
                setQuestions(QUIZ_DATA);
                setIdx(0);
                setAnswers({});
              }}
            >
              <span className="Polaris-Text--root Polaris-Text--bodySm Polaris-Text--medium">Banco general (16)</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  const item = questions[idx];
  const chosen = answers[idx];
  const hasAnswered = chosen !== undefined;

  return (
    <div>
      <BackButton title="Multiple Choice" onBack={onBack} />

      <div className="propiendo-card p-3 mb-3 flex items-center justify-between gap-2">
        <select
          aria-label="Unidad para nuevo simulacro"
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
          onClick={handleGenerateUnitQuiz}
          className="Polaris-Button Polaris-Button--pressable Polaris-Button--variantSecondary Polaris-Button--sizeMedium Polaris-Button--textAlignCenter shrink-0"
        >
          <span className="Polaris-Text--root Polaris-Text--bodySm Polaris-Text--medium">
            {isGenerating ? 'Creando…' : 'Generar 5'}
          </span>
        </button>
      </div>

      {errorMsg && (
        <div className="mb-3 px-3 py-2 bg-[#fdf3f4] border border-[#f4c0bd] rounded-[8px] text-[12px] text-[#7c0a19]">
          {errorMsg}
        </div>
      )}

      <div className="propiendo-card p-4">
        <div className="flex items-center justify-between text-[12px] text-[#616161] mb-2.5 tabular-nums">
          <span>
            Pregunta {idx + 1} de {questions.length}
          </span>
          <button
            type="button"
            onClick={reset}
            className="border-0 bg-transparent p-0 text-[12px] text-[#616161] hover:text-[#303030] cursor-pointer"
          >
            Reiniciar
          </button>
        </div>

        <h2 className="m-0 mb-3.5 text-[15px] leading-[21px] font-semibold text-[#303030]">{item.q}</h2>

        <div className="flex flex-col gap-2">
          {item.opts.map((opt, oi) => {
            let cls = 'bg-white border-[#dcdcdc] text-[#303030] hover:bg-[#fafafa]';
            if (hasAnswered) {
              if (oi === item.ans) cls = 'bg-[#f2f8f3] border-[#4a8254] text-[#1d4425] font-[550]';
              else if (oi === chosen) cls = 'bg-[#fdf3f4] border-[#c70a24] text-[#7c0a19]';
            }
            return (
              <button
                key={oi}
                type="button"
                disabled={hasAnswered}
                onClick={() => setAnswers((prev) => ({ ...prev, [idx]: oi }))}
                className={`w-full text-left px-3 py-2.5 rounded-[8px] border text-[13px] leading-[18px] cursor-pointer transition-colors ${cls}`}
              >
                {opt}
              </button>
            );
          })}
        </div>

        {hasAnswered && (
          <div className="mt-2.5 px-3 py-2.5 bg-[#f7f7f7] rounded-[8px] text-[12.5px] leading-[1.45] text-[#4a4a4a]">
            {item.exp}
          </div>
        )}

        <div className="flex items-center justify-between gap-2 mt-3.5">
          <button
            type="button"
            disabled={idx === 0}
            onClick={() => setIdx((i) => Math.max(0, i - 1))}
            className="Polaris-Button Polaris-Button--pressable Polaris-Button--variantSecondary Polaris-Button--sizeMedium Polaris-Button--textAlignCenter disabled:opacity-45"
          >
            <span className="Polaris-Text--root Polaris-Text--bodySm Polaris-Text--medium">← Anterior</span>
          </button>
          <button
            type="button"
            onClick={() => setIdx((i) => i + 1)}
            className="Polaris-Button Polaris-Button--pressable Polaris-Button--variantPrimary Polaris-Button--sizeMedium Polaris-Button--textAlignCenter"
          >
            <span className="Polaris-Text--root Polaris-Text--bodySm Polaris-Text--semibold">
              {idx === questions.length - 1 ? 'Ver puntaje' : 'Siguiente →'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
