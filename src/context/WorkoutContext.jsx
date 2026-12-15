import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import { INITIAL_WORKOUTS, INITIAL_PRS } from '../data/initialWorkouts';
import { useAuth } from './AuthContext';
import confetti from 'canvas-confetti';
import { getWeekKey, formatLocalDate } from '../utils/weekManager';
import { isSupabaseConfigured } from '../lib/supabase';
import {
  fetchWorkoutsFromSupabase,
  upsertWorkoutInSupabase,
  deleteWorkoutFromSupabase,
  fetchWeeklyPlansFromSupabase,
  saveWeeklyPlanInSupabase,
  fetchBoxScheduleFromSupabase,
  saveBoxScheduleInSupabase,
  fetchPrsFromSupabase,
  upsertPrInSupabase,
  deletePrFromSupabase,
  fetchPerformanceLogsFromSupabase,
  upsertPerformanceLogInSupabase,
  deletePerformanceLogFromSupabase,
  fetchReadinessLogsFromSupabase,
  upsertReadinessLogInSupabase,
  fetchCompletedExercisesFromSupabase,
  upsertCompletedExerciseInSupabase,
  syncSeedDataToSupabase,
  testSupabaseConnection
} from '../services/supabaseService';
import { generateSecureId, safeLogger } from '../utils/validators';
import {
  resolveUserProfileType,
  canProfileViewWorkout,
  filterWorkoutsByProfile,
  isWorkoutVisibleInZone
} from '../utils/workoutVisibility';

const WorkoutContext = createContext();

const INITIAL_ATHLETE_PLANS = {
  'user-athlete-1': {
    'mon': 'comp-mon-snatch-engine',
    'tue': 'comp-tue-clean-jerk-cycling',
    'wed': 'comp-wed-squat-engine',
    'thu': 'comp-thu-active-recovery',
    'fri': 'comp-fri-deadlift-benchmark',
    'sat': 'comp-sat-team-strongman',
    'sun': null
  },
  'user-athlete-2': {
    'mon': 'gym-chest-triceps-1',
    'tue': 'gym-back-shoulders-1',
    'wed': 'gym-legs-glutes-1',
    'thu': null,
    'fri': 'gym-biceps-triceps-1',
    'sat': 'gym-full-body-1',
    'sun': null
  },
  'user-athlete-3': {
    'mon': 'comp-mon-snatch-engine',
    'tue': 'gym-back-shoulders-1',
    'wed': 'gym-legs-glutes-1',
    'thu': 'comp-thu-active-recovery',
    'fri': 'gym-biceps-triceps-1',
    'sat': 'comp-sat-team-strongman',
    'sun': 'mob-recovery-1'
  }
};

export function WorkoutProvider({ children }) {
  const { currentUser, athletes } = useAuth();
  const userProfileType = useMemo(() => resolveUserProfileType(currentUser), [currentUser]);

  // Navigation Zone: Always starts on 'dashboard' so the user always chooses Competidor vs Gimnasio first
  const [activeZone, setActiveZone] = useState('dashboard');

  // Mode for Traditional Gym: 'muscle_groups' (Catálogo libre) vs 'coach_plan' (Plan personalizado asignado)
  const [viewMode, setViewMode] = useState('muscle_groups');

  // Selected muscle group filter for traditional gym
  const [selectedMuscleGroup, setSelectedMuscleGroup] = useState('all');

  // Selected week key: e.g. "2026-09-28" (Monday date of the selected week)
  const [selectedWeek, setSelectedWeek] = useState(() => getWeekKey(new Date()));

  // Selected day for weekly plan
  const [selectedDay, setSelectedDay] = useState(() => {
    const dayIndex = new Date().getDay();
    const map = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
    return map[dayIndex] || 'mon';
  });

  // Multi-week assignments for individual athletes en memoria (nutrido desde Supabase)
  const [weeklyAthletePlans, setWeeklyAthletePlans] = useState({});

  // Multi-week assignments for general Box Competitors programming en memoria
  const [boxWeeklySchedule, setBoxWeeklySchedule] = useState({});

  // Multi-week assignments for Groups (Turnos/Grupos horarios)
  const [weeklyGroupPlans, setWeeklyGroupPlans] = useState({});

  // Selected athlete in Admin Plan Manager (default: 'user-athlete-1')
  const [managingAthleteId, setManagingAthleteId] = useState('user-athlete-1');

  // Workouts database en memoria (vacío hasta autenticar y resolver perfil)
  const [workouts, setWorkouts] = useState([]);

  // PRs (Personal Records) en memoria
  const [prs, setPrs] = useState(INITIAL_PRS);

  // Daily performance logs en memoria
  const [performanceLogs, setPerformanceLogs] = useState([]);

  // Completed exercises checklist state en memoria
  const [completedExercises, setCompletedExercises] = useState({});

  // Currently opened workout detail (con guard estricto por perfil)
  const [activeWorkoutDetail, setActiveWorkoutDetailState] = useState(null);
  const setActiveWorkoutDetail = useCallback((workout) => {
    if (!workout) {
      setActiveWorkoutDetailState(null);
      return;
    }
    if (!canProfileViewWorkout(userProfileType, workout)) {
      safeLogger.warn('Acceso denegado: el entrenamiento no corresponde a la visibilidad del perfil activo.');
      setActiveWorkoutDetailState(null);
      return;
    }
    setActiveWorkoutDetailState(workout);
  }, [userProfileType]);

  // Readiness / RPE Daily check-in logs
  const getTodayKey = () => formatLocalDate(new Date());

  // Readiness / RPE Daily check-in logs (cargado de forma aislada y privada por cada atleta)
  const [readinessLogs, setReadinessLogs] = useState({});

  // Deload mode flag for active user
  const [isDeloadMode, setIsDeloadMode] = useState(false);

  // Global Modals State
  const [isPercentageCalcOpen, setIsPercentageCalcOpen] = useState(false);
  const [percentageCalcPreset, setPercentageCalcPreset] = useState({});

  const [isStoryModalOpen, setIsStoryModalOpen] = useState(false);
  const [storyWorkoutData, setStoryWorkoutData] = useState({});

  const [isReadinessModalOpen, setIsReadinessModalOpen] = useState(false);

  const openPercentageCalc = (preset = {}) => {
    setPercentageCalcPreset(preset);
    setIsPercentageCalcOpen(true);
  };

  const closePercentageCalc = () => {
    setIsPercentageCalcOpen(false);
  };

  const openStoryModal = (workoutData = {}) => {
    setStoryWorkoutData(workoutData);
    setIsStoryModalOpen(true);
  };

  const closeStoryModal = () => {
    setIsStoryModalOpen(false);
  };

  const openReadinessModal = useCallback(() => {
    setIsReadinessModalOpen(true);
  }, []);

  const closeReadinessModal = useCallback(() => {
    setIsReadinessModalOpen(false);
  }, []);

  const saveDailyReadiness = (userId, data) => {
    const today = getTodayKey();
    const key = `${today}_${userId}`;
    const entry = {
      userId,
      athleteId: userId,
      date: today,
      ...data,
      loggedAt: new Intl.DateTimeFormat('es-ES', { hour: '2-digit', minute: '2-digit' }).format(new Date())
    };

    setReadinessLogs(prev => ({ ...prev, [key]: entry }));

    // Solo persistir en Supabase si no estamos en previsualización de Coach
    if (isSupabaseConfigured && !currentUser?.isPreviewMode) {
      upsertReadinessLogInSupabase(key, entry);
    }

    if (data.deloadMode !== undefined) {
      setIsDeloadMode(data.deloadMode);
    }
  };

  const getTodayReadiness = (userId) => {
    if (!userId) return null;
    const today = getTodayKey();
    return readinessLogs[`${today}_${userId}`] || null;
  };

  const getAthleteReadinessHistory = (userId) => {
    if (!userId) return [];
    return Object.values(readinessLogs)
      .filter(entry => entry.userId === userId)
      .sort((a, b) => (a.date || '').localeCompare(b.date || ''));
  };

  const toggleDeloadMode = (userId) => {
    const today = getTodayKey();
    const key = `${today}_${userId}`;
    const current = readinessLogs[key];
    const newDeload = !isDeloadMode;
    setIsDeloadMode(newDeload);

    if (current) {
      saveDailyReadiness(userId, { ...current, deloadMode: newDeload });
    }
  };

  const resetTodayReadiness = (userId) => {
    if (!userId) return;
    const today = getTodayKey();
    const key = `${today}_${userId}`;
    setReadinessLogs(prev => {
      const updated = { ...prev };
      delete updated[key];
      return updated;
    });
    setIsDeloadMode(false);
  };

  // Custom logo URL en memoria
  const [customLogoUrl, setCustomLogoUrl] = useState(null);

  // Restablecer estado al cambiar de usuario o cerrar sesión (Prevención de fuga de datos en dispositivos compartidos - M4)
  const [prevLoggedUserId, setPrevLoggedUserId] = useState(currentUser?.id);
  if (currentUser?.id !== prevLoggedUserId) {
    setPrevLoggedUserId(currentUser?.id);
    setActiveZone('dashboard');
    setActiveWorkoutDetailState(null);
    setCompletedExercises({});
    setPrs([]);
    setPerformanceLogs([]);
    setReadinessLogs({});
    setWeeklyAthletePlans({});
    setWeeklyGroupPlans({});
    setBoxWeeklySchedule({});
    setWorkouts([]);
    setIsDeloadMode(false);
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.removeItem('weekly_group_plans');
      }
    } catch {
      // Ignorar errores de almacenamiento
    }
  }

  // Cargar datos privados y rutinas filtradas por perfil ÚNICAMENTE cuando está autenticado
  const currentUserId = currentUser?.id;
  const isCoach = currentUser?.role === 'admin' && !currentUser?.isPreviewMode;
  useEffect(() => {
    if (!currentUserId || !userProfileType) {
      setWorkouts([]);
      setBoxWeeklySchedule({});
      return;
    }

    let cancelled = false;

    if (!isSupabaseConfigured) {
      setWorkouts(filterWorkoutsByProfile(INITIAL_WORKOUTS, userProfileType));
      return () => {
        cancelled = true;
      };
    }

    fetchWorkoutsFromSupabase(userProfileType).then(remoteWorkouts => {
      if (cancelled) return;
      if (Array.isArray(remoteWorkouts)) {
        setWorkouts(remoteWorkouts);
      }
    });

    if (userProfileType === 'admin' || userProfileType === 'competidor') {
      fetchBoxScheduleFromSupabase().then(remoteSchedule => {
        if (cancelled) return;
        if (remoteSchedule && Object.keys(remoteSchedule).length > 0) {
          setBoxWeeklySchedule(remoteSchedule);
        }
      });
    } else {
      setBoxWeeklySchedule({});
    }

    // Si es Coach carga planes de todos los alumnos; si es atleta acota a su ID
    fetchWeeklyPlansFromSupabase(isCoach ? null : currentUserId).then(remotePlans => {
      if (cancelled) return;
      if (remotePlans && Object.keys(remotePlans).length > 0) {
        setWeeklyAthletePlans(remotePlans);
      }
    });

    // Minimización RGPD Art. 9: Los atletas solo descargan su propio historial de fatiga y salud
    fetchReadinessLogsFromSupabase(isCoach ? null : currentUserId).then(remoteReadiness => {
      if (cancelled) return;
      if (remoteReadiness && Object.keys(remoteReadiness).length > 0) {
        setReadinessLogs(prev => ({ ...prev, ...remoteReadiness }));
      }
    });

    fetchCompletedExercisesFromSupabase(currentUserId).then(remoteExercises => {
      if (cancelled) return;
      if (remoteExercises) {
        setCompletedExercises(remoteExercises);
      }
    });

    fetchPrsFromSupabase(currentUserId).then(remotePrs => {
      if (cancelled) return;
      if (remotePrs) {
        setPrs(remotePrs);
      }
    });

    fetchPerformanceLogsFromSupabase(currentUserId).then(remoteLogs => {
      if (cancelled) return;
      if (remoteLogs) {
        setPerformanceLogs(remoteLogs);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [currentUserId, isCoach, userProfileType]);

  // Toggle exercise checkbox y sincronizar en Supabase (sin localStorage)
  const toggleExercise = (key) => {
    setCompletedExercises(prev => {
      const nextVal = !prev[key];
      const updated = { ...prev, [key]: nextVal };
      if (isSupabaseConfigured && currentUser?.id && !currentUser?.isPreviewMode) {
        upsertCompletedExerciseInSupabase(currentUser.id, key, nextVal);
      }
      return updated;
    });
  };

  const celebrateCompletion = () => {
    confetti({
      particleCount: 85,
      spread: 75,
      origin: { y: 0.6 },
      colors: ['#ff2d78', '#a855f7', '#ffffff']
    });
  };

  // Add new workout (exclusivo Head Coach)
  const isCoachAdmin = currentUser?.role === 'admin' && !currentUser?.isPreviewMode;

  const addWorkout = (workoutData) => {
    if (!isCoachAdmin) {
      safeLogger.warn('Violación de autorización: Solo el Head Coach puede añadir rutinas al catálogo.');
      return;
    }
    setWorkouts(prev => [workoutData, ...prev]);
    if (isSupabaseConfigured) {
      upsertWorkoutInSupabase(workoutData);
    }
  };

  // Update existing workout (exclusivo Head Coach)
  const updateWorkout = (id, updatedData) => {
    if (!isCoachAdmin) {
      safeLogger.warn('Violación de autorización: Solo el Head Coach puede editar rutinas del catálogo.');
      return;
    }
    setWorkouts(prev => {
      const next = prev.map(w => w.id === id ? { ...w, ...updatedData } : w);
      if (isSupabaseConfigured) {
        const item = next.find(w => w.id === id);
        if (item) upsertWorkoutInSupabase(item);
      }
      return next;
    });
    if (activeWorkoutDetail && activeWorkoutDetail.id === id) {
      const mergedDetail = { ...activeWorkoutDetail, ...updatedData };
      if (canProfileViewWorkout(userProfileType, mergedDetail)) {
        setActiveWorkoutDetailState(mergedDetail);
      } else {
        setActiveWorkoutDetailState(null);
      }
    }
  };

  // Delete workout (exclusivo Head Coach)
  const deleteWorkout = (id) => {
    if (!isCoachAdmin) {
      safeLogger.warn('Violación de autorización: Solo el Head Coach puede eliminar rutinas del catálogo.');
      return;
    }
    setWorkouts(prev => prev.filter(w => w.id !== id));
    if (activeWorkoutDetail && activeWorkoutDetail.id === id) {
      setActiveWorkoutDetailState(null);
    }
    if (isSupabaseConfigured) {
      deleteWorkoutFromSupabase(id);
    }
  };

  // Asignar rutina a un alumno para un día y semana específicos (exclusivo Head Coach)
  const assignWorkoutToAthleteDay = (athleteId, dayId, workoutId, weekKey = selectedWeek) => {
    if (!isCoachAdmin) {
      safeLogger.warn('Violación de autorización: Solo el Head Coach puede programar rutinas para alumnos.');
      return;
    }
    if (workoutId) {
      const targetWorkout = workouts.find(w => w.id === workoutId);
      const targetAthlete = Array.isArray(athletes) ? athletes.find(a => a.id === athleteId) : null;
      if (targetWorkout && targetAthlete) {
        const targetProfile = resolveUserProfileType(targetAthlete);
        if (targetProfile && targetProfile !== 'admin' && !canProfileViewWorkout(targetProfile, targetWorkout)) {
          safeLogger.warn('Asignación bloqueada: el entrenamiento no es compatible con la visibilidad del atleta.');
          return;
        }
      }
    }
    setWeeklyAthletePlans(prev => {
      const athleteWeeks = prev[athleteId] || {};
      const targetWeek = athleteWeeks[weekKey] || {};
      return {
        ...prev,
        [athleteId]: {
          ...athleteWeeks,
          [weekKey]: {
            ...targetWeek,
            [dayId]: workoutId
          }
        }
      };
    });
    if (isSupabaseConfigured) {
      saveWeeklyPlanInSupabase(athleteId, weekKey, dayId, workoutId);
    }
  };

  // Copiar la programación de una semana entera de un alumno a otra semana (exclusivo Head Coach)
  const copyAthleteWeekPlan = (athleteId, fromWeekKey, toWeekKey) => {
    if (!isCoachAdmin) {
      safeLogger.warn('Violación de autorización: Solo el Head Coach puede duplicar semanas de entrenamiento.');
      return;
    }
    setWeeklyAthletePlans(prev => {
      const athleteWeeks = prev[athleteId] || {};
      const sourcePlan = athleteWeeks[fromWeekKey] || (!isSupabaseConfigured ? INITIAL_ATHLETE_PLANS[athleteId] : null) || {};
      if (isSupabaseConfigured) {
        Object.entries(sourcePlan).forEach(([dId, wId]) => {
          saveWeeklyPlanInSupabase(athleteId, toWeekKey, dId, wId || null);
        });
      }
      return {
        ...prev,
        [athleteId]: {
          ...athleteWeeks,
          [toWeekKey]: { ...sourcePlan }
        }
      };
    });
    celebrateCompletion();
  };

  // Asignar rutina a un GRUPO completo (y a los alumnos compatibles de ese grupo) para un día y semana específicos
  const assignWorkoutToGroupDay = (groupId, athleteIds = [], dayId, workoutId, weekKey = selectedWeek) => {
    if (!isCoachAdmin) {
      safeLogger.warn('Violación de autorización: Solo el Head Coach puede programar rutinas por grupo.');
      return;
    }
    if (!groupId) return;

    const targetWorkout = workoutId ? workouts.find(w => w.id === workoutId) : null;
    const compatibleAthleteIds = Array.isArray(athleteIds)
      ? athleteIds.filter(athId => {
          if (!targetWorkout) return true;
          const ath = Array.isArray(athletes) ? athletes.find(a => a.id === athId) : null;
          if (!ath) return true;
          const profile = resolveUserProfileType(ath);
          return !profile || profile === 'admin' || canProfileViewWorkout(profile, targetWorkout);
        })
      : [];

    if (workoutId && Array.isArray(athleteIds) && athleteIds.length > 0 && compatibleAthleteIds.length === 0) {
      safeLogger.warn('Asignación grupal bloqueada: ningún integrante del grupo es compatible con la visibilidad de esta rutina.');
      return;
    }

    setWeeklyGroupPlans(prev => {
      const groupWeeks = prev[groupId] || {};
      const targetWeek = groupWeeks[weekKey] || {};
      const next = {
        ...prev,
        [groupId]: {
          ...groupWeeks,
          [weekKey]: {
            ...targetWeek,
            [dayId]: workoutId
          }
        }
      };
      try {
        if (typeof localStorage !== 'undefined') {
          localStorage.setItem('weekly_group_plans', JSON.stringify(next));
        }
      } catch {
        // Ignorar errores de cuota
      }
      return next;
    });

    if (compatibleAthleteIds.length > 0) {
      setWeeklyAthletePlans(prev => {
        const next = { ...prev };
        compatibleAthleteIds.forEach(athId => {
          const athWeeks = next[athId] || {};
          const athTargetWeek = athWeeks[weekKey] || {};
          next[athId] = {
            ...athWeeks,
            [weekKey]: {
              ...athTargetWeek,
              [dayId]: workoutId
            }
          };
        });
        return next;
      });

      if (isSupabaseConfigured) {
        compatibleAthleteIds.forEach(athId => {
          saveWeeklyPlanInSupabase(athId, weekKey, dayId, workoutId);
        });
      }
    }
  };

  // Copiar la programación de una semana entera de un GRUPO a otra semana (y replicarla en sus alumnos)
  const copyGroupWeekPlan = (groupId, athleteIds = [], fromWeekKey, toWeekKey) => {
    if (!isCoachAdmin || !groupId) return;

    const firstAthId = athleteIds[0];
    const fallbackPlan = firstAthId ? (weeklyAthletePlans[firstAthId]?.[fromWeekKey] || {}) : {};
    const sourcePlan = weeklyGroupPlans[groupId]?.[fromWeekKey] || fallbackPlan;

    setWeeklyGroupPlans(prev => {
      const groupWeeks = prev[groupId] || {};
      const next = {
        ...prev,
        [groupId]: {
          ...groupWeeks,
          [toWeekKey]: { ...sourcePlan }
        }
      };
      try {
        if (typeof localStorage !== 'undefined') {
          localStorage.setItem('weekly_group_plans', JSON.stringify(next));
        }
      } catch {
        // Ignorar errores de cuota
      }
      return next;
    });

    if (Array.isArray(athleteIds) && athleteIds.length > 0) {
      setWeeklyAthletePlans(prev => {
        const next = { ...prev };
        athleteIds.forEach(athId => {
          const athWeeks = next[athId] || {};
          next[athId] = {
            ...athWeeks,
            [toWeekKey]: { ...sourcePlan }
          };
        });
        return next;
      });

      if (isSupabaseConfigured) {
        athleteIds.forEach(athId => {
          Object.entries(sourcePlan).forEach(([dId, wId]) => {
            saveWeeklyPlanInSupabase(athId, toWeekKey, dId, wId || null);
          });
        });
      }
    }
    celebrateCompletion();
  };

  // Replicar la semana actual de un alumno concreto a todo su grupo horario
  const applyAthleteWeekToGroup = (sourceAthleteId, groupId, targetAthleteIds = [], weekKey = selectedWeek) => {
    if (!isCoachAdmin || !sourceAthleteId || !groupId) return;
    const sourcePlan = weeklyAthletePlans[sourceAthleteId]?.[weekKey] || (!isSupabaseConfigured ? INITIAL_ATHLETE_PLANS[sourceAthleteId] : null) || {};

    setWeeklyGroupPlans(prev => {
      const groupWeeks = prev[groupId] || {};
      const next = {
        ...prev,
        [groupId]: {
          ...groupWeeks,
          [weekKey]: { ...sourcePlan }
        }
      };
      try {
        if (typeof localStorage !== 'undefined') {
          localStorage.setItem('weekly_group_plans', JSON.stringify(next));
        }
      } catch {
        // Ignorar errores de cuota
      }
      return next;
    });

    if (Array.isArray(targetAthleteIds) && targetAthleteIds.length > 0) {
      setWeeklyAthletePlans(prev => {
        const next = { ...prev };
        targetAthleteIds.forEach(athId => {
          const athWeeks = next[athId] || {};
          next[athId] = {
            ...athWeeks,
            [weekKey]: { ...sourcePlan }
          };
        });
        return next;
      });

      if (isSupabaseConfigured) {
        targetAthleteIds.forEach(athId => {
          Object.entries(sourcePlan).forEach(([dId, wId]) => {
            saveWeeklyPlanInSupabase(athId, weekKey, dId, wId || null);
          });
        });
      }
    }
    celebrateCompletion();
  };

  // Asignar rutina a la programación general del Box (Competidores) para un día y semana específicos (exclusivo Head Coach)
  const assignBoxWorkoutToDay = (dayId, workoutId, weekKey = selectedWeek) => {
    if (!isCoachAdmin) {
      safeLogger.warn('Violación de autorización: Solo el Head Coach puede programar la pizarra de Competitors.');
      return;
    }
    if (workoutId) {
      const targetWorkout = workouts.find(w => w.id === workoutId);
      if (targetWorkout && !isWorkoutVisibleInZone(targetWorkout, 'competitors')) {
        safeLogger.warn('Asignación bloqueada: solo rutinas competidor o ambos pueden programarse en Competidores.');
        return;
      }
    }
    setBoxWeeklySchedule(prev => {
      const targetWeek = prev[weekKey] || {};
      return {
        ...prev,
        [weekKey]: {
          ...targetWeek,
          [dayId]: workoutId
        }
      };
    });
    if (isSupabaseConfigured) {
      saveBoxScheduleInSupabase(weekKey, dayId, workoutId);
    }
  };

  // Copiar la programación de competidores de una semana a otra (exclusivo Head Coach)
  const copyBoxWeekPlan = (fromWeekKey, toWeekKey) => {
    if (!isCoachAdmin) {
      safeLogger.warn('Violación de autorización: Solo el Head Coach puede duplicar la programación del Box.');
      return;
    }
    setBoxWeeklySchedule(prev => {
      const sourceWeek = prev[fromWeekKey] || {};
      const populated = { ...sourceWeek };
      // Si la semana origen usaba rutinas por defecto, extraer sus IDs
      ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'].forEach(d => {
        if (!populated[d]) {
          const def = competitorWorkouts.find(w => w.dayId === d);
          if (def) populated[d] = def.id;
        }
      });
      return {
        ...prev,
        [toWeekKey]: { ...populated }
      };
    });
    celebrateCompletion();
  };

  // Add PR con ID criptoseguro
  const addPr = (newPr) => {
    const item = {
      id: generateSecureId('pr'),
      date: new Date().toLocaleDateString('es-ES'),
      ...newPr
    };
    setPrs(prev => [item, ...prev]);
    if (isSupabaseConfigured && currentUser?.id && !currentUser?.isPreviewMode) {
      upsertPrInSupabase(item, currentUser.id);
    }
    celebrateCompletion();
  };

  // Delete PR
  const deletePr = (id) => {
    if (currentUser?.isPreviewMode) return;
    setPrs(prev => prev.filter(p => p.id !== id));
    if (isSupabaseConfigured) {
      deletePrFromSupabase(id);
    }
  };

  // Add Performance Log con ID criptoseguro y fecha ISO
  const addPerformanceLog = (logData) => {
    const newLog = {
      id: generateSecureId('log'),
      userId: currentUser?.id || 'anonymous',
      athlete_id: currentUser?.id || null,
      date: new Date().toISOString(),
      ...logData
    };
    setPerformanceLogs(prev => [newLog, ...prev]);
    if (isSupabaseConfigured && currentUser?.id && !currentUser?.isPreviewMode) {
      upsertPerformanceLogInSupabase(newLog, currentUser.id);
    }
    celebrateCompletion();
    return newLog;
  };

  // Delete Performance Log
  const deletePerformanceLog = (id) => {
    if (currentUser?.isPreviewMode) return;
    setPerformanceLogs(prev => prev.filter(l => l.id !== id));
    if (isSupabaseConfigured) {
      deletePerformanceLogFromSupabase(id);
    }
  };

  // Update custom logo (en memoria)
  const updateCustomLogo = (dataUrl) => {
    setCustomLogoUrl(dataUrl);
  };

  // Reset to default workouts and plans (exclusivo Head Coach)
  const resetToDefaults = () => {
    if (!isCoachAdmin) {
      safeLogger.warn('Violación de autorización: Solo el Head Coach puede restablecer datos por defecto.');
      return;
    }
    setWorkouts(filterWorkoutsByProfile(INITIAL_WORKOUTS, userProfileType));
    setWeeklyAthletePlans({});
    setBoxWeeklySchedule({});
    setPrs(INITIAL_PRS);
    setPerformanceLogs([]);
    setCompletedExercises({});
  };

  // Active athlete id
  const activeAthleteId = currentUser?.role === 'athlete' 
    ? currentUser.id 
    : managingAthleteId;

  // Plan del atleta activo para la semana seleccionada
  const currentAthletePlan = (weeklyAthletePlans[activeAthleteId] && weeklyAthletePlans[activeAthleteId][selectedWeek]) 
    || (!isSupabaseConfigured ? INITIAL_ATHLETE_PLANS[activeAthleteId] : null)
    || {};

  const assignedWorkoutIdForSelectedDay = currentAthletePlan[selectedDay];

  // Rutinas filtradas estrictamente según perfil activo (competidor vs gimnasio vs admin)
  const visibleWorkouts = useMemo(
    () => filterWorkoutsByProfile(workouts, userProfileType),
    [workouts, userProfileType]
  );

  // Workouts for Traditional Gym ('gimnasio' | 'ambos')
  const traditionalWorkouts = useMemo(
    () => visibleWorkouts.filter(w => isWorkoutVisibleInZone(w, 'traditional')),
    [visibleWorkouts]
  );

  // Filtered workouts in traditional gym based on viewMode
  const filteredTraditionalWorkouts = traditionalWorkouts.filter(w => {
    if (viewMode === 'coach_plan') {
      return w.id === assignedWorkoutIdForSelectedDay;
    } else {
      // Muscle groups mode
      if (selectedMuscleGroup === 'all') return true;
      return w.muscleGroup === selectedMuscleGroup;
    }
  });

  // Workouts for Competitors zone ('competidor' | 'ambos')
  const competitorWorkouts = useMemo(
    () => visibleWorkouts.filter(w => isWorkoutVisibleInZone(w, 'competitors')),
    [visibleWorkouts]
  );

  // Competitor workout for the currently selected week and day (buscado exclusivamente en competitorWorkouts)
  const scheduledCompetitorWorkoutId = boxWeeklySchedule[selectedWeek]?.[selectedDay];
  const competitorDayWorkout = scheduledCompetitorWorkoutId 
    ? (competitorWorkouts.find(w => w.id === scheduledCompetitorWorkoutId) || null)
    : (competitorWorkouts.find(w => w.dayId === selectedDay) || null);

  return (
    <WorkoutContext.Provider value={{
      activeZone,
      setActiveZone,
      userProfileType,
      viewMode,
      setViewMode,
      selectedMuscleGroup,
      setSelectedMuscleGroup,
      selectedWeek,
      setSelectedWeek,
      selectedDay,
      setSelectedDay,
      athletePlans: currentAthletePlan,
      weeklyAthletePlans,
      weeklyGroupPlans,
      boxWeeklySchedule,
      assignWorkoutToAthleteDay,
      copyAthleteWeekPlan,
      assignWorkoutToGroupDay,
      copyGroupWeekPlan,
      applyAthleteWeekToGroup,
      assignBoxWorkoutToDay,
      copyBoxWeekPlan,
      managingAthleteId,
      setManagingAthleteId,
      activeAthleteId,
      workouts: visibleWorkouts,
      traditionalWorkouts,
      filteredTraditionalWorkouts,
      competitorWorkouts,
      competitorDayWorkout,
      completedExercises,
      toggleExercise,
      celebrateCompletion,
      addWorkout,
      updateWorkout,
      deleteWorkout,
      prs,
      addPr,
      deletePr,
      performanceLogs,
      addPerformanceLog,
      deletePerformanceLog,
      activeWorkoutDetail,
      setActiveWorkoutDetail,
      customLogoUrl,
      updateCustomLogo,
      resetToDefaults,
      // Supabase Cloud helpers
      isSupabaseConfigured,
      testSupabaseConnection,
      syncSeedDataToSupabase,
      // Readiness / RPE Daily check-in
      readinessLogs,
      saveDailyReadiness,
      getTodayReadiness,
      resetTodayReadiness,
      getAthleteReadinessHistory,
      isDeloadMode,
      toggleDeloadMode,
      // Global Modals
      isPercentageCalcOpen,
      percentageCalcPreset,
      openPercentageCalc,
      closePercentageCalc,
      isStoryModalOpen,
      storyWorkoutData,
      openStoryModal,
      closeStoryModal,
      isReadinessModalOpen,
      openReadinessModal,
      closeReadinessModal
    }}>
      {children}
    </WorkoutContext.Provider>
  );
}

export function useWorkouts() {
  const ctx = useContext(WorkoutContext);
  if (!ctx) throw new Error('useWorkouts must be used within a WorkoutProvider');
  return ctx;
}
