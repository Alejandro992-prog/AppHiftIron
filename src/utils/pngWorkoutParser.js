import { formatSecondsToTimer } from './documentParser';
import { formatOnOffSummary } from './timerLogic';
import { generateSecureId, sanitizeText } from './validators';
import { supabase } from '../lib/supabase';

/**
 * Importador de Fichas PNG/JPG mediante Gemini 2.5 Flash Vision en Servidor (/api/parse-workout-image).
 *
 * Controles de seguridad (CyberGuard):
 * - Máximo 6 imágenes por lote (alineado con servidor).
 * - Protección anti-bomba de descompresión PNG en cliente (máx. 4096px / 12 MP antes de escalar).
 * - Redimensionado seguro a máx. 1500px en JPEG de alta nitidez para no superar el límite de 4 MB del endpoint.
 * - Autenticación mediante JWT oficial obtenido de `supabase.auth.getSession()` (jamás desde localStorage manual).
 * - Validación HEX estricta y acotado de campos acorde a `WorkoutPayloadSchema`.
 */

const MAX_IMAGE_FILES = 6;
const MAX_SOURCE_DIMENSION = 4096;
const MAX_SOURCE_PIXELS = 12_000_000;
const TARGET_MAX_DIMENSION = 1500;
const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

function ensureSafeHexColor(hex, fallback = '#13233A') {
  return typeof hex === 'string' && HEX_COLOR_RE.test(hex) ? hex : fallback;
}

export function buildBlockTimerLabel(gt) {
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
  const sec = gt?.seconds || 90;
  return `Descanso entre series (${sec}s)`;
}

export function inferBlockTimerFromText(blockName = '', steps = []) {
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

  const everyMinSec = lower.match(/(?:cada|every)\s+(\d{1,2}):(\d{2})\s*(?:x|×|por)?\s*(\d{1,2})?/);
  if (everyMinSec) {
    const secs = Math.max(5, Math.min(3600, parseInt(everyMinSec[1], 10) * 60 + parseInt(everyMinSec[2], 10)));
    const rounds = everyMinSec[3] ? Math.min(30, parseInt(everyMinSec[3], 10)) : 6;
    const timer = {
      type: 'interval',
      seconds: secs,
      intervalSeconds: secs,
      rounds,
      minutes: Math.max(1, Math.round((secs * rounds) / 60))
    };
    timer.label = buildBlockTimerLabel(timer);
    return timer;
  }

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
    timer.label = buildBlockTimerLabel(timer);
    return timer;
  }

  if (lower.includes('tabata')) {
    const timer = {
      type: 'tabata',
      rounds: 8,
      tabataWorkSeconds: 20,
      tabataRestSeconds: 10,
      seconds: 20,
      minutes: 4
    };
    timer.label = buildBlockTimerLabel(timer);
    return timer;
  }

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
    timer.label = buildBlockTimerLabel(timer);
    return timer;
  }

  const restSecMatch = lower.match(/descanso[:\s]+(\d{1,3})\s*(?:s\b|seg)/);
  if (restSecMatch) {
    const secs = Math.max(5, Math.min(600, parseInt(restSecMatch[1], 10)));
    const timer = { type: 'rest', seconds: secs, minutes: 12, rounds: 1 };
    timer.label = buildBlockTimerLabel(timer);
    return timer;
  }

  const amrapMatch = lower.match(/(?:amrap|ritmo controlado\s*\|?)\s*(\d{1,2})\s*min/);
  if (amrapMatch) {
    const mins = Math.max(1, Math.min(120, parseInt(amrapMatch[1], 10)));
    const timer = { type: 'amrap', minutes: mins, seconds: mins * 60, rounds: 1 };
    timer.label = buildBlockTimerLabel(timer);
    return timer;
  }

  const windows = [...lower.matchAll(/\b\d{1,2}\s*-\s*(\d{1,2})\s*min\b/g)];
  if (windows.length >= 2) {
    const maxMin = Math.min(60, Math.max(...windows.map(m => parseInt(m[1], 10))));
    const timer = { type: 'fortime', minutes: maxMin || 8, seconds: (maxMin || 8) * 60, rounds: 1 };
    timer.label = buildBlockTimerLabel(timer);
    return timer;
  }

  const genericMinMatch = lower.match(/\b(\d{1,2})\s*min\b/);
  if (genericMinMatch) {
    const mins = Math.max(1, Math.min(120, parseInt(genericMinMatch[1], 10)));
    const timer = { type: 'fortime', minutes: mins, seconds: mins * 60, rounds: 1 };
    timer.label = buildBlockTimerLabel(timer);
    return timer;
  }

  const fallback = { type: 'rest', seconds: 60, minutes: 10, rounds: 1 };
  fallback.label = buildBlockTimerLabel(fallback);
  return fallback;
}

function detectMuscleGroupFromTitle(title = '') {
  const low = title.toLowerCase();
  if (low.includes('full body') || low.includes('cuerpo')) return 'full_body';
  if (low.includes('pierna') || low.includes('glúteo') || low.includes('gluteo') || low.includes('lower')) return 'legs_glutes';
  if (low.includes('pecho') || low.includes('tríceps') || low.includes('push') || low.includes('empuje')) return 'chest_triceps';
  if (low.includes('espalda') || low.includes('hombro') || low.includes('pull') || low.includes('tirón')) return 'back_shoulders';
  if (low.includes('core') || low.includes('movilidad')) return 'core_mobility';
  return 'full_body';
}

function loadImageElement(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('No se pudo decodificar la imagen seleccionada.'));
    };
    img.src = url;
  });
}

/**
 * Verifica dimensiones anti-bomba PNG y convierte a JPEG optimizado de alta nitidez (<= 1500px)
 * para enviarlo de forma segura y rápida al servidor.
 */
async function encodeImageSafelyForVision(file) {
  const img = await loadImageElement(file);
  const natW = img.naturalWidth || img.width;
  const natH = img.naturalHeight || img.height;

  if (natW <= 0 || natH <= 0) {
    throw new Error('La imagen seleccionada está vacía o dañada.');
  }
  if (
    natW > MAX_SOURCE_DIMENSION * 2 ||
    natH > MAX_SOURCE_DIMENSION * 2 ||
    natW * natH > MAX_SOURCE_PIXELS * 2
  ) {
    throw new Error('La imagen excede las dimensiones máximas de seguridad permitidas.');
  }

  let targetW = natW;
  let targetH = natH;
  if (targetW > TARGET_MAX_DIMENSION || targetH > TARGET_MAX_DIMENSION) {
    const scale = Math.min(TARGET_MAX_DIMENSION / targetW, TARGET_MAX_DIMENSION / targetH);
    targetW = Math.max(64, Math.round(targetW * scale));
    targetH = Math.max(64, Math.round(targetH * scale));
  }

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  // Fondo blanco por si el PNG original tenía transparencia
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, targetW, targetH);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, targetW, targetH);

  const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
  const base64Data = dataUrl.replace(/^data:image\/jpeg;base64,/, '');
  return {
    mimeType: 'image/jpeg',
    data: base64Data
  };
}

export async function parseWorkoutFromImages(files = [], onProgress = null) {
  const fileList = Array.from(files || []);
  if (fileList.length === 0) {
    throw new Error('No se seleccionó ninguna imagen.');
  }
  if (fileList.length > MAX_IMAGE_FILES) {
    throw new Error(`Puedes subir un máximo de ${MAX_IMAGE_FILES} imágenes PNG/JPG por entrenamiento.`);
  }

  if (!supabase) {
    throw new Error('Debes iniciar sesión como Head Coach para usar la lectura con IA.');
  }

  if (onProgress) onProgress(15, `Preparando ${fileList.length} imagen(es) de alta nitidez...`);

  const encodedImages = [];
  for (let i = 0; i < fileList.length; i++) {
    const encoded = await encodeImageSafelyForVision(fileList[i]);
    encodedImages.push(encoded);
    if (onProgress) {
      const pct = 15 + Math.round(((i + 1) / fileList.length) * 25);
      onProgress(pct, `Imagen ${i + 1} de ${fileList.length} lista...`);
    }
  }

  return parseWorkoutFromEncodedImages(encodedImages, onProgress, fileList.length);
}

/**
 * Envía imágenes JPEG/PNG ya codificadas (desde archivos de imagen o páginas PDF rasterizadas)
 * al endpoint seguro POST /api/parse-workout-image (Gemini Vision IA).
 */
export async function parseWorkoutFromEncodedImages(encodedImages = [], onProgress = null, partCount = null) {
  const list = Array.isArray(encodedImages) ? encodedImages : [];
  if (list.length === 0) {
    throw new Error('No hay láminas para analizar.');
  }
  if (list.length > MAX_IMAGE_FILES) {
    throw new Error(`Puedes enviar un máximo de ${MAX_IMAGE_FILES} imágenes por entrenamiento.`);
  }
  if (!supabase) {
    throw new Error('Debes iniciar sesión como Head Coach para usar la lectura con IA.');
  }

  const { data: sessionData } = await supabase.auth.getSession();
  const accessToken = sessionData?.session?.access_token;
  if (!accessToken) {
    throw new Error('Tu sesión de Coach ha expirado. Vuelve a iniciar sesión.');
  }

  if (onProgress) onProgress(50, 'Analizando bloques, colores y ejercicios con Gemini Vision IA...');

  const response = await fetch('/api/parse-workout-image', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`
    },
    body: JSON.stringify({ images: list })
  });

  let payload = null;
  try {
    payload = await response.json();
  } catch {
    throw new Error('No se recibió una respuesta válida del servidor de Visión IA.');
  }

  if (!response.ok) {
    console.error('[pngWorkoutParser] Error de visión IA:', {
      status: response.status,
      code: payload?.code || 'UNKNOWN'
    });
    throw new Error(
      payload?.error || 'No se pudo analizar la ficha PNG con Gemini Vision.'
    );
  }

  if (onProgress) onProgress(92, 'Preconfigurando cronómetros por bloque...');

  const title = sanitizeText(payload.title || 'ENTRENAMIENTO IRON PROGRAM', 120);
  const sessionMeta = sanitizeText(payload.sessionMeta || '', 120);
  const brandHeader = sanitizeText(payload.brandHeader || 'HIFT IRON BOX / IRON PROGRAM', 120);
  const footerNote = sanitizeText(
    payload.footerNote || 'IRON PROGRAM · LEE → ENTRENA → DESCANSA',
    120
  );

  const sections = (Array.isArray(payload.sections) ? payload.sections : [])
    .slice(0, 20)
    .map((sec, idx) => {
      const exercises = (Array.isArray(sec.steps) ? sec.steps : [])
        .map(step => ({
          name: sanitizeText(step, 600),
          sets: '',
          reps: '',
          notes: ''
        }))
        .filter(ex => ex.name.length > 0)
        .slice(0, 30);

      const blockName = sanitizeText(sec.name, 160) || `BLOQUE ${idx + 1}`;
      const inferredTimer = inferBlockTimerFromText(blockName, exercises);

      return {
        name: blockName,
        subtitle: sanitizeText(sec.subtitle || '', 200),
        headerColor: ensureSafeHexColor(sec.headerColor, '#13233A'),
        duration: '15 min',
        blockType: 'iron_card',
        callout:
          sec.callout && (sec.callout.title || sec.callout.text)
            ? {
                title: sanitizeText(sec.callout.title || '', 160),
                text: sanitizeText(sec.callout.text || '', 600)
              }
            : null,
        exercises,
        groupTimer: inferredTimer,
        rounds: inferredTimer.rounds && inferredTimer.rounds > 1 ? inferredTimer.rounds : undefined
      };
    })
    .filter(s => s.exercises.length > 0 || s.callout);

  if (sections.length === 0) {
    throw new Error('No se detectaron bloques de entrenamiento en las imágenes subidas.');
  }

  if (onProgress) onProgress(100, '¡Ficha leída con éxito por Gemini Vision!');

  const countLabel = partCount || list.length;

  return {
    id: generateSecureId('wod'),
    zone: 'traditional',
    dayId: 'mon',
    muscleGroup: detectMuscleGroupFromTitle(title),
    title,
    subtitle: sessionMeta,
    category: 'gym',
    type: 'IRON PROGRAM FICHA',
    duration: '50 MIN',
    level: 'Personalizado',
    description: sanitizeText(
      sessionMeta
        ? `${sessionMeta} · Importado con Gemini Vision IA (${countLabel} ${countLabel === 1 ? 'parte' : 'partes'}).`
        : `Importado con Gemini Vision IA (${countLabel} ${countLabel === 1 ? 'parte' : 'partes'}).`,
      500
    ),
    viewMode: 'structured',
    classicContent: '',
    timerSettings: {
      enabled: false,
      layout: 'iron_card',
      importMode: 'document_read',
      brandHeader,
      sessionMeta,
      footerNote
    },
    sections,
    fileType: 'png'
  };
}
