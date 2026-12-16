import mammoth from 'mammoth';
import { extractTextFromPdf } from './pdfParser.js';
import { generateSecureId, sanitizeText } from './validators.js';
import { formatOnOffSummary } from './timerLogic.js';

/**
 * Extrae texto de un archivo .docx usando Mammoth
 * @param {File} file 
 * @returns {Promise<string>}
 */
export async function extractTextFromDocx(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = async (event) => {
      try {
        const arrayBuffer = event.target.result;
        const result = await mammoth.extractRawText({ arrayBuffer });
        resolve(result.value || '');
      } catch (err) {
        reject(err);
      }
    };
    reader.onerror = (err) => reject(err);
    reader.readAsArrayBuffer(file);
  });
}

/**
 * Extrae texto unificado de cualquier documento soportado (PDF, Word .docx/.doc, TXT)
 * @param {File} file 
 * @returns {Promise<{ text: string, fileType: 'pdf'|'docx'|'txt' }>}
 */
const MAX_DOCUMENT_SIZE_BYTES = 10 * 1024 * 1024; // 10 Megabytes

export async function extractTextFromFile(file) {
  if (!file) {
    throw new Error('No se ha proporcionado ningún archivo.');
  }

  if (file.size > MAX_DOCUMENT_SIZE_BYTES) {
    throw new Error('El archivo excede el tamaño máximo permitido de 10 MB.');
  }

  const fileName = (file.name || '').toLowerCase();

  if (fileName.endsWith('.pdf')) {
    if (typeof file.arrayBuffer === 'function') {
      const header = new Uint8Array((await file.arrayBuffer()).slice(0, 5));
      const isPdfMagic =
        header.length >= 5 &&
        header[0] === 0x25 &&
        header[1] === 0x50 &&
        header[2] === 0x44 &&
        header[3] === 0x46 &&
        header[4] === 0x2d;
      if (!isPdfMagic) {
        throw new Error('El archivo no tiene una cabecera PDF válida.');
      }
    }
    const text = await extractTextFromPdf(file);
    return { text, fileType: 'pdf' };
  }

  if (fileName.endsWith('.docx')) {
    if (typeof file.arrayBuffer === 'function') {
      const header = new Uint8Array((await file.arrayBuffer()).slice(0, 4));
      const isZipMagic =
        header.length >= 4 &&
        header[0] === 0x50 &&
        header[1] === 0x4b &&
        header[2] === 0x03 &&
        header[3] === 0x04;
      if (!isZipMagic) {
        throw new Error('El archivo no tiene una cabecera DOCX válida.');
      }
    }
    const text = await extractTextFromDocx(file);
    return { text, fileType: 'docx' };
  }

  if (fileName.endsWith('.doc')) {
    throw new Error('El formato Word binario antiguo (.doc) no es compatible. Por favor guárdalo como .docx (Word moderno) o expórtalo a PDF.');
  }

  if (fileName.endsWith('.txt')) {
    const text = await file.text();
    return { text, fileType: 'txt' };
  }

  throw new Error('Formato no soportado. Por favor sube un documento PDF (.pdf) o Word (.docx).');
}

/**
 * Helper to clean text
 */
function cleanLineText(line = '') {
  return line.replace(/^[\s•*–—·-]+\s*/, '').trim();
}

/**
 * Helper to format seconds to MM:SS
 */
export function formatSecondsToTimer(sec = 0) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
}

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;
const MAX_PARSER_LINES = 2000;
const MAX_LINE_LENGTH = 1000;

function ensureSafeHexColor(hex, fallback = '#13233A') {
  return typeof hex === 'string' && HEX_COLOR_RE.test(hex) ? hex : fallback;
}

function buildIronTimerLabel(gt) {
  const t = gt?.type || 'none';
  if (t === 'none') return 'Sin cronómetro';
  if (t === 'fortime') return `FOR TIME • Cap ${gt.minutes || 15} min`;
  if (t === 'amrap') return `AMRAP • ${gt.minutes || 12} min`;
  if (t === 'emom') return `EMOM • ${gt.minutes || 12} min (cada ${gt.emomIntervalMinutes || 1}')`;
  if (t === 'tabata') {
    return `TABATA • ${gt.rounds || 8}×(${gt.tabataWorkSeconds || 20}s/${gt.tabataRestSeconds || 10}s)`;
  }
  if (t === 'onoff') {
    return formatOnOffSummary(gt.workSeconds ?? 40, gt.restSeconds ?? 20, gt.rounds ?? 6);
  }
  if (t === 'interval') {
    const sec = gt.seconds || 90;
    const r = gt.rounds || 4;
    return `Cada ${formatSecondsToTimer(sec)} × ${r} rondas`;
  }
  return `Descanso entre series (${gt?.seconds || 90}s)`;
}

function inferIronBlockTimer(blockName = '', steps = []) {
  const titleNorm = blockName.toLowerCase();
  const fullText = `${blockName}\n${steps.map(s => s.name || '').join('\n')}`.slice(0, 4000);
  const lower = fullText.toLowerCase();

  if (
    titleNorm.includes('máquina') ||
    titleNorm.includes('maquina') ||
    titleNorm.includes('ocupada') ||
    titleNorm.includes('nota')
  ) {
    return { type: 'none', seconds: 60, minutes: 10, rounds: 1, label: 'Sin cronómetro' };
  }

  // 1. "Cada 1:30 x 8" / "Every 2:00 x 6"
  const everyMinSec = lower.match(/(?:cada|every)\s+(\d{1,2}):(\d{2})\s*(?:x|×|por)?\s*(\d{1,2})?/);
  if (everyMinSec) {
    const secs = Math.min(3600, parseInt(everyMinSec[1], 10) * 60 + parseInt(everyMinSec[2], 10));
    const rounds = everyMinSec[3] ? Math.min(30, parseInt(everyMinSec[3], 10)) : 6;
    const timer = {
      type: 'interval',
      seconds: Math.max(5, secs),
      intervalSeconds: Math.max(5, secs),
      rounds,
      minutes: Math.max(1, Math.round((secs * rounds) / 60))
    };
    timer.label = buildIronTimerLabel(timer);
    return timer;
  }

  // 2. "4 rondas de 60 s"
  const roundsOfSec = lower.match(/(\d{1,2})\s+rondas?\s+de\s+(\d{1,3})\s*(?:s\b|seg)/);
  if (roundsOfSec) {
    const rounds = Math.min(30, parseInt(roundsOfSec[1], 10));
    const secs = Math.max(5, Math.min(3600, parseInt(roundsOfSec[2], 10)));
    const timer = {
      type: 'interval',
      seconds: secs,
      intervalSeconds: secs,
      rounds,
      minutes: Math.max(1, Math.round((secs * rounds) / 60))
    };
    timer.label = buildIronTimerLabel(timer);
    return timer;
  }

  // 3. Tabata
  if (lower.includes('tabata')) {
    const timer = {
      type: 'tabata',
      rounds: 8,
      tabataWorkSeconds: 20,
      tabataRestSeconds: 10,
      seconds: 20,
      minutes: 4
    };
    timer.label = buildIronTimerLabel(timer);
    return timer;
  }

  // 4. EMOM / E2MOM
  const emomMatch = lower.match(/\be(\d)?mom\s*(\d{1,2})?/);
  if (emomMatch) {
    const intervalMin = emomMatch[1] ? parseInt(emomMatch[1], 10) : 1;
    const mins = emomMatch[2] ? parseInt(emomMatch[2], 10) : 12;
    const timer = {
      type: 'emom',
      minutes: mins,
      emomIntervalMinutes: intervalMin,
      seconds: intervalMin * 60,
      rounds: Math.max(1, Math.floor(mins / intervalMin))
    };
    timer.label = buildIronTimerLabel(timer);
    return timer;
  }

  // 5. "Descanso: 90 s"
  const restSec = lower.match(/descanso[:\s]+(\d{1,3})\s*(?:s\b|seg)/);
  if (restSec) {
    const secs = Math.max(5, Math.min(600, parseInt(restSec[1], 10)));
    const timer = { type: 'rest', seconds: secs, minutes: 12, rounds: 1 };
    timer.label = buildIronTimerLabel(timer);
    return timer;
  }

  // 6. "repetir a ritmo controlado | 8 min" o "AMRAP 8 min"
  const amrapMatch = lower.match(/(?:amrap|ritmo controlado\s*\|?)\s*(\d{1,2})\s*min/);
  if (amrapMatch) {
    const mins = Math.max(1, Math.min(120, parseInt(amrapMatch[1], 10)));
    const timer = { type: 'amrap', minutes: mins, seconds: mins * 60, rounds: 1 };
    timer.label = buildIronTimerLabel(timer);
    return timer;
  }

  // 7. Preparación por ventanas "0-2 min ... 6-8 min"
  const windows = [...lower.matchAll(/\b\d{1,2}\s*-\s*(\d{1,2})\s*min\b/g)];
  if (windows.length >= 2) {
    const maxMin = Math.min(60, Math.max(...windows.map(m => parseInt(m[1], 10))));
    const timer = { type: 'fortime', minutes: maxMin || 8, seconds: (maxMin || 8) * 60, rounds: 1 };
    timer.label = buildIronTimerLabel(timer);
    return timer;
  }

  // 8. Genérico "12 min"
  const genericMin = lower.match(/\b(\d{1,2})\s*min\b/);
  if (genericMin) {
    const mins = Math.max(1, Math.min(120, parseInt(genericMin[1], 10)));
    const timer = { type: 'fortime', minutes: mins, seconds: mins * 60, rounds: 1 };
    timer.label = buildIronTimerLabel(timer);
    return timer;
  }

  const fallback = { type: 'rest', seconds: 60, minutes: 10, rounds: 1 };
  fallback.label = buildIronTimerLabel(fallback);
  return fallback;
}

function matchIronBlockHeader(line = '') {
  const upper = line.trim().toUpperCase();
  if (/^PREPARACI[OÓ]N(?:\b|\s|[·•:-])/.test(upper)) {
    return { color: '#376492' };
  }
  if (/^BLOQUE\s+A(?:\b|\s|[·•:-])/.test(upper)) {
    return { color: '#13233A' };
  }
  if (/^BLOQUE\s+B(?:\b|\s|[·•:-])/.test(upper)) {
    return { color: '#1C7C8C' };
  }
  if (/^BLOQUE\s+C(?:\b|\s|[·•:-])/.test(upper)) {
    return { color: '#AE6B1E' };
  }
  if (/^BLOQUE\s+D(?:\b|\s|[·•:-])/.test(upper)) {
    return { color: '#6E4B9E' };
  }
  if (/^BLOQUE\s+E(?:\b|\s|[·•:-])/.test(upper)) {
    return { color: '#B91C1C' };
  }
  if (/^BLOQUE\s+[F-Z0-9](?:\b|\s|[·•:-])/.test(upper)) {
    return { color: '#376492' };
  }
  if (/^¿?M[AÁ]QUINA\s+OCUPADA\??$/.test(upper)) {
    return { color: '#1D7A4E' };
  }
  return null;
}

function isIronCalloutTitle(line = '') {
  const low = line.trim().toLowerCase();
  return (
    low.startsWith('¿cómo elegir el peso') ||
    low.startsWith('como elegir el peso') ||
    low.startsWith('cómo leer esta ficha') ||
    low.startsWith('como leer esta ficha') ||
    (low.startsWith('¿cómo ') && low.endsWith('?') && low.length <= 80)
  );
}

function isIronFooterLine(line = '') {
  const upper = line.trim().toUpperCase();
  return upper.includes('IRON PROGRAM') && (upper.includes('ENTRENA') || upper.includes('DESCANSA'));
}

function isIronBrandLine(line = '') {
  const upper = line.trim().toUpperCase();
  return upper.includes('HIFT IRON BOX') && upper.includes('IRON PROGRAM');
}

function isIronSessionMetaLine(line = '') {
  const upper = line.trim().toUpperCase();
  return /^SEMANA\s+\d+/.test(upper) && (upper.includes('SESI') || upper.includes('PARTE'));
}

/**
 * Detecta si un texto extraído de PDF/Word/portapapeles corresponde al formato oficial
 * de Ficha Iron Program (cabecera HIFT IRON BOX / PREPARACIÓN / BLOQUE A-D / ¿MÁQUINA OCUPADA?)
 */
export function isIronProgramFichaText(rawText = '') {
  if (!rawText || typeof rawText !== 'string') return false;
  const lines = rawText
    .split(/\r?\n/)
    .slice(0, MAX_PARSER_LINES)
    .map(l => l.trim().slice(0, MAX_LINE_LENGTH))
    .filter(Boolean);

  let blockHeaderHits = 0;
  let hasIronSignature = false;

  for (const line of lines) {
    if (isIronBrandLine(line) || isIronFooterLine(line) || isIronSessionMetaLine(line)) {
      hasIronSignature = true;
    }
    if (matchIronBlockHeader(line)) {
      blockHeaderHits++;
    }
  }

  return blockHeaderHits >= 2 || (hasIronSignature && blockHeaderHits >= 1);
}

/**
 * Parser dedicado de máxima precisión (100% Unicode sin OCR) para Fichas PDF de Iron Program.
 * Reconstruye exactamente título, semana/sesión, bloques con sus colores oficiales,
 * pasos numerados (1, 2, 3, 4...), cajas informativas menta y cronómetros sugeridos por bloque.
 */
export function parseIronProgramFichaText(rawText, defaultDayId = 'mon') {
  const lines = rawText
    .split(/\r?\n/)
    .slice(0, MAX_PARSER_LINES)
    .map(l => l.replace(/\s+/g, ' ').trim().slice(0, MAX_LINE_LENGTH))
    .filter(Boolean);

  let brandHeader = 'HIFT IRON BOX / IRON PROGRAM';
  let title = '';
  let sessionMeta = '';
  let footerNote = 'IRON PROGRAM · LEE → ENTRENA → DESCANSA';

  const sections = [];
  let currentSection = null;
  let activeCallout = null;
  let expectingBlockSubtitle = false;
  let expectingStandaloneStepText = false;
  let inPageHeader = false;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    // 1. Cabecera superior repetida en cada página del PDF
    if (isIronBrandLine(line)) {
      brandHeader = sanitizeText(line, 120);
      inPageHeader = true;
      activeCallout = null;
      expectingBlockSubtitle = false;
      continue;
    }

    if (isIronSessionMetaLine(line)) {
      const cleanedMeta = line.replace(/\s*[·•-]\s*PARTE\s*\d+\s*\/\s*\d+/i, '').trim();
      if (!sessionMeta && cleanedMeta) {
        sessionMeta = sanitizeText(cleanedMeta, 120);
      }
      inPageHeader = false;
      activeCallout = null;
      expectingBlockSubtitle = false;
      continue;
    }

    if (inPageHeader && !matchIronBlockHeader(line) && !isIronFooterLine(line)) {
      if (!title) {
        title = sanitizeText(line, 120);
      }
      continue;
    }

    // 2. Pie de página repetido en cada página del PDF
    if (isIronFooterLine(line)) {
      footerNote = sanitizeText(line, 120);
      activeCallout = null;
      expectingBlockSubtitle = false;
      expectingStandaloneStepText = false;
      inPageHeader = false;
      continue;
    }

    // Ignorar título repetido en páginas 2/3 si aparece fuera de inPageHeader
    if (title && line.toUpperCase() === title.toUpperCase()) {
      continue;
    }

    // 3. Cabecera de Bloque (PREPARACIÓN, BLOQUE A/B/C/D, ¿MÁQUINA OCUPADA?)
    const blockMatch = matchIronBlockHeader(line);
    if (blockMatch) {
      activeCallout = null;
      expectingStandaloneStepText = false;
      const newSec = {
        name: sanitizeText(line, 160),
        subtitle: '',
        headerColor: ensureSafeHexColor(blockMatch.color, '#13233A'),
        duration: '15 min',
        blockType: 'iron_card',
        callout: null,
        exercises: []
      };
      sections.push(newSec);
      currentSection = newSec;
      expectingBlockSubtitle = true;
      continue;
    }

    // 4. Caja informativa color menta (¿Cómo elegir el peso? / Cómo leer esta ficha)
    if (isIronCalloutTitle(line)) {
      expectingBlockSubtitle = false;
      expectingStandaloneStepText = false;
      activeCallout = {
        title: sanitizeText(line, 160),
        text: ''
      };
      if (currentSection && !currentSection.callout) {
        currentSection.callout = activeCallout;
      }
      continue;
    }

    if (activeCallout) {
      activeCallout.text = sanitizeText(
        activeCallout.text ? `${activeCallout.text} ${line}` : line,
        600
      );
      continue;
    }

    // Si todavía no había bloque activo, crear uno por defecto
    if (!currentSection) {
      currentSection = {
        name: 'BLOQUE 1',
        subtitle: '',
        headerColor: '#13233A',
        duration: '15 min',
        blockType: 'iron_card',
        callout: null,
        exercises: []
      };
      sections.push(currentSection);
    }

    const expectedNextStep = currentSection.exercises.length + 1;

    // 5. Número de paso aislado en su propia línea (ej: "1" seguido del texto en la línea siguiente)
    if (line === String(expectedNextStep) && currentSection.exercises.length < 30) {
      expectingBlockSubtitle = false;
      currentSection.exercises.push({ name: '', sets: '', reps: '', notes: '' });
      expectingStandaloneStepText = true;
      continue;
    }

    // 6. Línea que empieza con el número exacto del siguiente paso ("1 0-2 min: ...", "2 Descanso: ...")
    const stepPrefixMatch = line.match(/^(\d{1,2})\s+(.+)$/);
    if (stepPrefixMatch) {
      const num = parseInt(stepPrefixMatch[1], 10);
      const restOfLine = stepPrefixMatch[2].trim();
      const looksLikeContinuationUnit = /^(?:repeticiones|reps|mancuernas|mancuerna|s\b|seg|segundos|vueltas|rondas|min\b)/i.test(restOfLine);

      if (
        num === expectedNextStep &&
        currentSection.exercises.length < 30 &&
        (!looksLikeContinuationUnit || expectingBlockSubtitle || currentSection.exercises.length === 0)
      ) {
        expectingBlockSubtitle = false;
        expectingStandaloneStepText = false;
        currentSection.exercises.push({
          name: sanitizeText(restOfLine, 600),
          sets: '',
          reps: '',
          notes: ''
        });
        continue;
      }
    }

    // 7. Subtítulo del bloque (primera línea justo debajo del banner de color)
    if (expectingBlockSubtitle) {
      currentSection.subtitle = sanitizeText(line, 200);
      expectingBlockSubtitle = false;
      continue;
    }

    // 8. Continuación del paso actual (o apertura del paso 1 si no trajo prefijo numérico)
    if (expectingStandaloneStepText && currentSection.exercises.length > 0) {
      const lastEx = currentSection.exercises[currentSection.exercises.length - 1];
      lastEx.name = sanitizeText(line, 600);
      expectingStandaloneStepText = false;
      continue;
    }

    if (currentSection.exercises.length === 0) {
      currentSection.exercises.push({
        name: sanitizeText(line, 600),
        sets: '',
        reps: '',
        notes: ''
      });
    } else {
      const lastEx = currentSection.exercises[currentSection.exercises.length - 1];
      lastEx.name = sanitizeText(
        lastEx.name ? `${lastEx.name} ${line}` : line,
        600
      );
    }
  }

  const finalTitle = sanitizeText(title || 'ENTRENAMIENTO IRON PROGRAM', 120);
  const lowTitle = finalTitle.toLowerCase();
  let detectedMuscleGroup = 'full_body';
  if (lowTitle.includes('pierna') || lowTitle.includes('glúteo') || lowTitle.includes('gluteo') || lowTitle.includes('lower')) {
    detectedMuscleGroup = 'legs_glutes';
  } else if (lowTitle.includes('pecho') || lowTitle.includes('tríceps') || lowTitle.includes('push') || lowTitle.includes('empuje')) {
    detectedMuscleGroup = 'chest_triceps';
  } else if (lowTitle.includes('espalda') || lowTitle.includes('hombro') || lowTitle.includes('pull') || lowTitle.includes('tirón')) {
    detectedMuscleGroup = 'back_shoulders';
  } else if (lowTitle.includes('core') && !lowTitle.includes('full body')) {
    detectedMuscleGroup = 'core_mobility';
  }

  const cleanSections = sections
    .slice(0, 20)
    .map(sec => {
      const validExercises = (sec.exercises || [])
        .filter(ex => (ex.name || '').trim().length > 0)
        .slice(0, 30);
      const inferredTimer = inferIronBlockTimer(sec.name, validExercises);
      return {
        ...sec,
        headerColor: ensureSafeHexColor(sec.headerColor, '#13233A'),
        exercises: validExercises,
        groupTimer: inferredTimer,
        rounds: inferredTimer.rounds && inferredTimer.rounds > 1 ? inferredTimer.rounds : undefined
      };
    })
    .filter(sec => sec.exercises.length > 0 || sec.callout);

  if (cleanSections.length === 0) {
    throw new Error('No se pudieron extraer bloques de ejercicios de la ficha PDF.');
  }

  return {
    id: generateSecureId('wod'),
    zone: 'traditional',
    dayId: defaultDayId,
    muscleGroup: detectedMuscleGroup,
    title: finalTitle,
    subtitle: sessionMeta,
    category: 'gym',
    type: 'IRON PROGRAM FICHA',
    duration: '50 MIN',
    level: 'Personalizado',
    description: sanitizeText(
      sessionMeta ? `${sessionMeta} · Importado desde PDF oficial Iron Program.` : 'Importado desde PDF oficial Iron Program.',
      500
    ),
    viewMode: 'structured',
    classicContent: '',
    timerSettings: {
      enabled: false,
      layout: 'iron_card',
      brandHeader,
      sessionMeta,
      footerNote
    },
    sections: cleanSections
  };
}

/**
 * Parser inteligente de rutinas y entrenamientos para HIFT Iron Box
 * Soporta Ficha Iron Program PDF (100% fidelidad), formato oficial HIFT Every/E2MOM/Warm-up y WODs.
 * @param {string} rawText 
 * @param {string} defaultDayId 
 * @returns {object} Rutina estructurada lista para publicar en la app
 */
export function parseWorkoutText(rawText, defaultDayId = 'mon') {
  if (!rawText || !rawText.trim()) {
    throw new Error('El documento está vacío o no contiene texto legible.');
  }

  // Prioridad 1: Detectar automáticamente formato Ficha Iron Program (PDF oficial sin errores de OCR)
  if (isIronProgramFichaText(rawText)) {
    return parseIronProgramFichaText(rawText, defaultDayId);
  }

  const rawLines = rawText
    .split(/\r?\n/)
    .map(line => line.trim())
    .filter(line => line.length > 0);

  if (rawLines.length === 0) {
    throw new Error('No se detectaron líneas de texto para procesar.');
  }

  // Filtrar cabeceras y pies de página típicos de documentos impresos
  const filteredLines = [];
  let headerDescription = '';

  for (const line of rawLines) {
    // Descartar números de página y membretes
    if (/^hift iron box\s*[-–]\s*sesi[oó]n.*p[aá]gina/i.test(line) || /^p[aá]gina\s*\d+/i.test(line)) {
      continue;
    }
    // Guardar descripción metodológica si aparece
    if (/sesi[oó]n base generada siguiendo|metodolog[ií]a|criterios de calentamiento/i.test(line)) {
      headerDescription = line;
      continue;
    }
    filteredLines.push(line);
  }

  if (filteredLines.length === 0) {
    throw new Error('El documento no contiene contenido de entrenamiento válido.');
  }

  // Detectar Día de la Semana con límites de palabra estrictos para evitar falsos positivos
  // (por ejemplo: 'dominadas' no debe activar 'dom', ni 'martillo' debe activar 'mar')
  let detectedDayId = defaultDayId;
  const dayPatterns = [
    { regex: /\b(lunes|mon|lun)\b/i, id: 'mon' },
    { regex: /\b(martes|tue|mar)\b/i, id: 'tue' },
    { regex: /\b(mi[eé]rcoles|wed|mie)\b/i, id: 'wed' },
    { regex: /\b(jueves|thu|jue)\b/i, id: 'thu' },
    { regex: /\b(viernes|fri|vie)\b/i, id: 'fri' },
    { regex: /\b(s[aá]bado|sat|s[aá]b)\b/i, id: 'sat' },
    { regex: /\b(domingo|sun|dom)\b/i, id: 'sun' }
  ];

  let dayDetected = false;
  for (const line of filteredLines.slice(0, 10)) {
    for (const dp of dayPatterns) {
      if (dp.regex.test(line)) {
        detectedDayId = dp.id;
        dayDetected = true;
        break;
      }
    }
    if (dayDetected) break; // Detener una vez hallado el día para no sobreescribir con ejercicios posteriores
  }

  // Detectar Duración Estimada total
  let totalEstimatedDuration = '45 MIN';
  const durationMatch = rawText.match(/duraci[oó]n\s*estimada\s*:\s*(\d+)['\s*min]*/i);
  if (durationMatch) {
    totalEstimatedDuration = `${durationMatch[1]} MIN`;
  }

  // Detección de Título y Subtítulo
  let title = filteredLines[0].trim();
  let subtitle = '';

  if (filteredLines.length > 1 && !/warm-?up|calentamiento|every|emom|bloque|parte/i.test(filteredLines[1])) {
    if (/^[A-Z0-9-]+\s*[-–]\s*/i.test(filteredLines[1]) || filteredLines[1].length < 40) {
      subtitle = filteredLines[1].trim();
    }
  }

  // Detectar Zona, Categoría y Grupo Muscular
  const lowerText = rawText.toLowerCase();
  let detectedZone = 'traditional';
  let detectedCategory = 'gym';
  let detectedType = 'HIFT / HIPERTROFIA';
  let detectedMuscleGroup = 'full_body';

  if (lowerText.includes('competitor') || lowerText.includes('crossfit') || lowerText.includes('metcon') || lowerText.includes('halterofilia')) {
    detectedZone = 'competitors';
    detectedCategory = 'crossfit_competitor';
    detectedType = 'COMPETITORS / WOD';
  } else {
    detectedZone = 'traditional';
    detectedCategory = 'gym';
    detectedType = 'HIFT STRENGTH / HYPERTROPHY';
  }

  if (lowerText.includes('lower body') || lowerText.includes('lb-') || lowerText.includes('pierna') || lowerText.includes('glúteo') || lowerText.includes('gluteo')) {
    detectedMuscleGroup = 'legs_glutes';
  } else if (lowerText.includes('upper body') || lowerText.includes('ub-') || lowerText.includes('torso')) {
    detectedMuscleGroup = 'chest_triceps';
  } else if (lowerText.includes('core') && !lowerText.includes('lower body')) {
    detectedMuscleGroup = 'core_mobility';
  }

  // Parser de Bloques / Secciones
  const sections = [];
  let currentSection = null;

  // Regex para detectar cabeceras de bloque (soporta A -, A), Bloque A, 1 -, I -)
  // 1. Warm-up - 8' o A - Warm-up o A. Calentamiento
  const warmupRegex = /^(?:([A-Z\d]+|[IVX]+)[\s).–-]+\s*)?(?:warm-?up|calentamiento)(?:.*?\b(\d+)\s*['\s*min]*)?/i;
  // 2. A - Every 2'30" x 4 - 10' o A) Every...
  const everyMinSecRegex = /^([A-Z\d]+|[IVX]+)[\s).–-]+\s*every\s*(\d+)'(?:(\d+)"?)?\s*x\s*(\d+)(?:\s*[-–:]\s*(\d+)['\s*min]*)?/i;
  // 3. C - E2MOM x 4 - 8' o EMOM x 4
  const emomRegex = /^([A-Z\d]+|[IVX]+)[\s).–-]+\s*e(\d*)mom\s*x\s*(\d+)(?:\s*[-–:]\s*(\d+)['\s*min]*)?/i;
  // 4. D - Every 90" x 4 - 6'
  const everySecRegex = /^([A-Z\d]+|[IVX]+)[\s).–-]+\s*every\s*(\d+)"\s*x\s*(\d+)(?:\s*[-–:]\s*(\d+)['\s*min]*)?/i;
  // 5. AMRAP X' o FOR TIME Cap X' (con A. o A - o directo)
  const amrapRegex = /^(?:([A-Z\d]+)\s*[-–:.)]\s*)?amrap\s*(\d+)['\s*min]*/i;
  const forTimeRegex = /^(?:([A-Z\d]+)\s*[-–:.)]\s*)?for\s*time.*?(?:cap|tiempo)?\s*(\d+)['\s*min]*/i;
  // 6. Bloque tradicional / Grupo
  const genericBlockRegex = /^(?:bloque|parte|grupo)\s*([A-Z\d]+)[:\s-]*(.*)/i;

  const pushCurrentSection = () => {
    if (currentSection && (currentSection.exercises.length > 0 || currentSection.isSpecialBlock)) {
      sections.push({ ...currentSection });
    }
  };

  // Comenzar a escanear líneas a partir del final del encabezado
  let startIndex = 1;
  if (subtitle && filteredLines[1] === subtitle) {
    startIndex = 2;
  }

  for (let i = startIndex; i < filteredLines.length; i++) {
    const line = filteredLines[i].trim();

    // Descartar duración estimada (ya fue capturada)
    if (/^duraci[oó]n\s*estimada/i.test(line)) {
      continue;
    }

    // 1. Warm-up
    const warmMatch = line.match(warmupRegex);
    if (warmMatch) {
      pushCurrentSection();
      const letter = warmMatch[1] ? warmMatch[1].toUpperCase() : 'W';
      const minutes = parseInt(warmMatch[2]) || 8;
      currentSection = {
        name: warmMatch[1] ? `Bloque ${letter} - Warm-up (${minutes} min)` : `Warm-up (${minutes} min)`,
        blockLetter: letter,
        duration: `${minutes} min`,
        blockType: 'warmup',
        targetTimerType: 'countdown',
        rounds: 2, // Por defecto calentamiento suele tener 2 rondas
        timerMinutes: minutes,
        groupTimer: {
          seconds: 60, // descanso o 60s entre rondas
          intervalSeconds: 60,
          label: `Calentamiento (${minutes} min) - 2 Rondas`,
          type: 'rest',
          rounds: 2,
          totalMinutes: minutes
        },
        exercises: []
      };
      continue;
    }

    // 2. Every M'S" x R - T' (Ej: A - Every 2'30" x 4 - 10')
    const everyMSMatch = line.match(everyMinSecRegex);
    if (everyMSMatch) {
      pushCurrentSection();
      const letter = everyMSMatch[1].toUpperCase();
      const intervalMin = parseInt(everyMSMatch[2]) || 0;
      const intervalSec = parseInt(everyMSMatch[3]) || 0;
      const intervalTotalSeconds = (intervalMin * 60) + intervalSec;
      const rounds = parseInt(everyMSMatch[4]) || 4;
      const totalMin = everyMSMatch[5] ? parseInt(everyMSMatch[5]) : Math.round((intervalTotalSeconds * rounds) / 60);

      const intervalLabel = `${intervalMin}'${intervalSec > 0 ? `${intervalSec.toString().padStart(2, '0')}"` : ''}`;

      currentSection = {
        name: `Bloque ${letter} - Every ${intervalLabel} x ${rounds} (${totalMin} min)`,
        blockLetter: letter,
        duration: `${totalMin} min`,
        blockType: 'interval',
        targetTimerType: 'interval',
        rounds: rounds,
        timerMinutes: totalMin,
        groupTimer: {
          seconds: intervalTotalSeconds,
          intervalSeconds: intervalTotalSeconds,
          label: `Every ${intervalLabel} (${rounds} rondas - ${totalMin} min)`,
          type: 'interval',
          rounds: rounds,
          totalMinutes: totalMin
        },
        exercises: []
      };
      continue;
    }

    // 3. E2MOM x R - T' (Ej: C - E2MOM x 4 - 8')
    const emomMatch = line.match(emomRegex);
    if (emomMatch) {
      pushCurrentSection();
      const letter = emomMatch[1].toUpperCase();
      const emomEveryMin = emomMatch[2] ? parseInt(emomMatch[2]) : 1;
      const rounds = parseInt(emomMatch[3]) || 4;
      const intervalTotalSeconds = emomEveryMin * 60;
      const totalMin = emomMatch[4] ? parseInt(emomMatch[4]) : emomEveryMin * rounds;
      const emomTitle = emomEveryMin > 1 ? `E${emomEveryMin}MOM` : 'EMOM';

      currentSection = {
        name: `Bloque ${letter} - ${emomTitle} x ${rounds} (${totalMin} min)`,
        blockLetter: letter,
        duration: `${totalMin} min`,
        blockType: 'emom',
        targetTimerType: 'emom',
        rounds: rounds,
        timerMinutes: totalMin,
        groupTimer: {
          seconds: intervalTotalSeconds,
          intervalSeconds: intervalTotalSeconds,
          label: `${emomTitle} (Cada ${emomEveryMin} min x ${rounds} rondas)`,
          type: 'emom',
          rounds: rounds,
          totalMinutes: totalMin
        },
        exercises: []
      };
      continue;
    }

    // 4. Every S" x R - T' (Ej: D - Every 90" x 4 - 6')
    const everySecMatch = line.match(everySecRegex);
    if (everySecMatch) {
      pushCurrentSection();
      const letter = everySecMatch[1].toUpperCase();
      const intervalSec = parseInt(everySecMatch[2]) || 90;
      const rounds = parseInt(everySecMatch[3]) || 4;
      const totalMin = everySecMatch[4] ? parseInt(everySecMatch[4]) : Math.round((intervalSec * rounds) / 60);

      currentSection = {
        name: `Bloque ${letter} - Every ${intervalSec}" x ${rounds} (${totalMin} min)`,
        blockLetter: letter,
        duration: `${totalMin} min`,
        blockType: 'interval',
        targetTimerType: 'interval',
        rounds: rounds,
        timerMinutes: totalMin,
        groupTimer: {
          seconds: intervalSec,
          intervalSeconds: intervalSec,
          label: `Every ${intervalSec}" (${rounds} rondas - ${totalMin} min)`,
          type: 'interval',
          rounds: rounds,
          totalMinutes: totalMin
        },
        exercises: []
      };
      continue;
    }

    // 5. AMRAP o FOR TIME
    const amrapMatch = line.match(amrapRegex);
    if (amrapMatch) {
      pushCurrentSection();
      const letter = amrapMatch[1] ? amrapMatch[1].toUpperCase() : 'WOD';
      const minutes = parseInt(amrapMatch[2]) || 15;
      currentSection = {
        name: `Bloque ${letter} - AMRAP ${minutes} MIN`,
        blockLetter: letter,
        duration: `${minutes} min`,
        blockType: 'metcon_wod',
        targetTimerType: 'amrap',
        timerMinutes: minutes,
        groupTimer: {
          seconds: minutes * 60,
          intervalSeconds: minutes * 60,
          label: `AMRAP ${minutes} MIN`,
          type: 'amrap',
          totalMinutes: minutes
        },
        exercises: []
      };
      continue;
    }

    const forTimeMatch = line.match(forTimeRegex);
    if (forTimeMatch) {
      pushCurrentSection();
      const letter = forTimeMatch[1] ? forTimeMatch[1].toUpperCase() : 'WOD';
      const minutes = parseInt(forTimeMatch[2]) || 20;
      currentSection = {
        name: `Bloque ${letter} - FOR TIME (Cap ${minutes}')`,
        blockLetter: letter,
        duration: `${minutes} min`,
        blockType: 'metcon_wod',
        targetTimerType: 'fortime',
        timerMinutes: minutes,
        groupTimer: {
          seconds: minutes * 60,
          intervalSeconds: minutes * 60,
          label: `FOR TIME (Time Cap: ${minutes} min)`,
          type: 'countdown',
          totalMinutes: minutes
        },
        exercises: []
      };
      continue;
    }

    // 6. Bloque tradicional / Grupo
    const genericMatch = line.match(genericBlockRegex);
    if (genericMatch) {
      pushCurrentSection();
      const blockId = genericMatch[1].toUpperCase();
      const blockTitle = genericMatch[2]?.trim() || `Bloque ${blockId}`;
      currentSection = {
        name: `Bloque ${blockId}: ${blockTitle}`,
        blockLetter: blockId,
        duration: '15 min',
        blockType: 'traditional',
        rounds: 4,
        groupTimer: {
          seconds: 90,
          intervalSeconds: 90,
          label: `Descanso Bloque ${blockId} (90s)`,
          type: 'rest',
          rounds: 4
        },
        exercises: []
      };
      continue;
    }

    // Si aún no se ha abierto ninguna sección y la línea no es una cabecera de bloque:
    // Podría ser un subtítulo adicional o descripción. NO crear sección falsa a menos que sea un ejercicio explícito con viñeta.
    if (!currentSection) {
      if (/^[•*–—·-]/.test(line)) {
        currentSection = {
          name: 'Bloque A - Principal',
          blockLetter: 'A',
          duration: '15 min',
          blockType: 'traditional',
          rounds: 4,
          groupTimer: {
            seconds: 90,
            intervalSeconds: 90,
            label: 'Descanso 90s',
            type: 'rest',
            rounds: 4
          },
          exercises: []
        };
      } else {
        // Línea informativa previa a los bloques (subtítulo o nota)
        if (!subtitle) {
          subtitle = line;
        }
        continue;
      }
    }

    // Detectar línea de rondas (ej: "2 rondas:" o "4 rondas")
    const rondasMatch = line.match(/^(\d+)\s*rondas?:?/i);
    if (rondasMatch) {
      const numRondas = parseInt(rondasMatch[1]);
      currentSection.rounds = numRondas;
      if (currentSection.groupTimer) {
        currentSection.groupTimer.rounds = numRondas;
      }
      continue;
    }

    // Detectar notas de fatiga/RIR al pie del bloque (ej: "RIR 2-3.")
    const standaloneRirMatch = line.match(/^RIR\s*([\d-]+)\.?/i);
    if (standaloneRirMatch) {
      const rirVal = `RIR ${standaloneRirMatch[1]}`;
      // Asignar a los ejercicios del bloque que no tengan RIR explícito
      currentSection.exercises.forEach(ex => {
        if (!ex.notes) ex.notes = rirVal;
      });
      continue;
    }

    // Parsear ejercicio individual
    const cleanLine = cleanLineText(line);
    if (cleanLine.length > 0) {
      let exerciseName = cleanLine;
      let reps = 'Completar';
      let rir = '';
      let notes = '';

      // 1. Extraer RIR si viene al final con guión: " - RIR 2" o "- RIR 1-2"
      const rirMatch = cleanLine.match(/[-–]\s*(RIR\s*[\d-]+)/i);
      if (rirMatch) {
        rir = rirMatch[1].trim();
        exerciseName = exerciseName.replace(rirMatch[0], '').trim();
      }

      // 2. Extraer notas entre paréntesis si existen: " (con pausa 3s)"
      const parenMatch = exerciseName.match(/\((.*?)\)/);
      if (parenMatch) {
        notes = parenMatch[1].trim();
        exerciseName = exerciseName.replace(parenMatch[0], '').trim();
      }

      // 3. Extraer repeticiones / tiempo:
      // Formatos soportados:
      // - "x 6-8"
      // - "x 8+8" o "x 6+6"
      // - "x 4 aproximación"
      // - "15"+15""
      // - "20""
      // - "x 10"
      // - "x 12-15"
      const repsXMatch = exerciseName.match(/\s*x\s*(\d+[\d-]*\s*aproximaci[oó]n|\d+[\d-]*\s*\+\s*\d+|\d+[\d-]*\s*reps?|\d+[\d-]*)/i);
      const timeRepsMatch = exerciseName.match(/(\d+["']?\s*\+\s*\d+["']?|\d+["'])$/);

      if (repsXMatch) {
        reps = repsXMatch[1].trim();
        exerciseName = exerciseName.substring(0, repsXMatch.index).trim();
      } else if (timeRepsMatch) {
        reps = timeRepsMatch[1].trim();
        exerciseName = exerciseName.substring(0, timeRepsMatch.index).trim();
      }

      const setsLabel = currentSection.rounds ? `${currentSection.rounds} rondas` : '4 series';
      const finalNotes = rir ? (notes ? `${notes} · ${rir}` : rir) : notes;

      currentSection.exercises.push({
        name: exerciseName || cleanLine,
        sets: setsLabel,
        reps: reps,
        rir: rir,
        notes: finalNotes
      });
    }
  }

  // Guardar última sección procesada
  pushCurrentSection();

  // Si no se detectó ninguna sección estructurada, crear bloque único fallback
  if (sections.length === 0) {
    sections.push({
      name: 'Bloque Principal',
      duration: totalEstimatedDuration,
      blockType: 'traditional',
      groupTimer: { seconds: 90, label: 'Descanso 90s', type: 'rest', rounds: 4 },
      exercises: filteredLines.slice(startIndex).map(l => ({
        name: cleanLineText(l),
        sets: '4 series',
        reps: 'Completar',
        notes: ''
      }))
    });
  }

  // Determinar timer principal de la rutina
  let workoutTargetTimerType = null;
  let workoutTimerMinutes = parseInt(totalEstimatedDuration) || 42;

  const firstIntervalSection = sections.find(s => s.targetTimerType && s.blockType !== 'warmup') || sections.find(s => s.targetTimerType);
  if (firstIntervalSection) {
    workoutTargetTimerType = firstIntervalSection.targetTimerType;
    workoutTimerMinutes = firstIntervalSection.timerMinutes || workoutTimerMinutes;
  }

  return {
    id: generateSecureId('wod'),
    dayId: detectedDayId,
    title: title || 'LOWER BODY + CORE',
    subtitle: subtitle || 'LB-2 - Bloques de 3',
    zone: detectedZone,
    category: detectedCategory,
    muscleGroup: detectedMuscleGroup,
    type: detectedType,
    duration: totalEstimatedDuration,
    level: 'Todos los niveles',
    description: headerDescription || `Sesión generada para HIFT Iron Box con temporizadores por intervalos.`,
    targetTimerType: workoutTargetTimerType,
    timerMinutes: workoutTimerMinutes,
    sections: sections,
    isImported: true,
    importedAt: new Date().toLocaleDateString('es-ES')
  };
}
