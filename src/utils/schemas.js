import { z } from 'zod';

const ZoneEnum = z.enum(['traditional', 'competitors']);
export const WorkoutVisibilityEnum = z.enum(['competidor', 'gimnasio', 'ambos'], {
  error: 'Debes seleccionar la visibilidad del entrenamiento (competidor, gimnasio o ambos).'
});
const UuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const UuidSchema = z.string().regex(UuidRegex, 'Identificador UUID no válido');

// Sanitizador de texto: limpia caracteres de control y acota longitud
const cleanText = (max) =>
  z.string()
    .transform((str) =>
      str
        ? str
            // eslint-disable-next-line no-control-regex
            .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
            .trim()
        : ''
    )
    .pipe(z.string().max(max));

export const AthletePayloadSchema = z.object({
  id: UuidSchema,
  name: cleanText(100).refine((val) => val.length > 0, 'El nombre es obligatorio'),
  username: cleanText(50).optional().default(''),
  email: z.string().trim().toLowerCase().email('Email no válido').max(150),
  role: z.enum(['admin', 'athlete']).default('athlete'),
  membership: cleanText(80).default('Fitness & Musculación General'),
  access_zones: z
    .array(ZoneEnum)
    .default(['traditional']),
  avatar: cleanText(4).default('AL'),
  focus: cleanText(100).default(''),
  phone: cleanText(30).nullable().optional(),
  experience: cleanText(50).nullable().optional(),
  injuries: cleanText(200).nullable().optional(),
  subscription_renewal_date: cleanText(30).nullable().optional(),
  group_id: UuidSchema.nullable().optional(),
  onboarding_completed: z.boolean().optional().default(true),
  billing_status: z.enum(['trial', 'active', 'expired', 'past_due', 'cancelled']).optional().default('active'),
  trial_started_at: cleanText(50).nullable().optional(),
  trial_ends_at: cleanText(50).nullable().optional()
});

export const GymRegistrationSchema = z.object({
  email: z.string().trim().toLowerCase().email('Introduce un correo electrónico válido.').max(150),
  password: z
    .string()
    .min(8, 'La contraseña debe tener al menos 8 caracteres.')
    .max(128, 'La contraseña no puede superar 128 caracteres.'),
  name: cleanText(100).refine((val) => val.length >= 2, 'El nombre completo es obligatorio (mín. 2 caracteres).'),
  phone: cleanText(30).refine((val) => val.length >= 6, 'Introduce un teléfono válido (mín. 6 dígitos).'),
  experience: cleanText(50).optional().default('Principiante (< 1 año)'),
  focus: cleanText(100).optional().default('Hipertrofia & Fuerza'),
  acceptTerms: z.literal(true, {
    error: 'Debes aceptar la política de privacidad para crear tu cuenta.'
  }),
  healthReadinessConsent: z.boolean().optional().default(false)
});

export const CompetitorOnboardingSchema = z.object({
  name: cleanText(100).refine((val) => val.length >= 2, 'Tu nombre completo es obligatorio.'),
  phone: cleanText(30).refine((val) => val.length >= 6, 'Introduce un teléfono de contacto válido.'),
  experience: cleanText(50).refine((val) => val.length >= 2, 'Selecciona tu nivel de experiencia.'),
  focus: cleanText(100).refine((val) => val.length >= 2, 'Indica tu objetivo principal.'),
  injuries: cleanText(200).optional().default('Ninguna'),
  password: z
    .string()
    .min(8, 'La contraseña debe tener al menos 8 caracteres.')
    .max(128, 'La contraseña no puede superar 128 caracteres.')
    .optional(),
  acceptTerms: z.literal(true, {
    error: 'Debes aceptar las condiciones de servicio y privacidad.'
  }),
  healthReadinessConsent: z.boolean().optional().default(false)
});

export const PrPayloadSchema = z.object({
  id: cleanText(80).optional(),
  athlete_id: UuidSchema,
  exercise: cleanText(100).refine((val) => val.length > 0, 'El ejercicio es obligatorio'),
  weight: cleanText(50).refine((val) => val.length > 0, 'El valor del récord es obligatorio'),
  date: cleanText(30).optional(),
  category: cleanText(50).default('General'),
  zone: ZoneEnum.default('traditional'),
  notes: cleanText(500).nullable().optional()
});

export const PerformanceLogPayloadSchema = z.object({
  id: cleanText(80).optional(),
  athlete_id: UuidSchema,
  zone: ZoneEnum.default('competitors'),
  workout_id: cleanText(100).nullable().optional(),
  exercise_name: cleanText(100).refine((val) => val.length > 0, 'El nombre del ejercicio es obligatorio'),
  score_type: cleanText(50).default('weight'),
  value: cleanText(50).refine((val) => val.length > 0, 'El resultado es obligatorio'),
  rpe: z.coerce.number().min(1).max(10).nullable().optional(),
  notes: cleanText(500).nullable().optional(),
  date: cleanText(50).optional()
});

export const ReadinessDetailsSchema = z.object({
  sleep: z.number().min(0).max(10).optional().default(0),
  fatigue: z.number().min(0).max(10).optional().default(0),
  energy: z.number().min(0).max(10).optional().default(0),
  stress: z.number().min(0).max(10).optional().default(0),
  prs: z.number().optional().default(0),
  score: z.number().optional().default(0),
  scoreDisplay: cleanText(10).optional().default(''),
  sleepHours: cleanText(20).optional().default(''),
  sleepQualityText: cleanText(80).optional().default(''),
  sorenessAreas: z.array(cleanText(60)).max(20).optional().default([]),
  painAreas: z.array(cleanText(60)).max(20).optional().default([]),
  painDescription: cleanText(400).optional().default(''),
  headline: cleanText(120).optional().default(''),
  guidelines: z.array(cleanText(200)).max(20).optional().default([]),
  volumeReduction: cleanText(20).optional().default(''),
  deloadMode: z.boolean().optional().default(false),
  loggedAt: cleanText(20).optional().default('')
});

export const ReadinessLogPayloadSchema = z.object({
  id: cleanText(80),
  athlete_id: UuidSchema,
  date: cleanText(30),
  final_state: cleanText(30).default('adequate'),
  level: cleanText(30).default('moderate'),
  has_pain: z.boolean().default(false),
  details: ReadinessDetailsSchema.default({})
});

export const ExerciseBlockSchema = z.object({
  name: cleanText(600).refine((val) => val.length > 0, 'Nombre de ejercicio requerido'),
  sets: cleanText(60).optional().default(''),
  reps: cleanText(80).optional().default(''),
  rir: cleanText(40).optional(),
  notes: cleanText(400).optional().default(''),
  rx: cleanText(120).optional()
});

const TimerTypeEnum = z.enum([
  'rest',
  'amrap',
  'emom',
  'fortime',
  'for_time',
  'tabata',
  'onoff',
  'interval',
  'none',
  'stopwatch'
]);

export const SectionSchema = z.object({
  name: cleanText(160).default('BLOQUE 1'),
  subtitle: cleanText(200).optional().default(''),
  headerColor: cleanText(30).optional().default(''),
  duration: cleanText(40).default('15 min'),
  blockType: cleanText(40).default('traditional'),
  callout: z.object({
    title: cleanText(160).default(''),
    text: cleanText(600).default('')
  }).nullable().optional(),
  groupTimer: z.object({
    seconds: z.number().int().min(0).max(3600).default(60),
    minutes: z.number().int().min(0).max(180).optional(),
    label: cleanText(100).default('Descanso'),
    type: TimerTypeEnum.default('rest'),
    rounds: z.number().int().min(1).max(99).optional(),
    intervalSeconds: z.number().int().min(5).max(3600).optional(),
    emomIntervalMinutes: z.number().int().min(1).max(60).optional(),
    tabataWorkSeconds: z.number().int().min(1).max(600).optional(),
    tabataRestSeconds: z.number().int().min(0).max(600).optional(),
    workSeconds: z.number().int().min(5).max(3600).optional(),
    restSeconds: z.number().int().min(0).max(3600).optional()
  }).optional().default({ seconds: 60, label: 'Descanso 60s', type: 'rest' }),
  exercises: z.array(ExerciseBlockSchema).max(30).default([])
});

const SafeJpegDataUriSchema = z
  .string()
  .max(450000, 'La página rasterizada excede el límite permitido.')
  .regex(
    /^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/,
    'Formato de lámina PDF no válido (solo image/jpeg base64).'
  );

export const WindowPartSchema = z.object({
  partIndex: z.number().int().min(1).max(3),
  title: cleanText(120).optional().default(''),
  fileName: cleanText(120).optional().default(''),
  pages: z.array(SafeJpegDataUriSchema).min(1).max(2)
});

export const TimerSettingsSchema = z
  .object({
    enabled: z.boolean().optional(),
    layout: cleanText(40).optional(),
    importMode: z.enum(['window', 'document_read']).optional(),
    coachName: cleanText(80).optional(),
    brandHeader: cleanText(120).optional(),
    sessionMeta: cleanText(120).optional(),
    footerNote: cleanText(120).optional(),
    type: TimerTypeEnum.optional(),
    label: cleanText(100).optional(),
    minutes: z.number().int().min(0).max(180).optional(),
    seconds: z.number().int().min(0).max(3600).optional(),
    intervalSeconds: z.number().int().min(0).max(3600).optional(),
    rounds: z.number().int().min(1).max(99).optional(),
    tabataWorkSeconds: z.number().int().min(1).max(600).optional(),
    tabataRestSeconds: z.number().int().min(0).max(600).optional(),
    workSeconds: z.number().int().min(5).max(3600).optional(),
    restSeconds: z.number().int().min(0).max(3600).optional(),
    emomIntervalMinutes: z.number().int().min(1).max(60).optional(),
    windowParts: z.array(WindowPartSchema).max(3).optional()
  })
  .superRefine((val, ctx) => {
    if (Array.isArray(val.windowParts)) {
      const totalPages = val.windowParts.reduce((acc, part) => acc + (part.pages?.length || 0), 0);
      if (totalPages > 6) {
        ctx.addIssue({
          code: 'custom',
          message: 'El máximo permitido es de 6 láminas PDF entre las 3 partes.'
        });
      }
    }
  });

export const WorkoutPayloadSchema = z.object({
  id: cleanText(80),
  visibility: WorkoutVisibilityEnum,
  zone: ZoneEnum.default('traditional'),
  day_id: cleanText(20).nullable().optional(),
  muscle_group: cleanText(50).nullable().optional(),
  title: cleanText(120).refine((val) => val.length > 0, 'El título es obligatorio'),
  category: cleanText(50).default('gym'),
  type: cleanText(80).default('GIMNASIO / MUSCULACIÓN'),
  duration: cleanText(30).default('45 MIN'),
  level: cleanText(50).default('Todos los niveles'),
  description: cleanText(500).default(''),
  sections: z.array(SectionSchema).max(20).default([]),
  view_mode: z.enum(['structured', 'classic']).default('structured'),
  classic_content: z.string().max(10000).nullable().optional().default(''),
  timer_settings: TimerSettingsSchema.optional().default({}),
  updated_at: cleanText(50).optional()
}).superRefine((val, ctx) => {
  if (val.visibility === 'competidor' && val.zone !== 'competitors') {
    ctx.addIssue({
      code: 'custom',
      path: ['zone'],
      message: 'Un entrenamiento con visibilidad "competidor" debe pertenecer a la zona "competitors".'
    });
  }
  if (val.visibility === 'gimnasio' && val.zone !== 'traditional') {
    ctx.addIssue({
      code: 'custom',
      path: ['zone'],
      message: 'Un entrenamiento con visibilidad "gimnasio" debe pertenecer a la zona "traditional".'
    });
  }
});

export const GroupPayloadSchema = z.object({
  id: UuidSchema.optional(),
  name: cleanText(100).refine((val) => val.length > 0, 'El nombre del grupo es obligatorio'),
  description: cleanText(500).nullable().optional().default(''),
  color: cleanText(30).default('#ff2d78'),
  created_at: cleanText(50).optional(),
  updated_at: cleanText(50).optional()
});

export const CompletedExercisePayloadSchema = z.object({
  id: cleanText(250),
  athlete_id: UuidSchema,
  exercise_key: cleanText(200).refine((val) => val.length > 0, 'La clave del ejercicio es obligatoria'),
  completed: z.boolean().default(true),
  updated_at: cleanText(50).optional()
});

export const UserConsentsPayloadSchema = z.object({
  athlete_id: UuidSchema,
  terms: z.boolean().default(true),
  health_readiness: z.boolean().default(false),
  leaderboard: z.boolean().default(false),
  policy_version: cleanText(50).default('v1.0_2026_ES'),
  updated_at: cleanText(50).optional()
});

export const AccessZoneSchema = z.enum(['traditional', 'competitors', 'open_box']);

export const PlanPayloadSchema = z.object({
  id: UuidSchema.optional(),
  name: cleanText(100).refine((val) => val.length > 0, 'El nombre del plan es obligatorio'),
  description: cleanText(500).nullable().optional(),
  billing_type: z.enum(['sessions', 'time_based']).default('time_based'),
  price_cents: z.number().int().min(0, 'El precio no puede ser negativo'),
  currency: cleanText(10).default('EUR'),
  duration_days: z.number().int().min(1).default(30),
  session_limit: z.number().int().min(1).nullable().optional(),
  access_zones: z.array(AccessZoneSchema).min(1, 'Debe incluir al menos una zona').default(['traditional']),
  is_active: z.boolean().default(true),
  updated_at: cleanText(50).optional()
});

export const SubscriptionPayloadSchema = z.object({
  id: UuidSchema.optional(),
  athlete_id: UuidSchema,
  plan_id: UuidSchema,
  status: z.enum(['active', 'expired', 'exhausted', 'cancelled', 'paused']).default('active'),
  start_date: cleanText(20),
  end_date: cleanText(20),
  total_sessions: z.number().int().nullable().optional(),
  remaining_sessions: z.number().int().nullable().optional(),
  auto_renew: z.boolean().default(false),
  updated_at: cleanText(50).optional()
});


