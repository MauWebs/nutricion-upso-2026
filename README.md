# Nutrición & Enfermería — Guía de Estudio (UPSO 2026)

Aplicación web de estudio **mobile-first** y 100% frontend (React + TypeScript + Tailwind CSS + Vite) basada en el apunte oficial *Resumen de la materia Nutrición — Carrera de Enfermería (UPSO, Ciclo Lectivo 2026)*.

## Funcionalidades principales

1. **Temario / Resúmenes:** Navegación por las 8 unidades (`1`, `2`, `3A`, `3B`, `4`, `5`, `6`, `7`) y sus 141 temas/subtemas con buscador local instantáneo (sin consumo de API), puntos clave, tablas de la cátedra y botón **Resumir este tema con IA**.
2. **Chat Tutor:** Tutoría en español rioplatense con filtro por unidad o modo **Todas las unidades** (selección local automática de los 3–4 temas más relevantes) y botones rápidos de estudio.
3. **Simulador de Examen (Multiple Choice):** Generación de 5 o 10 preguntas (incluyendo casos clínicos cortos de enfermería) en JSON estricto, con corrección instantánea y cita del apunte.
4. **Flashcards:** Mazo interactivo de 8 tarjetas por unidad (frente: concepto/escala/ley; dorso: explicación breve y cita) con giro al tocar.
5. **Rotación automática silenciosa de modelos Gemini:** Ante errores de cuota, saturación o disponibilidad (`429`, `503`, `RESOURCE_EXHAUSTED`, o error de modelo), rota automáticamente entre `gemini-2.5-flash` → `gemini-2.5-flash-lite` → `gemini-2.0-flash` → `gemini-2.0-flash-lite` de forma transparente para la usuaria.

## Uso local

```bash
npm install
npm run dev
```

Para regenerar `src/data/unidades.json` desde `RESUMEN FINAL 2026 NUTRICION & ENFERMERIA.pdf`:

```bash
python scripts/extract_pdf.py
```

## Despliegue en Vercel

1. Subí la carpeta a un repositorio o importala en Vercel.
2. Vercel detecta automáticamente `Vite` (`npm run build` → `dist`).
3. Configurá `VITE_GEMINI_API_KEY` en las variables de entorno del proyecto (`.env` en local o variables de entorno en Vercel).
