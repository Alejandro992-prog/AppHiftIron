---
name: workout-importer-parser
description: >-
  Guía de sincronización y seguridad para el importador y parseador de rutinas
  (Word, PDF, PNG) y los tipos de cronómetro/bloque en Hift Iron Box App.
  Usar al añadir o modificar modos de timer, bloques, formatos de rutina o validadores.
---

# Workout Importer & Parser — Sincronización y Seguridad

En **Hift Iron Box App**, los modos de cronómetro, etiquetas de bloques y rutinas importadas comparten contrato entre parser, modal de edición, cronómetro en vivo y validación Zod.

## Mapa de sincronización obligatoria

Cuando añadas o modifiques un tipo de cronómetro (ej. `amrap`, `emom`, `tabata`, `for_time`, `onoff`, `rest`), estructura de bloque (`groupTimer`) o formato de importación, revisa y mantén sincronizados estos archivos:

1. **Motor y etiquetas puras:**
   - `src/utils/timerLogic.js`: cálculos puros, límites con `clampInt`, formateadores (`formatShortDuration`, resúmenes) y lógica de avance segura tras segundo plano.
2. **Validación estricta (área crítica — requiere doble check de CyberGuard):**
   - `src/utils/schemas.js`: `SectionSchema.groupTimer`, `TimerSettingsSchema` y enum de `type` con rangos enteros acotados.
   - `src/utils/validators.js`: `validateWorkoutPayload` saneando todos los números con `clampInt` / `Number.isFinite` / `Math.round` antes de pasar por Zod.
3. **Parsers e importadores:**
   - `src/utils/documentParser.js` (Word/PDF, etiquetas `buildIronTimerLabel`).
   - `src/utils/pngWorkoutParser.js` (imágenes PNG, `buildBlockTimerLabel`).
   - `src/components/admin/WordImporter.jsx` (editor de bloques importados `BlockTimerEditor`).
4. **Creación y ejecución en UI:**
   - `src/components/admin/CreateRoutineModal.jsx` (modo clásico y modo estructurado por bloques, edición de rutina existente y persistencia de `timerSettings`).
   - `src/components/timer/BoxTimer.jsx`, `src/components/timer/InlineBlockTimer.jsx` y `src/components/athlete/RoutineDetail.jsx`.
5. **Pruebas unitarias en Vitest:**
   - Añadir/actualizar casos en `src/utils/__tests__/` (`timerLogic.test.js`, `documentParser.test.js`, `environmentAndImporter.test.js`, `workoutVisibility.test.js`) cubriendo límites, `NaN`/`Infinity`, valores decimales y etiquetas generadas.

## Reglas de seguridad obligatorias en parsers e importadores

- **Límites de archivo y formato:** validar tamaño máximo de subida, MIME real y *magic bytes* antes de procesar `.docx`, `.pdf` o `.png`.
- **Regex sin ReDoS:** evitar cuantificadores anidados o backtracking catastrófico sobre texto libre extraído de documentos.
- **Acotado numérico estricto:** ningún campo de tiempo, rondas o descanso puede llegar a estado o base de datos sin pasar por Zod y `clampInt` (ej. segundos de trabajo/descanso y rondas dentro de rangos finitos).
- **Sin HTML inseguro:** nunca renderizar texto importado con `dangerouslySetInnerHTML` ni `innerHTML`.
