import React, { useState, useEffect, useRef } from 'react';
import {
  ArrowLeft,
  Play,
  Pause,
  RotateCcw,
  ChevronRight,
  Check,
  Award,
  Timer as TimerIcon,
  Volume2,
  VolumeX,
  Percent,
  Camera,
  Dumbbell,
  FileText,
  Copy,
  CheckCheck
} from 'lucide-react';
import BoxTimer from '../timer/BoxTimer';
import InlineBlockTimer from '../timer/InlineBlockTimer';
import { useAuth } from '../../context/AuthContext';
import { useWorkouts } from '../../context/WorkoutContext';
import { formatShortDuration } from '../../utils/timerLogic';
import CompetitorReadinessGate from '../competitors/CompetitorReadinessGate';
import CompetitorAdaptationCard from '../competitors/CompetitorAdaptationCard';
import { getExerciseAdaptation } from '../../utils/recoveryScore';

import { boxAudio } from '../../utils/boxAudio';
import { safeLogger } from '../../utils/validators';
import { resolveUserProfileType, canProfileViewWorkout } from '../../utils/workoutVisibility';

// Pitido optimizado usando el motor singleton de Web Audio (sin fugas de AudioContext)
function playGroupBeep(freq = 880, duration = 0.15) {
  try {
    if (freq >= 1100) {
      boxAudio.playBoxBuzzer(duration);
    } else {
      boxAudio.playCountdownBeep(freq);
    }
  } catch {
    // Manejo de restricciones de audio del navegador
  }
}

export default function RoutineDetail({ workout, onBack, onOpenTimerWithPreset }) {
  const { currentUser, isAdmin } = useAuth();
  const {
    completedExercises,
    toggleExercise,
    celebrateCompletion,
    prs,
    openPercentageCalc,
    openStoryModal,
    isDeloadMode,
    getTodayReadiness,
    openReadinessModal
  } = useWorkouts();

  const userProfileType = resolveUserProfileType(currentUser);
  const isCoachOrAdmin = userProfileType === 'admin' || (!currentUser?.isPreviewMode && Boolean(isAdmin));
  const isCompetitorWorkout =
    userProfileType === 'competidor' ||
    (isCoachOrAdmin && (workout?.zone === 'competitors' || workout?.type?.toLowerCase().includes('competitor')));
  const todayEntry = getTodayReadiness(currentUser?.id);
  const hasVisibilityAccess = canProfileViewWorkout(userProfileType, workout);


  // Active section/group index (stepper)
  const [hasCompletedWorkout, setHasCompletedWorkout] = useState(false);
  const [copiedClassic, setCopiedClassic] = useState(false);
  const handleCopyClassic = () => {
    if (workout?.classicContent) {
      try {
        navigator.clipboard.writeText(workout.classicContent);
        setCopiedClassic(true);
        setTimeout(() => setCopiedClassic(false), 2000);
      } catch (e) {
        safeLogger.error('Error copying classic content:', e);
      }
    }
  };
  const [prevInitialIndex, setPrevInitialIndex] = useState(workout?.initialSectionIndex);
  const [activeGroupIndex, setActiveGroupIndex] = useState(workout?.initialSectionIndex || 0);

  if (workout?.initialSectionIndex !== prevInitialIndex) {
    setPrevInitialIndex(workout?.initialSectionIndex);
    if (typeof workout?.initialSectionIndex === 'number') {
      setActiveGroupIndex(workout.initialSectionIndex);
    }
  }

  // Group Timer State
  const sections = workout?.sections || [];
  const currentSection = sections[activeGroupIndex] || sections[0];
  const initialSeconds = currentSection?.groupTimer?.seconds || 90;
  const totalRounds = currentSection?.groupTimer?.rounds || currentSection?.rounds || 1;

  const [currentRound, setCurrentRound] = useState(1);
  const [timerSeconds, setTimerSeconds] = useState(initialSeconds);
  const [isTimerRunning, setIsTimerRunning] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const intervalRef = useRef(null);

  const resetCurrentTimer = () => {
    setIsTimerRunning(false);
    clearInterval(intervalRef.current);
    const newSeconds = currentSection?.groupTimer?.seconds || 90;
    setTimerSeconds(newSeconds);
    setCurrentRound(1);
  };

  const handleNextRoundManually = () => {
    const newSeconds = currentSection?.groupTimer?.seconds || 90;
    setTimerSeconds(newSeconds);
    if (currentRound < totalRounds) {
      setCurrentRound(r => r + 1);
    }
  };

  // When active group changes, update the timer with the new group's preconfigured duration
  const groupTimerDuration = currentSection?.groupTimer?.seconds || 90;
  const prevGroupRef = useRef(activeGroupIndex);
  useEffect(() => {
    if (prevGroupRef.current !== activeGroupIndex) {
      prevGroupRef.current = activeGroupIndex;
      setTimerSeconds(groupTimerDuration);
      setCurrentRound(1);
      setIsTimerRunning(false);
      clearInterval(intervalRef.current);
    }
  }, [activeGroupIndex, groupTimerDuration]);

  // Group Timer interval logic
  useEffect(() => {
    if (!isTimerRunning) {
      clearInterval(intervalRef.current);
      return;
    }

    intervalRef.current = setInterval(() => {
      setTimerSeconds(prev => {
        if (prev <= 1) {
          const newSeconds = currentSection?.groupTimer?.seconds || 90;
          if (currentRound < totalRounds) {
            // Siguiente ronda automática del intervalo (Every X'X")
            setCurrentRound(r => r + 1);
            if (soundEnabled) playGroupBeep(1000, 0.4);
            return newSeconds;
          } else {
            // Fin de todas las rondas del bloque
            setIsTimerRunning(false);
            if (soundEnabled) playGroupBeep(1200, 0.7); // Finish beep
            return 0;
          }
        }
        if (prev <= 4 && soundEnabled) {
          playGroupBeep(700, 0.1); // 3, 2, 1 beeps
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(intervalRef.current);
  }, [isTimerRunning, soundEnabled, currentRound, totalRounds, currentSection]);

  if (!workout) return null;

  if (!hasVisibilityAccess) {
    return (
      <div className="animate-fade-in" style={{
        padding: '32px 20px',
        textAlign: 'center',
        background: 'var(--bg-secondary)',
        borderRadius: 'var(--radius-lg)',
        border: '1px solid var(--border-subtle)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: '12px'
      }}>
        <h3 style={{ margin: 0, fontSize: '16px', fontWeight: '900', color: 'var(--text-primary)' }}>
          Acceso restringido a este entrenamiento
        </h3>
        <p style={{ margin: 0, fontSize: '13px', color: 'var(--text-secondary)', maxWidth: '340px' }}>
          Esta sesión no está habilitada para tu tipo de perfil.
        </p>
        {onBack && (
          <button type="button" onClick={onBack} className="btn-primary" style={{ padding: '10px 18px', fontSize: '12.5px' }}>
            <ArrowLeft size={14} />
            <span>Volver</span>
          </button>
        )}
      </div>
    );
  }

  // Block competitor workout if mandatory fatigue test has not been completed
  if (isCompetitorWorkout && !todayEntry && !isCoachOrAdmin) {
    return (
      <CompetitorReadinessGate
        onOpenTest={openReadinessModal}
        onReturnToDashboard={onBack}
        isCoachOrAdmin={isCoachOrAdmin}
        onCoachBypass={() => {}}
      />
    );
  }

  // Format mm:ss
  const formatTimer = (sec) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  // Look up relevant PR for exercise
  const getExercisePR = (name = '') => {
    const clean = name.toLowerCase();
    const match = prs.find(p =>
      clean.includes(p.exercise.toLowerCase()) ||
      p.exercise.toLowerCase().includes(clean)
    );
    if (match) {
      const val = parseFloat(match.weight);
      return !isNaN(val) ? { weight: val, name: match.exercise } : null;
    }
    if (clean.includes('snatch')) return { weight: 82.5, name: 'Snatch' };
    if (clean.includes('clean') || clean.includes('jerk')) return { weight: 95, name: 'Clean & Jerk' };
    if (clean.includes('squat') || clean.includes('sentadilla')) return { weight: 140, name: 'Back Squat' };
    if (clean.includes('deadlift') || clean.includes('muerto')) return { weight: 175, name: 'Deadlift' };
    if (clean.includes('banca') || clean.includes('bench')) return { weight: 105, name: 'Bench Press' };
    return null;
  };

  // Extract percentage values like 75%, 80%, etc.
  const extractPercentages = (text = '') => {
    if (!text) return [];
    const matches = [...text.matchAll(/(\d{2}(?:\.\d)?)\s*%/g)];
    const unique = [...new Set(matches.map(m => parseFloat(m[1])))];
    return unique.slice(0, 3); // Top 3 percentages
  };

  const handleNextGroup = () => {
    if (activeGroupIndex < sections.length - 1) {
      setActiveGroupIndex(prev => prev + 1);
      window.scrollTo({ top: 180, behavior: 'smooth' });
    } else {
      setHasCompletedWorkout(true);
      celebrateCompletion();
      openStoryModal({
        title: workout.title,
        type: workout.type,
        duration: workout.duration,
        zone: workout.zone,
        score: '100% Completado'
      });
    }
  };

  const handlePrevGroup = () => {
    if (activeGroupIndex > 0) {
      setActiveGroupIndex(prev => prev - 1);
    }
  };

  // User scoped exercise keys
  const userScope = currentUser?.id || 'anon';
  const getExerciseKey = (sIdx, eIdx) => `${userScope}_${workout.id}_${sIdx}_${eIdx}`;

  const isLastGroup = activeGroupIndex === sections.length - 1;

  return (
    <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      {/* Top Header Bar */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
        <button
          onClick={onBack}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            color: 'var(--text-secondary)',
            fontSize: '12.5px',
            fontWeight: '700',
            padding: '6px 10px',
            borderRadius: 'var(--radius-sm)',
            background: 'var(--bg-secondary)',
            border: '1px solid var(--border-subtle)',
            cursor: 'pointer'
          }}
        >
          <ArrowLeft size={15} />
          <span>Volver</span>
        </button>

        {/* Quick Tools: Percentage Calculator & Story Share */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <button
            onClick={() => openPercentageCalc({ exercise: workout.title })}
            title="Calculadora de % 1RM y discos de barra"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '5px',
              padding: '6px 10px',
              borderRadius: 'var(--radius-full)',
              background: 'rgba(255, 45, 120, 0.12)',
              border: '1px solid rgba(255, 45, 120, 0.3)',
              color: 'var(--brand-pink)',
              fontSize: '11px',
              fontWeight: '800',
              cursor: 'pointer'
            }}
          >
            <Percent size={13} />
            <span>% 1RM & Discos</span>
          </button>

          <button
            onClick={() => openStoryModal({
              title: workout.title,
              type: workout.type,
              duration: workout.duration,
              zone: workout.zone
            })}
            title="Generar Story para Instagram"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '5px',
              padding: '6px 10px',
              borderRadius: 'var(--radius-full)',
              background: 'linear-gradient(135deg, rgba(88, 50, 230, 0.1) 0%, rgba(124, 58, 237, 0.1) 100%)',
              border: '1px solid rgba(88, 50, 230, 0.3)',
              color: 'var(--brand-purple)',
              fontSize: '11px',
              fontWeight: '800',
              cursor: 'pointer'
            }}
          >
            <Camera size={13} color="var(--brand-pink)" />
            <span>Story</span>
          </button>
        </div>
      </div>

      {/* Celebration Banner if finished */}
      {hasCompletedWorkout && (
        <div style={{
          background: 'linear-gradient(135deg, rgba(255, 45, 120, 0.2) 0%, rgba(168, 85, 247, 0.25) 100%)',
          border: '1.5px solid var(--brand-pink)',
          borderRadius: 'var(--radius-lg)',
          padding: '16px',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          textAlign: 'center',
          gap: '10px',
          boxShadow: '0 8px 30px rgba(255, 45, 120, 0.2)'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--brand-pink)' }}>
            <Award size={20} />
            <span style={{ fontSize: '13px', fontWeight: '900', letterSpacing: '0.05em', textTransform: 'uppercase' }}>
              ¡ENTRENAMIENTO COMPLETADO CON ÉXITO! 🎉
            </span>
          </div>
          <p style={{ fontSize: '12px', color: '#e2e8f0', margin: 0 }}>
            Has finalizado todos los bloques de <strong>{workout.title}</strong>. ¡Comparte tu logro en redes con el diseño oficial de HIFT Iron Box!
          </p>
          <button
            onClick={() => openStoryModal({
              title: workout.title,
              type: workout.type,
              duration: workout.duration,
              zone: workout.zone,
              score: 'WOD COMPLETADO'
            })}
            className="btn-primary"
            style={{
              padding: '10px 18px',
              fontSize: '12.5px',
              fontWeight: '900',
              borderRadius: 'var(--radius-full)',
              display: 'flex',
              alignItems: 'center',
              gap: '6px'
            }}
          >
            <Camera size={15} />
            <span>📸 Compartir en Instagram Stories</span>
          </button>
        </div>
      )}

      {/* =====================================================================
          MODO VENTANA: PDF ENMARCADO (1..3 PARTES) + CRONOS ENCADENADOS
         ===================================================================== */}
      {(workout?.timerSettings?.layout === 'window_framed' || workout?.timerSettings?.importMode === 'window') ? (
        <div
          className="animate-fade-in"
          style={{
            background: '#ffffff',
            borderRadius: '20px',
            padding: '16px',
            border: '1.5px solid #e2e8f0',
            display: 'flex',
            flexDirection: 'column',
            gap: '16px',
            boxShadow: '0 8px 24px rgba(15, 23, 42, 0.05)'
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            <span style={{ fontSize: '10.5px', fontWeight: '900', color: '#7028D8', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
              MODO VENTANA · {workout.zone === 'competitors' ? 'COMPETIDORES' : 'GIMNASIO'}
            </span>
            <h1 style={{ fontSize: '21px', fontWeight: '900', color: '#09090b', margin: 0, lineHeight: 1.2 }}>
              {workout.title}
            </h1>
            {workout.timerSettings?.coachName && (
              <span style={{ fontSize: '12px', color: '#52525b', fontWeight: '600' }}>
                Programado por {workout.timerSettings.coachName}
              </span>
            )}
          </div>

          {isCompetitorWorkout && todayEntry && (
            <CompetitorAdaptationCard
              todayEntry={todayEntry}
              onEditTest={openReadinessModal}
              variant="compact"
            />
          )}

          {/* Marcos de las partes PDF (1, 2 o 3 ranuras) con escudo anti-copia */}
          {Array.isArray(workout.timerSettings?.windowParts) && workout.timerSettings.windowParts.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {workout.timerSettings.windowParts.map((part) => {
                const isLinkedToCurrent = String(currentSection?.subtitle || '').includes(`${part.partIndex}`);
                return (
                  <div
                    key={part.partIndex}
                    onContextMenu={(e) => e.preventDefault()}
                    style={{
                      background: '#ffffff',
                      border: isLinkedToCurrent ? '2px solid #7028D8' : '1.5px solid #ddd6fe',
                      borderRadius: '16px',
                      padding: '10px',
                      boxShadow: isLinkedToCurrent ? '0 8px 20px rgba(112, 40, 216, 0.14)' : '0 2px 8px rgba(15, 23, 42, 0.04)',
                      userSelect: 'none',
                      WebkitTouchCallout: 'none'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px', padding: '0 4px' }}>
                      <span style={{
                        fontSize: '11px',
                        fontWeight: '900',
                        padding: '3px 10px',
                        borderRadius: '999px',
                        background: isLinkedToCurrent ? '#7028D8' : '#f3eeff',
                        color: isLinkedToCurrent ? '#ffffff' : '#7028D8'
                      }}>
                        {part.title || `Parte ${part.partIndex}`}
                      </span>
                      {part.fileName && (
                        <span style={{ fontSize: '11px', color: '#64748b', fontWeight: '600' }}>
                          {part.fileName}
                        </span>
                      )}
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      {(part.pages || [])
                        .filter(
                          (pageUrl) =>
                            typeof pageUrl === 'string' &&
                            /^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(pageUrl)
                        )
                        .map((pageUrl, pIdx) => (
                        <div
                          key={pIdx}
                          style={{
                            borderRadius: '12px',
                            overflow: 'hidden',
                            border: '1px solid #e2e8f0',
                            background: '#ffffff'
                          }}
                        >
                          <img
                            src={pageUrl}
                            alt={`Parte ${part.partIndex} página ${pIdx + 1}`}
                            draggable={false}
                            onContextMenu={(e) => e.preventDefault()}
                            style={{
                              width: '100%',
                              height: 'auto',
                              display: 'block',
                              pointerEvents: 'none',
                              userSelect: 'none'
                            }}
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Selector de cronómetros encadenados por bloque/ejercicio */}
          {sections.length > 0 && (
            <>
              <div style={{ display: 'flex', gap: '6px', overflowX: 'auto', paddingBottom: '2px' }}>
                {sections.map((sec, idx) => {
                  const isAct = idx === activeGroupIndex;
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setActiveGroupIndex(idx)}
                      style={{
                        padding: '7px 12px',
                        borderRadius: '999px',
                        fontSize: '11.5px',
                        fontWeight: '900',
                        whiteSpace: 'nowrap',
                        background: isAct ? '#7028D8' : '#f3eeff',
                        color: isAct ? '#ffffff' : '#7028D8',
                        border: isAct ? 'none' : '1px solid #ddd6fe',
                        cursor: 'pointer'
                      }}
                    >
                      {idx + 1}. {sec.name}
                    </button>
                  );
                })}
              </div>

              {currentSection && (
                <BoxTimer
                  key={`window-block-${activeGroupIndex}`}
                  initialPreset={currentSection.groupTimer}
                  workoutContextData={{
                    blockTitle: currentSection.name,
                    coachName: workout.timerSettings?.coachName || 'Head Coach',
                    rxLabel: workout.zone === 'competitors' ? 'RX' : 'FIT',
                    objective: currentSection.callout?.text || currentSection.subtitle || '',
                    exercises: currentSection.exercises || []
                  }}
                  onNextBlock={handleNextGroup}
                  nextBlockLabel={
                    activeGroupIndex < sections.length - 1
                      ? sections[activeGroupIndex + 1]?.name
                      : 'Finalizar entrenamiento'
                  }
                />
              )}
            </>
          )}
        </div>
      ) : (workout?.timerSettings?.layout === 'iron_card' || sections.some(s => s.blockType === 'iron_card')) ? (
        <div
          className="animate-fade-in"
          style={{
            background: '#F4F7FA',
            borderRadius: '20px',
            padding: '14px',
            border: '1px solid #e2e8f0',
            display: 'flex',
            flexDirection: 'column',
            gap: '16px'
          }}
        >
          {/* Cabecera Azul Marino Oscuro idéntica al PNG */}
          <div style={{
            background: '#13233A',
            borderRadius: '16px',
            padding: '18px 20px',
            color: '#ffffff',
            display: 'flex',
            flexDirection: 'column',
            gap: '6px',
            boxShadow: '0 6px 18px rgba(19, 35, 58, 0.22)'
          }}>
            <span style={{
              fontSize: '11px',
              fontWeight: '800',
              letterSpacing: '0.08em',
              color: '#cbd5e1',
              textTransform: 'uppercase'
            }}>
              {workout.timerSettings?.brandHeader || 'HIFT IRON BOX / IRON PROGRAM'}
            </span>
            <h1 style={{
              fontSize: '24px',
              fontWeight: '900',
              color: '#ffffff',
              margin: 0,
              lineHeight: 1.15,
              letterSpacing: '0.01em'
            }}>
              {workout.title}
            </h1>
            {(workout.timerSettings?.sessionMeta || workout.subtitle) && (
              <span style={{
                fontSize: '11.5px',
                fontWeight: '800',
                letterSpacing: '0.06em',
                color: '#e2e8f0',
                textTransform: 'uppercase',
                marginTop: '2px'
              }}>
                {workout.timerSettings?.sessionMeta || workout.subtitle}
              </span>
            )}
          </div>

          {/* Adaptation Banner for Competitor workouts */}
          {isCompetitorWorkout && todayEntry && (
            <CompetitorAdaptationCard
              todayEntry={todayEntry}
              onEditTest={openReadinessModal}
              variant="compact"
            />
          )}

          {/* Bloques de la Ficha en el mismo orden y colores del PNG */}
          {sections.map((sec, sIdx) => {
            const blockColor = sec.headerColor || '#13233A';
            const hasTimer = sec.groupTimer && sec.groupTimer.type && sec.groupTimer.type !== 'none';

            return (
              <div key={sIdx} style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {/* Banner de color del bloque */}
                <div style={{
                  background: blockColor,
                  borderRadius: '14px',
                  padding: '13px 16px',
                  color: '#ffffff',
                  boxShadow: '0 4px 12px rgba(15, 23, 42, 0.1)'
                }}>
                  <div style={{
                    fontSize: '16px',
                    fontWeight: '900',
                    color: '#ffffff',
                    lineHeight: 1.2,
                    letterSpacing: '0.02em',
                    textTransform: 'uppercase'
                  }}>
                    {sec.name}
                  </div>
                  {sec.subtitle && (
                    <div style={{
                      fontSize: '12px',
                      fontWeight: '500',
                      color: 'rgba(255, 255, 255, 0.9)',
                      marginTop: '3px'
                    }}>
                      {sec.subtitle}
                    </div>
                  )}
                </div>

                {/* Cronómetro Interactivo exclusivo de este bloque (configurado por el Coach) */}
                {hasTimer && (
                  <InlineBlockTimer
                    groupTimer={sec.groupTimer}
                    accentColor={blockColor}
                    blockTitle={sec.name}
                    exercises={sec.exercises || []}
                    coachName={workout.timerSettings?.coachName || 'Head Coach'}
                    objective={sec.callout?.text || sec.subtitle || ''}
                    onNextBlock={
                      sIdx < sections.length - 1
                        ? () => setActiveGroupIndex(sIdx + 1)
                        : undefined
                    }
                    nextBlockLabel={
                      sIdx < sections.length - 1 ? sections[sIdx + 1]?.name : ''
                    }
                  />
                )}

                {/* Tarjetas blancas numeradas de los pasos (1, 2, 3, 4...) */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {(sec.exercises || []).map((ex, eIdx) => {
                    const key = getExerciseKey(sIdx, eIdx);
                    const isChecked = !!completedExercises[key] || !!completedExercises[`${workout.id}_${sIdx}_${eIdx}`];

                    return (
                      <div
                        key={eIdx}
                        onClick={() => toggleExercise(key)}
                        style={{
                          background: isChecked ? '#f0fdf4' : '#ffffff',
                          borderRadius: '14px',
                          padding: '14px 15px',
                          border: isChecked ? '1.5px solid #86efac' : '1px solid #e2e8f0',
                          boxShadow: '0 2px 6px rgba(15, 23, 42, 0.04)',
                          display: 'flex',
                          alignItems: 'flex-start',
                          gap: '12px',
                          cursor: 'pointer',
                          transition: 'all 0.15s ease'
                        }}
                      >
                        <div style={{
                          width: '30px',
                          height: '30px',
                          borderRadius: '8px',
                          background: isChecked ? '#10b981' : blockColor,
                          color: '#ffffff',
                          fontSize: '13.5px',
                          fontWeight: '900',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0,
                          marginTop: '1px'
                        }}>
                          {isChecked ? <Check size={16} strokeWidth={3} /> : eIdx + 1}
                        </div>

                        <div style={{
                          flex: 1,
                          fontSize: '14px',
                          lineHeight: 1.5,
                          fontWeight: '500',
                          color: isChecked ? '#64748b' : '#1e293b',
                          textDecoration: isChecked ? 'line-through' : 'none'
                        }}>
                          {ex.name}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Caja informativa menta (ej: ¿Cómo elegir el peso? / Cómo leer esta ficha) */}
                {sec.callout && (sec.callout.title || sec.callout.text) && (
                  <div style={{
                    background: '#E6F4F3',
                    borderRadius: '14px',
                    padding: '14px 16px',
                    border: '1px solid #C2E5E2',
                    marginTop: '2px'
                  }}>
                    {sec.callout.title && (
                      <div style={{
                        fontSize: '14px',
                        fontWeight: '900',
                        color: '#136F78',
                        marginBottom: '4px'
                      }}>
                        {sec.callout.title}
                      </div>
                    )}
                    {sec.callout.text && (
                      <div style={{
                        fontSize: '13px',
                        lineHeight: 1.5,
                        color: '#1e293b'
                      }}>
                        {sec.callout.text}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}

          {/* Pie oficial de la ficha */}
          <div style={{
            textAlign: 'center',
            fontSize: '11.5px',
            fontWeight: '800',
            letterSpacing: '0.06em',
            color: '#475569',
            paddingTop: '4px',
            textTransform: 'uppercase'
          }}>
            {workout.timerSettings?.footerNote || 'IRON PROGRAM · LEE → ENTRENA → DESCANSA'}
          </div>

          {/* Botón finalizar sesión */}
          <button
            type="button"
            onClick={() => {
              setHasCompletedWorkout(true);
              celebrateCompletion();
              openStoryModal({
                title: workout.title,
                type: workout.type,
                duration: workout.duration,
                zone: workout.zone,
                score: '100% Completado'
              });
            }}
            className="btn-primary"
            style={{
              width: '100%',
              padding: '14px',
              fontSize: '13.5px',
              fontWeight: '900',
              borderRadius: '12px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '8px'
            }}
          >
            <Award size={18} />
            <span>¡Finalizar Sesión Completa! 💥</span>
          </button>
        </div>
      ) : (
        <>
      {/* Routine Title Card */}
      <div style={{
        background: 'linear-gradient(135deg, var(--bg-surface) 0%, var(--bg-secondary) 100%)',
        borderRadius: 'var(--radius-md)',
        padding: '18px',
        border: '1px solid var(--border-subtle)',
        display: 'flex',
        flexDirection: 'column',
        gap: '8px'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <span className="badge-brand" style={{ fontSize: '10px' }}>
            {workout.type || 'GIMNASIO'}
          </span>
          <span style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: '600' }}>
            {workout?.viewMode === 'classic' ? 'WOD Clásico' : `${sections.length} Grupos de Ejercicios`}
          </span>
        </div>

        <h1 style={{ fontSize: '20px', fontWeight: '900', color: 'var(--text-primary)', lineHeight: 1.25 }}>
          {workout.title}
        </h1>

        <p style={{ fontSize: '12.5px', color: 'var(--text-secondary)', lineHeight: 1.4 }}>
          {workout.description}
        </p>
      </div>

      {/* Adaptation Banner for Competitor workouts */}
      {isCompetitorWorkout && todayEntry && (
        <CompetitorAdaptationCard
          todayEntry={todayEntry}
          onEditTest={openReadinessModal}
          variant="compact"
        />
      )}

      {/* Condicional según Modo de Vista: Clásica vs Estructurada */}
      {workout?.viewMode === 'classic' ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }} className="animate-fade-in">
          {/* Pizarra Virtual con el texto tal cual */}
          <div style={{
            background: 'linear-gradient(145deg, #161520 0%, #1e1b2e 100%)',
            border: '1.5px solid rgba(56, 189, 248, 0.3)',
            borderRadius: 'var(--radius-lg)',
            padding: '18px 20px',
            boxShadow: '0 10px 30px -10px rgba(0, 0, 0, 0.5)',
            display: 'flex',
            flexDirection: 'column',
            gap: '12px'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid rgba(255, 255, 255, 0.08)', paddingBottom: '10px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <div style={{
                  width: '32px',
                  height: '32px',
                  borderRadius: '8px',
                  background: 'rgba(56, 189, 248, 0.15)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#38bdf8'
                }}>
                  <FileText size={18} />
                </div>
                <div>
                  <h3 style={{ fontSize: '13.5px', fontWeight: '800', color: '#ffffff', margin: 0, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                    Pizarra de Programación
                  </h3>
                  <span style={{ fontSize: '10.5px', color: 'var(--text-muted)' }}>
                    Texto original programado por el Coach
                  </span>
                </div>
              </div>

              {isCoachOrAdmin && (
                <button
                  type="button"
                  onClick={handleCopyClassic}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '5px',
                    background: copiedClassic ? 'rgba(34, 197, 94, 0.18)' : 'rgba(255, 255, 255, 0.05)',
                    border: `1px solid ${copiedClassic ? '#22c55e' : 'var(--border-subtle)'}`,
                    color: copiedClassic ? '#22c55e' : 'var(--text-secondary)',
                    borderRadius: 'var(--radius-xs)',
                    padding: '6px 10px',
                    fontSize: '11px',
                    fontWeight: '700',
                    cursor: 'pointer',
                    transition: 'all 0.15s ease'
                  }}
                >
                  {copiedClassic ? <CheckCheck size={13} /> : <Copy size={13} />}
                  <span>{copiedClassic ? '¡Copiado!' : 'Copiar'}</span>
                </button>
              )}
            </div>

            {/* Texto Formateado preservando saltos de línea y viñetas */}
            <div style={{
              background: 'rgba(0, 0, 0, 0.4)',
              borderRadius: 'var(--radius-sm)',
              padding: '16px',
              border: '1px solid rgba(255, 255, 255, 0.06)',
              whiteSpace: 'pre-wrap',
              wordBreak: 'break-word',
              fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
              fontSize: '13.5px',
              lineHeight: '1.65',
              color: '#f8fafc',
              letterSpacing: '0.02em'
            }}>
              {workout.classicContent || workout.description || 'No hay contenido disponible para este WOD.'}
            </div>

            {/* Acción de Completar WOD Clásico */}
            <button
              type="button"
              onClick={() => {
                celebrateCompletion();
                setHasCompletedWorkout(true);
              }}
              className="btn-primary"
              style={{
                width: '100%',
                padding: '13px',
                fontSize: '13px',
                borderRadius: 'var(--radius-sm)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '8px',
                marginTop: '4px'
              }}
            >
              <Check size={16} />
              <span>¡Marcar Sesión como Completada!</span>
            </button>
          </div>

          {/* Cronómetro Interactivo Integrado para la Sesión */}
          {workout.timerSettings?.enabled && (
            <div style={{
              background: 'var(--bg-secondary)',
              border: '1px solid var(--border-subtle)',
              borderRadius: 'var(--radius-lg)',
              padding: '16px',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px'
            }}>
              <div style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <TimerIcon size={17} color="#38bdf8" />
                  <span style={{ fontSize: '12.5px', fontWeight: '800', color: '#ffffff', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                    Cronómetro Asociado al WOD
                  </span>
                </div>
                <span style={{
                  fontSize: '10.5px',
                  fontWeight: '800',
                  padding: '2px 8px',
                  borderRadius: 'var(--radius-full)',
                  background: 'rgba(56, 189, 248, 0.15)',
                  color: '#38bdf8',
                  border: '1px solid rgba(56, 189, 248, 0.3)'
                }}>
                  {workout.timerSettings.type?.toUpperCase()}
                </span>
              </div>
              <BoxTimer initialPreset={workout.timerSettings} />
            </div>
          )}
        </div>
      ) : (
        <>
          {/* Group Stepper Tabs */}
          <div style={{
            display: 'flex',
            gap: '6px',
            overflowX: 'auto',
            padding: '2px 0',
            scrollbarWidth: 'none'
          }}>
        {sections.map((sec, idx) => {
          const isActive = activeGroupIndex === idx;
          const bType = sec?.groupTimer?.type || 'rest';
          const shortTimerTag =
            bType === 'none'
              ? null
              : bType === 'fortime'
              ? `FOR TIME ${sec.groupTimer?.minutes || 15}'`
              : bType === 'amrap'
              ? `AMRAP ${sec.groupTimer?.minutes || 12}'`
              : bType === 'emom'
              ? `EMOM ${sec.groupTimer?.minutes || 12}'`
              : bType === 'tabata'
              ? 'TABATA'
              : bType === 'onoff'
              ? `ON/OFF ${formatShortDuration(sec.groupTimer?.workSeconds || 40)}/${formatShortDuration(sec.groupTimer?.restSeconds ?? 20)}`
              : `${sec.groupTimer?.seconds || 60}s`;

          return (
            <button
              key={idx}
              onClick={() => setActiveGroupIndex(idx)}
              style={{
                flexShrink: 0,
                padding: '8px 14px',
                borderRadius: 'var(--radius-sm)',
                fontSize: '11.5px',
                fontWeight: '800',
                background: isActive ? 'var(--brand-gradient)' : 'var(--bg-secondary)',
                color: isActive ? '#ffffff' : 'var(--text-secondary)',
                border: isActive ? '1px solid transparent' : '1px solid var(--border-subtle)',
                boxShadow: isActive ? 'var(--brand-gradient-glow)' : 'none',
                transition: 'all var(--transition-fast)',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px'
              }}
            >
              <span>G{idx + 1}: {sec.name.split(':')[0].replace(/GRUPO\s*\d+/i, '').trim() || `Bloque ${idx + 1}`}</span>
              {shortTimerTag && (
                <span style={{
                  fontSize: '10px',
                  fontWeight: '900',
                  padding: '2px 6px',
                  borderRadius: '999px',
                  background: isActive ? 'rgba(255,255,255,0.22)' : 'rgba(2, 132, 199, 0.12)',
                  color: isActive ? '#ffffff' : '#0284c7'
                }}>
                  ⏱️ {shortTimerTag}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Cronómetro Propio del Bloque Activo (FOR TIME / AMRAP / EMOM / TABATA / DESCANSO) */}
      {(() => {
        const blockTimerType = currentSection?.groupTimer?.type || 'rest';

        if (blockTimerType === 'none') {
          return null;
        }

        if (['fortime', 'amrap', 'emom', 'tabata', 'onoff'].includes(blockTimerType)) {
          return (
            <div style={{
              background: 'var(--bg-secondary)',
              border: '1.5px solid rgba(2, 132, 199, 0.3)',
              borderRadius: 'var(--radius-lg)',
              padding: '14px 16px',
              display: 'flex',
              flexDirection: 'column',
              gap: '10px'
            }}>
              <div style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: '8px'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <TimerIcon size={16} color="#0284c7" />
                  <span style={{ fontSize: '12px', fontWeight: '900', color: 'var(--text-primary)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                    Cronómetro de {currentSection?.name || `Bloque ${activeGroupIndex + 1}`}
                  </span>
                </div>
                <span style={{
                  fontSize: '10.5px',
                  fontWeight: '800',
                  padding: '2px 9px',
                  borderRadius: 'var(--radius-full)',
                  background: 'rgba(2, 132, 199, 0.12)',
                  color: '#0284c7',
                  border: '1px solid rgba(2, 132, 199, 0.3)'
                }}>
                  {currentSection?.groupTimer?.label || blockTimerType.toUpperCase()}
                </span>
              </div>
              <BoxTimer
                key={`block_wod_timer_${activeGroupIndex}_${blockTimerType}_${currentSection?.groupTimer?.minutes || 15}_${currentSection?.groupTimer?.workSeconds || 40}_${currentSection?.groupTimer?.restSeconds ?? 20}_${currentSection?.groupTimer?.rounds || 6}`}
                initialPreset={currentSection?.groupTimer}
              />
            </div>
          );
        }

        return (
          <div style={{
            background: 'radial-gradient(circle at 50% 0%, #201735 0%, #12121a 90%)',
            borderRadius: 'var(--radius-md)',
            border: '1.5px solid var(--border-highlight)',
            padding: '16px 18px',
            display: 'flex',
            flexDirection: 'column',
            gap: '12px',
            boxShadow: isTimerRunning ? '0 0 24px rgba(255, 45, 120, 0.25)' : 'var(--shadow-sm)'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <TimerIcon size={16} color="var(--brand-pink)" />
                <span style={{ fontSize: '11.5px', fontWeight: '800', textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--brand-pink)' }}>
                  {currentSection?.name || `GRUPO ${activeGroupIndex + 1}`}
                </span>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                {totalRounds > 1 && (
                  <span style={{
                    fontSize: '11px',
                    fontWeight: '900',
                    background: 'rgba(255, 45, 120, 0.18)',
                    color: 'var(--brand-pink)',
                    padding: '3px 8px',
                    borderRadius: 'var(--radius-full)',
                    border: '1px solid rgba(255, 45, 120, 0.35)',
                    letterSpacing: '0.04em'
                  }}>
                    RONDA {currentRound} / {totalRounds}
                  </span>
                )}

                <button
                  onClick={() => setSoundEnabled(!soundEnabled)}
                  style={{ color: soundEnabled ? 'var(--brand-pink)' : 'var(--text-muted)', display: 'flex', alignItems: 'center' }}
                >
                  {soundEnabled ? <Volume2 size={16} /> : <VolumeX size={16} />}
                </button>
              </div>
            </div>

            <div style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              background: 'rgba(0, 0, 0, 0.4)',
              borderRadius: 'var(--radius-sm)',
              padding: '10px 16px',
              border: '1px solid rgba(255, 255, 255, 0.08)'
            }}>
              <div>
                <span style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: '600', display: 'block' }}>
                  {currentSection?.groupTimer?.label || 'Descanso entre series'}
                </span>
                <div style={{
                  fontSize: '32px',
                  fontWeight: '900',
                  fontFamily: 'monospace, var(--font-heading)',
                  color: timerSeconds === 0 ? 'var(--brand-pink)' : '#ffffff',
                  letterSpacing: '0.04em'
                }}>
                  {formatTimer(timerSeconds)}
                </div>
              </div>

              {/* Timer Controls */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                {totalRounds > 1 && (
                  <button
                    onClick={handleNextRoundManually}
                    title="Pasar a la siguiente ronda"
                    style={{
                      padding: '8px 10px',
                      borderRadius: 'var(--radius-xs)',
                      background: 'var(--bg-surface)',
                      color: 'var(--brand-lilac-light)',
                      border: '1px solid var(--border-subtle)',
                      fontSize: '11px',
                      fontWeight: '800',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '4px'
                    }}
                  >
                    +1 Ronda
                  </button>
                )}

                <button
                  onClick={resetCurrentTimer}
                  title="Reiniciar cronómetro del bloque"
                  style={{
                    width: '36px',
                    height: '36px',
                    borderRadius: '50%',
                    background: 'var(--bg-surface)',
                    color: 'var(--text-secondary)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    border: '1px solid var(--border-subtle)'
                  }}
                >
                  <RotateCcw size={16} />
                </button>

                <button
                  onClick={() => setIsTimerRunning(!isTimerRunning)}
                  style={{
                    padding: '10px 20px',
                    borderRadius: 'var(--radius-full)',
                    background: isTimerRunning ? 'var(--bg-surface-elevated)' : 'var(--brand-gradient)',
                    border: isTimerRunning ? '1px solid var(--brand-purple)' : 'none',
                    color: isTimerRunning ? 'var(--brand-purple)' : '#ffffff',
                    fontWeight: '800',
                    fontSize: '13px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    boxShadow: isTimerRunning ? 'none' : 'var(--brand-gradient-glow)'
                  }}
                >
                  {isTimerRunning ? (
                    <>
                      <Pause size={16} />
                      <span>Pausar</span>
                    </>
                  ) : (
                    <>
                      <Play size={16} fill="currentColor" />
                      <span>Iniciar</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Active Section Exercises */}
      <div style={{
        background: 'var(--bg-secondary)',
        borderRadius: 'var(--radius-md)',
        border: '1px solid var(--border-subtle)',
        overflow: 'hidden'
      }}>
        {/* Section Title */}
        <div style={{
          background: 'var(--bg-surface)',
          padding: '14px 16px',
          borderBottom: '1px solid var(--border-subtle)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between'
        }}>
          <div>
            <span style={{ fontSize: '10.5px', fontWeight: '800', color: 'var(--brand-lilac-light)', textTransform: 'uppercase', letterSpacing: '0.06em', display: 'block' }}>
              GRUPO {activeGroupIndex + 1} DE {sections.length}
            </span>
            <h3 style={{ fontSize: '15px', fontWeight: '900', color: 'var(--text-primary)', marginTop: '2px' }}>
              {currentSection?.name}
            </h3>
          </div>

          <span style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: '600' }}>
            {currentSection?.duration}
          </span>
        </div>

        {/* Exercises in current group */}
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          {currentSection?.exercises?.map((exercise, eIdx) => {
            const key = getExerciseKey(activeGroupIndex, eIdx);
            const isChecked = !!completedExercises[key] || !!completedExercises[`${workout.id}_${activeGroupIndex}_${eIdx}`];

            const adaptation = isCompetitorWorkout && todayEntry
              ? getExerciseAdaptation(exercise, todayEntry.finalState || todayEntry.level, todayEntry.volumeReduction)
              : null;

            return (
              <div
                key={eIdx}
                onClick={() => toggleExercise(key)}
                style={{
                  padding: '14px 16px',
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: '12px',
                  borderBottom: eIdx < currentSection.exercises.length - 1 ? '1px solid var(--border-subtle)' : 'none',
                  cursor: 'pointer',
                  background: isChecked ? 'rgba(16, 185, 129, 0.05)' : 'transparent',
                  transition: 'background var(--transition-fast)'
                }}
              >
                {/* Circle Checkbox */}
                <div style={{
                  width: '24px',
                  height: '24px',
                  borderRadius: '50%',
                  marginTop: '1px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  background: isChecked ? 'var(--color-success)' : 'var(--bg-surface)',
                  border: isChecked ? 'none' : '2px solid var(--border-medium)',
                  color: '#ffffff',
                  flexShrink: 0,
                  transition: 'all var(--transition-fast)'
                }}>
                  {isChecked && <Check size={14} strokeWidth={3} />}
                </div>

                {/* Details */}
                <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '3px' }}>
                  <span style={{
                    fontSize: '14px',
                    fontWeight: '700',
                    color: isChecked ? 'var(--text-muted)' : 'var(--text-primary)',
                    textDecoration: isChecked ? 'line-through' : 'none'
                  }}>
                    {exercise.name}
                  </span>

                  {/* Sets, Reps & Side-by-side Adaptation */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', marginTop: '2px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                      {exercise.sets && (
                        <span style={{
                          fontSize: '11px',
                          fontWeight: '800',
                          padding: '2px 8px',
                          borderRadius: 'var(--radius-xs)',
                          background: 'rgba(255, 45, 120, 0.15)',
                          color: 'var(--brand-pink)'
                        }}>
                          {exercise.sets}
                        </span>
                      )}

                      {exercise.reps && (
                        <span style={{ fontSize: '11.5px', fontWeight: '700', color: 'var(--brand-lilac-light)' }}>
                          {exercise.reps}
                        </span>
                      )}

                      {/* Clean Side-by-side Suggestion */}
                      {adaptation && adaptation.adaptedSetsText && (
                        <span style={{
                          fontSize: '10.5px',
                          fontWeight: '800',
                          padding: '2px 8px',
                          borderRadius: 'var(--radius-xs)',
                          background: 'rgba(249, 115, 22, 0.2)',
                          color: '#fb923c',
                          border: '1px solid rgba(249, 115, 22, 0.4)'
                        }}>
                          Sugerido: {adaptation.adaptedSetsText}
                        </span>
                      )}
                    </div>

                    {/* Intensity or avoidance note */}
                    {adaptation && adaptation.intensityNote && (
                      <span style={{
                        fontSize: '10.5px',
                        color: '#fdba74',
                        fontWeight: '600'
                      }}>
                        {adaptation.intensityNote}
                      </span>
                    )}
                  </div>

                  {exercise.notes && (
                    <p style={{ fontSize: '11.5px', color: 'var(--text-muted)', marginTop: '2px', fontStyle: 'italic' }}>
                      💡 {exercise.notes}
                    </p>
                  )}

                  {/* Automatic 1RM & Percentage Detector */}
                  {(() => {
                    const fullText = `${exercise.name} ${exercise.notes || ''} ${exercise.prescribed_load || ''} ${exercise.rx || ''}`;
                    const pcts = extractPercentages(fullText);
                    if (pcts.length === 0) return null;

                    const relevantPr = getExercisePR(exercise.name);
                    const base1RM = relevantPr ? relevantPr.weight : 80;

                    return (
                      <div
                        onClick={(e) => {
                          e.stopPropagation();
                          openPercentageCalc({
                            exercise: relevantPr?.name || exercise.name,
                            percentage: pcts[0],
                            oneRepMax: base1RM
                          });
                        }}
                        style={{
                          marginTop: '6px',
                          padding: '8px 10px',
                          borderRadius: 'var(--radius-sm)',
                          background: 'linear-gradient(135deg, rgba(255, 45, 120, 0.12) 0%, rgba(168, 85, 247, 0.12) 100%)',
                          border: '1px solid rgba(255, 45, 120, 0.3)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: '8px',
                          cursor: 'pointer'
                        }}
                      >
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                            <Percent size={12} color="var(--brand-pink)" />
                            <span style={{ fontSize: '10.5px', fontWeight: '900', color: 'var(--brand-pink)', letterSpacing: '0.04em', textTransform: 'uppercase' }}>
                              Cálculo de Cargas (% de {base1RM}kg {relevantPr ? relevantPr.name : ''})
                            </span>
                          </div>

                          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                            {pcts.map((pct) => {
                              const rawOrig = (base1RM * (pct / 100));
                              const roundedOrig = Math.round(rawOrig / 2.5) * 2.5;

                              const discountPct = isDeloadMode 
                                ? 15 
                                : (adaptation?.pctDiscount || 0);

                              const hasDiscount = discountPct > 0;
                              const rawAdapted = rawOrig * (1 - discountPct / 100);
                              const roundedAdapted = Math.round(rawAdapted / 2.5) * 2.5;
                              const adaptedPctNum = Math.round(pct * (1 - discountPct / 100));

                              return (
                                <div key={pct} style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '11.5px', flexWrap: 'wrap' }}>
                                  <span style={{ fontWeight: '800', color: 'var(--text-primary)' }}>
                                    <strong style={{ color: 'var(--brand-purple)' }}>{pct}%:</strong> {roundedOrig} kg
                                  </span>

                                  {hasDiscount && (
                                    <span style={{
                                      fontSize: '10px',
                                      fontWeight: '800',
                                      color: todayEntry?.finalState === 'low' ? '#fca5a5' : '#fdba74',
                                      background: 'rgba(0, 0, 0, 0.4)',
                                      padding: '1px 6px',
                                      borderRadius: 'var(--radius-xs)',
                                      border: `1px solid ${todayEntry?.finalState === 'low' ? '#ef4444' : '#f97316'}55`
                                    }}>
                                      👉 Sugerido (-{discountPct}%): {roundedAdapted} kg (~{adaptedPctNum}%)
                                    </span>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </div>

                        <div style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '4px',
                          fontSize: '10.5px',
                          fontWeight: '800',
                          color: '#ffffff',
                          background: 'var(--brand-gradient)',
                          padding: '4px 8px',
                          borderRadius: 'var(--radius-xs)',
                          flexShrink: 0
                        }}>
                          <Dumbbell size={11} />
                          <span>Ver Discos</span>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Stepper Controls: Siguiente Grupo Button */}
      <div style={{ display: 'flex', gap: '10px' }}>
        {activeGroupIndex > 0 && (
          <button
            onClick={handlePrevGroup}
            className="btn-secondary"
            style={{ padding: '12px 16px', fontSize: '12.5px' }}
          >
            Grupo Anterior
          </button>
        )}

        <button
          onClick={handleNextGroup}
          className="btn-primary"
          style={{ flex: 1, padding: '14px', fontSize: '13.5px', borderRadius: 'var(--radius-sm)' }}
        >
          {isLastGroup ? (
            <>
              <Award size={18} />
              <span>¡Finalizar Rutina Completa! 💥</span>
            </>
          ) : (
            <>
              <span>Siguiente Grupo ({activeGroupIndex + 2}/{sections.length})</span>
              <ChevronRight size={18} />
            </>
          )}
        </button>
      </div>

      {/* Optional WOD Timer launcher if user wants full screen timer */}
      {workout.targetTimerType && (
        <button
          onClick={() => {
            onOpenTimerWithPreset({ type: workout.targetTimerType, minutes: workout.timerMinutes || 15 });
          }}
          className="btn-secondary"
          style={{ width: '100%', padding: '10px', fontSize: '12px' }}
        >
          <TimerIcon size={15} />
          <span>Abrir Cronómetro WOD Pantalla Completa</span>
        </button>
      )}
        </>
      )}
        </>
      )}
    </div>
  );
}
