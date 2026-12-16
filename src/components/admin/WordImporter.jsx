import React, { useState } from 'react';
import {
  UploadCloud,
  FileText,
  CheckCircle,
  AlertCircle,
  Sparkles,
  Timer,
  Image as ImageIcon,
  Plus,
  Trash2,
  Loader2,
  LayoutTemplate,
  ScanText,
  ChevronRight,
  Flame,
  Dumbbell,
  Users
} from 'lucide-react';
import { extractTextFromFile, parseWorkoutText } from '../../utils/documentParser';
import { renderPdfToImages } from '../../utils/pdfParser';
import { parseWorkoutFromEncodedImages, buildBlockTimerLabel } from '../../utils/pngWorkoutParser';
import { DAYS_OF_WEEK, SAMPLE_WORD_TEXT } from '../../data/initialWorkouts';
import { useWorkouts } from '../../context/WorkoutContext';
import { generateSecureId, safeLogger, validateWorkoutPayload } from '../../utils/validators';
import { clampInt } from '../../utils/timerLogic';
import {
  WORKOUT_VISIBILITY_OPTIONS,
  VISIBILITY_LABELS,
  isValidWorkoutVisibility,
  deriveZoneFromVisibility
} from '../../utils/workoutVisibility';

const LILAC_PRIMARY = '#7028D8';
const LILAC_SOFT = '#F3EEFF';
const LILAC_BORDER = '#DDD6FE';

const MAX_UPLOAD_FILE_SIZE = 10 * 1024 * 1024; // 10 MB
const ALLOWED_IMAGE_MIMES = new Set(['image/png', 'image/jpeg', 'image/webp']);
const ALLOWED_IMAGE_EXTS = ['.png', '.jpg', '.jpeg', '.webp'];

const SAFE_VISION_MESSAGES = [
  'Falta configurar la variable secreta GEMINI_API_KEY',
  'Tu sesión ha expirado',
  'Tu sesión de Coach ha expirado',
  'Debes iniciar sesión como Head Coach',
  'Acceso restringido exclusivamente al Head Coach',
  'Has realizado demasiadas lecturas seguidas',
  'Puedes subir un máximo de',
  'Puedes enviar un máximo de',
  'Las imágenes superan el tamaño máximo permitido',
  'La clave GEMINI_API_KEY no es válida',
  'Límite temporal de la cuota gratuita de Gemini',
  'El servicio de Gemini está temporalmente saturado',
  'El servicio de visión IA no pudo procesar la imagen',
  'La lectura por visión IA tardó demasiado tiempo',
  'No se recibió una respuesta válida del servidor de Visión IA',
  'No se detectaron bloques de ejercicios',
  'La imagen excede las dimensiones máximas'
];

function getSafeVisionErrorMessage(err) {
  const msg = typeof err?.message === 'string' ? err.message.trim() : '';
  if (SAFE_VISION_MESSAGES.some(prefix => msg.startsWith(prefix))) {
    return msg.slice(0, 220);
  }
  return 'No se pudo analizar el documento con Gemini Vision IA. Verifica que GEMINI_API_KEY esté configurada.';
}

function isAllowedImageFile(file) {
  if (!file) return false;
  const mime = (file.type || '').toLowerCase();
  const name = (file.name || '').toLowerCase();
  if (mime === 'image/svg+xml' || name.endsWith('.svg')) return false;
  const hasExt = ALLOWED_IMAGE_EXTS.some(ext => name.endsWith(ext));
  return mime ? ALLOWED_IMAGE_MIMES.has(mime) && hasExt : hasExt;
}

async function fileToJpegBase64Part(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error('No se pudo decodificar la imagen.'));
      i.src = url;
    });
    const maxDim = 1350;
    let w = img.naturalWidth || img.width;
    let h = img.naturalHeight || img.height;
    if (w <= 0 || h <= 0 || w > 12000 || h > 12000 || w * h > 40_000_000) {
      throw new Error('Las dimensiones de la imagen superan el límite seguro permitido.');
    }
    if (w > maxDim || h > maxDim) {
      const ratio = Math.min(maxDim / w, maxDim / h);
      w = Math.max(64, Math.round(w * ratio));
      h = Math.max(64, Math.round(h * ratio));
    }
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
    return {
      mimeType: 'image/jpeg',
      data: dataUrl.replace(/^data:image\/jpeg;base64,/, ''),
      dataUrl
    };
  } finally {
    URL.revokeObjectURL(url);
  }
}

function createEmptySlots() {
  return [
    { partIndex: 1, label: 'Parte 1', fileName: '', fileType: '', rawFile: null, pages: [] },
    { partIndex: 2, label: 'Parte 2 (Opcional)', fileName: '', fileType: '', rawFile: null, pages: [] },
    { partIndex: 3, label: 'Parte 3 (Opcional)', fileName: '', fileType: '', rawFile: null, pages: [] }
  ];
}

function createInitialWindowBlock(index = 0) {
  const letters = ['A', 'B', 'C', 'D', 'E', 'F'];
  const letter = letters[index] || `${index + 1}`;
  const defaultTimer = {
    type: index === 0 ? 'amrap' : 'emom',
    minutes: 12,
    seconds: 720,
    rounds: 4,
    emomIntervalMinutes: 1,
    tabataWorkSeconds: 20,
    tabataRestSeconds: 10
  };
  defaultTimer.label = buildBlockTimerLabel(defaultTimer);
  return {
    id: `wb-${index}-${Date.now()}`,
    partIndex: Math.min(3, index + 1),
    name: `Bloque ${letter} - Ejercicio 1`,
    exercisesText: '',
    notes: '',
    groupTimer: defaultTimer
  };
}

function BlockTimerEditor({ groupTimer, onUpdate }) {
  const gt = groupTimer || { type: 'rest', seconds: 90, minutes: 12, rounds: 4 };
  const mode = gt.type || 'none';

  return (
    <div style={{
      background: '#ffffff',
      borderRadius: '12px',
      border: '1px solid #e2e8f0',
      padding: '10px 12px',
      display: 'flex',
      flexDirection: 'column',
      gap: '8px'
    }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '6px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <Timer size={14} color={LILAC_PRIMARY} />
          <span style={{ fontSize: '11px', fontWeight: '900', color: '#09090b', textTransform: 'uppercase' }}>
            Cronómetro
          </span>
        </div>
        <span style={{
          fontSize: '10.5px',
          fontWeight: '800',
          padding: '2px 8px',
          borderRadius: '999px',
          background: mode === 'none' ? '#f1f5f9' : LILAC_SOFT,
          color: mode === 'none' ? '#64748b' : LILAC_PRIMARY
        }}>
          {mode === 'none' ? 'Sin cronómetro' : buildBlockTimerLabel(gt)}
        </span>
      </div>

      <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
        {[
          { id: 'amrap', label: 'AMRAP' },
          { id: 'emom', label: 'EMOM' },
          { id: 'fortime', label: 'FOR TIME' },
          { id: 'tabata', label: 'TABATA' },
          { id: 'onoff', label: 'ON / OFF' },
          { id: 'interval', label: 'Cada X seg' },
          { id: 'rest', label: 'Descanso' },
          { id: 'none', label: 'Sin crono' }
        ].map(t => {
          const active = mode === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => onUpdate({ type: t.id })}
              style={{
                padding: '4px 9px',
                borderRadius: '8px',
                border: active ? 'none' : '1px solid #e2e8f0',
                background: active ? LILAC_PRIMARY : '#f8fafc',
                color: active ? '#ffffff' : '#334155',
                fontSize: '11px',
                fontWeight: '800',
                cursor: 'pointer'
              }}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      {mode === 'rest' && (
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
          {[45, 60, 90, 120, 180].map(sec => (
            <button
              key={sec}
              type="button"
              onClick={() => onUpdate({ seconds: sec })}
              style={{
                padding: '3px 8px',
                borderRadius: '999px',
                border: Number(gt.seconds) === sec ? `1.5px solid ${LILAC_PRIMARY}` : '1px solid #e2e8f0',
                background: Number(gt.seconds) === sec ? LILAC_SOFT : '#ffffff',
                color: Number(gt.seconds) === sec ? LILAC_PRIMARY : '#475569',
                fontSize: '11px',
                fontWeight: '800'
              }}
            >
              {sec >= 60 && sec % 60 === 0 ? `${sec / 60} min` : `${sec}s`}
            </button>
          ))}
          <input
            type="number"
            min="5"
            max="600"
            value={gt.seconds || 60}
            onChange={(e) => onUpdate({ seconds: Math.max(5, Number(e.target.value) || 60) })}
            style={{ width: '56px', padding: '3px 6px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '11.5px', fontWeight: '800', textAlign: 'center' }}
          />
          <span style={{ fontSize: '10.5px', color: '#64748b' }}>seg</span>
        </div>
      )}

      {mode === 'interval' && (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '11px', fontWeight: '700', color: '#475569' }}>Cada:</span>
            {[60, 90, 120, 150, 180].map(sec => (
              <button
                key={sec}
                type="button"
                onClick={() => onUpdate({ seconds: sec })}
                style={{
                  padding: '3px 8px',
                  borderRadius: '999px',
                  border: Number(gt.seconds) === sec ? `1.5px solid ${LILAC_PRIMARY}` : '1px solid #e2e8f0',
                  background: Number(gt.seconds) === sec ? LILAC_SOFT : '#ffffff',
                  color: Number(gt.seconds) === sec ? LILAC_PRIMARY : '#475569',
                  fontSize: '11px',
                  fontWeight: '800'
                }}
              >
                {Math.floor(sec / 60)}:{String(sec % 60).padStart(2, '0')}
              </button>
            ))}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
            <span style={{ fontSize: '11px', fontWeight: '700', color: '#475569' }}>Rondas:</span>
            <input
              type="number"
              min="1"
              max="30"
              value={gt.rounds || 4}
              onChange={(e) => onUpdate({ rounds: Math.max(1, Number(e.target.value) || 4) })}
              style={{ width: '48px', padding: '3px 6px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '11.5px', fontWeight: '800', textAlign: 'center' }}
            />
          </div>
        </div>
      )}

      {mode === 'onoff' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '11px', fontWeight: '700', color: '#475569' }}>Presets:</span>
            {[
              { label: '30s / 30s', w: 30, r: 30, rnd: 6 },
              { label: '40s / 20s', w: 40, r: 20, rnd: 6 },
              { label: '1m / 1m', w: 60, r: 60, rnd: 5 },
              { label: '2m / 1m', w: 120, r: 60, rnd: 4 }
            ].map((p, idx) => {
              const isAct = (gt.workSeconds ?? 40) === p.w && (gt.restSeconds ?? 20) === p.r;
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => onUpdate({ workSeconds: p.w, restSeconds: p.r, rounds: p.rnd })}
                  style={{
                    padding: '3px 8px',
                    borderRadius: '999px',
                    border: isAct ? `1.5px solid ${LILAC_PRIMARY}` : '1px solid #e2e8f0',
                    background: isAct ? LILAC_SOFT : '#ffffff',
                    color: isAct ? LILAC_PRIMARY : '#475569',
                    fontSize: '11px',
                    fontWeight: '800'
                  }}
                >
                  {p.label}
                </button>
              );
            })}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '11px', fontWeight: '800', color: '#059669' }}>
              <span>ON (s):</span>
              <input
                type="number"
                min="5"
                max="3600"
                value={gt.workSeconds ?? 40}
                onChange={(e) => onUpdate({ workSeconds: clampInt(e.target.value, 5, 3600, 40) })}
                style={{ width: '58px', padding: '3px 6px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '11.5px', fontWeight: '800', textAlign: 'center' }}
              />
            </label>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '11px', fontWeight: '800', color: '#d97706' }}>
              <span>OFF (s):</span>
              <input
                type="number"
                min="0"
                max="3600"
                value={gt.restSeconds ?? 20}
                onChange={(e) => onUpdate({ restSeconds: clampInt(e.target.value, 0, 3600, 20) })}
                style={{ width: '58px', padding: '3px 6px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '11.5px', fontWeight: '800', textAlign: 'center' }}
              />
            </label>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '11px', fontWeight: '800', color: '#475569' }}>
              <span>Rondas:</span>
              <input
                type="number"
                min="1"
                max="99"
                value={gt.rounds ?? 6}
                onChange={(e) => onUpdate({ rounds: clampInt(e.target.value, 1, 99, 6) })}
                style={{ width: '50px', padding: '3px 6px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '11.5px', fontWeight: '800', textAlign: 'center' }}
              />
            </label>
          </div>
        </div>
      )}

      {(mode === 'amrap' || mode === 'fortime' || mode === 'emom') && (
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
          <span style={{ fontSize: '11px', fontWeight: '700', color: '#475569' }}>Minutos:</span>
          {[6, 8, 10, 12, 15, 20].map(m => (
            <button
              key={m}
              type="button"
              onClick={() => onUpdate({ minutes: m, seconds: m * 60 })}
              style={{
                padding: '3px 8px',
                borderRadius: '999px',
                border: Number(gt.minutes) === m ? `1.5px solid ${LILAC_PRIMARY}` : '1px solid #e2e8f0',
                background: Number(gt.minutes) === m ? LILAC_SOFT : '#ffffff',
                color: Number(gt.minutes) === m ? LILAC_PRIMARY : '#475569',
                fontSize: '11px',
                fontWeight: '800'
              }}
            >
              {m}&apos;
            </button>
          ))}
          <input
            type="number"
            min="1"
            max="120"
            value={gt.minutes || 12}
            onChange={(e) => {
              const m = Math.max(1, Number(e.target.value) || 12);
              onUpdate({ minutes: m, seconds: m * 60 });
            }}
            style={{ width: '50px', padding: '3px 6px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '11.5px', fontWeight: '800', textAlign: 'center' }}
          />
        </div>
      )}
    </div>
  );
}

export default function WordImporter({ onWorkoutPublished, onWorkoutImported }) {
  const { addWorkout, celebrateCompletion } = useWorkouts();
  const handleAfterPublish = onWorkoutPublished || onWorkoutImported;

  // 2 Modos diferenciados: 'window' (Modo ventana) | 'document_read' (Modo lectura de documento)
  const [importMode, setImportMode] = useState('window');

  // Metadatos comunes (visibilidad obligatoria sin preselección)
  const [targetVisibility, setTargetVisibility] = useState('');
  const [targetDayId, setTargetDayId] = useState('mon');
  const [workoutTitle, setWorkoutTitle] = useState('SESIÓN DEL DÍA · IRON PROGRAM');
  const [coachName, setCoachName] = useState('Head Coach');

  // Estructura de 3 partes opcionales (Parte 1, Parte 2, Parte 3)
  const [slots, setSlots] = useState(() => createEmptySlots());

  // Bloques encadenados manuales para Modo Ventana
  const [windowBlocks, setWindowBlocks] = useState(() => [createInitialWindowBlock(0)]);

  // Estado para Modo Lectura de Documento
  const [isProcessing, setIsProcessing] = useState(false);
  const [progressPct, setProgressPct] = useState(0);
  const [statusText, setStatusText] = useState('');
  const [parsedWorkout, setParsedWorkout] = useState(null);
  const [pastedText, setPastedText] = useState('');
  const [showPasteArea, setShowPasteArea] = useState(false);

  const [errorMsg, setErrorMsg] = useState(null);
  const [successMsg, setSuccessMsg] = useState(null);

  const activeSlotsCount = slots.filter(s => s.pages.length > 0 || s.rawFile).length;

  const handleSlotFileChange = async (slotIndex, fileList) => {
    const file = fileList?.[0];
    if (!file) return;
    setErrorMsg(null);
    setSuccessMsg(null);

    if (file.size > MAX_UPLOAD_FILE_SIZE) {
      setErrorMsg(`El archivo "${file.name}" supera el límite de 10 MB.`);
      return;
    }

    const lower = (file.name || '').toLowerCase();
    const isPdf = lower.endsWith('.pdf') || file.type === 'application/pdf';
    const isImg = isAllowedImageFile(file);
    const isDocx = lower.endsWith('.docx');

    if (importMode === 'window' && !isPdf && !isImg) {
      setErrorMsg('En Modo ventana sube cada parte en PDF (recomendado) o PNG/JPG.');
      return;
    }
    if (!isPdf && !isImg && !isDocx) {
      setErrorMsg('Formato no admitido. Sube PDF, PNG/JPG o Word (.docx).');
      return;
    }

    setIsProcessing(true);
    setStatusText(`Cargando Parte ${slotIndex + 1}...`);
    setProgressPct(25);

    try {
      let pages = [];
      let fileType = 'pdf';

      if (isPdf) {
        const rendered = await renderPdfToImages(file, { maxPages: 2 });
        pages = rendered.images;
        fileType = 'pdf';
      } else if (isImg) {
        const encoded = await fileToJpegBase64Part(file);
        pages = [encoded.dataUrl];
        fileType = 'image';
      } else if (isDocx) {
        fileType = 'docx';
      }

      setSlots(prev =>
        prev.map((slot, idx) =>
          idx === slotIndex
            ? { ...slot, fileName: file.name, fileType, rawFile: file, pages }
            : slot
        )
      );
      setSuccessMsg(`Parte ${slotIndex + 1} (${file.name}) lista.`);
    } catch (err) {
      safeLogger.error('Error cargando parte en Importador:', err);
      setErrorMsg(err?.message || 'No se pudo procesar el archivo seleccionado.');
    } finally {
      setIsProcessing(false);
      setProgressPct(0);
      setStatusText('');
    }
  };

  const handleClearSlot = (slotIndex) => {
    setSlots(prev =>
      prev.map((slot, idx) =>
        idx === slotIndex
          ? { ...slot, fileName: '', fileType: '', rawFile: null, pages: [] }
          : slot
      )
    );
  };

  // =====================================================================
  // MODO VENTANA: Bloques manuales encadenados + PDF enmarcado
  // =====================================================================
  const handleAddWindowBlock = () => {
    setWindowBlocks(prev => [...prev, createInitialWindowBlock(prev.length)]);
  };

  const handleUpdateWindowBlock = (idx, patch) => {
    setWindowBlocks(prev => prev.map((b, i) => (i === idx ? { ...b, ...patch } : b)));
  };

  const handleUpdateWindowBlockTimer = (idx, patch) => {
    setWindowBlocks(prev =>
      prev.map((b, i) => {
        if (i !== idx) return b;
        const merged = { ...b.groupTimer, ...patch };
        if (merged.type === 'interval') {
          merged.intervalSeconds = merged.seconds;
        }
        merged.label = buildBlockTimerLabel(merged);
        return { ...b, groupTimer: merged };
      })
    );
  };

  const handleRemoveWindowBlock = (idx) => {
    if (windowBlocks.length <= 1) return;
    setWindowBlocks(prev => prev.filter((_, i) => i !== idx));
  };

  const handlePublishWindowWorkout = () => {
    setErrorMsg(null);
    setSuccessMsg(null);

    const populatedParts = slots
      .filter(s => s.pages.length > 0)
      .map(s => ({
        partIndex: s.partIndex,
        title: `Parte ${s.partIndex}`,
        fileName: s.fileName,
        pages: s.pages.slice(0, 2)
      }));

    if (populatedParts.length === 0) {
      setErrorMsg('Sube al menos 1 parte PDF/imagen (puedes usar 1, 2 o 3 partes opcionales).');
      return;
    }

    const builtSections = windowBlocks.map((b, idx) => {
      const lines = (b.exercisesText || '')
        .split('\n')
        .map(line => line.trim())
        .filter(Boolean)
        .map(line => ({ name: line, sets: '', reps: '', notes: '' }));

      const safeExercises = lines.length > 0
        ? lines
        : [{ name: b.name || `Ejercicio ${idx + 1}`, sets: '', reps: '', notes: b.notes || '' }];

      return {
        name: (b.name || `Bloque ${idx + 1}`).trim(),
        subtitle: `Parte ${b.partIndex}`,
        headerColor: LILAC_PRIMARY,
        duration: b.groupTimer?.minutes ? `${b.groupTimer.minutes} min` : '12 min',
        blockType: 'window_framed',
        callout: b.notes?.trim()
          ? { title: 'Objetivo del bloque', text: b.notes.trim() }
          : null,
        groupTimer: {
          ...b.groupTimer,
          label: buildBlockTimerLabel(b.groupTimer)
        },
        rounds: b.groupTimer?.rounds,
        exercises: safeExercises
      };
    });

    if (!isValidWorkoutVisibility(targetVisibility)) {
      setErrorMsg('Debes seleccionar la visibilidad del entrenamiento (Competidor, Gimnasio o Ambos) antes de publicar.');
      return;
    }

    const derivedZone = deriveZoneFromVisibility(targetVisibility) || 'traditional';
    const isCompetitorOnly = targetVisibility === 'competidor';
    const isBoth = targetVisibility === 'ambos';

    const newWorkout = {
      id: generateSecureId('wod'),
      visibility: targetVisibility,
      zone: derivedZone,
      dayId: targetDayId,
      muscleGroup: 'full_body',
      title: (workoutTitle || 'ENTRENAMIENTO EN VENTANA').trim(),
      category: isCompetitorOnly ? 'wod' : (isBoth ? 'both' : 'gym'),
      type: isCompetitorOnly
        ? 'COMPETIDORES · VENTANA PDF'
        : isBoth
          ? 'AMBOS · VENTANA PDF'
          : 'GIMNASIO · VENTANA PDF',
      duration: '50 MIN',
      level: 'Personalizado',
      description: `Entrenamiento con ${populatedParts.length} parte(s) PDF enmarcada(s) y ${builtSections.length} cronómetro(s) encadenado(s).`,
      viewMode: 'structured',
      classicContent: '',
      timerSettings: {
        enabled: true,
        layout: 'window_framed',
        importMode: 'window',
        coachName: (coachName || 'Head Coach').trim(),
        windowParts: populatedParts
      },
      sections: builtSections
    };

    try {
      validateWorkoutPayload(newWorkout);
    } catch (valErr) {
      safeLogger.warn('Validación Zod fallida en Modo Ventana:', valErr);
      setErrorMsg(valErr?.message || 'Revisa el título y tamaño de los archivos antes de publicar.');
      return;
    }

    addWorkout(newWorkout);
    celebrateCompletion();
    setSuccessMsg(`¡"${newWorkout.title}" publicado con ${populatedParts.length} parte(s) PDF y ${builtSections.length} crono(s) encadenado(s)!`);
    if (handleAfterPublish) handleAfterPublish(newWorkout);
    setSlots(createEmptySlots());
    setWindowBlocks([createInitialWindowBlock(0)]);
  };

  // =====================================================================
  // MODO LECTURA DE DOCUMENTO: Gemini IA (o fallback local) sobre 1..3 partes
  // =====================================================================
  const handleAnalyzeDocumentParts = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);

    const activeParts = slots.filter(s => s.rawFile || s.pages.length > 0);
    if (activeParts.length === 0) {
      setErrorMsg('Sube al menos 1 documento (Parte 1, 2 o 3) para iniciar la lectura.');
      return;
    }

    setIsProcessing(true);
    setProgressPct(10);
    setStatusText('Preparando documentos...');

    try {
      // Si es 1 archivo DOCX sin imágenes, extraer con mammoth
      if (activeParts.length === 1 && activeParts[0].fileType === 'docx' && activeParts[0].rawFile) {
        const { text } = await extractTextFromFile(activeParts[0].rawFile);
        const parsed = parseWorkoutText(text, targetDayId);
        parsed.visibility = isValidWorkoutVisibility(targetVisibility) ? targetVisibility : undefined;
        parsed.zone = deriveZoneFromVisibility(targetVisibility) || parsed.zone;
        parsed.dayId = targetDayId;
        parsed.timerSettings = {
          ...(parsed.timerSettings || {}),
          importMode: 'document_read',
          coachName: coachName || 'Head Coach'
        };
        setParsedWorkout(parsed);
        setSuccessMsg('¡Documento Word leído correctamente!');
        return;
      }

      // Reunir láminas JPEG de las 1..3 partes (máx. 6 láminas para /api/parse-workout-image)
      const encodedImages = [];
      for (const part of activeParts) {
        for (const pageUrl of part.pages.slice(0, 2)) {
          if (encodedImages.length < 6) {
            encodedImages.push({
              mimeType: 'image/jpeg',
              data: pageUrl.replace(/^data:image\/jpeg;base64,/, '')
            });
          }
        }
      }

      try {
        const extracted = await parseWorkoutFromEncodedImages(
          encodedImages,
          (pct, msg) => {
            setProgressPct(pct);
            setStatusText(msg);
          },
          activeParts.length
        );
        extracted.visibility = isValidWorkoutVisibility(targetVisibility) ? targetVisibility : undefined;
        extracted.zone = deriveZoneFromVisibility(targetVisibility) || extracted.zone;
        extracted.dayId = targetDayId;
        extracted.timerSettings = {
          ...(extracted.timerSettings || {}),
          importMode: 'document_read',
          coachName: coachName || 'Head Coach'
        };
        setParsedWorkout(extracted);
        setSuccessMsg(
          `¡Lectura por Gemini IA completada sobre ${activeParts.length} parte(s) (${extracted.sections?.length || 0} bloques)!`
        );
      } catch (visionErr) {
        // Fallback automático a lectura local de texto si los archivos subidos son PDFs seleccionables
        const pdfParts = activeParts.filter(p => p.fileType === 'pdf' && p.rawFile);
        if (pdfParts.length > 0) {
          let mergedText = '';
          for (const p of pdfParts) {
            const { text } = await extractTextFromFile(p.rawFile);
            mergedText += `${text}\n\n`;
          }
          const localParsed = parseWorkoutText(mergedText.trim(), targetDayId);
          if (localParsed?.sections?.length > 0) {
            localParsed.visibility = isValidWorkoutVisibility(targetVisibility) ? targetVisibility : undefined;
            localParsed.zone = deriveZoneFromVisibility(targetVisibility) || localParsed.zone;
            localParsed.dayId = targetDayId;
            localParsed.timerSettings = {
              ...(localParsed.timerSettings || {}),
              importMode: 'document_read',
              coachName: coachName || 'Head Coach'
            };
            setParsedWorkout(localParsed);
            setSuccessMsg(
              `Lectura local completada (${localParsed.sections.length} bloques). Puedes ajustar los cronómetros antes de publicar.`
            );
            return;
          }
        }
        throw visionErr;
      }
    } catch (err) {
      safeLogger.error('Error en Modo lectura de documento:', err);
      setErrorMsg(getSafeVisionErrorMessage(err));
    } finally {
      setIsProcessing(false);
      setProgressPct(0);
      setStatusText('');
    }
  };

  const handleProcessPastedText = () => {
    if (!pastedText.trim()) {
      setErrorMsg('Escribe o pega el texto de la rutina.');
      return;
    }
    try {
      const workout = parseWorkoutText(pastedText, targetDayId);
      workout.visibility = isValidWorkoutVisibility(targetVisibility) ? targetVisibility : undefined;
      workout.zone = deriveZoneFromVisibility(targetVisibility) || workout.zone;
      workout.dayId = targetDayId;
      workout.timerSettings = {
        ...(workout.timerSettings || {}),
        importMode: 'document_read',
        coachName: coachName || 'Head Coach'
      };
      setParsedWorkout(workout);
      setSuccessMsg('¡Texto convertido en bloques editables!');
    } catch {
      setErrorMsg('No se pudo interpretar el texto pegado.');
    }
  };

  const handleUpdateParsedBlockTimer = (sIdx, patch) => {
    if (!parsedWorkout) return;
    const nextSections = parsedWorkout.sections.map((sec, idx) => {
      if (idx !== sIdx) return sec;
      const merged = {
        type: 'rest',
        seconds: 90,
        minutes: 12,
        rounds: 4,
        ...(sec.groupTimer || {}),
        ...patch
      };
      if (merged.type === 'interval') merged.intervalSeconds = merged.seconds;
      merged.label = buildBlockTimerLabel(merged);
      return {
        ...sec,
        rounds: merged.type === 'interval' ? merged.rounds : undefined,
        groupTimer: merged
      };
    });
    setParsedWorkout({ ...parsedWorkout, sections: nextSections });
  };

  const handlePublishParsedWorkout = () => {
    if (!parsedWorkout) return;
    const effectiveVisibility = isValidWorkoutVisibility(targetVisibility)
      ? targetVisibility
      : parsedWorkout.visibility;

    if (!isValidWorkoutVisibility(effectiveVisibility)) {
      setErrorMsg('Debes seleccionar la visibilidad del entrenamiento (Competidor, Gimnasio o Ambos) antes de publicar.');
      return;
    }

    const derivedZone = deriveZoneFromVisibility(effectiveVisibility, parsedWorkout.zone) || 'traditional';
    const completeWorkout = {
      ...parsedWorkout,
      visibility: effectiveVisibility,
      zone: derivedZone,
      dayId: parsedWorkout.dayId || targetDayId,
      timerSettings: {
        enabled: false,
        layout: parsedWorkout.timerSettings?.layout === 'iron_card' ? 'iron_card' : undefined,
        importMode: 'document_read',
        coachName: (coachName || 'Head Coach').trim(),
        brandHeader: parsedWorkout.timerSettings?.brandHeader || 'HIFT IRON BOX / IRON PROGRAM',
        sessionMeta: parsedWorkout.subtitle || parsedWorkout.timerSettings?.sessionMeta || '',
        footerNote: parsedWorkout.timerSettings?.footerNote || 'IRON PROGRAM · LEE → ENTRENA → DESCANSA'
      },
      sections: parsedWorkout.sections.slice(0, 20).map((s, idx) => ({
        ...s,
        exercises: (s.exercises || []).filter(ex => (ex.name || '').trim().length > 0).slice(0, 30),
        groupTimer: s.groupTimer || { seconds: 90, label: `Descanso Grupo ${idx + 1} (90s)`, type: 'rest' }
      }))
    };

    try {
      validateWorkoutPayload(completeWorkout);
    } catch (valErr) {
      safeLogger.warn('Validación Zod fallida al publicar ficha leída:', valErr);
      setErrorMsg(valErr?.message || 'Revisa que todos los bloques tengan datos válidos.');
      return;
    }

    addWorkout(completeWorkout);
    celebrateCompletion();
    setSuccessMsg(`¡"${completeWorkout.title}" guardado y publicado en el entorno seleccionado!`);
    if (handleAfterPublish) handleAfterPublish(completeWorkout);
    setParsedWorkout(null);
    setSlots(createEmptySlots());
    setPastedText('');
  };

  return (
    <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      {/* Cabecera Importador de entrenamientos */}
      <div style={{
        background: '#ffffff',
        border: '1.5px solid #e2e8f0',
        borderRadius: '18px',
        padding: '18px',
        display: 'flex',
        flexDirection: 'column',
        gap: '12px',
        boxShadow: 'var(--shadow-sm)'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: LILAC_PRIMARY }}>
              <Sparkles size={15} />
              <span style={{ fontSize: '11px', fontWeight: '900', letterSpacing: '0.06em', textTransform: 'uppercase' }}>
                IMPORTADOR DE ENTRENAMIENTOS · 3 PARTES OPCIONALES
              </span>
            </div>
            <h2 style={{ fontSize: '19px', fontWeight: '900', color: '#09090b', margin: '3px 0 0 0' }}>
              Importador de entrenamientos
            </h2>
          </div>

          {/* Selector obligatorio de visibilidad (Competidor | Gimnasio | Ambos) */}
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '4px' }}>
            <span style={{ fontSize: '10px', fontWeight: '800', color: !isValidWorkoutVisibility(targetVisibility) ? '#dc2626' : '#475569', textTransform: 'uppercase' }}>
              Visibilidad obligatoria *
            </span>
            <div style={{ display: 'flex', gap: '6px', background: '#f8fafc', padding: '4px', borderRadius: '12px', border: !isValidWorkoutVisibility(targetVisibility) ? '1.5px solid rgba(220, 38, 38, 0.45)' : '1px solid #e2e8f0' }}>
              {WORKOUT_VISIBILITY_OPTIONS.map(opt => {
                const selected = targetVisibility === opt.id;
                const Icon = opt.id === 'competidor' ? Flame : opt.id === 'gimnasio' ? Dumbbell : Users;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setTargetVisibility(opt.id);
                      setErrorMsg(null);
                    }}
                    style={{
                      padding: '6px 11px',
                      borderRadius: '8px',
                      fontSize: '11.5px',
                      fontWeight: '800',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '5px',
                      background: selected ? LILAC_PRIMARY : 'transparent',
                      color: selected ? '#ffffff' : '#475569'
                    }}
                    title={opt.description}
                  >
                    <Icon size={13} />
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Selector de los 2 Modos */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '10px' }}>
          <button
            type="button"
            onClick={() => {
              setImportMode('window');
              setParsedWorkout(null);
              setErrorMsg(null);
            }}
            style={{
              textAlign: 'left',
              padding: '13px 14px',
              borderRadius: '14px',
              border: importMode === 'window' ? `2px solid ${LILAC_PRIMARY}` : '1.5px solid #e2e8f0',
              background: importMode === 'window' ? LILAC_SOFT : '#ffffff',
              display: 'flex',
              flexDirection: 'column',
              gap: '4px',
              cursor: 'pointer'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '7px', color: importMode === 'window' ? LILAC_PRIMARY : '#09090b' }}>
              <LayoutTemplate size={17} />
              <span style={{ fontSize: '13.5px', fontWeight: '900' }}>1. Modo ventana</span>
            </div>
            <span style={{ fontSize: '11.5px', color: '#475569', lineHeight: 1.35 }}>
              PDFs enmarcados en el muro + configuración manual de bloques y cronómetros encadenados con botón <strong>Siguiente</strong>.
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setImportMode('document_read');
              setErrorMsg(null);
            }}
            style={{
              textAlign: 'left',
              padding: '13px 14px',
              borderRadius: '14px',
              border: importMode === 'document_read' ? `2px solid ${LILAC_PRIMARY}` : '1.5px solid #e2e8f0',
              background: importMode === 'document_read' ? LILAC_SOFT : '#ffffff',
              display: 'flex',
              flexDirection: 'column',
              gap: '4px',
              cursor: 'pointer'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '7px', color: importMode === 'document_read' ? LILAC_PRIMARY : '#09090b' }}>
              <ScanText size={17} />
              <span style={{ fontSize: '13.5px', fontWeight: '900' }}>2. Modo lectura de documento</span>
            </div>
            <span style={{ fontSize: '11.5px', color: '#475569', lineHeight: 1.35 }}>
              Extracción asistida por <strong>Gemini IA</strong> sobre 1, 2 o 3 partes PDF/imagen y asignación automática al cronómetro.
            </span>
          </button>
        </div>
      </div>

      {/* Alertas */}
      {errorMsg && (
        <div style={{
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          padding: '12px 14px',
          borderRadius: '12px',
          background: 'rgba(239, 68, 68, 0.09)',
          color: '#dc2626',
          border: '1px solid rgba(239, 68, 68, 0.3)',
          fontSize: '12.5px',
          fontWeight: '700'
        }}>
          <AlertCircle size={16} style={{ flexShrink: 0 }} />
          <span>{errorMsg}</span>
        </div>
      )}

      {successMsg && (
        <div style={{
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          padding: '12px 14px',
          borderRadius: '12px',
          background: 'rgba(16, 185, 129, 0.1)',
          color: '#059669',
          border: '1px solid rgba(16, 185, 129, 0.3)',
          fontSize: '12.5px',
          fontWeight: '700'
        }}>
          <CheckCircle size={16} style={{ flexShrink: 0 }} />
          <span>{successMsg}</span>
        </div>
      )}

      {isProcessing && (
        <div style={{
          background: '#ffffff',
          border: `1.5px solid ${LILAC_BORDER}`,
          borderRadius: '14px',
          padding: '14px 16px',
          display: 'flex',
          flexDirection: 'column',
          gap: '8px'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '12.5px', fontWeight: '800', color: LILAC_PRIMARY }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Loader2 size={16} className="animate-spin" />
              {statusText || 'Procesando...'}
            </span>
            {progressPct > 0 && <span>{progressPct}%</span>}
          </div>
          <div style={{ width: '100%', height: '6px', borderRadius: '999px', background: '#e2e8f0', overflow: 'hidden' }}>
            <div style={{ width: `${Math.max(15, progressPct)}%`, height: '100%', background: LILAC_PRIMARY, transition: 'width 0.2s ease' }} />
          </div>
        </div>
      )}

      {/* Metadatos del entrenamiento */}
      {!parsedWorkout && (
        <div style={{
          background: '#ffffff',
          border: '1px solid #e2e8f0',
          borderRadius: '16px',
          padding: '14px 16px',
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
          gap: '10px'
        }}>
          <div>
            <label style={{ fontSize: '10.5px', fontWeight: '800', color: '#475569', display: 'block', marginBottom: '4px' }}>
              TÍTULO DEL ENTRENAMIENTO
            </label>
            <input
              type="text"
              value={workoutTitle}
              onChange={(e) => setWorkoutTitle(e.target.value)}
              maxLength={120}
              style={{ width: '100%', padding: '8px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '12.5px', fontWeight: '700' }}
            />
          </div>

          <div>
            <label style={{ fontSize: '10.5px', fontWeight: '800', color: '#475569', display: 'block', marginBottom: '4px' }}>
              COACH / PROGRAMADOR
            </label>
            <input
              type="text"
              value={coachName}
              onChange={(e) => setCoachName(e.target.value)}
              maxLength={80}
              style={{ width: '100%', padding: '8px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '12.5px', fontWeight: '700' }}
            />
          </div>

          <div>
            <label style={{ fontSize: '10.5px', fontWeight: '800', color: '#475569', display: 'block', marginBottom: '4px' }}>
              DÍA DE SEMANA
            </label>
            <select
              value={targetDayId}
              onChange={(e) => setTargetDayId(e.target.value)}
              style={{ width: '100%', padding: '8px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '12.5px', fontWeight: '700' }}
            >
              {DAYS_OF_WEEK.map(d => (
                <option key={d.id} value={d.id}>{d.fullLabel}</option>
              ))}
            </select>
          </div>
        </div>
      )}

      {/* Estructura de 3 partes opcionales (Parte 1, Parte 2, Parte 3) */}
      {!parsedWorkout && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px' }}>
          {slots.map((slot, sIdx) => {
            const hasFile = Boolean(slot.fileName);
            return (
              <div
                key={slot.partIndex}
                style={{
                  background: '#ffffff',
                  border: hasFile ? `1.5px solid ${LILAC_PRIMARY}` : '1.5px dashed #cbd5e1',
                  borderRadius: '16px',
                  padding: '14px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <span style={{
                    fontSize: '11px',
                    fontWeight: '900',
                    color: hasFile ? LILAC_PRIMARY : '#09090b',
                    background: hasFile ? LILAC_SOFT : '#f1f5f9',
                    padding: '3px 9px',
                    borderRadius: '999px'
                  }}>
                    {slot.label}
                  </span>

                  {hasFile && (
                    <button
                      type="button"
                      onClick={() => handleClearSlot(sIdx)}
                      title="Quitar parte"
                      style={{ color: '#ef4444', display: 'flex', alignItems: 'center', gap: '3px', fontSize: '11px', fontWeight: '700' }}
                    >
                      <Trash2 size={13} />
                      <span>Quitar</span>
                    </button>
                  )}
                </div>

                {slot.pages.length > 0 ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    <div style={{
                      border: `2px solid ${LILAC_BORDER}`,
                      borderRadius: '10px',
                      overflow: 'hidden',
                      background: '#f8fafc',
                      maxHeight: '190px'
                    }}>
                      <img
                        src={slot.pages[0]}
                        alt={`Vista previa ${slot.label}`}
                        style={{ width: '100%', height: '160px', objectFit: 'contain', display: 'block' }}
                      />
                    </div>
                    <span style={{ fontSize: '11px', fontWeight: '700', color: '#475569', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {slot.fileName} ({slot.pages.length} pág.)
                    </span>
                  </div>
                ) : hasFile ? (
                  <div style={{ padding: '16px 10px', borderRadius: '10px', background: LILAC_SOFT, textAlign: 'center', fontSize: '12px', fontWeight: '700', color: LILAC_PRIMARY }}>
                    <FileText size={20} style={{ margin: '0 auto 4px auto', display: 'block' }} />
                    {slot.fileName}
                  </div>
                ) : (
                  <label style={{
                    padding: '20px 10px',
                    borderRadius: '10px',
                    background: '#f8fafc',
                    textAlign: 'center',
                    cursor: 'pointer',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: '6px'
                  }}>
                    <UploadCloud size={22} color={LILAC_PRIMARY} />
                    <span style={{ fontSize: '12px', fontWeight: '800', color: '#09090b' }}>
                      Subir PDF{importMode === 'document_read' ? ' / PNG / DOCX' : ''}
                    </span>
                    <span style={{ fontSize: '10.5px', color: '#64748b' }}>
                      Máx. 10 MB · Opcional
                    </span>
                    <input
                      type="file"
                      accept={importMode === 'window' ? '.pdf,.png,.jpg,.jpeg,.webp' : '.pdf,.png,.jpg,.jpeg,.webp,.docx'}
                      onChange={(e) => {
                        handleSlotFileChange(sIdx, e.target.files);
                        e.target.value = '';
                      }}
                      style={{ display: 'none' }}
                      disabled={isProcessing}
                    />
                  </label>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* =====================================================================
          CONTROLES DE MODO VENTANA: BLOQUES MANUALES + CRONOS ENCADENADOS
         ===================================================================== */}
      {importMode === 'window' && !parsedWorkout && (
        <div style={{
          background: '#ffffff',
          border: `1.5px solid ${LILAC_BORDER}`,
          borderRadius: '18px',
          padding: '16px',
          display: 'flex',
          flexDirection: 'column',
          gap: '14px'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
            <div>
              <h3 style={{ fontSize: '15px', fontWeight: '900', color: '#09090b', margin: 0 }}>
                Bloques y cronómetros encadenados ({windowBlocks.length})
              </h3>
              <span style={{ fontSize: '11.5px', color: '#475569' }}>
                Configura manualmente cada bloque/ejercicio (ej. Bloque D - Ejercicio 1) para que el alumno pulse <strong>Siguiente</strong> al terminar.
              </span>
            </div>

            <button
              type="button"
              onClick={handleAddWindowBlock}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                padding: '8px 13px',
                borderRadius: '10px',
                background: LILAC_SOFT,
                border: `1px solid ${LILAC_BORDER}`,
                color: LILAC_PRIMARY,
                fontSize: '12px',
                fontWeight: '800'
              }}
            >
              <Plus size={14} />
              <span>Añadir bloque</span>
            </button>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {windowBlocks.map((block, bIdx) => (
              <div
                key={block.id}
                style={{
                  background: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  borderRadius: '14px',
                  padding: '14px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <span style={{
                    fontSize: '11px',
                    fontWeight: '900',
                    background: LILAC_PRIMARY,
                    color: '#ffffff',
                    padding: '4px 9px',
                    borderRadius: '8px'
                  }}>
                    #{bIdx + 1}
                  </span>

                  <input
                    type="text"
                    value={block.name}
                    onChange={(e) => handleUpdateWindowBlock(bIdx, { name: e.target.value })}
                    placeholder="Ej: Bloque D - Ejercicio 1"
                    style={{
                      flex: 1,
                      minWidth: '180px',
                      padding: '8px 10px',
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      fontSize: '13px',
                      fontWeight: '800',
                      color: '#09090b'
                    }}
                  />

                  <select
                    value={block.partIndex}
                    onChange={(e) => handleUpdateWindowBlock(bIdx, { partIndex: Number(e.target.value) })}
                    style={{ padding: '8px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '12px', fontWeight: '700' }}
                  >
                    <option value={1}>Asociado a Parte 1</option>
                    <option value={2}>Asociado a Parte 2</option>
                    <option value={3}>Asociado a Parte 3</option>
                  </select>

                  {windowBlocks.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleRemoveWindowBlock(bIdx)}
                      style={{ color: '#ef4444', padding: '6px' }}
                      title="Eliminar bloque"
                    >
                      <Trash2 size={15} />
                    </button>
                  )}
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '8px' }}>
                  <textarea
                    rows={2}
                    value={block.exercisesText}
                    onChange={(e) => handleUpdateWindowBlock(bIdx, { exercisesText: e.target.value })}
                    placeholder="Ejercicios (1 por línea, opcional si se leen directo en el PDF enmarcado)"
                    style={{
                      width: '100%',
                      padding: '8px 10px',
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      fontSize: '12px',
                      resize: 'vertical'
                    }}
                  />
                  <input
                    type="text"
                    value={block.notes}
                    onChange={(e) => handleUpdateWindowBlock(bIdx, { notes: e.target.value })}
                    placeholder="Objetivo o indicación breve (ej. RIR 2, mantener ritmo)"
                    style={{
                      width: '100%',
                      padding: '8px 10px',
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      fontSize: '12px'
                    }}
                  />
                </div>

                <BlockTimerEditor
                  groupTimer={block.groupTimer}
                  onUpdate={(patch) => handleUpdateWindowBlockTimer(bIdx, patch)}
                />
              </div>
            ))}
          </div>

          <button
            type="button"
            onClick={handlePublishWindowWorkout}
            disabled={isProcessing || activeSlotsCount === 0}
            style={{
              width: '100%',
              padding: '14px',
              borderRadius: '14px',
              background: activeSlotsCount === 0 ? '#cbd5e1' : LILAC_PRIMARY,
              color: '#ffffff',
              fontSize: '14px',
              fontWeight: '900',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '8px',
              cursor: activeSlotsCount === 0 ? 'not-allowed' : 'pointer',
              boxShadow: activeSlotsCount === 0 ? 'none' : '0 6px 18px rgba(112, 40, 216, 0.25)'
            }}
          >
            <CheckCircle size={18} />
            <span>
              Guardar y Publicar ({activeSlotsCount} parte{activeSlotsCount === 1 ? '' : 's'} PDF · Modo Ventana)
            </span>
          </button>
        </div>
      )}

      {/* =====================================================================
          CONTROLES DE MODO LECTURA DE DOCUMENTO (GEMINI IA + TEXTO)
         ===================================================================== */}
      {importMode === 'document_read' && !parsedWorkout && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <button
            type="button"
            onClick={handleAnalyzeDocumentParts}
            disabled={isProcessing || activeSlotsCount === 0}
            style={{
              width: '100%',
              padding: '14px',
              borderRadius: '14px',
              background: activeSlotsCount === 0 ? '#cbd5e1' : LILAC_PRIMARY,
              color: '#ffffff',
              fontSize: '14px',
              fontWeight: '900',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '8px',
              cursor: activeSlotsCount === 0 ? 'not-allowed' : 'pointer',
              boxShadow: activeSlotsCount === 0 ? 'none' : '0 6px 18px rgba(112, 40, 216, 0.25)'
            }}
          >
            <Sparkles size={17} />
            <span>
              {isProcessing
                ? 'Leyendo con Gemini Vision IA...'
                : `Leer ${activeSlotsCount || 0} parte(s) con Gemini IA`}
            </span>
          </button>

          <div style={{
            background: '#ffffff',
            borderRadius: '14px',
            border: '1px solid #e2e8f0',
            padding: '12px 16px',
            display: 'flex',
            flexDirection: 'column',
            gap: '10px'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontSize: '12.5px', fontWeight: '700', color: '#09090b', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <ImageIcon size={15} color={LILAC_PRIMARY} />
                ¿Prefieres pegar el texto manualmente?
              </span>
              <button
                type="button"
                onClick={() => setShowPasteArea(v => !v)}
                style={{ fontSize: '12px', fontWeight: '800', color: LILAC_PRIMARY }}
              >
                {showPasteArea ? 'Ocultar' : 'Pegar texto'}
              </button>
            </div>

            {showPasteArea && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <textarea
                  rows={5}
                  value={pastedText}
                  onChange={(e) => setPastedText(e.target.value)}
                  placeholder="Pega aquí el texto de tu rutina..."
                  style={{ width: '100%', padding: '10px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '12px', fontFamily: 'monospace' }}
                />
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                  <button
                    type="button"
                    onClick={() => setPastedText(SAMPLE_WORD_TEXT.trim())}
                    className="btn-secondary"
                    style={{ fontSize: '11.5px', padding: '7px 12px' }}
                  >
                    Cargar ejemplo
                  </button>
                  <button
                    type="button"
                    onClick={handleProcessPastedText}
                    style={{
                      fontSize: '11.5px',
                      padding: '7px 14px',
                      borderRadius: '8px',
                      background: LILAC_PRIMARY,
                      color: '#ffffff',
                      fontWeight: '800'
                    }}
                  >
                    Analizar texto
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* =====================================================================
          VISTA PREVIA EDITABLE TRAS MODO LECTURA DE DOCUMENTO
         ===================================================================== */}
      {parsedWorkout && (
        <div style={{
          background: '#ffffff',
          borderRadius: '18px',
          border: `1.5px solid ${LILAC_BORDER}`,
          padding: '18px',
          display: 'flex',
          flexDirection: 'column',
          gap: '14px'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
            <div>
              <span style={{ fontSize: '11px', fontWeight: '900', color: LILAC_PRIMARY, textTransform: 'uppercase' }}>
                LECTURA DE DOCUMENTO COMPLETA
              </span>
              <h3 style={{ fontSize: '16px', fontWeight: '900', color: '#09090b', margin: 0 }}>
                Revisa bloques y ajusta el cronómetro antes de publicar
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setParsedWorkout(null)}
              className="btn-secondary"
              style={{ fontSize: '11.5px', padding: '7px 12px' }}
            >
              Volver a las 3 partes
            </button>
          </div>

          <input
            type="text"
            value={parsedWorkout.title}
            onChange={(e) => setParsedWorkout({ ...parsedWorkout, title: e.target.value })}
            style={{ width: '100%', padding: '10px 12px', borderRadius: '10px', border: '1.5px solid #cbd5e1', fontSize: '15px', fontWeight: '900', color: '#09090b' }}
          />

          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {parsedWorkout.sections?.map((sec, sIdx) => (
              <div key={sIdx} style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '14px', padding: '12px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                  <input
                    type="text"
                    value={sec.name}
                    onChange={(e) => {
                      const next = parsedWorkout.sections.map((item, i) => (i === sIdx ? { ...item, name: e.target.value } : item));
                      setParsedWorkout({ ...parsedWorkout, sections: next });
                    }}
                    style={{ flex: 1, padding: '7px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', fontWeight: '900', fontSize: '13px', color: '#09090b' }}
                  />
                  {parsedWorkout.sections.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setParsedWorkout({ ...parsedWorkout, sections: parsedWorkout.sections.filter((_, i) => i !== sIdx) })}
                      style={{ color: '#ef4444' }}
                    >
                      <Trash2 size={15} />
                    </button>
                  )}
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                  {(sec.exercises || []).map((ex, eIdx) => (
                    <input
                      key={eIdx}
                      type="text"
                      value={ex.name}
                      onChange={(e) => {
                        const next = parsedWorkout.sections.map((item, i) => {
                          if (i !== sIdx) return item;
                          return {
                            ...item,
                            exercises: item.exercises.map((x, xi) => (xi === eIdx ? { ...x, name: e.target.value } : x))
                          };
                        });
                        setParsedWorkout({ ...parsedWorkout, sections: next });
                      }}
                      style={{ width: '100%', padding: '7px 10px', borderRadius: '8px', border: '1px solid #e2e8f0', fontSize: '12.5px', background: '#ffffff' }}
                    />
                  ))}
                </div>

                <BlockTimerEditor
                  groupTimer={sec.groupTimer}
                  onUpdate={(patch) => handleUpdateParsedBlockTimer(sIdx, patch)}
                />
              </div>
            ))}
          </div>

          <button
            type="button"
            onClick={handlePublishParsedWorkout}
            style={{
              width: '100%',
              padding: '14px',
              borderRadius: '14px',
              background: LILAC_PRIMARY,
              color: '#ffffff',
              fontSize: '14px',
              fontWeight: '900',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '8px',
              boxShadow: '0 6px 18px rgba(112, 40, 216, 0.25)'
            }}
          >
            <ChevronRight size={17} />
            <span>
              {isValidWorkoutVisibility(targetVisibility)
                ? `Publicar entrenamiento (${VISIBILITY_LABELS[targetVisibility]})`
                : 'Selecciona Visibilidad para Publicar'}
            </span>
          </button>
        </div>
      )}
    </div>
  );
}
