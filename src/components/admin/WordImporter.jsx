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
  Loader2
} from 'lucide-react';
import { extractTextFromFile, parseWorkoutText } from '../../utils/documentParser';
import { parseWorkoutFromImages, buildBlockTimerLabel } from '../../utils/pngWorkoutParser';
import { DAYS_OF_WEEK, SAMPLE_WORD_TEXT } from '../../data/initialWorkouts';
import { useWorkouts } from '../../context/WorkoutContext';
import { safeLogger, validateWorkoutPayload } from '../../utils/validators';

// Límites y listas blancas estrictas de seguridad (CyberGuard)
const MAX_UPLOAD_FILE_SIZE = 10 * 1024 * 1024; // 10 MB unificado
const ALLOWED_IMAGE_MIMES = new Set(['image/png', 'image/jpeg', 'image/webp']);
const ALLOWED_IMAGE_EXTS = ['.png', '.jpg', '.jpeg', '.webp'];

const SAFE_VISION_MESSAGES = [
  'Falta configurar la variable secreta GEMINI_API_KEY',
  'Tu sesión ha expirado',
  'Tu sesión de Coach ha expirado',
  'Debes iniciar sesión como Head Coach',
  'Acceso restringido exclusivamente al Head Coach',
  'Has realizado demasiadas lecturas seguidas',
  'Puedes subir un máximo de 6 imágenes',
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
  return 'No se pudo analizar la imagen PNG con Gemini Vision IA. Verifica que GEMINI_API_KEY esté configurada o sube el PDF original.';
}

function isAllowedImageFile(file) {
  if (!file) return false;
  const mime = (file.type || '').toLowerCase();
  if (mime === 'image/svg+xml' || (file.name || '').toLowerCase().endsWith('.svg')) {
    return false;
  }
  const name = (file.name || '').toLowerCase();
  const hasAllowedExt = ALLOWED_IMAGE_EXTS.some(ext => name.endsWith(ext));
  if (mime) {
    return ALLOWED_IMAGE_MIMES.has(mime) && hasAllowedExt;
  }
  return hasAllowedExt;
}

export default function WordImporter({ onWorkoutPublished }) {
  const { addWorkout, celebrateCompletion } = useWorkouts();

  const [isProcessing, setIsProcessing] = useState(false);
  const [ocrProgress, setOcrProgress] = useState(0);
  const [ocrStatusText, setOcrStatusText] = useState('');
  const [errorMsg, setErrorMsg] = useState(null);
  const [successMsg, setSuccessMsg] = useState(null);
  const [pastedText, setPastedText] = useState('');
  const [showPasteArea, setShowPasteArea] = useState(false);
  const [uploadedFileInfo, setUploadedFileInfo] = useState(null);
  const [isDragOver, setIsDragOver] = useState(false);

  // Parsed workout ready for review & timer configuration
  const [parsedWorkout, setParsedWorkout] = useState(null);

  const processSelectedFiles = async (fileListInput, appendToExisting = false) => {
    const files = Array.from(fileListInput || []);
    if (files.length === 0) return;

    for (const f of files) {
      if (f.size > MAX_UPLOAD_FILE_SIZE) {
        setErrorMsg(`El archivo "${f.name}" supera el límite máximo permitido de 10 MB.`);
        return;
      }
      const lowerName = (f.name || '').toLowerCase();
      if (lowerName.endsWith('.svg') || (f.type || '').toLowerCase() === 'image/svg+xml') {
        setErrorMsg('Por seguridad, los archivos SVG no están permitidos. Sube un PDF, DOCX o PNG/JPG.');
        return;
      }
    }

    const imageFiles = files.filter(isAllowedImageFile);
    setErrorMsg(null);
    setSuccessMsg(null);

    // 1. RAMA IMÁGENES PNG / JPG (respaldo OCR si no se dispone del PDF original)
    if (imageFiles.length > 0) {
      setIsProcessing(true);
      setOcrProgress(5);
      setOcrStatusText('Preparando lectura de fichas PNG...');

      try {
        const extracted = await parseWorkoutFromImages(imageFiles, (pct, msg) => {
          setOcrProgress(pct);
          setOcrStatusText(msg);
        });

        if (appendToExisting && parsedWorkout) {
          const combinedSections = [
            ...(parsedWorkout.sections || []),
            ...(extracted.sections || [])
          ].slice(0, 20);
          setParsedWorkout({
            ...parsedWorkout,
            sections: combinedSections
          });
          setUploadedFileInfo(prev => ({
            name: `${prev?.name || ''}, ${imageFiles.map(f => f.name).join(', ')}`.replace(/^,\s*/, ''),
            type: 'png',
            count: (prev?.count || 1) + imageFiles.length
          }));
          setSuccessMsg(`¡Se añadieron ${extracted.sections?.length || 0} bloque(s) desde ${imageFiles.length} imagen(es) PNG! Solo ajusta el cronómetro de cada bloque y publica.`);
        } else {
          setParsedWorkout(extracted);
          setUploadedFileInfo({
            name: imageFiles.map(f => f.name).join(', '),
            type: 'png',
            count: imageFiles.length
          });
          setSuccessMsg(
            `¡${imageFiles.length} imagen(es) PNG leída(s) con Gemini Vision IA (${extracted.sections?.length || 0} bloques)! Solo revisa el cronómetro por bloque y pulsa Publicar.`
          );
        }
      } catch (err) {
        safeLogger.error('Error procesando PNG con Gemini Vision en WordImporter:', err);
        setErrorMsg(getSafeVisionErrorMessage(err));
      } finally {
        setIsProcessing(false);
        setOcrProgress(0);
        setOcrStatusText('');
      }
      return;
    }

    // 2. RAMA PRINCIPAL RECOMENDADA: PDF ORIGINAL (100% EXACTO SIN OCR) / WORD (.docx) / TXT
    const file = files[0];
    const fileName = (file.name || '').toLowerCase();
    const mime = (file.type || '').toLowerCase();
    const isPdf = fileName.endsWith('.pdf') && (!mime || mime === 'application/pdf');
    const isDocx = fileName.endsWith('.docx');
    const isDoc = fileName.endsWith('.doc');
    const isTxt = fileName.endsWith('.txt') && (!mime || mime === 'text/plain');

    if (isDoc) {
      setErrorMsg('El formato Word binario antiguo (.doc) no es compatible. Guárdalo como .docx o PDF.');
      return;
    }

    if (!isPdf && !isDocx && !isTxt) {
      setErrorMsg('Formato no admitido. Sube tu PDF original (.pdf), Word (.docx) o imágenes PNG/JPG.');
      return;
    }

    setIsProcessing(true);
    setOcrStatusText(`Leyendo texto exacto de ${file.name}...`);

    try {
      const { text, fileType } = await extractTextFromFile(file);
      const workout = parseWorkoutText(text, 'mon');
      workout.fileType = fileType;
      workout.muscleGroup = workout.muscleGroup || 'full_body';

      setUploadedFileInfo({
        name: file.name,
        type: fileType,
        sizeKb: Math.round(file.size / 1024),
        count: 1
      });
      setParsedWorkout(workout);
      const isFicha = workout.timerSettings?.layout === 'iron_card';
      setSuccessMsg(
        isFicha
          ? `¡Ficha PDF "${file.name}" leída al 100% sin errores (${workout.sections?.length || 0} bloques)! Solo configura el cronómetro de cada bloque y pulsa Publicar.`
          : `¡Documento ${fileType.toUpperCase()} "${file.name}" procesado con éxito!`
      );
    } catch (err) {
      safeLogger.error('Error procesando documento en WordImporter:', err);
      setErrorMsg('No se pudo procesar el documento. Comprueba que sea un PDF válido con texto seleccionable o un archivo .docx.');
    } finally {
      setIsProcessing(false);
      setOcrStatusText('');
    }
  };

  const handleFileUpload = (e) => {
    processSelectedFiles(e.target.files, false);
    e.target.value = '';
  };

  const handleAppendPngUpload = (e) => {
    processSelectedFiles(e.target.files, true);
    e.target.value = '';
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragOver(false);
    if (e.dataTransfer?.files?.length > 0) {
      processSelectedFiles(e.dataTransfer.files, Boolean(parsedWorkout));
    }
  };

  const handleProcessPastedText = () => {
    if (!pastedText.trim()) {
      setErrorMsg('Por favor escribe o pega el texto de tu rutina.');
      return;
    }

    setIsProcessing(true);
    setErrorMsg(null);
    try {
      const workout = parseWorkoutText(pastedText, 'mon');
      workout.sourceFileName = 'Texto pegado';
      workout.fileType = 'text';
      workout.muscleGroup = workout.muscleGroup || 'back_shoulders';
      setUploadedFileInfo({ name: 'Texto manual', type: 'text', count: 1 });
      setParsedWorkout(workout);
      setSuccessMsg('¡Texto estructurado correctamente en bloques y cronómetros!');
    } catch (err) {
      safeLogger.error('Error procesando texto pegado:', err);
      setErrorMsg('El formato del texto no pudo ser interpretado.');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleLoadSample = () => {
    setPastedText(SAMPLE_WORD_TEXT.trim());
    setShowPasteArea(true);
  };

  // Actualizar cronómetro en 1 clic de cualquier bloque
  const handleUpdateBlockTimer = (sIdx, patch) => {
    if (!parsedWorkout) return;
    const nextSections = parsedWorkout.sections.map((sec, idx) => {
      if (idx !== sIdx) return sec;
      const base = {
        type: 'rest',
        seconds: 90,
        minutes: 12,
        rounds: 4,
        emomIntervalMinutes: 1,
        tabataWorkSeconds: 20,
        tabataRestSeconds: 10,
        ...(sec.groupTimer || {})
      };
      const merged = { ...base, ...patch };
      if (merged.type === 'interval') {
        merged.intervalSeconds = merged.seconds;
      }
      merged.label = buildBlockTimerLabel(merged);
      return {
        ...sec,
        rounds: merged.type === 'interval' ? merged.rounds : undefined,
        groupTimer: merged
      };
    });
    setParsedWorkout({ ...parsedWorkout, sections: nextSections });
  };

  // Editar título o subtítulo del bloque
  const handleUpdateSectionField = (sIdx, field, value) => {
    if (!parsedWorkout) return;
    const nextSections = parsedWorkout.sections.map((sec, idx) =>
      idx === sIdx ? { ...sec, [field]: value } : sec
    );
    setParsedWorkout({ ...parsedWorkout, sections: nextSections });
  };

  // Editar texto de un paso numerado
  const handleUpdateStepText = (sIdx, eIdx, newText) => {
    if (!parsedWorkout) return;
    const nextSections = parsedWorkout.sections.map((sec, idx) => {
      if (idx !== sIdx) return sec;
      return {
        ...sec,
        exercises: sec.exercises.map((ex, i) => (i === eIdx ? { ...ex, name: newText } : ex))
      };
    });
    setParsedWorkout({ ...parsedWorkout, sections: nextSections });
  };

  const handleAddStep = (sIdx) => {
    if (!parsedWorkout) return;
    const nextSections = parsedWorkout.sections.map((sec, idx) =>
      idx === sIdx
        ? { ...sec, exercises: [...(sec.exercises || []), { name: '', sets: '', reps: '', notes: '' }] }
        : sec
    );
    setParsedWorkout({ ...parsedWorkout, sections: nextSections });
  };

  const handleRemoveStep = (sIdx, eIdx) => {
    if (!parsedWorkout) return;
    const nextSections = parsedWorkout.sections.map((sec, idx) =>
      idx === sIdx
        ? { ...sec, exercises: sec.exercises.filter((_, i) => i !== eIdx) }
        : sec
    );
    setParsedWorkout({ ...parsedWorkout, sections: nextSections });
  };

  const handleRemoveSection = (sIdx) => {
    if (!parsedWorkout || (parsedWorkout.sections?.length || 0) <= 1) return;
    setParsedWorkout({
      ...parsedWorkout,
      sections: parsedWorkout.sections.filter((_, idx) => idx !== sIdx)
    });
  };

  const handlePublish = () => {
    if (!parsedWorkout) return;

    // Construir objeto limpio únicamente con campos permitidos (CyberGuard)
    const allowedTimerSettings = parsedWorkout.timerSettings?.layout === 'iron_card'
      ? {
          enabled: false,
          layout: 'iron_card',
          brandHeader: String(parsedWorkout.timerSettings.brandHeader || 'HIFT IRON BOX / IRON PROGRAM').slice(0, 120),
          sessionMeta: String(parsedWorkout.subtitle || parsedWorkout.timerSettings.sessionMeta || '').slice(0, 120),
          footerNote: String(parsedWorkout.timerSettings.footerNote || 'IRON PROGRAM · LEE → ENTRENA → DESCANSA').slice(0, 120)
        }
      : { enabled: false };

    const completeWorkout = {
      ...parsedWorkout,
      timerSettings: allowedTimerSettings,
      sections: parsedWorkout.sections.slice(0, 20).map((s, idx) => ({
        ...s,
        exercises: (s.exercises || []).filter(ex => (ex.name || '').trim().length > 0).slice(0, 30),
        groupTimer: s.groupTimer || { seconds: 90, label: `Descanso Grupo ${idx + 1} (90s)`, type: 'rest' }
      }))
    };

    try {
      // Validación estricta con Zod antes de publicar/persistir en Supabase (CyberGuard)
      validateWorkoutPayload(completeWorkout);
    } catch (validationErr) {
      safeLogger.warn('Validación Zod fallida antes de publicar ficha:', validationErr);
      setErrorMsg('Revisa que el título y todos los bloques tengan texto válido y dentro de los límites permitidos.');
      return;
    }

    addWorkout(completeWorkout);
    celebrateCompletion();
    setSuccessMsg(`¡Rutina "${completeWorkout.title}" guardada y publicada en el catálogo con el formato exacto de la ficha!`);
    if (onWorkoutPublished) {
      onWorkoutPublished(completeWorkout);
    }
    setParsedWorkout(null);
    setPastedText('');
    setUploadedFileInfo(null);
  };

  const isIronCardPreview =
    parsedWorkout?.timerSettings?.layout === 'iron_card' ||
    parsedWorkout?.sections?.some(s => s.blockType === 'iron_card');

  return (
    <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
      {/* Informative Header */}
      <div style={{
        background: 'linear-gradient(135deg, rgba(19, 35, 58, 0.08) 0%, rgba(88, 50, 230, 0.08) 100%)',
        padding: '16px 18px',
        borderRadius: 'var(--radius-md)',
        border: '1px solid rgba(88, 50, 230, 0.25)',
        display: 'flex',
        flexDirection: 'column',
        gap: '6px'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--brand-purple)' }}>
          <Sparkles size={16} />
          <span style={{ fontSize: '11.5px', fontWeight: '800', letterSpacing: '0.06em', textTransform: 'uppercase' }}>
            IMPORTADOR AUTOMÁTICO DE FICHAS PNG, WORD Y PDF
          </span>
        </div>
        <h3 style={{ fontSize: '17px', fontWeight: '900', color: 'var(--text-primary)', margin: 0 }}>
          Importa tus fichas PNG (con Gemini Vision IA) o PDF original
        </h3>
        <p style={{ fontSize: '12.5px', color: 'var(--text-secondary)', margin: 0 }}>
          Sube tus imágenes <strong>PNG / JPG</strong> (<em>Parte 1/3, 2/3 y 3/3</em> juntas) para leerlas con <strong>Gemini Vision IA</strong> reconociendo colores, bloques y símbolos exactos, o sube el <strong>PDF original</strong>. Luego solo ajusta el <strong>cronómetro por bloque en 1 clic</strong>.
        </p>

        {/* Supported Format Pills */}
        <div style={{ display: 'flex', gap: '8px', marginTop: '6px', flexWrap: 'wrap' }}>
          <span style={{
            fontSize: '11px',
            fontWeight: '800',
            padding: '3px 10px',
            borderRadius: 'var(--radius-full)',
            background: 'rgba(16, 185, 129, 0.14)',
            border: '1px solid rgba(16, 185, 129, 0.35)',
            color: '#059669'
          }}>
            ✨ Fichas PNG / JPG (Gemini Vision IA)
          </span>
          <span style={{
            fontSize: '11px',
            fontWeight: '800',
            padding: '3px 10px',
            borderRadius: 'var(--radius-full)',
            background: 'rgba(2, 132, 199, 0.12)',
            border: '1px solid rgba(2, 132, 199, 0.3)',
            color: '#0284c7'
          }}>
            📄 PDF Original Iron Program (100% Exacto)
          </span>
          <span style={{
            fontSize: '11px',
            fontWeight: '800',
            padding: '3px 10px',
            borderRadius: 'var(--radius-full)',
            background: 'var(--brand-purple-tint)',
            border: '1px solid var(--brand-purple-border)',
            color: 'var(--brand-purple)'
          }}>
            📑 Word (.docx) · ⏱️ Crono por bloque
          </span>
        </div>
      </div>

      {/* Messages */}
      {errorMsg && (
        <div style={{
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          padding: '12px 14px',
          borderRadius: 'var(--radius-sm)',
          background: 'var(--color-danger-bg)',
          color: 'var(--color-danger)',
          border: '1px solid rgba(239, 68, 68, 0.3)',
          fontSize: '13px',
          fontWeight: '700'
        }}>
          <AlertCircle size={16} />
          <span>{errorMsg}</span>
        </div>
      )}

      {successMsg && (
        <div style={{
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          padding: '12px 14px',
          borderRadius: 'var(--radius-sm)',
          background: 'var(--color-success-bg)',
          color: '#059669',
          border: '1px solid rgba(16, 185, 129, 0.3)',
          fontSize: '13px',
          fontWeight: '700'
        }}>
          <CheckCircle size={16} />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Progress Banner while reading PNGs */}
      {isProcessing && (
        <div style={{
          background: '#ffffff',
          border: '1.5px solid var(--brand-purple-border)',
          borderRadius: 'var(--radius-md)',
          padding: '16px 18px',
          display: 'flex',
          flexDirection: 'column',
          gap: '10px',
          boxShadow: 'var(--shadow-sm)'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', fontWeight: '800', color: 'var(--brand-purple)' }}>
              <Loader2 size={18} className="animate-spin" />
              <span>{ocrStatusText || 'Leyendo archivo...'}</span>
            </div>
            {ocrProgress > 0 && (
              <span style={{ fontSize: '12px', fontWeight: '900', color: 'var(--brand-purple)' }}>
                {ocrProgress}%
              </span>
            )}
          </div>
          <div style={{ width: '100%', height: '8px', borderRadius: '999px', background: '#e2e8f0', overflow: 'hidden' }}>
            <div style={{
              width: `${Math.max(10, ocrProgress)}%`,
              height: '100%',
              background: 'var(--brand-gradient)',
              borderRadius: '999px',
              transition: 'width 0.2s ease'
            }} />
          </div>
        </div>
      )}

      {/* Drop Zone */}
      {!parsedWorkout && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <label
            onDragOver={(e) => { e.preventDefault(); setIsDragOver(true); }}
            onDragLeave={() => setIsDragOver(false)}
            onDrop={handleDrop}
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '12px',
              padding: '38px 20px',
              borderRadius: 'var(--radius-lg)',
              border: isDragOver ? '2.5px dashed var(--brand-purple)' : '2px dashed rgba(88, 50, 230, 0.4)',
              background: isDragOver ? 'var(--brand-purple-tint)' : '#ffffff',
              cursor: isProcessing ? 'wait' : 'pointer',
              textAlign: 'center',
              transition: 'all var(--transition-fast)'
            }}
          >
            <div style={{
              width: '62px',
              height: '62px',
              borderRadius: '50%',
              background: 'var(--brand-purple-tint)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--brand-purple)'
            }}>
              <ImageIcon size={30} />
            </div>

            <div>
              <span style={{ fontSize: '15.5px', fontWeight: '900', color: 'var(--text-primary)', display: 'block' }}>
                Arrastra o selecciona tus fichas PNG / JPG (Gemini Vision IA) o tu PDF original
              </span>
              <span style={{ fontSize: '12.5px', color: 'var(--text-secondary)', marginTop: '4px', display: 'block' }}>
                Puedes elegir las 3 partes PNG a la vez (Parte 1/3, 2/3 y 3/3) o el PDF completo (máx. 10 MB).
              </span>
            </div>

            <input
              type="file"
              accept=".pdf,.png,.jpg,.jpeg,.webp,.docx,.txt"
              multiple
              onChange={handleFileUpload}
              style={{ display: 'none' }}
              disabled={isProcessing}
            />

            <span className="btn-primary" style={{ padding: '10px 20px', fontSize: '12.5px', pointerEvents: 'none' }}>
              <UploadCloud size={16} />
              <span>{isProcessing ? 'Extrayendo ejercicios...' : 'Seleccionar PDF Original, PNG o Word'}</span>
            </span>
          </label>

          {/* Alternative: Paste text */}
          <div style={{
            background: '#ffffff',
            borderRadius: 'var(--radius-md)',
            border: '1px solid var(--border-subtle)',
            padding: '14px 16px',
            display: 'flex',
            flexDirection: 'column',
            gap: '12px'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <FileText size={16} color="var(--brand-purple)" />
                <span style={{ fontSize: '13px', fontWeight: '700', color: 'var(--text-primary)' }}>
                  ¿Prefieres copiar y pegar el texto manualmente?
                </span>
              </div>
              <button
                type="button"
                onClick={() => setShowPasteArea(!showPasteArea)}
                style={{ fontSize: '12px', fontWeight: '800', color: 'var(--brand-purple)' }}
              >
                {showPasteArea ? 'Ocultar' : 'Pegar texto'}
              </button>
            </div>

            {showPasteArea && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <textarea
                  rows={7}
                  placeholder="Pega aquí el texto de tu rutina..."
                  value={pastedText}
                  onChange={(e) => setPastedText(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '12px',
                    borderRadius: 'var(--radius-sm)',
                    background: 'var(--bg-secondary)',
                    border: '1px solid var(--border-subtle)',
                    fontSize: '12.5px',
                    lineHeight: 1.5,
                    fontFamily: 'monospace'
                  }}
                />
                <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
                  <button type="button" onClick={handleLoadSample} className="btn-secondary" style={{ fontSize: '12px', padding: '8px 12px' }}>
                    Cargar plantilla de ejemplo
                  </button>
                  <button type="button" onClick={handleProcessPastedText} className="btn-primary" style={{ fontSize: '12px', padding: '8px 16px' }} disabled={isProcessing}>
                    Analizar Texto ⚡
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* =====================================================================
          VISTA PREVIA EN FORMATO FICHA + CONFIGURACIÓN DE CRONO POR BLOQUE
         ===================================================================== */}
      {parsedWorkout && (
        <div style={{
          background: '#ffffff',
          borderRadius: 'var(--radius-lg)',
          border: '1.5px solid var(--brand-purple-border)',
          padding: '20px',
          display: 'flex',
          flexDirection: 'column',
          gap: '16px',
          boxShadow: 'var(--shadow-md)'
        }}>
          {/* Top Review Header */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px', borderBottom: '1px solid var(--border-subtle)', paddingBottom: '12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <CheckCircle size={22} color="#059669" />
              <div>
                <span style={{ fontSize: '15.5px', fontWeight: '900', color: 'var(--text-primary)', display: 'block' }}>
                  {isIronCardPreview
                    ? 'Ficha Iron Program Detectada — Solo ajusta el Cronómetro por Bloque'
                    : 'Vista Previa de la Rutina y Cronómetros por Bloque'}
                </span>
                {uploadedFileInfo && (
                  <span style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>
                    Origen: {uploadedFileInfo.name} ({uploadedFileInfo.count || 1} archivo(s))
                  </span>
                )}
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <label style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '7px 12px',
                borderRadius: 'var(--radius-sm)',
                background: 'var(--brand-purple-tint)',
                border: '1px solid var(--brand-purple-border)',
                color: 'var(--brand-purple)',
                fontSize: '11.5px',
                fontWeight: '800',
                cursor: 'pointer'
              }}>
                <Plus size={14} />
                <span>Añadir otra parte PNG</span>
                <input
                  type="file"
                  accept=".png,.jpg,.jpeg,.webp"
                  multiple
                  onChange={handleAppendPngUpload}
                  style={{ display: 'none' }}
                  disabled={isProcessing}
                />
              </label>

              <button
                type="button"
                onClick={() => {
                  setParsedWorkout(null);
                  setUploadedFileInfo(null);
                }}
                className="btn-secondary"
                style={{ fontSize: '11.5px', padding: '7px 12px' }}
              >
                Cancelar / Subir otra
              </button>
            </div>
          </div>

          {/* Cabecera estilo PNG editable */}
          <div style={{
            background: '#13233A',
            color: '#ffffff',
            borderRadius: '14px',
            padding: '16px 18px',
            display: 'flex',
            flexDirection: 'column',
            gap: '8px'
          }}>
            <span style={{ fontSize: '10.5px', fontWeight: '800', letterSpacing: '0.08em', color: '#94a3b8', textTransform: 'uppercase' }}>
              {parsedWorkout.timerSettings?.brandHeader || 'HIFT IRON BOX / IRON PROGRAM'}
            </span>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '10px' }}>
              <input
                type="text"
                value={parsedWorkout.title}
                onChange={(e) => setParsedWorkout({ ...parsedWorkout, title: e.target.value })}
                style={{
                  background: 'rgba(255,255,255,0.1)',
                  border: '1px solid rgba(255,255,255,0.22)',
                  borderRadius: '8px',
                  padding: '8px 12px',
                  fontSize: '18px',
                  fontWeight: '900',
                  color: '#ffffff',
                  outline: 'none'
                }}
              />
              <input
                type="text"
                value={parsedWorkout.subtitle || parsedWorkout.timerSettings?.sessionMeta || ''}
                onChange={(e) => setParsedWorkout({
                  ...parsedWorkout,
                  subtitle: e.target.value,
                  timerSettings: { ...(parsedWorkout.timerSettings || {}), sessionMeta: e.target.value }
                })}
                placeholder="Ej: SEMANA 1 · SESIÓN 01"
                style={{
                  background: 'rgba(255,255,255,0.08)',
                  border: '1px solid rgba(255,255,255,0.18)',
                  borderRadius: '8px',
                  padding: '8px 12px',
                  fontSize: '12.5px',
                  fontWeight: '800',
                  color: '#e2e8f0',
                  outline: 'none'
                }}
              />
            </div>
          </div>

          {/* Metadatos rápidos: Zona, Grupo muscular, Día, Duración */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '10px' }}>
            <div>
              <label style={{ fontSize: '10.5px', fontWeight: '800', color: 'var(--text-secondary)', display: 'block', marginBottom: '4px' }}>
                ZONA DE LA APP
              </label>
              <select
                value={parsedWorkout.zone || 'traditional'}
                onChange={(e) => setParsedWorkout({ ...parsedWorkout, zone: e.target.value })}
                style={{ width: '100%', padding: '8px 10px', borderRadius: 'var(--radius-sm)', background: 'var(--bg-secondary)', border: '1px solid var(--border-subtle)', fontSize: '12px', fontWeight: '700' }}
              >
                <option value="traditional">🏋️ Gimnasio / Iron Program</option>
                <option value="competitors">🔥 Competidores (CrossFit)</option>
              </select>
            </div>

            <div>
              <label style={{ fontSize: '10.5px', fontWeight: '800', color: 'var(--text-secondary)', display: 'block', marginBottom: '4px' }}>
                GRUPO MUSCULAR
              </label>
              <select
                value={parsedWorkout.muscleGroup || 'full_body'}
                onChange={(e) => setParsedWorkout({ ...parsedWorkout, muscleGroup: e.target.value })}
                style={{ width: '100%', padding: '8px 10px', borderRadius: 'var(--radius-sm)', background: 'var(--bg-secondary)', border: '1px solid var(--border-subtle)', fontSize: '12px', fontWeight: '700' }}
              >
                <option value="full_body">Full Body (Cuerpo Entero)</option>
                <option value="legs_glutes">Pierna y Glúteo</option>
                <option value="chest_triceps">Pecho y Tríceps</option>
                <option value="back_shoulders">Espalda y Hombros</option>
                <option value="biceps_triceps">Bíceps y Tríceps</option>
                <option value="core_mobility">Core y Movilidad</option>
              </select>
            </div>

            <div>
              <label style={{ fontSize: '10.5px', fontWeight: '800', color: 'var(--text-secondary)', display: 'block', marginBottom: '4px' }}>
                DÍA POR DEFECTO
              </label>
              <select
                value={parsedWorkout.dayId || 'mon'}
                onChange={(e) => setParsedWorkout({ ...parsedWorkout, dayId: e.target.value })}
                style={{ width: '100%', padding: '8px 10px', borderRadius: 'var(--radius-sm)', background: 'var(--bg-secondary)', border: '1px solid var(--border-subtle)', fontSize: '12px', fontWeight: '700' }}
              >
                {DAYS_OF_WEEK.map(d => (
                  <option key={d.id} value={d.id}>{d.fullLabel}</option>
                ))}
              </select>
            </div>

            <div>
              <label style={{ fontSize: '10.5px', fontWeight: '800', color: 'var(--text-secondary)', display: 'block', marginBottom: '4px' }}>
                DURACIÓN TOTAL
              </label>
              <input
                type="text"
                value={parsedWorkout.duration || '50 MIN'}
                onChange={(e) => setParsedWorkout({ ...parsedWorkout, duration: e.target.value })}
                style={{ width: '100%', padding: '8px 10px', borderRadius: 'var(--radius-sm)', background: 'var(--bg-secondary)', border: '1px solid var(--border-subtle)', fontSize: '12px', fontWeight: '700' }}
              />
            </div>
          </div>

          {/* =================================================================
              BLOQUES EXTRAÍDOS (CON COLOR REAL DEL PNG + CRONO 1-CLIC POR BLOQUE)
             ================================================================= */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontSize: '12px', fontWeight: '900', color: 'var(--text-primary)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                BLOQUES DE LA FICHA ({parsedWorkout.sections?.length || 0}) — CONFIGURA EL CRONO DE CADA UNO
              </span>
            </div>

            {parsedWorkout.sections?.map((section, sIdx) => {
              const blockColor = section.headerColor || '#13233A';
              const gt = section.groupTimer || { type: 'rest', seconds: 90, minutes: 12, rounds: 4 };
              const blockMode = gt.type || 'none';

              return (
                <div
                  key={sIdx}
                  style={{
                    background: '#f8fafc',
                    borderRadius: '16px',
                    border: '1px solid #e2e8f0',
                    overflow: 'hidden',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '10px',
                    paddingBottom: '12px'
                  }}
                >
                  {/* Banner de color exacto del bloque */}
                  <div style={{
                    background: blockColor,
                    color: '#ffffff',
                    padding: '12px 14px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '10px'
                  }}>
                    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '4px' }}>
                      <input
                        type="text"
                        value={section.name}
                        onChange={(e) => handleUpdateSectionField(sIdx, 'name', e.target.value)}
                        style={{
                          background: 'rgba(255,255,255,0.12)',
                          border: '1px solid rgba(255,255,255,0.2)',
                          borderRadius: '6px',
                          padding: '4px 8px',
                          fontSize: '13.5px',
                          fontWeight: '900',
                          color: '#ffffff',
                          outline: 'none'
                        }}
                      />
                      <input
                        type="text"
                        value={section.subtitle || ''}
                        onChange={(e) => handleUpdateSectionField(sIdx, 'subtitle', e.target.value)}
                        placeholder="Subtítulo del bloque (opcional)..."
                        style={{
                          background: 'transparent',
                          border: 'none',
                          padding: '2px 4px',
                          fontSize: '11.5px',
                          fontWeight: '600',
                          color: 'rgba(255,255,255,0.88)',
                          outline: 'none'
                        }}
                      />
                    </div>

                    {parsedWorkout.sections.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveSection(sIdx)}
                        title="Eliminar este bloque"
                        style={{
                          background: 'rgba(255,255,255,0.15)',
                          color: '#ffffff',
                          borderRadius: '8px',
                          padding: '6px',
                          cursor: 'pointer'
                        }}
                      >
                        <Trash2 size={15} />
                      </button>
                    )}
                  </div>

                  {/* CONFIGURADOR DE CRONÓMETRO EN 1 CLIC PARA ESTE BLOQUE */}
                  <div style={{
                    margin: '0 12px',
                    background: '#ffffff',
                    border: '1.5px solid rgba(2, 132, 199, 0.28)',
                    borderRadius: '12px',
                    padding: '10px 12px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '8px'
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '6px' }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '11px', fontWeight: '900', color: '#0284c7', textTransform: 'uppercase' }}>
                        <Timer size={14} color="#0284c7" />
                        <span>Cronómetro del Bloque:</span>
                      </span>
                      <span style={{
                        fontSize: '11px',
                        fontWeight: '800',
                        padding: '2px 9px',
                        borderRadius: '999px',
                        background: blockMode === 'none' ? '#f1f5f9' : 'rgba(2, 132, 199, 0.12)',
                        color: blockMode === 'none' ? '#64748b' : '#0284c7'
                      }}>
                        {buildBlockTimerLabel(gt)}
                      </span>
                    </div>

                    {/* 7 Botones Directos de Modalidad */}
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(74px, 1fr))', gap: '5px' }}>
                      {[
                        { id: 'none', label: 'Sin Crono' },
                        { id: 'rest', label: 'Descanso' },
                        { id: 'interval', label: 'Intervalo' },
                        { id: 'fortime', label: 'FOR TIME' },
                        { id: 'amrap', label: 'AMRAP' },
                        { id: 'emom', label: 'EMOM' },
                        { id: 'tabata', label: 'TABATA' }
                      ].map(opt => {
                        const active = blockMode === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => handleUpdateBlockTimer(sIdx, { type: opt.id })}
                            style={{
                              padding: '6px 4px',
                              borderRadius: '7px',
                              border: active ? '1.5px solid #0284c7' : '1px solid var(--border-subtle)',
                              background: active ? '#0284c7' : '#f8fafc',
                              color: active ? '#ffffff' : 'var(--text-secondary)',
                              fontSize: '10.5px',
                              fontWeight: '800',
                              cursor: 'pointer'
                            }}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>

                    {/* Opciones rápidas según tipo */}
                    {blockMode === 'rest' && (
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '6px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexWrap: 'wrap' }}>
                          <span style={{ fontSize: '11px', fontWeight: '700', color: 'var(--text-secondary)' }}>Tiempo:</span>
                          {[
                            { sec: 45, l: '45s' },
                            { sec: 60, l: '60s' },
                            { sec: 90, l: '90s' },
                            { sec: 120, l: '2 min' },
                            { sec: 180, l: '3 min' }
                          ].map(o => (
                            <button
                              key={o.sec}
                              type="button"
                              onClick={() => handleUpdateBlockTimer(sIdx, { seconds: o.sec })}
                              style={{
                                padding: '3px 9px',
                                borderRadius: '999px',
                                border: Number(gt.seconds) === o.sec ? '1.5px solid var(--brand-purple)' : '1px solid var(--border-subtle)',
                                background: Number(gt.seconds) === o.sec ? 'var(--brand-purple-tint)' : '#f8fafc',
                                color: Number(gt.seconds) === o.sec ? 'var(--brand-purple)' : 'var(--text-secondary)',
                                fontSize: '11px',
                                fontWeight: '800',
                                cursor: 'pointer'
                              }}
                            >
                              {o.l}
                            </button>
                          ))}
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                          <input
                            type="number"
                            min="5"
                            max="600"
                            step="5"
                            value={gt.seconds || 60}
                            onChange={(e) => handleUpdateBlockTimer(sIdx, { seconds: Number(e.target.value) || 60 })}
                            style={{ width: '54px', padding: '3px 6px', borderRadius: '6px', border: '1px solid var(--border-subtle)', fontSize: '11.5px', fontWeight: '800', textAlign: 'center' }}
                          />
                          <span style={{ fontSize: '10.5px', color: 'var(--text-muted)', fontWeight: '700' }}>seg</span>
                        </div>
                      </div>
                    )}

                    {blockMode === 'interval' && (
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexWrap: 'wrap' }}>
                          <span style={{ fontSize: '11px', fontWeight: '700', color: 'var(--text-secondary)' }}>Cada:</span>
                          {[
                            { sec: 60, l: '1:00' },
                            { sec: 90, l: '1:30' },
                            { sec: 120, l: '2:00' },
                            { sec: 150, l: '2:30' },
                            { sec: 180, l: '3:00' }
                          ].map(o => (
                            <button
                              key={o.sec}
                              type="button"
                              onClick={() => handleUpdateBlockTimer(sIdx, { seconds: o.sec })}
                              style={{
                                padding: '3px 8px',
                                borderRadius: '999px',
                                border: Number(gt.seconds) === o.sec ? '1.5px solid #0284c7' : '1px solid var(--border-subtle)',
                                background: Number(gt.seconds) === o.sec ? 'rgba(2, 132, 199, 0.14)' : '#f8fafc',
                                color: Number(gt.seconds) === o.sec ? '#0284c7' : 'var(--text-secondary)',
                                fontSize: '11px',
                                fontWeight: '800',
                                cursor: 'pointer'
                              }}
                            >
                              {o.l}
                            </button>
                          ))}
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                          <span style={{ fontSize: '11px', fontWeight: '700', color: 'var(--text-secondary)' }}>Rondas:</span>
                          {[4, 6, 8, 10].map(r => (
                            <button
                              key={r}
                              type="button"
                              onClick={() => handleUpdateBlockTimer(sIdx, { rounds: r })}
                              style={{
                                padding: '3px 8px',
                                borderRadius: '999px',
                                border: Number(gt.rounds) === r ? '1.5px solid var(--brand-purple)' : '1px solid var(--border-subtle)',
                                background: Number(gt.rounds) === r ? 'var(--brand-purple-tint)' : '#f8fafc',
                                color: Number(gt.rounds) === r ? 'var(--brand-purple)' : 'var(--text-secondary)',
                                fontSize: '11px',
                                fontWeight: '800',
                                cursor: 'pointer'
                              }}
                            >
                              ×{r}
                            </button>
                          ))}
                          <input
                            type="number"
                            min="1"
                            max="30"
                            value={gt.rounds || 4}
                            onChange={(e) => handleUpdateBlockTimer(sIdx, { rounds: Number(e.target.value) || 4 })}
                            style={{ width: '46px', padding: '3px 5px', borderRadius: '6px', border: '1px solid var(--border-subtle)', fontSize: '11.5px', fontWeight: '800', textAlign: 'center' }}
                          />
                        </div>
                      </div>
                    )}

                    {(blockMode === 'fortime' || blockMode === 'amrap') && (
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '6px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexWrap: 'wrap' }}>
                          <span style={{ fontSize: '11px', fontWeight: '700', color: 'var(--text-secondary)' }}>
                            {blockMode === 'fortime' ? 'Time Cap:' : 'Minutos:'}
                          </span>
                          {[6, 8, 10, 12, 15, 20, 25].map(m => (
                            <button
                              key={m}
                              type="button"
                              onClick={() => handleUpdateBlockTimer(sIdx, { minutes: m, seconds: m * 60 })}
                              style={{
                                padding: '3px 8px',
                                borderRadius: '999px',
                                border: Number(gt.minutes) === m ? '1.5px solid #0284c7' : '1px solid var(--border-subtle)',
                                background: Number(gt.minutes) === m ? 'rgba(2, 132, 199, 0.14)' : '#f8fafc',
                                color: Number(gt.minutes) === m ? '#0284c7' : 'var(--text-secondary)',
                                fontSize: '11px',
                                fontWeight: '800',
                                cursor: 'pointer'
                              }}
                            >
                              {m}&apos;
                            </button>
                          ))}
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                          <input
                            type="number"
                            min="1"
                            max="120"
                            value={gt.minutes || 12}
                            onChange={(e) => {
                              const m = Number(e.target.value) || 12;
                              handleUpdateBlockTimer(sIdx, { minutes: m, seconds: m * 60 });
                            }}
                            style={{ width: '50px', padding: '3px 5px', borderRadius: '6px', border: '1px solid var(--border-subtle)', fontSize: '11.5px', fontWeight: '800', textAlign: 'center' }}
                          />
                          <span style={{ fontSize: '10.5px', color: 'var(--text-muted)', fontWeight: '700' }}>min</span>
                        </div>
                      </div>
                    )}

                    {blockMode === 'emom' && (
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '6px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexWrap: 'wrap' }}>
                          <span style={{ fontSize: '11px', fontWeight: '700', color: 'var(--text-secondary)' }}>Total:</span>
                          {[4, 8, 10, 12, 15, 16, 20].map(m => (
                            <button
                              key={m}
                              type="button"
                              onClick={() => handleUpdateBlockTimer(sIdx, { minutes: m, seconds: m * 60 })}
                              style={{
                                padding: '3px 8px',
                                borderRadius: '999px',
                                border: Number(gt.minutes) === m ? '1.5px solid #0284c7' : '1px solid var(--border-subtle)',
                                background: Number(gt.minutes) === m ? 'rgba(2, 132, 199, 0.14)' : '#f8fafc',
                                color: Number(gt.minutes) === m ? '#0284c7' : 'var(--text-secondary)',
                                fontSize: '11px',
                                fontWeight: '800',
                                cursor: 'pointer'
                              }}
                            >
                              {m}&apos;
                            </button>
                          ))}
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                          {[1, 2, 3].map(intv => (
                            <button
                              key={intv}
                              type="button"
                              onClick={() => handleUpdateBlockTimer(sIdx, { emomIntervalMinutes: intv })}
                              style={{
                                padding: '3px 8px',
                                borderRadius: '999px',
                                border: Number(gt.emomIntervalMinutes || 1) === intv ? '1.5px solid var(--brand-purple)' : '1px solid var(--border-subtle)',
                                background: Number(gt.emomIntervalMinutes || 1) === intv ? 'var(--brand-purple-tint)' : '#f8fafc',
                                color: Number(gt.emomIntervalMinutes || 1) === intv ? 'var(--brand-purple)' : 'var(--text-secondary)',
                                fontSize: '10.5px',
                                fontWeight: '800',
                                cursor: 'pointer'
                              }}
                            >
                              Cada {intv}&apos;
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {blockMode === 'tabata' && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '5px', flexWrap: 'wrap' }}>
                        {[
                          { label: 'Clásico 8×(20s/10s)', r: 8, w: 20, rst: 10 },
                          { label: '10×(20s/10s)', r: 10, w: 20, rst: 10 },
                          { label: 'HIIT 8×(30s/15s)', r: 8, w: 30, rst: 15 },
                          { label: '8×(40s/20s)', r: 8, w: 40, rst: 20 }
                        ].map((tb, idx) => {
                          const isMatch =
                            Number(gt.rounds) === tb.r &&
                            Number(gt.tabataWorkSeconds) === tb.w &&
                            Number(gt.tabataRestSeconds) === tb.rst;
                          return (
                            <button
                              key={idx}
                              type="button"
                              onClick={() => handleUpdateBlockTimer(sIdx, { rounds: tb.r, tabataWorkSeconds: tb.w, tabataRestSeconds: tb.rst })}
                              style={{
                                padding: '3px 9px',
                                borderRadius: '999px',
                                border: isMatch ? '1.5px solid #0284c7' : '1px solid var(--border-subtle)',
                                background: isMatch ? 'rgba(2, 132, 199, 0.14)' : '#f8fafc',
                                color: isMatch ? '#0284c7' : 'var(--text-secondary)',
                                fontSize: '11px',
                                fontWeight: '800',
                                cursor: 'pointer'
                              }}
                            >
                              {tb.label}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Tarjetas numeradas de pasos (editables por si el coach quiere corregir alguna palabra) */}
                  <div style={{ padding: '0 12px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {section.exercises?.map((ex, eIdx) => (
                      <div
                        key={eIdx}
                        style={{
                          background: '#ffffff',
                          borderRadius: '12px',
                          border: '1px solid #e2e8f0',
                          padding: '10px 12px',
                          display: 'flex',
                          alignItems: 'flex-start',
                          gap: '10px'
                        }}
                      >
                        <div style={{
                          width: '26px',
                          height: '26px',
                          borderRadius: '7px',
                          background: blockColor,
                          color: '#ffffff',
                          fontSize: '12px',
                          fontWeight: '900',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0,
                          marginTop: '2px'
                        }}>
                          {eIdx + 1}
                        </div>

                        <textarea
                          rows={ex.name.length > 95 ? 3 : 2}
                          value={ex.name}
                          onChange={(e) => handleUpdateStepText(sIdx, eIdx, e.target.value)}
                          style={{
                            flex: 1,
                            border: 'none',
                            outline: 'none',
                            background: 'transparent',
                            fontSize: '13px',
                            lineHeight: 1.45,
                            fontWeight: '600',
                            color: '#1e293b',
                            resize: 'vertical'
                          }}
                        />

                        <button
                          type="button"
                          onClick={() => handleRemoveStep(sIdx, eIdx)}
                          title="Quitar paso"
                          style={{ color: '#94a3b8', padding: '4px', cursor: 'pointer' }}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    ))}

                    <button
                      type="button"
                      onClick={() => handleAddStep(sIdx)}
                      style={{
                        padding: '6px',
                        borderRadius: '8px',
                        border: '1px dashed #cbd5e1',
                        background: '#ffffff',
                        color: 'var(--text-secondary)',
                        fontSize: '11.5px',
                        fontWeight: '700',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '4px',
                        cursor: 'pointer'
                      }}
                    >
                      <Plus size={13} />
                      <span>Añadir paso a este bloque</span>
                    </button>

                    {/* Caja informativa menta si la ficha la tenía */}
                    {section.callout && (section.callout.title || section.callout.text) && (
                      <div style={{
                        background: '#E6F4F3',
                        border: '1px solid #C2E5E2',
                        borderRadius: '12px',
                        padding: '12px 14px',
                        marginTop: '4px'
                      }}>
                        <div style={{ fontSize: '13px', fontWeight: '900', color: '#136F78', marginBottom: '4px' }}>
                          {section.callout.title}
                        </div>
                        <div style={{ fontSize: '12.5px', color: '#1e293b', lineHeight: 1.45 }}>
                          {section.callout.text}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Publish CTA */}
          <div style={{ display: 'flex', gap: '10px', marginTop: '6px' }}>
            <button
              type="button"
              onClick={handlePublish}
              className="btn-primary"
              style={{ flex: 1, padding: '14px 20px', fontSize: '14px', fontWeight: '900' }}
            >
              Guardar y Publicar Ficha en el Catálogo 🚀
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
