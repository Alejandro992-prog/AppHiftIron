import { describe, it, expect } from 'vitest';
import { parseWorkoutText, isIronProgramFichaText } from '../documentParser';
import { validateWorkoutPayload } from '../validators';

const FULL_3_PAGE_PDF_TEXT = `
HIFT IRON BOX / IRON PROGRAM
FULL BODY + CORE
SEMANA 1 · SESIÓN 01 · PARTE 1/3
PREPARACIÓN
Calentamiento + aproximaciones
1 0-2 min: 2 vueltas de 5 sentadillas tempo 3-2-1 + 15 s
Push-Up Iso Hold (mantener sin moverse) a 90°.
2 2-4 min: Belt Squat x 8 al 40% y Press banca con 2
mancuernas, banco plano 0°, x 5 ligeras.
3 4-6 min: Belt x 5 al 60% + press x 3 al 60%.
4 6-8 min: Belt x 3 al 80% + press x 2 al 75%. Sin fatiga.
¿Cómo elegir el peso?
Las cargas de aproximación (40%, 60%, 80%) se calculan sobre el
peso que usarás en el ejercicio principal. No busques cansarte.
BLOQUE A · EMPIEZA AQUÍ
Sigue el orden y descansa como se indica
1 Haz ambos ejercicios, luego descansa | 12 min 4 rondas:
8 Belt Squat (deja 2 repeticiones más posibles) + 8
Bench Press con 2 mancuernas (banco plano 0°) (deja 2
repeticiones más posibles).
2 Descanso: 90 s después de la pareja.
IRON PROGRAM · LEE → ENTRENA → DESCANSA

HIFT IRON BOX / IRON PROGRAM
FULL BODY + CORE
SEMANA 1 · SESIÓN 01 · PARTE 2/3
BLOQUE B · SIGUIENTE PASO
Sigue las vueltas o turnos indicados
1 Cada 1:30 x 8, alternando A/B: ventanas impares A = 8
Romanian Deadlift con 2 mancuernas
2 ventanas pares B = 8 Chest Supported Row con 2
mancuernas, banco 30-45°.
3 Secuencia A-B-A-B-A-B-A-B (4 exposiciones de cada). deja
margen para 2-3 repeticiones más.
4 Descansar resto de cada ventana.
BLOQUE C · CONTINÚA
Lee cada paso antes de empezar
1 repetir a ritmo controlado | 8 min 8 Goblet Squat con 1
mancuerna + 10 Shoulder Press con 2 mancuernas
(banco 75-85°). esfuerzo moderado (6-7/10). Ritmo
controlado
2 no buscar el máximo de rondas.
IRON PROGRAM · LEE → ENTRENA → DESCANSA

HIFT IRON BOX / IRON PROGRAM
FULL BODY + CORE
SEMANA 1 · SESIÓN 01 · PARTE 3/3
BLOQUE D · FINAL
Cuando no exista bloque D, termina en el C
1 4 rondas de 60 s: 20 s Dead Bug (repeticiones lentas),
10 s transición, 15 s Pallof Iso Hold (mantener sin
moverse) lado izquierdo + 15 s lado derecho.
2 Polea a altura del esternón.
3 Ambos lados en CADA ronda sin rondas impares.
¿MÁQUINA OCUPADA?
Cambia solo el ejercicio indicado
1 BELT SQUAT → Hack Squat o Prensa bilateral (principal
de rodilla) PRESS BANCA CON 2 mancuernas → Press
convergente plano 0° (principal de empuje) PALLOF EN
POLEA → Pallof con banda a altura del esternón
Cómo leer esta ficha
Repeticiones: cada ejecución del movimiento. Rondas: repetir la
secuencia completa. Un trabajo a cada lado debe ser igual.
Descansa siempre cuando lo indique el bloque.
IRON PROGRAM · LEE → ENTRENA → DESCANSA
`;

describe('Parser Ficha PDF Iron Program', () => {
  it('detecta el formato Iron Program y extrae los 6 bloques completos con sus pasos, callouts y cronómetros', () => {
    expect(isIronProgramFichaText(FULL_3_PAGE_PDF_TEXT)).toBe(true);

    const workout = parseWorkoutText(FULL_3_PAGE_PDF_TEXT, 'mon');
    expect(workout.title).toBe('FULL BODY + CORE');
    expect(workout.subtitle).toBe('SEMANA 1 · SESIÓN 01');
    expect(workout.timerSettings.layout).toBe('iron_card');
    expect(workout.sections).toHaveLength(6);

    // 1. PREPARACIÓN (4 pasos + callout)
    expect(workout.sections[0].name).toBe('PREPARACIÓN');
    expect(workout.sections[0].subtitle).toBe('Calentamiento + aproximaciones');
    expect(workout.sections[0].headerColor).toBe('#376492');
    expect(workout.sections[0].exercises).toHaveLength(4);
    expect(workout.sections[0].callout?.title).toBe('¿Cómo elegir el peso?');

    // 2. BLOQUE A (2 pasos, no parte la línea que empieza por "8 Belt Squat")
    expect(workout.sections[1].name).toBe('BLOQUE A · EMPIEZA AQUÍ');
    expect(workout.sections[1].headerColor).toBe('#13233A');
    expect(workout.sections[1].exercises).toHaveLength(2);
    expect(workout.sections[1].exercises[0].name).toContain('8 Belt Squat');
    expect(workout.sections[1].groupTimer.type).toBe('rest');
    expect(workout.sections[1].groupTimer.seconds).toBe(90);

    // 3. BLOQUE B (4 pasos, intervalo 1:30 x 8)
    expect(workout.sections[2].name).toBe('BLOQUE B · SIGUIENTE PASO');
    expect(workout.sections[2].headerColor).toBe('#1C7C8C');
    expect(workout.sections[2].exercises).toHaveLength(4);
    expect(workout.sections[2].groupTimer.type).toBe('interval');
    expect(workout.sections[2].groupTimer.seconds).toBe(90);
    expect(workout.sections[2].groupTimer.rounds).toBe(8);

    // 4. BLOQUE C (2 pasos, AMRAP 8 min)
    expect(workout.sections[3].name).toBe('BLOQUE C · CONTINÚA');
    expect(workout.sections[3].headerColor).toBe('#AE6B1E');
    expect(workout.sections[3].exercises).toHaveLength(2);
    expect(workout.sections[3].groupTimer.type).toBe('amrap');
    expect(workout.sections[3].groupTimer.minutes).toBe(8);

    // 5. BLOQUE D (3 pasos, intervalo 60s x 4)
    expect(workout.sections[4].name).toBe('BLOQUE D · FINAL');
    expect(workout.sections[4].headerColor).toBe('#6E4B9E');
    expect(workout.sections[4].exercises).toHaveLength(3);
    expect(workout.sections[4].groupTimer.type).toBe('interval');
    expect(workout.sections[4].groupTimer.seconds).toBe(60);
    expect(workout.sections[4].groupTimer.rounds).toBe(4);

    // 6. ¿MÁQUINA OCUPADA? (1 paso + callout + sin crono)
    expect(workout.sections[5].name).toBe('¿MÁQUINA OCUPADA?');
    expect(workout.sections[5].headerColor).toBe('#1D7A4E');
    expect(workout.sections[5].exercises).toHaveLength(1);
    expect(workout.sections[5].groupTimer.type).toBe('none');
    expect(workout.sections[5].callout?.title).toBe('Cómo leer esta ficha');

    // Validación Zod completa (con visibilidad explícita asignada por el Coach)
    const validated = validateWorkoutPayload({
      ...workout,
      visibility: workout.zone === 'competitors' ? 'competidor' : 'gimnasio'
    });
    expect(validated.sections).toHaveLength(6);
    expect(validated.view_mode).toBe('structured');
  });
});
