import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  Play,
  Pause,
  RotateCcw,
  Volume2,
  VolumeX,
  PlusCircle,
  CheckCircle,
  Mic,
  MicOff,
  ChevronRight
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { boxAudio } from '../../utils/boxAudio';
import { useWorkouts } from '../../context/WorkoutContext';
import {
  clampInt,
  formatShortDuration,
  computeOnOffTotalSeconds,
  advanceOnOffTimer
} from '../../utils/timerLogic';

// Logo Hift Iron Box exact lilac palette
const LILAC_PRIMARY = '#7028D8';
const LILAC_SECONDARY = '#7C3AED';
const LILAC_SOFT = '#F3EEFF';
const LILAC_BORDER = '#DDD6FE';

function normalizeMode(type = '') {
  const clean = (type || '').toLowerCase().replace(/[^a-z]/g, '');
  if (clean.includes('onoff') || clean.includes('workrest')) return 'onoff';
  if (clean.includes('time')) return 'fortime';
  if (clean.includes('amrap')) return 'amrap';
  if (clean.includes('emom')) return 'emom';
  if (clean.includes('interval') || clean.includes('rest')) return 'interval';
  if (clean.includes('tabata')) return 'tabata';
  return 'amrap';
}

function splitExerciseDisplay(ex, idx) {
  const rawName = String(ex?.name || '').trim();
  const repsStr = String(ex?.reps || ex?.sets || '').trim();
  const detailStr = String(ex?.rx || ex?.notes || '').trim();

  // Intentar extraer prefijo numérico de repeticiones/metros si viene junto al nombre (ej: "10 Thrusters (42.5 kg)")
  if (!repsStr) {
    const match = rawName.match(/^(\d+(?:\s*-\s*\d+)?\s*(?:m|km|cal|reps?|x)?)\s+(.+)$/i);
    if (match) {
      return {
        badge: match[1].trim(),
        title: match[2].trim(),
        meta: detailStr
      };
    }
  }

  return {
    badge: repsStr || `${idx + 1}`,
    title: rawName,
    meta: detailStr
  };
}

export default function BoxTimer({
  initialPreset = null,
  workoutContextData = null,
  onNextBlock = null,
  nextBlockLabel = '',
  compact = false
}) {
  const workoutsCtx = useWorkouts();
  const activeWorkout = workoutContextData?.workout || workoutsCtx?.activeWorkoutDetail || null;

  const [mode, setMode] = useState(() => normalizeMode(initialPreset?.type));
  const [isRunning, setIsRunning] = useState(false);
  const [isPrep, setIsPrep] = useState(false);
  const [prepDuration, setPrepDuration] = useState(3);
  const [prepSeconds, setPrepSeconds] = useState(3);

  // Audio state
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [voiceEnabled, setVoiceEnabled] = useState(true);

  // Time tracking
  const initialIntervalSec = Math.max(5, Number(initialPreset?.seconds) || Number(initialPreset?.intervalSeconds) || 90);
  const initialTotalMinutes = Math.max(1, Number(initialPreset?.minutes) || 12);
  const initialTotalRounds = Math.max(1, Number(initialPreset?.rounds) || 4);
  const initialOnOffWork = clampInt(initialPreset?.workSeconds ?? initialPreset?.tabataWorkSeconds, 5, 3600, 40);
  const initialOnOffRest = clampInt(initialPreset?.restSeconds ?? initialPreset?.tabataRestSeconds, 0, 3600, 20);
  const initialOnOffRounds = clampInt(initialPreset?.rounds, 1, 99, 6);

  const [seconds, setSeconds] = useState(0); // For Time & EMOM
  const [targetMinutes, setTargetMinutes] = useState(initialTotalMinutes);
  const [remainingSeconds, setRemainingSeconds] = useState(initialTotalMinutes * 60);

  // Interval / Rest tracking
  const [intervalDuration, setIntervalDuration] = useState(initialIntervalSec);
  const [intervalRemaining, setIntervalRemaining] = useState(initialIntervalSec);
  const [intervalTotalRounds, setIntervalTotalRounds] = useState(initialTotalRounds);
  const [intervalRound, setIntervalRound] = useState(1);

  // ON / OFF configurable state
  const [onOffWorkSeconds, setOnOffWorkSeconds] = useState(initialOnOffWork);
  const [onOffRestSeconds, setOnOffRestSeconds] = useState(initialOnOffRest);
  const [onOffTotalRounds, setOnOffTotalRounds] = useState(initialOnOffRounds);
  const [onOffRound, setOnOffRound] = useState(1);
  const [onOffPhase, setOnOffPhase] = useState('on');
  const [onOffRemaining, setOnOffRemaining] = useState(initialOnOffWork);

  // Tabata state
  const [tabataRound, setTabataRound] = useState(1);
  const [isTabataWork, setIsTabataWork] = useState(true);
  const [tabataIntervalSeconds, setTabataIntervalSeconds] = useState(20);

  // Manual Round counter (+1 Ronda)
  const [completedRounds, setCompletedRounds] = useState(0);

  // Active block index when reading imported PDF workout from standalone timer tab
  const [selectedImportSectionIdx, setSelectedImportSectionIdx] = useState(0);

  const timerRef = useRef(null);
  const wakeLockRef = useRef(null);
  const lastTimestampRef = useRef(null);
  const onOffRef = useRef({
    phase: 'on',
    remaining: initialOnOffWork,
    round: 1,
    totalRounds: initialOnOffRounds,
    workSeconds: initialOnOffWork,
    restSeconds: initialOnOffRest,
    completedRounds: 0,
    finished: false
  });

  const applyOnOffConfig = useCallback((nextWork, nextRest, nextRounds) => {
    const w = clampInt(nextWork, 5, 3600, 40);
    const rst = clampInt(nextRest, 0, 3600, 20);
    const r = clampInt(nextRounds, 1, 99, 6);
    setOnOffWorkSeconds(w);
    setOnOffRestSeconds(rst);
    setOnOffTotalRounds(r);
    setOnOffRound(1);
    setOnOffPhase('on');
    setOnOffRemaining(w);
    setCompletedRounds(0);
    onOffRef.current = {
      phase: 'on',
      remaining: w,
      round: 1,
      totalRounds: r,
      workSeconds: w,
      restSeconds: rst,
      completedRounds: 0,
      finished: false
    };
  }, []);

  const resetTimer = useCallback((customInterval = intervalDuration, customMinutes = targetMinutes) => {
    setIsRunning(false);
    setIsPrep(false);
    setPrepSeconds(prepDuration);
    setSeconds(0);
    setRemainingSeconds(customMinutes * 60);
    setIntervalRemaining(customInterval);
    setIntervalRound(1);
    setOnOffRound(1);
    setOnOffPhase('on');
    setOnOffRemaining(onOffWorkSeconds);
    onOffRef.current = {
      phase: 'on',
      remaining: onOffWorkSeconds,
      round: 1,
      totalRounds: onOffTotalRounds,
      workSeconds: onOffWorkSeconds,
      restSeconds: onOffRestSeconds,
      completedRounds: 0,
      finished: false
    };
    setTabataRound(1);
    setIsTabataWork(true);
    setTabataIntervalSeconds(20);
    setCompletedRounds(0);
  }, [prepDuration, targetMinutes, intervalDuration, onOffWorkSeconds, onOffRestSeconds, onOffTotalRounds]);

  // Wake Lock móvil
  useEffect(() => {
    async function requestWakeLock() {
      if (isRunning && typeof navigator !== 'undefined' && 'wakeLock' in navigator) {
        try {
          wakeLockRef.current = await navigator.wakeLock.request('screen');
        } catch {}
      } else if (!isRunning && wakeLockRef.current) {
        try {
          await wakeLockRef.current.release();
        } catch {}
        wakeLockRef.current = null;
      }
    }
    requestWakeLock();

    const handleVisibility = async () => {
      if (document.visibilityState === 'visible' && isRunning && 'wakeLock' in navigator) {
        try {
          wakeLockRef.current = await navigator.wakeLock.request('screen');
        } catch {}
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      if (wakeLockRef.current) {
        wakeLockRef.current.release().catch(() => {});
        wakeLockRef.current = null;
      }
    };
  }, [isRunning]);

  useEffect(() => {
    boxAudio.isMuted = !soundEnabled;
  }, [soundEnabled]);

  useEffect(() => {
    boxAudio.voiceEnabled = voiceEnabled;
  }, [voiceEnabled]);

  // Sincronizar cambios en initialPreset
  const prevPresetRef = useRef(initialPreset);
  useEffect(() => {
    if (prevPresetRef.current !== initialPreset && initialPreset) {
      prevPresetRef.current = initialPreset;
      const nextMode = normalizeMode(initialPreset.type);
      const nextMins = Math.max(1, Number(initialPreset.minutes) || Math.ceil((Number(initialPreset.seconds) || 720) / 60));
      const nextInt = Math.max(5, Number(initialPreset.seconds) || Number(initialPreset.intervalSeconds) || 90);
      const nextRounds = Math.max(1, Number(initialPreset.rounds) || 4);
      const nextOnOffWork = clampInt(initialPreset.workSeconds ?? initialPreset.tabataWorkSeconds, 5, 3600, 40);
      const nextOnOffRest = clampInt(initialPreset.restSeconds ?? initialPreset.tabataRestSeconds, 0, 3600, 20);
      const nextOnOffRounds = clampInt(initialPreset.rounds, 1, 99, 6);

      setMode(nextMode);
      setTargetMinutes(nextMins);
      setIntervalDuration(nextInt);
      setIntervalTotalRounds(nextRounds);
      setIsRunning(false);
      setIsPrep(false);
      setPrepSeconds(prepDuration);
      setSeconds(0);
      setRemainingSeconds(nextMins * 60);
      setIntervalRemaining(nextInt);
      setIntervalRound(1);
      setOnOffWorkSeconds(nextOnOffWork);
      setOnOffRestSeconds(nextOnOffRest);
      setOnOffTotalRounds(nextOnOffRounds);
      setOnOffRound(1);
      setOnOffPhase('on');
      setOnOffRemaining(nextOnOffWork);
      onOffRef.current = {
        phase: 'on',
        remaining: nextOnOffWork,
        round: 1,
        totalRounds: nextOnOffRounds,
        workSeconds: nextOnOffWork,
        restSeconds: nextOnOffRest,
        completedRounds: 0,
        finished: false
      };
      setTabataRound(1);
      setIsTabataWork(true);
      setTabataIntervalSeconds(20);
      setCompletedRounds(0);
    }
  }, [initialPreset, prepDuration]);

  // Motor principal de tiempo
  useEffect(() => {
    if (!isRunning) {
      clearInterval(timerRef.current);
      return;
    }

    lastTimestampRef.current = Date.now();

    timerRef.current = setInterval(() => {
      const now = Date.now();
      const delta = now - lastTimestampRef.current;
      if (delta < 1000) return;

      const secondsPassed = Math.floor(delta / 1000);
      lastTimestampRef.current += secondsPassed * 1000;

      if (isPrep) {
        setPrepSeconds(prev => {
          const nextSec = prev - secondsPassed;
          if (nextSec <= 0) {
            setIsPrep(false);
            boxAudio.playBoxBuzzer(0.7);
            boxAudio.speak('¡Vamos!');
            return prepDuration;
          }
          if (nextSec === 3) {
            boxAudio.playCountdownBeep(750);
            boxAudio.speak('Tres');
          } else if (nextSec === 2) {
            boxAudio.playCountdownBeep(750);
            boxAudio.speak('Dos');
          } else if (nextSec === 1) {
            boxAudio.playCountdownBeep(850);
            boxAudio.speak('Uno');
          }
          return nextSec;
        });
        return;
      }

      if (mode === 'fortime') {
        setSeconds(prev => prev + secondsPassed);
      } else if (mode === 'amrap') {
        setRemainingSeconds(prev => {
          if (prev <= secondsPassed) {
            setIsRunning(false);
            boxAudio.playTimeCap();
            confetti({ particleCount: 90, spread: 70, colors: [LILAC_PRIMARY, LILAC_SECONDARY] });
            return 0;
          }
          const nextSec = prev - secondsPassed;
          if (nextSec === 60) {
            boxAudio.playMinuteTick();
            boxAudio.speak('Último minuto');
          } else if (nextSec === 10) {
            boxAudio.playCountdownBeep(700);
            boxAudio.speak('Diez segundos');
          } else if (nextSec === 3) {
            boxAudio.playCountdownBeep(750);
            boxAudio.speak('Tres');
          } else if (nextSec === 2) {
            boxAudio.playCountdownBeep(750);
            boxAudio.speak('Dos');
          } else if (nextSec === 1) {
            boxAudio.playCountdownBeep(850);
            boxAudio.speak('Uno');
          }
          return nextSec;
        });
      } else if (mode === 'emom') {
        setSeconds(prev => {
          const next = prev + secondsPassed;
          const currentMinuteSec = next % 60;
          const currentMinuteNum = Math.floor(next / 60) + 1;

          if (next >= targetMinutes * 60) {
            setIsRunning(false);
            boxAudio.playTimeCap();
            confetti({ particleCount: 90, spread: 70, colors: [LILAC_PRIMARY, LILAC_SECONDARY] });
            return targetMinutes * 60;
          }

          if (currentMinuteSec === 57) {
            boxAudio.playCountdownBeep(750);
          } else if (currentMinuteSec === 58) {
            boxAudio.playCountdownBeep(750);
          } else if (currentMinuteSec === 59) {
            boxAudio.playCountdownBeep(850);
          } else if (currentMinuteSec === 0) {
            boxAudio.playBoxBuzzer(0.45);
            boxAudio.speak(`Minuto ${currentMinuteNum}`);
          }
          return next;
        });
      } else if (mode === 'interval') {
        setIntervalRemaining(prev => {
          if (prev <= secondsPassed) {
            if (intervalRound < intervalTotalRounds) {
              setIntervalRound(r => r + 1);
              setCompletedRounds(c => c + 1);
              boxAudio.playWorkSignal();
              boxAudio.speak(`Ronda ${intervalRound + 1}`);
              return intervalDuration;
            }
            setIsRunning(false);
            setCompletedRounds(intervalTotalRounds);
            boxAudio.playTimeCap();
            confetti({ particleCount: 90, spread: 70, colors: [LILAC_PRIMARY, LILAC_SECONDARY] });
            return 0;
          }
          const nextSec = prev - secondsPassed;
          if (nextSec === 3) boxAudio.playCountdownBeep(750);
          else if (nextSec === 2) boxAudio.playCountdownBeep(750);
          else if (nextSec === 1) boxAudio.playCountdownBeep(850);
          return nextSec;
        });
      } else if (mode === 'onoff') {
        const next = advanceOnOffTimer(onOffRef.current, secondsPassed);
        onOffRef.current = next;
        setOnOffPhase(next.phase);
        setOnOffRemaining(next.remaining);
        setOnOffRound(next.round);
        setCompletedRounds(next.completedRounds);

        if (next.event === 'to_off') {
          boxAudio.playRestSignal();
          boxAudio.speak('Descanso');
        } else if (next.event === 'to_on') {
          boxAudio.playWorkSignal();
          boxAudio.speak(`Ronda ${next.round}`);
        } else if (next.event === 'finished') {
          setIsRunning(false);
          boxAudio.playTimeCap();
          confetti({ particleCount: 100, spread: 80, colors: [LILAC_PRIMARY, LILAC_SECONDARY, '#10b981'] });
        } else if (next.countdownTick) {
          boxAudio.playCountdownBeep(next.countdownTick === 1 ? 850 : 750);
        }
      } else if (mode === 'tabata') {
        setTabataIntervalSeconds(prev => {
          if (prev <= 1) {
            if (isTabataWork) {
              boxAudio.playRestSignal();
              boxAudio.speak('Descanso');
              setIsTabataWork(false);
              return 10;
            } else {
              if (tabataRound >= 8) {
                setIsRunning(false);
                setCompletedRounds(8);
                boxAudio.playTimeCap();
                confetti({ particleCount: 100, spread: 80, colors: [LILAC_PRIMARY, LILAC_SECONDARY, '#10b981'] });
                return 0;
              }
              const nextRound = tabataRound + 1;
              boxAudio.playWorkSignal();
              boxAudio.speak(`Ronda ${nextRound}`);
              setTabataRound(nextRound);
              setCompletedRounds(tabataRound);
              setIsTabataWork(true);
              return 20;
            }
          }
          const nextSec = prev - 1;
          if (nextSec <= 3 && nextSec >= 1) {
            boxAudio.playCountdownBeep(nextSec === 1 ? 850 : 750);
          }
          return nextSec;
        });
      }
    }, 1000);

    return () => clearInterval(timerRef.current);
  }, [isRunning, isPrep, mode, prepDuration, targetMinutes, isTabataWork, tabataRound, intervalDuration, intervalRound, intervalTotalRounds]);

  const handleStartOrResume = () => {
    boxAudio.getAudioContext();
    if (mode === 'onoff' && onOffRef.current?.finished) {
      applyOnOffConfig(onOffWorkSeconds, onOffRestSeconds, onOffTotalRounds);
    }
    const isAtInitialZero =
      (mode === 'fortime' && seconds === 0) ||
      (mode === 'amrap' && remainingSeconds === targetMinutes * 60) ||
      (mode === 'emom' && seconds === 0) ||
      (mode === 'interval' && intervalRemaining === intervalDuration && intervalRound === 1) ||
      (mode === 'onoff' && (onOffRef.current?.finished || (onOffRound === 1 && onOffPhase === 'on' && onOffRemaining === onOffWorkSeconds))) ||
      (mode === 'tabata' && tabataRound === 1 && tabataIntervalSeconds === 20 && isTabataWork);

    if (isAtInitialZero && prepDuration > 0) {
      setIsPrep(true);
      setPrepSeconds(prepDuration);
    }
    setIsRunning(true);
    boxAudio.playCountdownBeep(880);
  };

  const handlePause = () => {
    setIsRunning(false);
    setIsPrep(false);
    boxAudio.playCountdownBeep(550);
  };

  const handleFinishForTime = () => {
    setIsRunning(false);
    boxAudio.playTimeCap();
    confetti({ particleCount: 100, spread: 75, colors: [LILAC_PRIMARY, LILAC_SECONDARY, '#10b981'] });
  };

  const formatTime = (totalSec) => {
    const safe = Math.max(0, Number(totalSec) || 0);
    const m = Math.floor(safe / 60);
    const s = safe % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  // Resolver contexto del bloque importado (para tarjeta "Entrenamiento del bloque")
  const blockContext = useMemo(() => {
    if (workoutContextData?.exercises || workoutContextData?.blockTitle) {
      return {
        blockTitle: workoutContextData.blockTitle || 'BLOQUE ACTIVO',
        coachName: workoutContextData.coachName || 'Head Coach',
        rxLabel: workoutContextData.rxLabel || 'RX',
        objective: workoutContextData.objective || '',
        exercises: workoutContextData.exercises || []
      };
    }

    if (activeWorkout?.sections?.length > 0) {
      const safeIdx = Math.min(selectedImportSectionIdx, activeWorkout.sections.length - 1);
      const sec = activeWorkout.sections[safeIdx];
      return {
        blockTitle: sec?.name || activeWorkout.title || 'BLOQUE',
        coachName: activeWorkout?.timerSettings?.coachName || 'Head Coach',
        rxLabel: activeWorkout?.zone === 'competitors' ? 'RX' : 'FIT',
        objective: sec?.callout?.text || sec?.subtitle || activeWorkout?.description || '',
        exercises: sec?.exercises || [],
        sections: activeWorkout.sections,
        workoutTitle: activeWorkout.title
      };
    }

    return null;
  }, [workoutContextData, activeWorkout, selectedImportSectionIdx]);

  // Progreso del anillo circular (0..1)
  const ringProgress = useMemo(() => {
    if (isPrep) {
      return Math.max(0, Math.min(1, prepSeconds / Math.max(1, prepDuration)));
    }
    if (mode === 'amrap') {
      const total = Math.max(1, targetMinutes * 60);
      return Math.max(0, Math.min(1, remainingSeconds / total));
    }
    if (mode === 'emom') {
      const curInMin = 60 - (seconds % 60);
      return Math.max(0, Math.min(1, curInMin / 60));
    }
    if (mode === 'interval') {
      return Math.max(0, Math.min(1, intervalRemaining / Math.max(1, intervalDuration)));
    }
    if (mode === 'onoff') {
      const maxOnOff = Math.max(1, onOffPhase === 'on' ? onOffWorkSeconds : onOffRestSeconds);
      return Math.max(0, Math.min(1, onOffRemaining / maxOnOff));
    }
    if (mode === 'tabata') {
      const maxInt = isTabataWork ? 20 : 10;
      return Math.max(0, Math.min(1, tabataIntervalSeconds / maxInt));
    }
    // fortime: pulso cada 60s
    const cycle = seconds % 60;
    return isRunning ? (cycle === 0 ? 1 : cycle / 60) : 0.72;
  }, [isPrep, prepSeconds, prepDuration, mode, targetMinutes, remainingSeconds, seconds, intervalRemaining, intervalDuration, onOffPhase, onOffRemaining, onOffWorkSeconds, onOffRestSeconds, isTabataWork, tabataIntervalSeconds, isRunning]);

  const RING_RADIUS = 92;
  const RING_CIRC = 2 * Math.PI * RING_RADIUS;
  const ringOffset = RING_CIRC * (1 - ringProgress);
  const ringStrokeColor =
    mode === 'onoff' && isRunning && !isPrep
      ? (onOffPhase === 'on' ? '#059669' : '#d97706')
      : LILAC_PRIMARY;

  const badgeText =
    initialPreset?.label ||
    (mode === 'amrap'
      ? `AMRAP ${targetMinutes}:00`
      : mode === 'emom'
        ? `EMOM ${targetMinutes}:00`
        : mode === 'onoff'
          ? `ON/OFF · ${formatShortDuration(onOffWorkSeconds)} / ${formatShortDuration(onOffRestSeconds)}`
          : mode === 'tabata'
            ? 'TABATA 04:00'
            : mode === 'interval'
              ? `CADA ${formatTime(intervalDuration)}`
              : 'FOR TIME');

  const centerStatusLabel = isPrep
    ? 'PREPARADOS'
    : isRunning
      ? mode === 'onoff'
        ? onOffPhase === 'on'
          ? 'EN CURSO · ON · TRABAJO'
          : 'EN CURSO · OFF · DESCANSO'
        : mode === 'tabata'
          ? isTabataWork
            ? 'EN CURSO · TRABAJO'
            : 'EN CURSO · DESCANSO'
          : 'EN CURSO'
      : mode === 'onoff'
        ? (onOffPhase === 'on' ? 'LISTO · FASE ON' : 'LISTO · FASE OFF')
        : 'LISTO / EN PAUSA';

  const mainTimeStr = isPrep
    ? `00:${String(prepSeconds).padStart(2, '0')}`
    : mode === 'fortime'
      ? formatTime(seconds)
      : mode === 'amrap'
        ? formatTime(remainingSeconds)
        : mode === 'emom'
          ? formatTime(60 - (seconds % 60) === 60 ? 60 : 60 - (seconds % 60))
          : mode === 'interval'
            ? formatTime(intervalRemaining)
            : mode === 'onoff'
              ? formatTime(onOffRemaining)
              : `00:${String(tabataIntervalSeconds).padStart(2, '0')}`;

  const subCapLabel = isPrep
    ? `SALIDA EN ${prepSeconds}s`
    : mode === 'amrap'
      ? `CAP ${formatTime(targetMinutes * 60)}`
      : mode === 'emom'
        ? `MINUTO ${Math.min(targetMinutes, Math.floor(seconds / 60) + 1)}/${targetMinutes}`
        : mode === 'interval'
          ? `RONDA ${intervalRound}/${intervalTotalRounds}`
          : mode === 'onoff'
            ? `RONDA ${onOffRound}/${onOffTotalRounds} · ${onOffPhase === 'on' ? 'TRABAJO' : 'DESCANSO'}`
            : mode === 'tabata'
              ? `RONDA ${tabataRound}/8`
              : 'TIEMPO TRANSCURRIDO';

  return (
    <div
      className="animate-fade-in"
      style={{
        background: '#ffffff',
        border: '1.5px solid #e2e8f0',
        borderRadius: '22px',
        padding: compact ? '16px 14px' : '20px 16px',
        boxShadow: '0 10px 30px rgba(15, 23, 42, 0.06)',
        display: 'flex',
        flexDirection: 'column',
        gap: '16px',
        color: '#09090b'
      }}
    >
      {/* Cabecera estilo referencia invertida (Fondo blanco, acento lila del logo) */}
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '10px' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '5px', minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <span
              style={{
                background: LILAC_PRIMARY,
                color: '#ffffff',
                fontSize: '11px',
                fontWeight: '900',
                letterSpacing: '0.04em',
                padding: '4px 10px',
                borderRadius: '999px',
                textTransform: 'uppercase'
              }}
            >
              {badgeText}
            </span>
            <span
              style={{
                fontSize: '12.5px',
                fontWeight: '900',
                color: '#09090b',
                letterSpacing: '0.03em',
                textTransform: 'uppercase',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap'
              }}
            >
              {blockContext?.blockTitle || (mode === 'amrap' ? 'MOTOR METABÓLICO' : 'CRONÓMETRO DEL BOX')}
            </span>
          </div>

          <span style={{ fontSize: '11.5px', color: '#52525b', fontWeight: '600' }}>
            Programado por {blockContext?.coachName || 'Head Coach'}
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
          <button
            type="button"
            onClick={() => setSoundEnabled(s => !s)}
            title={soundEnabled ? 'Silenciar bocina' : 'Activar bocina'}
            style={{
              width: '36px',
              height: '36px',
              borderRadius: '10px',
              background: soundEnabled ? LILAC_SOFT : '#f8fafc',
              border: `1px solid ${soundEnabled ? LILAC_BORDER : '#e2e8f0'}`,
              color: soundEnabled ? LILAC_PRIMARY : '#64748b',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}
          >
            {soundEnabled ? <Volume2 size={16} /> : <VolumeX size={16} />}
          </button>

          <button
            type="button"
            onClick={() => setVoiceEnabled(v => !v)}
            title={voiceEnabled ? 'Voz activada' : 'Voz desactivada'}
            style={{
              width: '36px',
              height: '36px',
              borderRadius: '10px',
              background: voiceEnabled ? LILAC_SOFT : '#f8fafc',
              border: `1px solid ${voiceEnabled ? LILAC_BORDER : '#e2e8f0'}`,
              color: voiceEnabled ? LILAC_PRIMARY : '#64748b',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}
          >
            {voiceEnabled ? <Mic size={16} /> : <MicOff size={16} />}
          </button>

          <button
            type="button"
            onClick={() => resetTimer()}
            title="Reiniciar reloj"
            style={{
              width: '36px',
              height: '36px',
              borderRadius: '10px',
              background: '#f8fafc',
              border: '1px solid #e2e8f0',
              color: '#09090b',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}
          >
            <RotateCcw size={16} />
          </button>
        </div>
      </div>

      {/* Selector de modo cuando no viene bloqueado por un preset de ejercicio concreto */}
      {!isRunning && !workoutContextData && (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(5, 1fr)',
            gap: '4px',
            background: '#f8fafc',
            padding: '4px',
            borderRadius: '12px',
            border: '1px solid #e2e8f0'
          }}
        >
          {[
            { id: 'fortime', label: 'FOR TIME' },
            { id: 'amrap', label: 'AMRAP' },
            { id: 'emom', label: 'EMOM' },
            { id: 'tabata', label: 'TABATA' },
            { id: 'onoff', label: 'ON / OFF' }
          ].map(m => {
            const active = mode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  setMode(m.id);
                  resetTimer();
                }}
                style={{
                  padding: '7px 2px',
                  borderRadius: '8px',
                  fontSize: '10px',
                  fontWeight: '800',
                  background: active ? LILAC_PRIMARY : 'transparent',
                  color: active ? '#ffffff' : '#52525b',
                  cursor: 'pointer'
                }}
              >
                {m.label}
              </button>
            );
          })}
        </div>
      )}

      {/* Anillo circular SVG central (blanco / negro / lila) */}
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '12px', padding: '6px 0' }}>
        <div style={{ position: 'relative', width: '216px', height: '216px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <svg width="216" height="216" viewBox="0 0 216 216" style={{ transform: 'rotate(-90deg)' }}>
            <circle
              cx="108"
              cy="108"
              r={RING_RADIUS}
              fill="none"
              stroke="#EDE9FE"
              strokeWidth="10"
            />
            <circle
              cx="108"
              cy="108"
              r={RING_RADIUS}
              fill="none"
              stroke={ringStrokeColor}
              strokeWidth="10"
              strokeLinecap="round"
              strokeDasharray={RING_CIRC}
              strokeDashoffset={ringOffset}
              style={{ transition: 'stroke-dashoffset 0.35s linear, stroke 0.25s ease' }}
            />
          </svg>

          <div
            style={{
              position: 'absolute',
              inset: 0,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              textAlign: 'center',
              pointerEvents: 'none'
            }}
          >
            <span
              style={{
                fontSize: '10.5px',
                fontWeight: '900',
                letterSpacing: '0.12em',
                color: ringStrokeColor,
                textTransform: 'uppercase',
                marginBottom: '2px'
              }}
            >
              {centerStatusLabel}
            </span>

            <span
              style={{
                fontSize: '50px',
                fontWeight: '900',
                color: '#09090b',
                lineHeight: 1.05,
                letterSpacing: '-0.02em',
                fontVariantNumeric: 'tabular-nums',
                fontFamily: 'var(--font-heading), ui-sans-serif, sans-serif'
              }}
            >
              {mainTimeStr}
            </span>

            <span
              style={{
                fontSize: '11.5px',
                fontWeight: '700',
                color: '#52525b',
                marginTop: '4px',
                letterSpacing: '0.04em'
              }}
            >
              {subCapLabel}
            </span>
          </div>
        </div>

        {/* Píldora central de rondas */}
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '8px',
            padding: '7px 16px',
            borderRadius: '999px',
            background: LILAC_SOFT,
            border: `1px solid ${LILAC_BORDER}`,
            fontSize: '11.5px',
            fontWeight: '900',
            color: '#09090b',
            letterSpacing: '0.06em',
            textTransform: 'uppercase'
          }}
        >
          <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: LILAC_PRIMARY }} />
          <span>RONDAS COMPLETADAS: {completedRounds}</span>
        </div>
      </div>

      {/* Tarjeta "Entrenamiento del bloque" integrada (si existe bloque o PDF importado) */}
      {blockContext && (blockContext.exercises?.length > 0 || blockContext.objective) && (
        <div
          style={{
            background: '#ffffff',
            border: '1.5px solid #e2e8f0',
            borderRadius: '16px',
            padding: '14px',
            display: 'flex',
            flexDirection: 'column',
            gap: '10px'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
            <span style={{ fontSize: '14.5px', fontWeight: '900', color: '#09090b' }}>
              Entrenamiento del bloque
            </span>
            <span
              style={{
                fontSize: '10.5px',
                fontWeight: '900',
                padding: '2px 9px',
                borderRadius: '8px',
                background: LILAC_SOFT,
                border: `1px solid ${LILAC_BORDER}`,
                color: LILAC_PRIMARY
              }}
            >
              {blockContext.rxLabel || 'RX'}
            </span>
          </div>

          {/* Selector rápido de bloques si estamos en la pestaña Timer con un entreno PDF importado */}
          {!workoutContextData && blockContext.sections?.length > 1 && (
            <div style={{ display: 'flex', gap: '6px', overflowX: 'auto', paddingBottom: '2px' }}>
              {blockContext.sections.map((sec, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setSelectedImportSectionIdx(idx)}
                  style={{
                    padding: '4px 10px',
                    borderRadius: '999px',
                    fontSize: '10.5px',
                    fontWeight: '800',
                    whiteSpace: 'nowrap',
                    background: idx === selectedImportSectionIdx ? LILAC_PRIMARY : '#f8fafc',
                    color: idx === selectedImportSectionIdx ? '#ffffff' : '#475569',
                    border: idx === selectedImportSectionIdx ? 'none' : '1px solid #e2e8f0'
                  }}
                >
                  {sec.name}
                </button>
              ))}
            </div>
          )}

          {blockContext.exercises?.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              {blockContext.exercises.slice(0, 8).map((ex, idx) => {
                const { badge, title, meta } = splitExerciseDisplay(ex, idx);
                return (
                  <div
                    key={idx}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '10px',
                      background: '#f8f7fc',
                      border: '1px solid #ede9fe',
                      borderRadius: '10px',
                      padding: '9px 11px'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
                      <span
                        style={{
                          fontSize: '12px',
                          fontWeight: '900',
                          color: LILAC_PRIMARY,
                          background: '#ffffff',
                          border: `1px solid ${LILAC_BORDER}`,
                          borderRadius: '7px',
                          padding: '2px 7px',
                          flexShrink: 0
                        }}
                      >
                        {badge}
                      </span>
                      <span
                        style={{
                          fontSize: '12.5px',
                          fontWeight: '700',
                          color: '#09090b',
                          lineHeight: 1.35
                        }}
                      >
                        {title}
                      </span>
                    </div>

                    {meta && (
                      <span
                        style={{
                          fontSize: '11.5px',
                          fontWeight: '700',
                          color: '#52525b',
                          textAlign: 'right',
                          flexShrink: 0
                        }}
                      >
                        {meta}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {blockContext.objective && (
            <p style={{ fontSize: '12px', color: '#475569', margin: 0, lineHeight: 1.4 }}>
              <strong style={{ color: '#09090b' }}>Objetivo:</strong> {blockContext.objective}
            </p>
          )}
        </div>
      )}

      {/* Ajustes rápidos cuando está parado */}
      {!isRunning && !isPrep && (mode === 'amrap' || mode === 'emom') && !workoutContextData && (
        <div
          style={{
            background: '#f8fafc',
            border: '1px solid #e2e8f0',
            borderRadius: '12px',
            padding: '10px 12px',
            display: 'flex',
            flexDirection: 'column',
            gap: '6px'
          }}
        >
          <span style={{ fontSize: '10.5px', fontWeight: '800', color: '#52525b', textTransform: 'uppercase' }}>
            Duración ({targetMinutes} min) y cuenta previa ({prepDuration}s):
          </span>
          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
            {[8, 10, 12, 15, 20].map(mins => (
              <button
                key={mins}
                type="button"
                onClick={() => {
                  setTargetMinutes(mins);
                  setRemainingSeconds(mins * 60);
                }}
                style={{
                  flex: 1,
                  padding: '6px 4px',
                  borderRadius: '8px',
                  fontSize: '11.5px',
                  fontWeight: '800',
                  background: targetMinutes === mins ? LILAC_PRIMARY : '#ffffff',
                  color: targetMinutes === mins ? '#ffffff' : '#09090b',
                  border: '1px solid #e2e8f0'
                }}
              >
                {mins}&apos;
              </button>
            ))}
            {[0, 3, 10].map(p => (
              <button
                key={p}
                type="button"
                onClick={() => {
                  setPrepDuration(p);
                  setPrepSeconds(p);
                }}
                style={{
                  padding: '6px 8px',
                  borderRadius: '8px',
                  fontSize: '11px',
                  fontWeight: '800',
                  background: prepDuration === p ? '#09090b' : '#ffffff',
                  color: prepDuration === p ? '#ffffff' : '#52525b',
                  border: '1px solid #e2e8f0'
                }}
              >
                {p === 0 ? 'Directo' : `${p}s`}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Ajustes rápidos ON / OFF cuando está parado */}
      {!isRunning && !isPrep && mode === 'onoff' && !workoutContextData && (
        <div
          style={{
            background: '#f8fafc',
            border: '1px solid #e2e8f0',
            borderRadius: '14px',
            padding: '12px',
            display: 'flex',
            flexDirection: 'column',
            gap: '10px'
          }}
        >
          {/* Tiempo ON (Trabajo) */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '6px' }}>
              <span style={{ fontSize: '11px', fontWeight: '900', color: '#059669', textTransform: 'uppercase' }}>
                Tiempo ON (Trabajo): {formatTime(onOffWorkSeconds)}
              </span>
              <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                <input
                  type="number"
                  min="0"
                  max="60"
                  aria-label="Minutos ON"
                  value={Math.floor(onOffWorkSeconds / 60)}
                  onChange={(e) => {
                    const m = clampInt(e.target.value, 0, 60, 0);
                    const s = onOffWorkSeconds % 60;
                    applyOnOffConfig(Math.max(5, m * 60 + s), onOffRestSeconds, onOffTotalRounds);
                  }}
                  style={{ width: '44px', padding: '3px 4px', borderRadius: '6px', border: '1px solid #cbd5e1', background: '#ffffff', fontSize: '11.5px', fontWeight: '800', textAlign: 'center' }}
                />
                <span style={{ fontSize: '10.5px', fontWeight: '700', color: '#64748b' }}>m</span>
                <input
                  type="number"
                  min="0"
                  max="59"
                  aria-label="Segundos ON"
                  value={onOffWorkSeconds % 60}
                  onChange={(e) => {
                    const m = Math.floor(onOffWorkSeconds / 60);
                    const s = clampInt(e.target.value, 0, 59, 0);
                    applyOnOffConfig(Math.max(5, m * 60 + s), onOffRestSeconds, onOffTotalRounds);
                  }}
                  style={{ width: '44px', padding: '3px 4px', borderRadius: '6px', border: '1px solid #cbd5e1', background: '#ffffff', fontSize: '11.5px', fontWeight: '800', textAlign: 'center' }}
                />
                <span style={{ fontSize: '10.5px', fontWeight: '700', color: '#64748b' }}>s</span>
              </div>
            </div>
            <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
              {[20, 30, 40, 45, 60, 90, 120, 180].map(sec => {
                const active = onOffWorkSeconds === sec;
                return (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => applyOnOffConfig(sec, onOffRestSeconds, onOffTotalRounds)}
                    style={{
                      padding: '4px 8px',
                      borderRadius: '8px',
                      fontSize: '11px',
                      fontWeight: '800',
                      background: active ? '#059669' : '#ffffff',
                      color: active ? '#ffffff' : '#09090b',
                      border: active ? '1px solid #059669' : '1px solid #e2e8f0',
                      cursor: 'pointer'
                    }}
                  >
                    {formatShortDuration(sec)}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Tiempo OFF (Descanso) */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '6px' }}>
              <span style={{ fontSize: '11px', fontWeight: '900', color: '#d97706', textTransform: 'uppercase' }}>
                Tiempo OFF (Descanso): {formatTime(onOffRestSeconds)}
              </span>
              <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                <input
                  type="number"
                  min="0"
                  max="60"
                  aria-label="Minutos OFF"
                  value={Math.floor(onOffRestSeconds / 60)}
                  onChange={(e) => {
                    const m = clampInt(e.target.value, 0, 60, 0);
                    const s = onOffRestSeconds % 60;
                    applyOnOffConfig(onOffWorkSeconds, m * 60 + s, onOffTotalRounds);
                  }}
                  style={{ width: '44px', padding: '3px 4px', borderRadius: '6px', border: '1px solid #cbd5e1', background: '#ffffff', fontSize: '11.5px', fontWeight: '800', textAlign: 'center' }}
                />
                <span style={{ fontSize: '10.5px', fontWeight: '700', color: '#64748b' }}>m</span>
                <input
                  type="number"
                  min="0"
                  max="59"
                  aria-label="Segundos OFF"
                  value={onOffRestSeconds % 60}
                  onChange={(e) => {
                    const m = Math.floor(onOffRestSeconds / 60);
                    const s = clampInt(e.target.value, 0, 59, 0);
                    applyOnOffConfig(onOffWorkSeconds, m * 60 + s, onOffTotalRounds);
                  }}
                  style={{ width: '44px', padding: '3px 4px', borderRadius: '6px', border: '1px solid #cbd5e1', background: '#ffffff', fontSize: '11.5px', fontWeight: '800', textAlign: 'center' }}
                />
                <span style={{ fontSize: '10.5px', fontWeight: '700', color: '#64748b' }}>s</span>
              </div>
            </div>
            <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
              {[0, 10, 15, 20, 30, 45, 60, 120].map(sec => {
                const active = onOffRestSeconds === sec;
                return (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => applyOnOffConfig(onOffWorkSeconds, sec, onOffTotalRounds)}
                    style={{
                      padding: '4px 8px',
                      borderRadius: '8px',
                      fontSize: '11px',
                      fontWeight: '800',
                      background: active ? '#d97706' : '#ffffff',
                      color: active ? '#ffffff' : '#09090b',
                      border: active ? '1px solid #d97706' : '1px solid #e2e8f0',
                      cursor: 'pointer'
                    }}
                  >
                    {sec === 0 ? '0s' : formatShortDuration(sec)}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Rondas y Cuenta Previa */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px', paddingTop: '2px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexWrap: 'wrap' }}>
              <span style={{ fontSize: '10.5px', fontWeight: '800', color: '#52525b', textTransform: 'uppercase' }}>
                Rondas:
              </span>
              {[4, 6, 8, 10, 12].map(r => (
                <button
                  key={r}
                  type="button"
                  onClick={() => applyOnOffConfig(onOffWorkSeconds, onOffRestSeconds, r)}
                  style={{
                    padding: '4px 8px',
                    borderRadius: '8px',
                    fontSize: '11px',
                    fontWeight: '800',
                    background: onOffTotalRounds === r ? LILAC_PRIMARY : '#ffffff',
                    color: onOffTotalRounds === r ? '#ffffff' : '#09090b',
                    border: '1px solid #e2e8f0',
                    cursor: 'pointer'
                  }}
                >
                  {r}
                </button>
              ))}
              <input
                type="number"
                min="1"
                max="99"
                aria-label="Número de rondas"
                value={onOffTotalRounds}
                onChange={(e) => applyOnOffConfig(onOffWorkSeconds, onOffRestSeconds, clampInt(e.target.value, 1, 99, 6))}
                style={{ width: '44px', padding: '3px 4px', borderRadius: '6px', border: '1px solid #cbd5e1', background: '#ffffff', fontSize: '11.5px', fontWeight: '800', textAlign: 'center' }}
              />
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
              {[0, 3, 10].map(p => (
                <button
                  key={p}
                  type="button"
                  onClick={() => {
                    setPrepDuration(p);
                    setPrepSeconds(p);
                  }}
                  style={{
                    padding: '4px 7px',
                    borderRadius: '8px',
                    fontSize: '10.5px',
                    fontWeight: '800',
                    background: prepDuration === p ? '#09090b' : '#ffffff',
                    color: prepDuration === p ? '#ffffff' : '#52525b',
                    border: '1px solid #e2e8f0',
                    cursor: 'pointer'
                  }}
                >
                  {p === 0 ? 'Directo' : `${p}s`}
                </button>
              ))}
            </div>
          </div>

          <div style={{
            fontSize: '11px',
            fontWeight: '700',
            color: '#475569',
            borderTop: '1px solid #e2e8f0',
            paddingTop: '6px'
          }}>
            {onOffTotalRounds} rondas · {formatTime(onOffWorkSeconds)} ON / {formatTime(onOffRestSeconds)} OFF · Total {formatTime(computeOnOffTotalSeconds(onOffWorkSeconds, onOffRestSeconds, onOffTotalRounds))}
          </div>
        </div>
      )}

      {/* Botón triunfal For Time */}
      {mode === 'fortime' && isRunning && !isPrep && (
        <button
          type="button"
          onClick={handleFinishForTime}
          style={{
            width: '100%',
            padding: '11px',
            borderRadius: '12px',
            background: '#10b981',
            color: '#ffffff',
            fontSize: '13px',
            fontWeight: '900',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '8px'
          }}
        >
          <CheckCircle size={17} />
          <span>¡Finalizar y Registrar Tiempo!</span>
        </button>
      )}

      {/* Barra inferior de controles (+1 Ronda | Iniciar / Pausar) */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.2fr', gap: '10px' }}>
        <button
          type="button"
          onClick={() => {
            setCompletedRounds(r => r + 1);
            boxAudio.playCountdownBeep(960);
          }}
          style={{
            padding: '13px 10px',
            borderRadius: '14px',
            background: '#ffffff',
            border: '1.5px solid #cbd5e1',
            color: '#09090b',
            fontSize: '13.5px',
            fontWeight: '900',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '7px'
          }}
        >
          <PlusCircle size={17} color={LILAC_PRIMARY} />
          <span>+1 Ronda</span>
        </button>

        <button
          type="button"
          onClick={isRunning ? handlePause : handleStartOrResume}
          style={{
            padding: '13px 12px',
            borderRadius: '14px',
            background: LILAC_PRIMARY,
            color: '#ffffff',
            fontSize: '14px',
            fontWeight: '900',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '7px',
            boxShadow: '0 6px 18px rgba(112, 40, 216, 0.28)'
          }}
        >
          {isRunning ? <Pause size={17} /> : <Play size={17} fill="#ffffff" />}
          <span>{isRunning ? 'Pausar' : 'Iniciar'}</span>
        </button>
      </div>

      {/* Botón Siguiente para avanzar entre bloques encadenados */}
      {onNextBlock && (
        <button
          type="button"
          onClick={() => {
            setIsRunning(false);
            setIsPrep(false);
            onNextBlock();
          }}
          style={{
            width: '100%',
            padding: '13px 14px',
            borderRadius: '14px',
            background: LILAC_SOFT,
            border: `1.5px solid ${LILAC_PRIMARY}`,
            color: LILAC_PRIMARY,
            fontSize: '13.5px',
            fontWeight: '900',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '6px'
          }}
        >
          <span>Siguiente{nextBlockLabel ? `: ${nextBlockLabel}` : ' bloque'}</span>
          <ChevronRight size={17} />
        </button>
      )}
    </div>
  );
}
