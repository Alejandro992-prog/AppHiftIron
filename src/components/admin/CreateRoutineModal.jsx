import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X, Plus, Trash2, Dumbbell, Flame, Check, Timer, FileText, ListOrdered, Clock, Sparkles, Pencil, Users } from 'lucide-react';
import { useWorkouts } from '../../context/WorkoutContext';
import { DAYS_OF_WEEK, MUSCLE_GROUPS } from '../../data/initialWorkouts';
import { generateSecureId } from '../../utils/validators';
import { clampInt, formatOnOffSummary } from '../../utils/timerLogic';
import {
  WORKOUT_VISIBILITY_OPTIONS,
  resolveWorkoutVisibility,
  isValidWorkoutVisibility,
  deriveZoneFromVisibility
} from '../../utils/workoutVisibility';

const DEFAULT_CLASSIC_CONTENT = `WOD: "THE IRON FORGE"
4 Rondas por tiempo (Cap: 20 min):
- 400m Remo o Carrera
- 15 Thrusters (42.5 kg / 30 kg)
- 12 Burpees over the bar
- 9 Pull-ups (Dominadas estrictas o kipping)

Descanso: 1:30 entre rondas`;

const DEFAULT_SECTIONS = [
  {
    name: 'BLOQUE 1: CALENTAMIENTO Y ACTIVACIÓN',
    duration: '10 min',
    groupTimer: { seconds: 60, label: 'Descanso 60s', type: 'rest' },
    exercises: [
      { name: 'Remo suave o trote suave', sets: '1 set', reps: '500m', notes: 'Pulsaciones en zona 2' },
      { name: 'Movilidad articular con pica o gomas', sets: '2 sets', reps: '10 reps', notes: 'Rango de movimiento completo' }
    ]
  },
  {
    name: 'BLOQUE 2: TRABAJO PRINCIPAL DE FUERZA',
    duration: '25 min',
    groupTimer: { seconds: 90, label: 'Descanso entre series (90s)', type: 'rest' },
    exercises: [
      { name: 'Ejercicio multiarticular principal', sets: '4 series', reps: '8-10 reps', notes: 'RIR 1-2. Buen control de la fase excéntrica.' }
    ]
  }
];

export default function CreateRoutineModal({ isOpen, onClose, defaultZone = 'traditional', routineToEdit = null }) {
  const { addWorkout, updateWorkout, deleteWorkout, celebrateCompletion } = useWorkouts();
  const isEditing = Boolean(routineToEdit?.id);

  const [title, setTitle] = useState('');
  const [visibility, setVisibility] = useState(''); // 'competidor' | 'gimnasio' | 'ambos' (obligatorio)
  const [visibilityError, setVisibilityError] = useState(null);
  const [dayId, setDayId] = useState('mon');
  const [muscleGroup, setMuscleGroup] = useState('full_body');
  const [duration, setDuration] = useState('50 MIN');
  const level = 'Intermedio / Avanzado';
  const [description, setDescription] = useState('');

  // Selector de Tipo de Vista: 'structured' (Actual) vs 'classic' (Pizarra libre + Crono)
  const [viewMode, setViewMode] = useState('structured');

  // Contenido de la Vista Clásica (Texto libre / Copiar y Pegar)
  const [classicContent, setClassicContent] = useState(DEFAULT_CLASSIC_CONTENT);

  // Configuración de Cronómetro para la Vista Clásica
  const [isTimerEnabled, setIsTimerEnabled] = useState(true);
  const [timerType, setTimerType] = useState('fortime'); // 'amrap' | 'fortime' | 'emom' | 'tabata' | 'onoff'
  const [timerMinutes, setTimerMinutes] = useState(20);
  const [timerRounds, setTimerRounds] = useState(4);
  const [tabataWorkSeconds, setTabataWorkSeconds] = useState(20);
  const [tabataRestSeconds, setTabataRestSeconds] = useState(10);
  const [onOffWorkSeconds, setOnOffWorkSeconds] = useState(40);
  const [onOffRestSeconds, setOnOffRestSeconds] = useState(20);
  const [emomIntervalMinutes, setEmomIntervalMinutes] = useState(1);

  // Structured blocks (Vista Actual)
  const [sections, setSections] = useState(DEFAULT_SECTIONS);

  // Sincronizar campos al abrir el modal (Creación limpia vs Edición de rutina existente)
  useEffect(() => {
    if (!isOpen) return;

    setVisibilityError(null);

    if (routineToEdit) {
      const detectedVisibility = resolveWorkoutVisibility(routineToEdit) || '';

      setTitle(routineToEdit.title || '');
      setVisibility(detectedVisibility);
      setDayId(routineToEdit.dayId || 'mon');
      setMuscleGroup(routineToEdit.muscleGroup && routineToEdit.muscleGroup !== 'crossfit_wod' ? routineToEdit.muscleGroup : 'full_body');
      setDuration(routineToEdit.duration || '50 MIN');
      setDescription(routineToEdit.description || '');
      setViewMode(routineToEdit.viewMode === 'classic' ? 'classic' : 'structured');
      setClassicContent(routineToEdit.classicContent || DEFAULT_CLASSIC_CONTENT);

      const ts = routineToEdit.timerSettings || {};
      setIsTimerEnabled(ts.enabled !== undefined ? Boolean(ts.enabled) : true);
      setTimerType(ts.type || 'fortime');
      setTimerMinutes(ts.minutes ?? 20);
      setTimerRounds(ts.rounds ?? 4);
      setTabataWorkSeconds(ts.tabataWorkSeconds ?? 20);
      setTabataRestSeconds(ts.tabataRestSeconds ?? 10);
      setOnOffWorkSeconds(ts.workSeconds ?? 40);
      setOnOffRestSeconds(ts.restSeconds ?? 20);
      setEmomIntervalMinutes(ts.emomIntervalMinutes ?? 1);

      if (Array.isArray(routineToEdit.sections) && routineToEdit.sections.length > 0) {
        setSections(
          routineToEdit.sections.map(sec => ({
            ...sec,
            exercises: Array.isArray(sec.exercises) && sec.exercises.length > 0
              ? sec.exercises.map(ex => ({
                  name: ex.name || '',
                  sets: ex.sets || '3 series',
                  reps: ex.reps || '10 reps',
                  notes: ex.notes || ''
                }))
              : [{ name: '', sets: '3 series', reps: '10 reps', notes: '' }]
          }))
        );
      } else {
        setSections(DEFAULT_SECTIONS);
      }
    } else {
      setTitle('');
      setVisibility('');
      setDayId('mon');
      setMuscleGroup('full_body');
      setDuration('50 MIN');
      setDescription('');
      setViewMode('structured');
      setClassicContent(DEFAULT_CLASSIC_CONTENT);
      setIsTimerEnabled(true);
      setTimerType('fortime');
      setTimerMinutes(20);
      setTimerRounds(4);
      setTabataWorkSeconds(20);
      setTabataRestSeconds(10);
      setOnOffWorkSeconds(40);
      setOnOffRestSeconds(20);
      setEmomIntervalMinutes(1);
      setSections(DEFAULT_SECTIONS);
    }
  }, [isOpen, routineToEdit, defaultZone]);

  if (!isOpen) return null;

  // Add exercise to section (inmutable)
  const handleAddExercise = (sectionIndex) => {
    setSections(prev => prev.map((sec, sIdx) => {
      if (sIdx !== sectionIndex) return sec;
      return {
        ...sec,
        exercises: [
          ...sec.exercises,
          { name: '', sets: '3 series', reps: '10-12 reps', notes: '' }
        ]
      };
    }));
  };

  // Remove exercise from section (inmutable)
  const handleRemoveExercise = (sectionIndex, exerciseIndex) => {
    setSections(prev => prev.map((sec, sIdx) => {
      if (sIdx !== sectionIndex) return sec;
      return {
        ...sec,
        exercises: sec.exercises.filter((_, eIdx) => eIdx !== exerciseIndex)
      };
    }));
  };

  // Update exercise field (inmutable)
  const handleExerciseChange = (sectionIndex, exerciseIndex, field, value) => {
    setSections(prev => prev.map((sec, sIdx) => {
      if (sIdx !== sectionIndex) return sec;
      return {
        ...sec,
        exercises: sec.exercises.map((ex, eIdx) => {
          if (eIdx !== exerciseIndex) return ex;
          return { ...ex, [field]: value };
        })
      };
    }));
  };

  // Add a new section block
  const handleAddSection = () => {
    setSections(prev => [
      ...prev,
      {
        name: `BLOQUE ${prev.length + 1}: NUEVO BLOQUE`,
        duration: '15 min',
        groupTimer: { seconds: 60, label: 'Descanso 60s', type: 'rest' },
        exercises: [{ name: '', sets: '3 series', reps: '10 reps', notes: '' }]
      }
    ]);
  };

  // Remove section
  const handleRemoveSection = (sectionIndex) => {
    if (sections.length <= 1) return;
    setSections(prev => prev.filter((_, idx) => idx !== sectionIndex));
  };

  // Update section name (inmutable)
  const handleSectionNameChange = (sectionIndex, newName) => {
    setSections(prev => prev.map((sec, sIdx) => {
      if (sIdx !== sectionIndex) return sec;
      return { ...sec, name: newName };
    }));
  };

  // Helper para formatear la etiqueta legible del cronómetro de cada bloque
  const buildBlockTimerLabel = (gt) => {
    const t = gt?.type || 'rest';
    if (t === 'none') return 'Sin cronómetro';
    if (t === 'fortime') return `FOR TIME • Cap ${gt.minutes || 15} min`;
    if (t === 'amrap') return `AMRAP • ${gt.minutes || 12} min`;
    if (t === 'emom') return `EMOM • ${gt.minutes || 12} min (cada ${gt.emomIntervalMinutes || 1}')`;
    if (t === 'tabata') return `TABATA • ${gt.rounds || 8}×(${gt.tabataWorkSeconds || 20}s/${gt.tabataRestSeconds || 10}s)`;
    if (t === 'onoff') return formatOnOffSummary(gt.workSeconds ?? 40, gt.restSeconds ?? 20, gt.rounds ?? 6);
    const sec = gt?.seconds || 60;
    return `Descanso entre series (${sec}s)`;
  };

  // Actualizar la configuración completa de cronómetro de un bloque concreto
  const handleUpdateBlockTimer = (sectionIndex, patch) => {
    setSections(prev => prev.map((sec, sIdx) => {
      if (sIdx !== sectionIndex) return sec;
      const base = {
        type: 'rest',
        seconds: 60,
        minutes: 15,
        rounds: patch?.type === 'onoff' && !sec.groupTimer?.rounds ? 6 : 8,
        emomIntervalMinutes: 1,
        tabataWorkSeconds: 20,
        tabataRestSeconds: 10,
        workSeconds: 40,
        restSeconds: 20,
        ...(sec.groupTimer || {})
      };
      const merged = { ...base, ...patch };
      merged.label = buildBlockTimerLabel(merged);
      return {
        ...sec,
        groupTimer: merged
      };
    }));
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!title.trim()) return;
    if (!isValidWorkoutVisibility(visibility)) {
      setVisibilityError('Debes seleccionar la visibilidad del entrenamiento (Competidor, Gimnasio o Ambos).');
      return;
    }

    const derivedZone = deriveZoneFromVisibility(visibility, routineToEdit?.zone || defaultZone) || 'traditional';
    const isCompetitorOnly = visibility === 'competidor';
    const isBoth = visibility === 'ambos';

    const workoutData = {
      id: isEditing ? routineToEdit.id : generateSecureId('wod'),
      visibility,
      zone: derivedZone,
      dayId,
      muscleGroup: isCompetitorOnly ? 'crossfit_wod' : muscleGroup,
      title: title.trim(),
      category: isCompetitorOnly ? 'crossfit_competitor' : (isBoth ? 'both' : 'gym'),
      type: isCompetitorOnly
        ? 'CROSSFIT COMPETITORS'
        : isBoth
          ? 'AMBOS (COMPETIDOR + GIMNASIO)'
          : 'GIMNASIO / MUSCULACIÓN',
      duration: duration.trim() || '50 MIN',
      level: level.trim() || 'Todos los niveles',
      description: description.trim() || `Sesión diseñada por el Head Coach para ${DAYS_OF_WEEK.find(d => d.id === dayId)?.fullLabel}.`,
      viewMode,
      classicContent: viewMode === 'classic' ? classicContent.trim() : null,
      timerSettings: isTimerEnabled ? {
        enabled: true,
        type: timerType,
        minutes: Number(timerMinutes) || 0,
        rounds: Number(timerRounds) || 1,
        tabataWorkSeconds: Number(tabataWorkSeconds) || 20,
        tabataRestSeconds: Number(tabataRestSeconds) || 10,
        workSeconds: clampInt(onOffWorkSeconds, 5, 3600, 40),
        restSeconds: clampInt(onOffRestSeconds, 0, 3600, 20),
        emomIntervalMinutes: Number(emomIntervalMinutes) || 1
      } : { enabled: false },
      sections: viewMode === 'structured' ? sections.map(s => ({
        ...s,
        exercises: s.exercises.filter(ex => ex.name.trim().length > 0)
      })) : []
    };

    if (isEditing) {
      updateWorkout(routineToEdit.id, workoutData);
    } else {
      addWorkout(workoutData);
    }
    celebrateCompletion();
    onClose();
  };

  const handleDeleteCurrentRoutine = () => {
    if (!isEditing || !routineToEdit?.id) return;
    if (window.confirm(`¿Estás seguro de que quieres eliminar la rutina "${routineToEdit.title}" del catálogo?`)) {
      deleteWorkout(routineToEdit.id);
      onClose();
    }
  };

  const modalContent = (
    <div style={{
      position: 'fixed',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      width: '100vw',
      height: '100vh',
      height: '100dvh',
      background: 'rgba(15, 23, 42, 0.75)',
      backdropFilter: 'blur(10px)',
      WebkitBackdropFilter: 'blur(10px)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      padding: '16px',
      zIndex: 999999,
      overflowY: 'auto'
    }}>
      <div 
        className="modal-card-accessible animate-fade-in"
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: '560px',
          maxHeight: '90vh',
          maxHeight: '90dvh',
          background: '#ffffff',
          border: '1px solid var(--border-subtle)',
          borderRadius: '20px',
          padding: '22px',
          boxShadow: '0 25px 60px -15px rgba(15, 23, 42, 0.35)',
          display: 'flex',
          flexDirection: 'column',
          gap: '14px',
          overflowY: 'auto',
          margin: 'auto'
        }}
      >
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <div style={{
              width: '34px',
              height: '34px',
              borderRadius: 'var(--radius-sm)',
              background: 'var(--brand-gradient)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#ffffff'
            }}>
              {isEditing ? <Pencil size={17} /> : <Plus size={18} />}
            </div>
            <div>
              <h3 style={{ fontSize: '16px', fontWeight: '800', color: 'var(--text-primary)' }}>
                {isEditing ? 'Editar Rutina del Catálogo' : 'Añadir Rutina Manualmente'}
              </h3>
              <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                {isEditing
                  ? `Modificando "${routineToEdit.title}"`
                  : 'Crea una sesión personalizada para Competidores o Gimnasio'}
              </span>
            </div>
          </div>

          <button
            onClick={onClose}
            style={{
              background: 'transparent',
              border: 'none',
              color: 'var(--text-muted)',
              cursor: 'pointer',
              padding: '4px'
            }}
          >
            <X size={18} />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          {/* Obligatory Visibility Selector */}
          <div>
            <label style={{ fontSize: '11px', fontWeight: '800', color: 'var(--text-secondary)', display: 'block', marginBottom: '6px' }}>
              VISIBILIDAD DEL ENTRENAMIENTO *
            </label>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '8px' }}>
              {WORKOUT_VISIBILITY_OPTIONS.map(opt => {
                const selected = visibility === opt.id;
                const Icon = opt.id === 'competidor' ? Flame : opt.id === 'gimnasio' ? Dumbbell : Users;
                const activeColor = opt.id === 'competidor'
                  ? 'var(--brand-pink)'
                  : opt.id === 'gimnasio'
                    ? 'var(--brand-purple)'
                    : '#059669';
                const activeBg = opt.id === 'competidor'
                  ? 'rgba(255, 45, 120, 0.12)'
                  : opt.id === 'gimnasio'
                    ? 'var(--brand-purple-tint)'
                    : 'rgba(16, 185, 129, 0.12)';

                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setVisibility(opt.id);
                      setVisibilityError(null);
                    }}
                    style={{
                      padding: '10px 8px',
                      borderRadius: 'var(--radius-sm)',
                      border: selected ? `1.5px solid ${activeColor}` : '1px solid var(--border-subtle)',
                      background: selected ? activeBg : 'var(--bg-secondary)',
                      color: selected ? activeColor : 'var(--text-secondary)',
                      fontSize: '12px',
                      fontWeight: '800',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '5px',
                      cursor: 'pointer'
                    }}
                    title={opt.description}
                  >
                    <Icon size={14} color={selected ? activeColor : 'currentColor'} />
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
            {visibilityError && (
              <p style={{ margin: '6px 0 0', fontSize: '11px', fontWeight: '700', color: '#dc2626' }}>
                {visibilityError}
              </p>
            )}
          </div>

          {/* Routine Title */}
          <div>
            <label style={{ fontSize: '11px', fontWeight: '800', color: 'var(--text-secondary)', display: 'block', marginBottom: '4px' }}>
              TÍTULO DE LA RUTINA *
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ej: Pecho y Tríceps - Hipertrofia o Snatch Wave & WOD"
              required
              style={{
                width: '100%',
                background: '#ffffff',
                border: '1px solid var(--border-subtle)',
                borderRadius: 'var(--radius-sm)',
                padding: '10px 12px',
                fontSize: '13px',
                color: 'var(--text-primary)',
                outline: 'none'
              }}
            />
          </div>

          {/* Day & Muscle Group / Duration */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
            <div>
              <label style={{ fontSize: '11px', fontWeight: '800', color: 'var(--text-secondary)', display: 'block', marginBottom: '4px' }}>
                DÍA PROGRAMADO
              </label>
              <select
                value={dayId}
                onChange={(e) => setDayId(e.target.value)}
                style={{
                  width: '100%',
                  background: '#ffffff',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: 'var(--radius-sm)',
                  padding: '9px 10px',
                  fontSize: '12px',
                  color: 'var(--text-primary)',
                  outline: 'none'
                }}
              >
                {DAYS_OF_WEEK.map(d => (
                  <option key={d.id} value={d.id}>{d.fullLabel}</option>
                ))}
              </select>
            </div>

            {visibility !== 'competidor' ? (
              <div>
                <label style={{ fontSize: '11px', fontWeight: '800', color: 'var(--text-secondary)', display: 'block', marginBottom: '4px' }}>
                  GRUPO MUSCULAR
                </label>
                <select
                  value={muscleGroup}
                  onChange={(e) => setMuscleGroup(e.target.value)}
                  style={{
                    width: '100%',
                    background: '#ffffff',
                    border: '1px solid var(--border-subtle)',
                    borderRadius: 'var(--radius-sm)',
                    padding: '9px 10px',
                    fontSize: '12px',
                    color: 'var(--text-primary)',
                    outline: 'none'
                  }}
                >
                  {MUSCLE_GROUPS.filter(m => m.id !== 'all').map(m => (
                    <option key={m.id} value={m.id}>{m.label}</option>
                  ))}
                </select>
              </div>
            ) : (
              <div>
                <label style={{ fontSize: '11px', fontWeight: '800', color: 'var(--text-secondary)', display: 'block', marginBottom: '4px' }}>
                  DURACIÓN ESTIMADA
                </label>
                <input
                  type="text"
                  value={duration}
                  onChange={(e) => setDuration(e.target.value)}
                  placeholder="Ej: 75 MIN"
                  style={{
                    width: '100%',
                    background: '#ffffff',
                    border: '1px solid var(--border-subtle)',
                    borderRadius: 'var(--radius-sm)',
                    padding: '9px 10px',
                    fontSize: '12px',
                    color: 'var(--text-primary)',
                    outline: 'none'
                  }}
                />
              </div>
            )}
          </div>

          {/* Description */}
          <div>
            <label style={{ fontSize: '11px', fontWeight: '800', color: 'var(--text-secondary)', display: 'block', marginBottom: '4px' }}>
              DESCRIPCIÓN / OBJETIVO DE LA SESIÓN
            </label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Detalla los puntos clave, RIR objetivo o estándares de la sesión..."
              rows={2}
              style={{
                width: '100%',
                background: '#ffffff',
                border: '1px solid var(--border-subtle)',
                borderRadius: 'var(--radius-sm)',
                padding: '8px 12px',
                fontSize: '12px',
                color: 'var(--text-primary)',
                outline: 'none',
                resize: 'none'
              }}
            />
          </div>

          {/* Selector de Modo de Vista (Estructurada vs Clásica) */}
          <div style={{
            background: 'var(--bg-secondary)',
            border: '1px solid var(--border-subtle)',
            borderRadius: 'var(--radius-sm)',
            padding: '10px'
          }}>
            <label style={{ fontSize: '11px', fontWeight: '800', color: 'var(--text-secondary)', display: 'block', marginBottom: '8px', letterSpacing: '0.04em' }}>
              MODO DE PROGRAMACIÓN
            </label>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
              <button
                type="button"
                onClick={() => setViewMode('structured')}
                style={{
                  padding: '9px 12px',
                  borderRadius: 'var(--radius-xs)',
                  border: viewMode === 'structured' ? '1.5px solid var(--brand-pink)' : '1px solid var(--border-subtle)',
                  background: viewMode === 'structured' ? 'rgba(255, 45, 120, 0.12)' : '#ffffff',
                  color: viewMode === 'structured' ? 'var(--brand-pink)' : 'var(--text-secondary)',
                  fontSize: '12px',
                  fontWeight: '700',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px',
                  cursor: 'pointer',
                  transition: 'all 0.15s ease'
                }}
              >
                <ListOrdered size={15} color={viewMode === 'structured' ? 'var(--brand-pink)' : 'currentColor'} />
                <span>Vista Estructurada</span>
              </button>

              <button
                type="button"
                onClick={() => setViewMode('classic')}
                style={{
                  padding: '9px 12px',
                  borderRadius: 'var(--radius-xs)',
                  border: viewMode === 'classic' ? '1.5px solid #0284c7' : '1px solid var(--border-subtle)',
                  background: viewMode === 'classic' ? 'rgba(2, 132, 199, 0.12)' : '#ffffff',
                  color: viewMode === 'classic' ? '#0284c7' : 'var(--text-secondary)',
                  fontSize: '12px',
                  fontWeight: '700',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px',
                  cursor: 'pointer',
                  transition: 'all 0.15s ease'
                }}
              >
                <FileText size={15} color={viewMode === 'classic' ? '#0284c7' : 'currentColor'} />
                <span>Vista Clásica (Pizarra + Crono)</span>
              </button>
            </div>
            <p style={{ margin: '6px 0 0', fontSize: '11px', color: 'var(--text-muted)' }}>
              {viewMode === 'structured'
                ? 'Construye bloques modulares con series, repeticiones y descansos automáticos.'
                : 'Escribe o pega directamente el texto del WOD tal cual y asocia un cronómetro interactivo para el alumno.'}
            </p>
          </div>

          {/* =================================================================
              VISTA CLÁSICA: SELECTOR DE CRONÓMETRO (1 CLIC) + PIZARRA LIBRE
             ================================================================= */}
          {viewMode === 'classic' && (
          <div style={{
            background: 'rgba(2, 132, 199, 0.05)',
            border: '1.5px solid rgba(2, 132, 199, 0.22)',
            borderRadius: 'var(--radius-md)',
            padding: '12px 14px',
            display: 'flex',
            flexDirection: 'column',
            gap: '10px'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '6px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '7px' }}>
                <Timer size={16} color="#0284c7" />
                <span style={{ fontSize: '11.5px', fontWeight: '900', color: 'var(--text-primary)', textTransform: 'uppercase', letterSpacing: '0.03em' }}>
                  Cronómetro de la Pizarra (1 Clic)
                </span>
              </div>
              <span style={{
                fontSize: '11px',
                fontWeight: '800',
                padding: '2px 9px',
                borderRadius: '999px',
                background: isTimerEnabled ? 'rgba(2, 132, 199, 0.14)' : 'var(--bg-secondary)',
                color: isTimerEnabled ? '#0284c7' : 'var(--text-muted)'
              }}>
                {!isTimerEnabled
                  ? 'Sin cronómetro de WOD'
                  : timerType === 'fortime'
                  ? `⏱️ FOR TIME • Cap ${timerMinutes} min`
                  : timerType === 'amrap'
                  ? `🔥 AMRAP • ${timerMinutes} min`
                  : timerType === 'emom'
                  ? `⚡ EMOM • ${timerMinutes} min (cada ${emomIntervalMinutes}')`
                  : timerType === 'onoff'
                  ? `🔄 ${formatOnOffSummary(onOffWorkSeconds, onOffRestSeconds, timerRounds)}`
                  : `🔄 TABATA • ${timerRounds} rondas (${tabataWorkSeconds}s / ${tabataRestSeconds}s)`}
              </span>
            </div>

            {/* 6 Botones Directos de Modalidad */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: '5px' }}>
              {[
                { id: 'none', label: 'Sin Crono' },
                { id: 'fortime', label: 'FOR TIME' },
                { id: 'amrap', label: 'AMRAP' },
                { id: 'emom', label: 'EMOM' },
                { id: 'tabata', label: 'TABATA' },
                { id: 'onoff', label: 'ON / OFF' }
              ].map(mode => {
                const isSelected = mode.id === 'none' ? !isTimerEnabled : (isTimerEnabled && timerType === mode.id);
                return (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => {
                      if (mode.id === 'none') {
                        setIsTimerEnabled(false);
                      } else {
                        setIsTimerEnabled(true);
                        setTimerType(mode.id);
                        if (mode.id === 'tabata' && Number(timerRounds) < 6) {
                          setTimerRounds(8);
                          setTabataWorkSeconds(20);
                          setTabataRestSeconds(10);
                        } else if (mode.id === 'onoff' && Number(timerRounds) < 1) {
                          setTimerRounds(6);
                        }
                      }
                    }}
                    style={{
                      padding: '8px 2px',
                      borderRadius: '8px',
                      border: isSelected ? '2px solid #0284c7' : '1px solid var(--border-subtle)',
                      background: isSelected ? '#0284c7' : '#ffffff',
                      color: isSelected ? '#ffffff' : 'var(--text-secondary)',
                      fontSize: '10px',
                      fontWeight: '800',
                      cursor: 'pointer',
                      transition: 'all 0.15s ease'
                    }}
                  >
                    {mode.label}
                  </button>
                );
              })}
            </div>

            {/* Botones Rápidos de Minutos según la modalidad elegida */}
            {isTimerEnabled && (timerType === 'fortime' || timerType === 'amrap') && (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px', paddingTop: '2px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '5px', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '11px', fontWeight: '800', color: 'var(--text-secondary)', marginRight: '2px' }}>
                    {timerType === 'fortime' ? 'Time Cap:' : 'Tiempo:'}
                  </span>
                  {[8, 10, 12, 15, 20, 25, 30].map(m => {
                    const activeMin = Number(timerMinutes) === m;
                    return (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setTimerMinutes(m)}
                        style={{
                          padding: '4px 9px',
                          borderRadius: '999px',
                          border: activeMin ? '1.5px solid #0284c7' : '1px solid var(--border-subtle)',
                          background: activeMin ? 'rgba(2, 132, 199, 0.14)' : '#ffffff',
                          color: activeMin ? '#0284c7' : 'var(--text-secondary)',
                          fontSize: '11px',
                          fontWeight: '800',
                          cursor: 'pointer'
                        }}
                      >
                        {m}&apos;
                      </button>
                    );
                  })}
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <input
                    type="number"
                    min="1"
                    max="120"
                    value={timerMinutes}
                    onChange={(e) => setTimerMinutes(e.target.value)}
                    style={{
                      width: '54px',
                      background: '#ffffff',
                      border: '1px solid var(--border-subtle)',
                      borderRadius: '6px',
                      padding: '4px 6px',
                      fontSize: '12px',
                      fontWeight: '800',
                      color: 'var(--text-primary)',
                      textAlign: 'center'
                    }}
                  />
                  <span style={{ fontSize: '11px', fontWeight: '700', color: 'var(--text-muted)' }}>min</span>
                </div>
              </div>
            )}

            {isTimerEnabled && timerType === 'emom' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', paddingTop: '2px' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '5px', flexWrap: 'wrap' }}>
                    <span style={{ fontSize: '11px', fontWeight: '800', color: 'var(--text-secondary)' }}>Total:</span>
                    {[8, 10, 12, 15, 16, 20, 24].map(m => {
                      const activeMin = Number(timerMinutes) === m;
                      return (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setTimerMinutes(m)}
                          style={{
                            padding: '4px 9px',
                            borderRadius: '999px',
                            border: activeMin ? '1.5px solid #0284c7' : '1px solid var(--border-subtle)',
                            background: activeMin ? 'rgba(2, 132, 199, 0.14)' : '#ffffff',
                            color: activeMin ? '#0284c7' : 'var(--text-secondary)',
                            fontSize: '11px',
                            fontWeight: '800',
                            cursor: 'pointer'
                          }}
                        >
                          {m}&apos;
                        </button>
                      );
                    })}
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <input
                      type="number"
                      min="1"
                      max="60"
                      value={timerMinutes}
                      onChange={(e) => setTimerMinutes(e.target.value)}
                      style={{
                        width: '52px',
                        background: '#ffffff',
                        border: '1px solid var(--border-subtle)',
                        borderRadius: '6px',
                        padding: '4px 6px',
                        fontSize: '12px',
                        fontWeight: '800',
                        color: 'var(--text-primary)',
                        textAlign: 'center'
                      }}
                    />
                    <span style={{ fontSize: '11px', fontWeight: '700', color: 'var(--text-muted)' }}>min</span>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '11px', fontWeight: '800', color: 'var(--text-secondary)' }}>Intervalo:</span>
                  {[
                    { val: 1, label: 'Cada 1 min (EMOM)' },
                    { val: 2, label: 'Cada 2 min (E2MOM)' },
                    { val: 3, label: 'Cada 3 min (E3MOM)' },
                    { val: 4, label: 'Cada 4 min' }
                  ].map(intv => {
                    const activeInt = Number(emomIntervalMinutes) === intv.val;
                    return (
                      <button
                        key={intv.val}
                        type="button"
                        onClick={() => setEmomIntervalMinutes(intv.val)}
                        style={{
                          padding: '4px 10px',
                          borderRadius: '999px',
                          border: activeInt ? '1.5px solid #0284c7' : '1px solid var(--border-subtle)',
                          background: activeInt ? 'rgba(2, 132, 199, 0.14)' : '#ffffff',
                          color: activeInt ? '#0284c7' : 'var(--text-secondary)',
                          fontSize: '11px',
                          fontWeight: '800',
                          cursor: 'pointer'
                        }}
                      >
                        {intv.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {isTimerEnabled && timerType === 'tabata' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', paddingTop: '2px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '11px', fontWeight: '800', color: 'var(--text-secondary)' }}>Formato rápido:</span>
                  {[
                    { label: 'Clásico 8×(20s / 10s)', r: 8, w: 20, rst: 10 },
                    { label: '10×(20s / 10s)', r: 10, w: 20, rst: 10 },
                    { label: 'HIIT 8×(30s / 15s)', r: 8, w: 30, rst: 15 },
                    { label: '8×(40s / 20s)', r: 8, w: 40, rst: 20 }
                  ].map((preset, idx) => {
                    const isMatch =
                      Number(timerRounds) === preset.r &&
                      Number(tabataWorkSeconds) === preset.w &&
                      Number(tabataRestSeconds) === preset.rst;
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => {
                          setTimerRounds(preset.r);
                          setTabataWorkSeconds(preset.w);
                          setTabataRestSeconds(preset.rst);
                        }}
                        style={{
                          padding: '4px 10px',
                          borderRadius: '999px',
                          border: isMatch ? '1.5px solid #0284c7' : '1px solid var(--border-subtle)',
                          background: isMatch ? 'rgba(2, 132, 199, 0.14)' : '#ffffff',
                          color: isMatch ? '#0284c7' : 'var(--text-secondary)',
                          fontSize: '11px',
                          fontWeight: '800',
                          cursor: 'pointer'
                        }}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {isTimerEnabled && timerType === 'onoff' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', paddingTop: '2px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '11px', fontWeight: '800', color: 'var(--text-secondary)' }}>Presets:</span>
                  {[
                    { label: '30s / 30s', w: 30, r: 30, rnd: 6 },
                    { label: '40s / 20s', w: 40, r: 20, rnd: 6 },
                    { label: '1m / 1m', w: 60, r: 60, rnd: 5 },
                    { label: '2m / 1m', w: 120, r: 60, rnd: 4 }
                  ].map((preset, idx) => {
                    const isMatch =
                      Number(onOffWorkSeconds) === preset.w &&
                      Number(onOffRestSeconds) === preset.r;
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => {
                          setOnOffWorkSeconds(preset.w);
                          setOnOffRestSeconds(preset.r);
                          setTimerRounds(preset.rnd);
                        }}
                        style={{
                          padding: '4px 10px',
                          borderRadius: '999px',
                          border: isMatch ? '1.5px solid #0284c7' : '1px solid var(--border-subtle)',
                          background: isMatch ? 'rgba(2, 132, 199, 0.14)' : '#ffffff',
                          color: isMatch ? '#0284c7' : 'var(--text-secondary)',
                          fontSize: '11px',
                          fontWeight: '800',
                          cursor: 'pointer'
                        }}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '11px', fontWeight: '800', color: '#059669' }}>
                    <span>Tiempo ON (seg):</span>
                    <input
                      type="number"
                      min="5"
                      max="3600"
                      value={onOffWorkSeconds}
                      onChange={(e) => setOnOffWorkSeconds(clampInt(e.target.value, 5, 3600, 40))}
                      style={{ width: '62px', background: '#ffffff', border: '1px solid var(--border-subtle)', borderRadius: '6px', padding: '4px 6px', fontSize: '12px', fontWeight: '800', textAlign: 'center' }}
                    />
                  </label>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '11px', fontWeight: '800', color: '#d97706' }}>
                    <span>Tiempo OFF (seg):</span>
                    <input
                      type="number"
                      min="0"
                      max="3600"
                      value={onOffRestSeconds}
                      onChange={(e) => setOnOffRestSeconds(clampInt(e.target.value, 0, 3600, 20))}
                      style={{ width: '62px', background: '#ffffff', border: '1px solid var(--border-subtle)', borderRadius: '6px', padding: '4px 6px', fontSize: '12px', fontWeight: '800', textAlign: 'center' }}
                    />
                  </label>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '11px', fontWeight: '800', color: 'var(--text-secondary)' }}>
                    <span>Rondas:</span>
                    <input
                      type="number"
                      min="1"
                      max="99"
                      value={timerRounds}
                      onChange={(e) => setTimerRounds(clampInt(e.target.value, 1, 99, 6))}
                      style={{ width: '52px', background: '#ffffff', border: '1px solid var(--border-subtle)', borderRadius: '6px', padding: '4px 6px', fontSize: '12px', fontWeight: '800', textAlign: 'center' }}
                    />
                  </label>
                </div>
              </div>
            )}
          </div>
          )}

          {/* Section Blocks Builder — CADA BLOQUE TIENE SU PROPIO CRONÓMETRO EN 1 CLIC */}
          {viewMode === 'structured' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontSize: '11px', fontWeight: '800', color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                BLOQUES DE LA SESIÓN ({sections.length}) — CADA BLOQUE CON SU CRONO
              </span>
              <button
                type="button"
                onClick={handleAddSection}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px',
                  background: 'none',
                  border: 'none',
                  color: 'var(--brand-purple)',
                  fontSize: '11px',
                  fontWeight: '700',
                  cursor: 'pointer'
                }}
              >
                <Plus size={13} />
                <span>Añadir Bloque</span>
              </button>
            </div>

            {sections.map((section, sIdx) => {
              const gt = section.groupTimer || { type: 'rest', seconds: 60, minutes: 15, rounds: 8, emomIntervalMinutes: 1, tabataWorkSeconds: 20, tabataRestSeconds: 10 };
              const blockMode = gt.type || 'rest'; // 'none' | 'rest' | 'fortime' | 'amrap' | 'emom' | 'tabata'
              const blockMinutes = gt.minutes ?? 15;
              const blockSeconds = gt.seconds ?? 60;
              const blockEmomInt = gt.emomIntervalMinutes ?? 1;
              const blockTabataRounds = gt.rounds ?? 8;
              const blockTabataWork = gt.tabataWorkSeconds ?? 20;
              const blockTabataRest = gt.tabataRestSeconds ?? 10;

              return (
              <div
                key={sIdx}
                style={{
                  background: 'var(--bg-secondary)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: 'var(--radius-md)',
                  padding: '12px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                  <input
                    type="text"
                    value={section.name}
                    onChange={(e) => handleSectionNameChange(sIdx, e.target.value)}
                    placeholder="Nombre del bloque..."
                    style={{
                      flex: 1,
                      background: '#ffffff',
                      border: '1px solid var(--border-subtle)',
                      borderRadius: 'var(--radius-xs)',
                      padding: '6px 8px',
                      fontSize: '12px',
                      fontWeight: '800',
                      color: 'var(--text-primary)',
                      outline: 'none'
                    }}
                  />

                  {sections.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleRemoveSection(sIdx)}
                      style={{
                        background: 'none',
                        border: 'none',
                        color: 'var(--color-danger)',
                        cursor: 'pointer',
                        padding: '4px'
                      }}
                    >
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>

                {/* CRONÓMETRO EXCLUSIVO DE ESTE BLOQUE (EN 1 CLIC) */}
                <div style={{
                  background: '#ffffff',
                  border: '1px solid rgba(2, 132, 199, 0.25)',
                  borderRadius: 'var(--radius-sm)',
                  padding: '9px 10px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '8px'
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px', flexWrap: 'wrap' }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '10.5px', fontWeight: '900', color: '#0284c7', textTransform: 'uppercase' }}>
                      <Timer size={13} color="#0284c7" />
                      <span>Crono del Bloque {sIdx + 1}:</span>
                    </span>

                    <span style={{
                      fontSize: '10.5px',
                      fontWeight: '800',
                      padding: '2px 8px',
                      borderRadius: '999px',
                      background: blockMode === 'none' ? 'var(--bg-secondary)' : 'rgba(2, 132, 199, 0.12)',
                      color: blockMode === 'none' ? 'var(--text-muted)' : '#0284c7'
                    }}>
                      {buildBlockTimerLabel(gt)}
                    </span>
                  </div>

                  {/* 7 Botones Directos para elegir qué tipo de crono lleva ESTE bloque */}
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '4px' }}>
                    {[
                      { id: 'none', label: 'Sin Crono' },
                      { id: 'rest', label: 'Descanso' },
                      { id: 'fortime', label: 'FOR TIME' },
                      { id: 'amrap', label: 'AMRAP' },
                      { id: 'emom', label: 'EMOM' },
                      { id: 'tabata', label: 'TABATA' },
                      { id: 'onoff', label: 'ON / OFF' }
                    ].map(mOpt => {
                      const isSel = blockMode === mOpt.id;
                      return (
                        <button
                          key={mOpt.id}
                          type="button"
                          onClick={() => handleUpdateBlockTimer(sIdx, { type: mOpt.id })}
                          style={{
                            padding: '6px 2px',
                            borderRadius: '6px',
                            border: isSel ? '1.5px solid #0284c7' : '1px solid var(--border-subtle)',
                            background: isSel ? '#0284c7' : 'var(--bg-secondary)',
                            color: isSel ? '#ffffff' : 'var(--text-secondary)',
                            fontSize: '10px',
                            fontWeight: '800',
                            cursor: 'pointer'
                          }}
                        >
                          {mOpt.label}
                        </button>
                      );
                    })}
                  </div>

                  {/* Opciones en 1 clic según la modalidad elegida para este bloque */}
                  {blockMode === 'rest' && (
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '6px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexWrap: 'wrap' }}>
                        <span style={{ fontSize: '10.5px', fontWeight: '700', color: 'var(--text-secondary)' }}>Descanso series:</span>
                        {[
                          { sec: 45, label: '45s' },
                          { sec: 60, label: '60s' },
                          { sec: 90, label: '90s' },
                          { sec: 120, label: '2m' },
                          { sec: 180, label: '3m' }
                        ].map(rOpt => {
                          const isAct = Number(blockSeconds) === rOpt.sec;
                          return (
                            <button
                              key={rOpt.sec}
                              type="button"
                              onClick={() => handleUpdateBlockTimer(sIdx, { seconds: rOpt.sec })}
                              style={{
                                padding: '3px 8px',
                                borderRadius: '999px',
                                border: isAct ? '1.5px solid var(--brand-purple)' : '1px solid var(--border-subtle)',
                                background: isAct ? 'var(--brand-purple-tint)' : 'var(--bg-secondary)',
                                color: isAct ? 'var(--brand-purple)' : 'var(--text-secondary)',
                                fontSize: '10.5px',
                                fontWeight: '800',
                                cursor: 'pointer'
                              }}
                            >
                              {rOpt.label}
                            </button>
                          );
                        })}
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                        <input
                          type="number"
                          min="5"
                          max="600"
                          step="5"
                          value={blockSeconds}
                          onChange={(e) => handleUpdateBlockTimer(sIdx, { seconds: Number(e.target.value) || 60 })}
                          style={{
                            width: '50px',
                            background: 'var(--bg-secondary)',
                            border: '1px solid var(--border-subtle)',
                            borderRadius: '6px',
                            padding: '3px 5px',
                            fontSize: '11px',
                            fontWeight: '800',
                            color: 'var(--text-primary)',
                            textAlign: 'center'
                          }}
                        />
                        <span style={{ fontSize: '10px', fontWeight: '700', color: 'var(--text-muted)' }}>seg</span>
                      </div>
                    </div>
                  )}

                  {(blockMode === 'fortime' || blockMode === 'amrap') && (
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '6px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexWrap: 'wrap' }}>
                        <span style={{ fontSize: '10.5px', fontWeight: '700', color: 'var(--text-secondary)' }}>
                          {blockMode === 'fortime' ? 'Time Cap:' : 'Duración:'}
                        </span>
                        {[8, 10, 12, 15, 20, 25, 30].map(m => {
                          const isAct = Number(blockMinutes) === m;
                          return (
                            <button
                              key={m}
                              type="button"
                              onClick={() => handleUpdateBlockTimer(sIdx, { minutes: m })}
                              style={{
                                padding: '3px 8px',
                                borderRadius: '999px',
                                border: isAct ? '1.5px solid #0284c7' : '1px solid var(--border-subtle)',
                                background: isAct ? 'rgba(2, 132, 199, 0.14)' : 'var(--bg-secondary)',
                                color: isAct ? '#0284c7' : 'var(--text-secondary)',
                                fontSize: '10.5px',
                                fontWeight: '800',
                                cursor: 'pointer'
                              }}
                            >
                              {m}&apos;
                            </button>
                          );
                        })}
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                        <input
                          type="number"
                          min="1"
                          max="120"
                          value={blockMinutes}
                          onChange={(e) => handleUpdateBlockTimer(sIdx, { minutes: Number(e.target.value) || 15 })}
                          style={{
                            width: '48px',
                            background: 'var(--bg-secondary)',
                            border: '1px solid var(--border-subtle)',
                            borderRadius: '6px',
                            padding: '3px 5px',
                            fontSize: '11px',
                            fontWeight: '800',
                            color: 'var(--text-primary)',
                            textAlign: 'center'
                          }}
                        />
                        <span style={{ fontSize: '10px', fontWeight: '700', color: 'var(--text-muted)' }}>min</span>
                      </div>
                    </div>
                  )}

                  {blockMode === 'emom' && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '6px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexWrap: 'wrap' }}>
                          <span style={{ fontSize: '10.5px', fontWeight: '700', color: 'var(--text-secondary)' }}>Total:</span>
                          {[8, 10, 12, 15, 16, 20].map(m => {
                            const isAct = Number(blockMinutes) === m;
                            return (
                              <button
                                key={m}
                                type="button"
                                onClick={() => handleUpdateBlockTimer(sIdx, { minutes: m })}
                                style={{
                                  padding: '3px 8px',
                                  borderRadius: '999px',
                                  border: isAct ? '1.5px solid #0284c7' : '1px solid var(--border-subtle)',
                                  background: isAct ? 'rgba(2, 132, 199, 0.14)' : 'var(--bg-secondary)',
                                  color: isAct ? '#0284c7' : 'var(--text-secondary)',
                                  fontSize: '10.5px',
                                  fontWeight: '800',
                                  cursor: 'pointer'
                                }}
                              >
                                {m}&apos;
                              </button>
                            );
                          })}
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                          {[
                            { v: 1, l: "Cada 1' (EMOM)" },
                            { v: 2, l: "Cada 2' (E2MOM)" },
                            { v: 3, l: "Cada 3' (E3MOM)" }
                          ].map(intOpt => {
                            const isInt = Number(blockEmomInt) === intOpt.v;
                            return (
                              <button
                                key={intOpt.v}
                                type="button"
                                onClick={() => handleUpdateBlockTimer(sIdx, { emomIntervalMinutes: intOpt.v })}
                                style={{
                                  padding: '3px 7px',
                                  borderRadius: '999px',
                                  border: isInt ? '1.5px solid var(--brand-purple)' : '1px solid var(--border-subtle)',
                                  background: isInt ? 'var(--brand-purple-tint)' : 'var(--bg-secondary)',
                                  color: isInt ? 'var(--brand-purple)' : 'var(--text-secondary)',
                                  fontSize: '10px',
                                  fontWeight: '800',
                                  cursor: 'pointer'
                                }}
                              >
                                {intOpt.l}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  )}

                  {blockMode === 'tabata' && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '5px', flexWrap: 'wrap' }}>
                      <span style={{ fontSize: '10.5px', fontWeight: '700', color: 'var(--text-secondary)' }}>Formato:</span>
                      {[
                        { label: 'Clásico 8×(20s/10s)', r: 8, w: 20, rst: 10 },
                        { label: '10×(20s/10s)', r: 10, w: 20, rst: 10 },
                        { label: 'HIIT 8×(30s/15s)', r: 8, w: 30, rst: 15 },
                        { label: '8×(40s/20s)', r: 8, w: 40, rst: 20 }
                      ].map((tb, idx) => {
                        const isMatch =
                          Number(blockTabataRounds) === tb.r &&
                          Number(blockTabataWork) === tb.w &&
                          Number(blockTabataRest) === tb.rst;
                        return (
                          <button
                            key={idx}
                            type="button"
                            onClick={() =>
                              handleUpdateBlockTimer(sIdx, {
                                rounds: tb.r,
                                tabataWorkSeconds: tb.w,
                                tabataRestSeconds: tb.rst
                              })
                            }
                            style={{
                              padding: '3px 8px',
                              borderRadius: '999px',
                              border: isMatch ? '1.5px solid #0284c7' : '1px solid var(--border-subtle)',
                              background: isMatch ? 'rgba(2, 132, 199, 0.14)' : 'var(--bg-secondary)',
                              color: isMatch ? '#0284c7' : 'var(--text-secondary)',
                              fontSize: '10.5px',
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

                  {blockMode === 'onoff' && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '5px', flexWrap: 'wrap' }}>
                        <span style={{ fontSize: '10.5px', fontWeight: '700', color: 'var(--text-secondary)' }}>Presets:</span>
                        {[
                          { label: '30s/30s', w: 30, r: 30, rnd: 6 },
                          { label: '40s/20s', w: 40, r: 20, rnd: 6 },
                          { label: '1m/1m', w: 60, r: 60, rnd: 5 },
                          { label: '2m/1m', w: 120, r: 60, rnd: 4 }
                        ].map((p, idx) => {
                          const isMatch = (gt.workSeconds ?? 40) === p.w && (gt.restSeconds ?? 20) === p.r;
                          return (
                            <button
                              key={idx}
                              type="button"
                              onClick={() => handleUpdateBlockTimer(sIdx, { workSeconds: p.w, restSeconds: p.r, rounds: p.rnd })}
                              style={{
                                padding: '3px 8px',
                                borderRadius: '999px',
                                border: isMatch ? '1.5px solid #0284c7' : '1px solid var(--border-subtle)',
                                background: isMatch ? 'rgba(2, 132, 199, 0.14)' : 'var(--bg-secondary)',
                                color: isMatch ? '#0284c7' : 'var(--text-secondary)',
                                fontSize: '10.5px',
                                fontWeight: '800',
                                cursor: 'pointer'
                              }}
                            >
                              {p.label}
                            </button>
                          );
                        })}
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                        <label style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '10.5px', fontWeight: '800', color: '#059669' }}>
                          <span>ON (s):</span>
                          <input
                            type="number"
                            min="5"
                            max="3600"
                            value={gt.workSeconds ?? 40}
                            onChange={(e) => handleUpdateBlockTimer(sIdx, { workSeconds: clampInt(e.target.value, 5, 3600, 40) })}
                            style={{ width: '56px', background: 'var(--bg-secondary)', border: '1px solid var(--border-subtle)', borderRadius: '6px', padding: '3px 5px', fontSize: '11px', fontWeight: '800', textAlign: 'center' }}
                          />
                        </label>
                        <label style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '10.5px', fontWeight: '800', color: '#d97706' }}>
                          <span>OFF (s):</span>
                          <input
                            type="number"
                            min="0"
                            max="3600"
                            value={gt.restSeconds ?? 20}
                            onChange={(e) => handleUpdateBlockTimer(sIdx, { restSeconds: clampInt(e.target.value, 0, 3600, 20) })}
                            style={{ width: '56px', background: 'var(--bg-secondary)', border: '1px solid var(--border-subtle)', borderRadius: '6px', padding: '3px 5px', fontSize: '11px', fontWeight: '800', textAlign: 'center' }}
                          />
                        </label>
                        <label style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '10.5px', fontWeight: '800', color: 'var(--text-secondary)' }}>
                          <span>Rondas:</span>
                          <input
                            type="number"
                            min="1"
                            max="99"
                            value={gt.rounds ?? 6}
                            onChange={(e) => handleUpdateBlockTimer(sIdx, { rounds: clampInt(e.target.value, 1, 99, 6) })}
                            style={{ width: '48px', background: 'var(--bg-secondary)', border: '1px solid var(--border-subtle)', borderRadius: '6px', padding: '3px 5px', fontSize: '11px', fontWeight: '800', textAlign: 'center' }}
                          />
                        </label>
                      </div>
                    </div>
                  )}
                </div>

                {/* Exercises in section */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  {section.exercises.map((ex, exIdx) => (
                    <div 
                      key={exIdx}
                      style={{
                        display: 'grid',
                        gridTemplateColumns: '1fr 75px 85px 24px',
                        gap: '6px',
                        alignItems: 'center'
                      }}
                    >
                      <input
                        type="text"
                        value={ex.name}
                        onChange={(e) => handleExerciseChange(sIdx, exIdx, 'name', e.target.value)}
                        placeholder="Nombre ejercicio"
                        style={{
                          background: '#ffffff',
                          border: '1px solid var(--border-subtle)',
                          borderRadius: 'var(--radius-xs)',
                          padding: '6px 8px',
                          fontSize: '11.5px',
                          color: 'var(--text-primary)',
                          outline: 'none'
                        }}
                      />
                      <input
                        type="text"
                        value={ex.sets}
                        onChange={(e) => handleExerciseChange(sIdx, exIdx, 'sets', e.target.value)}
                        placeholder="Series"
                        style={{
                          background: '#ffffff',
                          border: '1px solid var(--border-subtle)',
                          borderRadius: 'var(--radius-xs)',
                          padding: '6px 8px',
                          fontSize: '11px',
                          color: 'var(--text-primary)',
                          outline: 'none'
                        }}
                      />
                      <input
                        type="text"
                        value={ex.reps}
                        onChange={(e) => handleExerciseChange(sIdx, exIdx, 'reps', e.target.value)}
                        placeholder="Reps / Peso"
                        style={{
                          background: '#ffffff',
                          border: '1px solid var(--border-subtle)',
                          borderRadius: 'var(--radius-xs)',
                          padding: '6px 8px',
                          fontSize: '11px',
                          color: 'var(--text-primary)',
                          outline: 'none'
                        }}
                      />
                      <button
                        type="button"
                        onClick={() => handleRemoveExercise(sIdx, exIdx)}
                        style={{
                          background: 'none',
                          border: 'none',
                          color: 'var(--text-muted)',
                          cursor: 'pointer',
                          padding: '2px'
                        }}
                      >
                        <X size={13} />
                      </button>
                    </div>
                  ))}

                  <button
                    type="button"
                    onClick={() => handleAddExercise(sIdx)}
                    style={{
                      background: '#ffffff',
                      border: '1px dashed var(--border-subtle)',
                      borderRadius: 'var(--radius-xs)',
                      padding: '5px',
                      fontSize: '10.5px',
                      color: 'var(--text-secondary)',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '4px',
                      marginTop: '2px'
                    }}
                  >
                    <Plus size={12} />
                    <span>Añadir Ejercicio al Bloque</span>
                  </button>
                </div>
              </div>
              );
            })}
          </div>
          )}

          {/* VISTA CLÁSICA: Textarea libre */}
          {viewMode === 'classic' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px' }}>
                  <label style={{ fontSize: '11px', fontWeight: '800', color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                    PROGRAMACIÓN EN TEXTO LIBRE (PIZARRA VIRTUAL)
                  </label>
                  <span style={{ fontSize: '10px', color: '#0284c7', fontWeight: '700' }}>
                    Preserva saltos y formato
                  </span>
                </div>
                <textarea
                  value={classicContent}
                  onChange={(e) => setClassicContent(e.target.value)}
                  placeholder="Pega o escribe aquí tu programación..."
                  rows={8}
                  required={viewMode === 'classic'}
                  style={{
                    width: '100%',
                    background: '#ffffff',
                    border: '1.5px solid rgba(2, 132, 199, 0.3)',
                    borderRadius: 'var(--radius-sm)',
                    padding: '12px',
                    fontSize: '12.5px',
                    lineHeight: '1.55',
                    fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
                    color: 'var(--text-primary)',
                    outline: 'none',
                    resize: 'vertical',
                    minHeight: '160px'
                  }}
                />
              </div>
            </div>
          )}

          {/* Submit & Delete Footer */}
          <div style={{ display: 'flex', gap: '10px', marginTop: '6px' }}>
            {isEditing && (
              <button
                type="button"
                onClick={handleDeleteCurrentRoutine}
                style={{
                  padding: '13px 16px',
                  fontSize: '13px',
                  fontWeight: '800',
                  borderRadius: 'var(--radius-sm)',
                  border: '1px solid rgba(239, 68, 68, 0.35)',
                  background: 'rgba(239, 68, 68, 0.08)',
                  color: '#dc2626',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px',
                  cursor: 'pointer'
                }}
              >
                <Trash2 size={16} />
                <span>Eliminar</span>
              </button>
            )}

            <button
              type="submit"
              className="btn-primary"
              style={{
                flex: 1,
                padding: '13px',
                fontSize: '13px',
                borderRadius: 'var(--radius-sm)'
              }}
            >
              <Check size={16} />
              <span>{isEditing ? 'Guardar Cambios de la Rutina' : 'Guardar y Publicar Rutina'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
}
