import {
  AthletePayloadSchema,
  GymRegistrationSchema,
  CompetitorOnboardingSchema,
  PrPayloadSchema,
  PerformanceLogPayloadSchema,
  ReadinessLogPayloadSchema,
  WorkoutPayloadSchema,
  CompletedExercisePayloadSchema,
  UserConsentsPayloadSchema,
  PlanPayloadSchema,
  SubscriptionPayloadSchema,
  GroupPayloadSchema
} from './schemas';
import { deriveZoneFromVisibility } from './workoutVisibility';
import { clampInt } from './timerLogic';

export const UUID_V4_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isValidUuid(val) {
  return typeof val === 'string' && UUID_V4_REGEX.test(val);
}

/**
 * Sanitiza texto eliminando caracteres de control y acotando longitud
 */
export function sanitizeText(input, maxLength = 255) {
  if (input === null || input === undefined) return '';
  if (typeof input !== 'string') input = String(input);
  // Filtrar caracteres de control no imprimibles (manteniendo saltos de línea y tabuladores)
  const cleaned = Array.from(input)
    .filter(char => {
      const code = char.charCodeAt(0);
      return (code >= 32 && code !== 127) || code === 10 || code === 13 || code === 9;
    })
    .join('');

  return cleaned.trim().slice(0, maxLength);
}

/**
 * Generador criptográficamente seguro de contraseñas temporales con alta entropía
 */
export function generateSecureTemporaryPassword(length = 16) {
  const charset = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@#$%&*';
  const cryptoApi = globalThis.crypto;
  if (!cryptoApi || typeof cryptoApi.getRandomValues !== 'function') {
    throw new Error('Generador criptográfico CSPRNG no disponible en este entorno.');
  }
  const array = new Uint8Array(length);
  cryptoApi.getRandomValues(array);

  let password = '';
  for (let i = 0; i < length; i++) {
    password += charset[array[i] % charset.length];
  }
  return password;
}

/**
 * Genera un UUID v4 seguro
 */
export function generateSecureId(prefix = '') {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    const uuid = crypto.randomUUID();
    return prefix ? `${prefix}_${uuid}` : uuid;
  }
  // Fallback con crypto.getRandomValues
  const rnd = new Uint8Array(16);
  if (typeof window !== 'undefined' && window.crypto) {
    window.crypto.getRandomValues(rnd);
  }
  rnd[6] = (rnd[6] & 0x0f) | 0x40;
  rnd[8] = (rnd[8] & 0x3f) | 0x80;
  const hex = Array.from(rnd, b => b.toString(16).padStart(2, '0')).join('');
  const uuid = `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  return prefix ? `${prefix}_${uuid}` : uuid;
}

/**
 * Formatea errores internos de base de datos/red en mensajes amigables y seguros para el usuario
 * Aplica whitelist estricta para evitar que trazas internas o detalles de DB se filtren al usuario
 */
export function formatSafeErrorMessage(err, fallback = 'Ha ocurrido un error inesperado. Por favor, inténtalo de nuevo.') {
  if (!err) return fallback;
  const msg = typeof err === 'string' ? err : (err.message || '');
  const code = typeof err === 'object' ? String(err.code || err.name || '') : '';
  const reasons = typeof err === 'object' && Array.isArray(err.reasons) ? err.reasons : [];

  if (msg.includes('Invalid login credentials') || code === 'invalid_credentials') {
    return 'Correo electrónico o contraseña incorrectos.';
  }
  if (msg.includes('Email not confirmed') || code === 'email_not_confirmed') {
    return 'Debes confirmar tu correo electrónico antes de iniciar sesión.';
  }
  if (msg.includes('Too many requests') || msg.includes('rate limit') || code === 'over_request_rate_limit') {
    return 'Demasiados intentos erróneos. Por favor, espera unos minutos por seguridad.';
  }
  if (msg.includes('User already registered') || code === 'user_already_exists' || code === 'email_exists') {
    return 'Ya existe una cuenta registrada con este correo electrónico.';
  }
  if (
    code === 'weak_password' ||
    msg.includes('weak_password') ||
    msg.includes('known to be weak') ||
    msg.includes('should contain at least') ||
    msg.includes('easy to guess')
  ) {
    if (reasons.includes('pwned') || msg.includes('known to be weak')) {
      return 'Esta contraseña aparece en filtraciones públicas y no es segura. Elige otra combinación distinta.';
    }
    return 'La contraseña es demasiado débil: usa al menos 8 caracteres combinando mayúsculas, minúsculas y números.';
  }
  if (msg.includes('Password should be at least')) {
    return 'La contraseña debe tener al menos 8 caracteres.';
  }
  if (code === 'same_password' || msg.includes('same_password') || msg.includes('different from the old password')) {
    return 'La nueva contraseña debe ser diferente a la anterior.';
  }
  if (
    code === 'session_not_found' ||
    code === 'AuthSessionMissingError' ||
    code === 'bad_jwt' ||
    msg.includes('Auth session missing')
  ) {
    return 'Tu sesión del enlace de invitación ha caducado. Abre de nuevo el enlace de tu correo o solicita uno nuevo a tu coach.';
  }
  if (code === 'reauthentication_needed' || /reauthentication/i.test(msg)) {
    return 'Por seguridad, vuelve a abrir el enlace de invitación de tu correo para establecer tu contraseña.';
  }
  if (msg.includes('row-level security') || msg.includes('permission denied')) {
    return 'No dispones de permisos suficientes para realizar esta operación.';
  }
  if (msg.includes('duplicate key') || msg.includes('unique constraint')) {
    return 'Ya existe un registro con estos datos identificativos.';
  }
  if (msg.includes('violates foreign key')) {
    return 'La operación hace referencia a un registro que no existe.';
  }

  // Whitelist estricta: si no es un error controlado y conocido, devolver fallback genérico
  return fallback;
}

/**
 * Escapado preventivo XSS para strings que puedan procesarse o exportarse
 */
export function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  if (typeof str !== 'string') str = String(str);
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

/**
 * Logger seguro que silencia trazas técnicas sensibles de base de datos en producción
 */
export const safeLogger = {
  error: (...args) => {
    if (typeof import.meta !== 'undefined' && import.meta.env?.DEV) {
      console.error(...args);
    }
  },
  warn: (...args) => {
    if (typeof import.meta !== 'undefined' && import.meta.env?.DEV) {
      console.warn(...args);
    }
  },
  log: (...args) => {
    if (typeof import.meta !== 'undefined' && import.meta.env?.DEV) {
      console.log(...args);
    }
  }
};

/**
 * Validador para marcas personales (PRs)
 */
/**
 * Validador para marcas personales (PRs) con Zod
 */
export function validatePrPayload(pr, athleteId) {
  const targetAthleteId = pr.athlete_id || athleteId;
  const raw = {
    id: pr.id ? sanitizeText(pr.id, 64) : generateSecureId('pr'),
    athlete_id: targetAthleteId,
    exercise: pr.exercise,
    weight: pr.weight,
    date: pr.date || new Date().toISOString().split('T')[0],
    category: pr.category || 'General',
    zone: ['traditional', 'competitors'].includes(pr.zone) ? pr.zone : 'traditional',
    notes: pr.notes || null
  };

  const parsed = PrPayloadSchema.safeParse(raw);
  if (!parsed.success) {
    const errorMsg = parsed.error.issues[0]?.message || 'Datos de PR no válidos.';
    throw new Error(errorMsg);
  }
  return parsed.data;
}

/**
 * Validador para registros diarios de rendimiento (Performance Logs) con Zod
 */
export function validatePerformanceLogPayload(log, athleteId) {
  const targetAthleteId = log.athlete_id || log.userId || athleteId;
  const raw = {
    id: log.id ? sanitizeText(log.id, 64) : generateSecureId('log'),
    athlete_id: targetAthleteId,
    zone: ['traditional', 'competitors'].includes(log.zone) ? log.zone : 'competitors',
    workout_id: log.workoutId || log.workout_id || null,
    exercise_name: log.exerciseName || log.exercise_name || 'Entrenamiento general',
    score_type: log.scoreType || log.score_type || 'weight',
    value: String(log.value ?? ''),
    rpe: log.rpe !== undefined && log.rpe !== null && log.rpe !== '' ? Number(log.rpe) : null,
    notes: log.notes || null,
    date: log.date || new Date().toISOString()
  };

  const parsed = PerformanceLogPayloadSchema.safeParse(raw);
  if (!parsed.success) {
    const errorMsg = parsed.error.issues[0]?.message || 'Datos de registro de rendimiento no válidos.';
    throw new Error(errorMsg);
  }
  return parsed.data;
}

/**
 * Validador para check-in de fatiga y salud (Readiness Logs - RGPD Art. 9) con Zod
 */
export function validateReadinessLogPayload(key, log) {
  const athleteId = log.athlete_id || log.athleteId || log.userId;
  const cleanDate = sanitizeText(log.date || new Date().toISOString().split('T')[0], 30);
  const cleanKey = `${cleanDate}_${athleteId}`; // B3: ID canónico vinculado al atleta

  const raw = {
    id: cleanKey,
    athlete_id: athleteId,
    date: cleanDate,
    final_state: log.finalState || log.final_state || 'adequate',
    level: log.level || 'moderate',
    has_pain: Boolean(log.hasPain ?? log.has_pain),
    details: {
      sleep: Number(log.sleep) || 0,
      fatigue: Number(log.fatigue ?? log.soreness) || 0,
      energy: Number(log.energy) || 0,
      stress: Number(log.stress) || 0,
      prs: Number(log.prs) || 0,
      score: Number(log.score) || 0,
      scoreDisplay: String(log.scoreDisplay || ''),
      sleepHours: String(log.sleepHours || ''),
      sleepQualityText: String(log.sleepQualityText || ''),
      sorenessAreas: Array.isArray(log.sorenessAreas) ? log.sorenessAreas : [],
      painAreas: Array.isArray(log.painAreas) ? log.painAreas : [],
      painDescription: String(log.painDescription || log.notes || ''),
      headline: String(log.headline || ''),
      guidelines: Array.isArray(log.guidelines) ? log.guidelines : [],
      volumeReduction: String(log.volumeReduction || ''),
      deloadMode: Boolean(log.deloadMode),
      loggedAt: String(log.loggedAt || '')
    }
  };

  const parsed = ReadinessLogPayloadSchema.safeParse(raw);
  if (!parsed.success) {
    const errorMsg = parsed.error.issues[0]?.message || 'Datos de fatiga y recuperación no válidos.';
    throw new Error(errorMsg);
  }
  return parsed.data;
}

/**
 * Validador de esquema de rutinas (Workouts / WODs) con Zod
 */
export function validateWorkoutPayload(workout) {
  if (!workout || typeof workout !== 'object') {
    throw new Error('Datos de rutina inválidos.');
  }

  const rawSections = Array.isArray(workout.sections) ? workout.sections : [];
  const cleanSections = rawSections.slice(0, 20).map((sec, idx) => {
    const rawExercises = Array.isArray(sec.exercises) ? sec.exercises : [];
    const cleanExercises = rawExercises
      .filter(ex => ex && (ex.name || '').trim().length > 0)
      .slice(0, 30)
      .map(ex => ({
        name: ex.name,
        sets: ex.sets !== undefined ? ex.sets : (sec.blockType === 'iron_card' ? '' : '3 series'),
        reps: ex.reps !== undefined ? ex.reps : (sec.blockType === 'iron_card' ? '' : '10 reps'),
        rir: ex.rir || undefined,
        notes: ex.notes || '',
        rx: ex.rx || undefined
      }));

    return {
      name: sec.name || `BLOQUE ${idx + 1}`,
      subtitle: sec.subtitle || '',
      headerColor: sec.headerColor || '',
      duration: sec.duration || '15 min',
      blockType: sec.blockType || 'traditional',
      callout: sec.callout && (sec.callout.title || sec.callout.text)
        ? { title: sec.callout.title || '', text: sec.callout.text || '' }
        : null,
      groupTimer: sec.groupTimer && typeof sec.groupTimer === 'object' ? {
        seconds: clampInt(sec.groupTimer.seconds, 0, 3600, 60),
        minutes: sec.groupTimer.minutes !== undefined ? clampInt(sec.groupTimer.minutes, 0, 180, 12) : undefined,
        label: sec.groupTimer.label || 'Descanso',
        type: sec.groupTimer.type || 'rest',
        rounds: sec.groupTimer.rounds !== undefined ? clampInt(sec.groupTimer.rounds, 1, 99, 6) : undefined,
        intervalSeconds: sec.groupTimer.intervalSeconds !== undefined ? clampInt(sec.groupTimer.intervalSeconds, 5, 3600, 60) : undefined,
        emomIntervalMinutes: sec.groupTimer.emomIntervalMinutes !== undefined ? clampInt(sec.groupTimer.emomIntervalMinutes, 1, 60, 1) : undefined,
        tabataWorkSeconds: sec.groupTimer.tabataWorkSeconds !== undefined ? clampInt(sec.groupTimer.tabataWorkSeconds, 1, 600, 20) : undefined,
        tabataRestSeconds: sec.groupTimer.tabataRestSeconds !== undefined ? clampInt(sec.groupTimer.tabataRestSeconds, 0, 600, 10) : undefined,
        workSeconds: sec.groupTimer.workSeconds !== undefined ? clampInt(sec.groupTimer.workSeconds, 5, 3600, 40) : undefined,
        restSeconds: sec.groupTimer.restSeconds !== undefined ? clampInt(sec.groupTimer.restSeconds, 0, 3600, 20) : undefined
      } : { seconds: 60, label: 'Descanso 60s', type: 'rest' },
      exercises: cleanExercises
    };
  });

  const cleanVisibility = typeof workout.visibility === 'string'
    ? workout.visibility.trim()
    : workout.visibility;

  const hasExplicitZone =
    workout.zone !== undefined &&
    workout.zone !== null &&
    String(workout.zone).trim() !== '';

  const resolvedZone = hasExplicitZone
    ? String(workout.zone).trim()
    : (deriveZoneFromVisibility(cleanVisibility) ?? 'traditional');

  const rawTimerSettings = workout.timerSettings || workout.timer_settings || {};
  const cleanTimerSettings = rawTimerSettings && typeof rawTimerSettings === 'object'
    ? {
        ...rawTimerSettings,
        ...(rawTimerSettings.minutes !== undefined ? { minutes: clampInt(rawTimerSettings.minutes, 0, 180, 12) } : {}),
        ...(rawTimerSettings.seconds !== undefined ? { seconds: clampInt(rawTimerSettings.seconds, 0, 3600, 60) } : {}),
        ...(rawTimerSettings.intervalSeconds !== undefined ? { intervalSeconds: clampInt(rawTimerSettings.intervalSeconds, 0, 3600, 60) } : {}),
        ...(rawTimerSettings.rounds !== undefined ? { rounds: clampInt(rawTimerSettings.rounds, 1, 99, 6) } : {}),
        ...(rawTimerSettings.tabataWorkSeconds !== undefined ? { tabataWorkSeconds: clampInt(rawTimerSettings.tabataWorkSeconds, 1, 600, 20) } : {}),
        ...(rawTimerSettings.tabataRestSeconds !== undefined ? { tabataRestSeconds: clampInt(rawTimerSettings.tabataRestSeconds, 0, 600, 10) } : {}),
        ...(rawTimerSettings.workSeconds !== undefined ? { workSeconds: clampInt(rawTimerSettings.workSeconds, 5, 3600, 40) } : {}),
        ...(rawTimerSettings.restSeconds !== undefined ? { restSeconds: clampInt(rawTimerSettings.restSeconds, 0, 3600, 20) } : {}),
        ...(rawTimerSettings.emomIntervalMinutes !== undefined ? { emomIntervalMinutes: clampInt(rawTimerSettings.emomIntervalMinutes, 1, 60, 1) } : {})
      }
    : {};

  const raw = {
    id: workout.id ? sanitizeText(workout.id, 80) : generateSecureId('wod'),
    visibility: cleanVisibility,
    zone: resolvedZone,
    day_id: workout.dayId || workout.day_id || null,
    muscle_group: workout.muscleGroup || workout.muscle_group || null,
    title: workout.title,
    category: workout.category || 'gym',
    type: workout.type || 'GIMNASIO / MUSCULACIÓN',
    duration: workout.duration || '45 MIN',
    level: workout.level || 'Todos los niveles',
    description: workout.description || '',
    sections: cleanSections,
    view_mode: workout.viewMode || workout.view_mode || 'structured',
    classic_content: workout.classicContent !== undefined ? workout.classicContent : (workout.classic_content || ''),
    timer_settings: cleanTimerSettings,
    updated_at: new Date().toISOString()
  };

  const parsed = WorkoutPayloadSchema.safeParse(raw);
  if (!parsed.success) {
    const errorMsg = parsed.error.issues[0]?.message || 'Esquema de rutina no válido.';
    throw new Error(errorMsg);
  }
  return parsed.data;
}

/**
 * Validador y sanitizador para datos de perfil de atleta con Zod
 */
export function validateAthletePayload(athlete) {
  if (!athlete || !isValidUuid(athlete.id)) {
    throw new Error('Identificador de atleta no válido.');
  }

  const raw = {
    id: athlete.id,
    name: athlete.name,
    username: athlete.username || (athlete.email ? athlete.email.split('@')[0] : ''),
    email: athlete.email,
    role: athlete.role === 'admin' ? 'admin' : 'athlete',
    membership: athlete.membership || 'Fitness & Musculación General',
    access_zones: Array.isArray(athlete.accessZones || athlete.access_zones)
      ? (athlete.accessZones || athlete.access_zones).filter(z => ['competitors', 'traditional'].includes(z))
      : ['traditional'],
    avatar: athlete.avatar || 'AL',
    focus: athlete.focus || '',
    phone: athlete.phone || null,
    experience: athlete.experience || null,
    injuries: athlete.injuries || null,
    subscription_renewal_date: athlete.subscriptionRenewalDate || athlete.subscription_renewal_date || null,
    group_id: athlete.groupId || athlete.group_id || null,
    onboarding_completed: athlete.onboardingCompleted ?? athlete.onboarding_completed ?? true,
    billing_status: athlete.billingStatus || athlete.billing_status || 'active',
    trial_started_at: athlete.trialStartedAt || athlete.trial_started_at || null,
    trial_ends_at: athlete.trialEndsAt || athlete.trial_ends_at || null
  };

  const parsed = AthletePayloadSchema.safeParse(raw);
  if (!parsed.success) {
    const errorMsg = parsed.error.issues[0]?.message || 'Datos de atleta no válidos.';
    throw new Error(errorMsg);
  }
  return {
    ...parsed.data,
    updated_at: new Date().toISOString()
  };
}

/**
 * Validador de autorregistro en Gimnasio (Trial 15 días) con Zod
 */
export function validateGymRegistrationPayload(input) {
  const raw = {
    email: sanitizeText(input?.email || '', 150).toLowerCase(),
    password: String(input?.password || ''),
    name: sanitizeText(input?.name || '', 100),
    phone: sanitizeText(input?.phone || '', 30),
    experience: sanitizeText(input?.experience || 'Principiante (< 1 año)', 50),
    focus: sanitizeText(input?.focus || 'Hipertrofia & Fuerza', 100),
    acceptTerms: Boolean(input?.acceptTerms),
    healthReadinessConsent: Boolean(input?.healthReadinessConsent)
  };
  const parsed = GymRegistrationSchema.safeParse(raw);
  if (!parsed.success) {
    throw new Error(parsed.error.issues[0]?.message || 'Datos de registro no válidos.');
  }
  return parsed.data;
}

/**
 * Validador de onboarding obligatorio de Competidores con Zod
 */
export function validateCompetitorOnboardingPayload(input, { requirePassword = false } = {}) {
  const rawPassword = typeof input?.password === 'string' && input.password.length > 0 ? input.password : undefined;
  if (requirePassword && !rawPassword) {
    throw new Error('Debes crear una contraseña de acceso (mínimo 8 caracteres).');
  }
  const raw = {
    name: sanitizeText(input?.name || '', 100),
    phone: sanitizeText(input?.phone || '', 30),
    experience: sanitizeText(input?.experience || '', 50),
    focus: sanitizeText(input?.focus || '', 100),
    injuries: sanitizeText(input?.injuries || 'Ninguna', 200),
    password: rawPassword,
    acceptTerms: Boolean(input?.acceptTerms),
    healthReadinessConsent: Boolean(input?.healthReadinessConsent)
  };
  const parsed = CompetitorOnboardingSchema.safeParse(raw);
  if (!parsed.success) {
    throw new Error(parsed.error.issues[0]?.message || 'Completa todos tus datos personales correctamente.');
  }
  return parsed.data;
}

/**
 * Validador para grupos de alumnos con Zod
 */
export function validateGroupPayload(group) {
  if (!group || typeof group !== 'object') {
    throw new Error('Datos de grupo no válidos.');
  }

  const raw = {
    id: group.id ? sanitizeText(group.id, 80) : generateSecureId(),
    name: group.name,
    description: group.description || '',
    color: group.color || '#ff2d78',
    created_at: group.created_at || new Date().toISOString(),
    updated_at: new Date().toISOString()
  };

  const parsed = GroupPayloadSchema.safeParse(raw);
  if (!parsed.success) {
    const errorMsg = parsed.error.issues[0]?.message || 'Datos de grupo no válidos.';
    throw new Error(errorMsg);
  }
  return parsed.data;
}

/**
 * Validador para ejercicios completados con Zod
 */
export function validateCompletedExercisePayload(athleteId, exerciseKey, isCompleted) {
  if (!isValidUuid(athleteId)) {
    throw new Error('Identificador de atleta no válido.');
  }

  const cleanKey = sanitizeText(exerciseKey, 200);
  const raw = {
    id: `${athleteId}_${cleanKey}`,
    athlete_id: athleteId,
    exercise_key: cleanKey,
    completed: Boolean(isCompleted),
    updated_at: new Date().toISOString()
  };

  const parsed = CompletedExercisePayloadSchema.safeParse(raw);
  if (!parsed.success) {
    const errorMsg = parsed.error.issues[0]?.message || 'Datos de ejercicio completado no válidos.';
    throw new Error(errorMsg);
  }
  return parsed.data;
}

/**
 * Validador para consentimientos de usuario RGPD con Zod
 */
export function validateUserConsentsPayload(athleteId, consents) {
  if (!isValidUuid(athleteId)) {
    throw new Error('Identificador de atleta no válido.');
  }

  const raw = {
    athlete_id: athleteId,
    terms: consents?.terms ?? true,
    health_readiness: Boolean(consents?.health_readiness),
    leaderboard: Boolean(consents?.leaderboard),
    policy_version: sanitizeText(consents?.policyVersion || consents?.policy_version || 'v1.0_2026_ES', 50),
    updated_at: new Date().toISOString()
  };

  const parsed = UserConsentsPayloadSchema.safeParse(raw);
  if (!parsed.success) {
    const errorMsg = parsed.error.issues[0]?.message || 'Datos de consentimientos no válidos.';
    throw new Error(errorMsg);
  }
  return parsed.data;
}

/**
 * Validador para creación y edición de tarifas y planes
 */
export function validatePlanPayload(input) {
  const raw = {
    id: input.id ? sanitizeText(input.id, 80) : undefined,
    name: sanitizeText(input.name, 100),
    description: input.description ? sanitizeText(input.description, 500) : null,
    billing_type: input.billing_type === 'sessions' ? 'sessions' : 'time_based',
    price_cents: Number.isInteger(input.price_cents) ? input.price_cents : Math.round((Number(input.price) || 0) * 100),
    currency: sanitizeText(input.currency || 'EUR', 10),
    duration_days: parseInt(input.duration_days, 10) || 30,
    session_limit: input.billing_type === 'sessions' ? (parseInt(input.session_limit, 10) || null) : null,
    access_zones: Array.isArray(input.access_zones) && input.access_zones.length > 0 ? input.access_zones : ['traditional'],
    is_active: input.is_active !== undefined ? Boolean(input.is_active) : true,
    updated_at: new Date().toISOString()
  };

  const parsed = PlanPayloadSchema.safeParse(raw);
  if (!parsed.success) {
    const errorMsg = parsed.error.issues[0]?.message || 'Datos de tarifa no válidos.';
    throw new Error(errorMsg);
  }
  return parsed.data;
}

/**
 * Validador para suscripción / asignación de membresía a un atleta
 */
export function validateSubscriptionPayload(input) {
  if (!isValidUuid(input.athlete_id)) {
    throw new Error('Identificador de atleta no válido.');
  }

  const raw = {
    id: input.id ? sanitizeText(input.id, 80) : undefined,
    athlete_id: input.athlete_id,
    plan_id: sanitizeText(input.plan_id, 80),
    status: input.status || 'active',
    start_date: sanitizeText(input.start_date, 20),
    end_date: sanitizeText(input.end_date, 20),
    total_sessions: input.total_sessions !== undefined ? Number(input.total_sessions) : null,
    remaining_sessions: input.remaining_sessions !== undefined ? Number(input.remaining_sessions) : null,
    auto_renew: Boolean(input.auto_renew),
    updated_at: new Date().toISOString()
  };

  const parsed = SubscriptionPayloadSchema.safeParse(raw);
  if (!parsed.success) {
    const errorMsg = parsed.error.issues[0]?.message || 'Datos de suscripción no válidos.';
    throw new Error(errorMsg);
  }
  return parsed.data;
}




