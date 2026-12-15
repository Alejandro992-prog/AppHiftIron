// Supabase Edge Function (Deno Runtime)
declare const Deno: any;
import { createClient } from 'npm:@supabase/supabase-js@2';
import { z } from 'npm:zod@3';

const rawAllowedOrigin = Deno.env.get('APP_ORIGIN');

/**
 * Validador estricto de origen CORS (Fail-secure):
 * Evita la exposición de endpoints administrativos mediante wildcard '*'
 */
const DEFAULT_PRODUCTION_ORIGIN = 'https://ironprogram-brown.vercel.app';
const MAX_BODY_BYTES = 16 * 1024; // 16 KB máximo para payload JSON de invitación

const getAllowedOrigin = (requestOrigin: string | null): string => {
  const cleanReqOrigin = requestOrigin ? requestOrigin.trim().replace(/\/+$/, '') : '';

  if (rawAllowedOrigin) {
    const allowedList = rawAllowedOrigin
      .split(',')
      .map((o: string) => o.trim().replace(/\/+$/, ''))
      .filter(Boolean);
    if (!allowedList.includes(DEFAULT_PRODUCTION_ORIGIN)) {
      allowedList.push(DEFAULT_PRODUCTION_ORIGIN);
    }
    if (cleanReqOrigin && allowedList.includes(cleanReqOrigin)) {
      return cleanReqOrigin;
    }
    return allowedList[0] || 'null';
  }

  // Fallback fail-secure si APP_ORIGIN no está definido en secrets:
  // Solo permitir el origen productivo exacto.
  if (cleanReqOrigin === DEFAULT_PRODUCTION_ORIGIN) {
    return DEFAULT_PRODUCTION_ORIGIN;
  }
  return 'null';
};

const getCorsHeaders = (req: Request) => ({
  'Access-Control-Allow-Origin': getAllowedOrigin(req.headers.get('Origin')),
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Vary': 'Origin',
});

const jsonResponse = (req: Request, body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
  });

const InvitePayloadSchema = z.object({
  name: z.string().trim().max(100).optional(),
  email: z.string().trim().toLowerCase().email('Correo electrónico no válido').max(150),
  zone: z.enum(['traditional', 'competitors']),
  focus: z.string().trim().max(100).optional(),
}).strict();

Deno.serve(async (req: Request) => {
  // Manejo de preflight CORS
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: getCorsHeaders(req) });
  }

  if (req.method !== 'POST') {
    return jsonResponse(req, { error: 'Método no permitido' }, 405);
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

  if (!supabaseUrl || !serviceRoleKey) {
    return jsonResponse(req, { error: 'Configuración interna incompleta en el servidor' }, 500);
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // 1. Validar JWT del llamante (debe ser un Coach/Admin autenticado)
  const authHeader = req.headers.get('Authorization');
  const jwt = authHeader?.replace(/^Bearer\s+/i, '');

  if (!jwt) {
    return jsonResponse(req, { code: 'AUTH_REQUIRED', error: 'No autenticado' }, 401);
  }

  const { data: { user }, error: authError } = await adminClient.auth.getUser(jwt);
  if (authError || !user) {
    return jsonResponse(req, { code: 'INVALID_SESSION', error: 'Sesión no válida o expirada' }, 401);
  }

  // 2. Validar privilegios de administrador estrictamente en app_metadata o public.athletes
  let isCoachAdmin = user.app_metadata?.role === 'admin';

  if (!isCoachAdmin) {
    const { data: dbAthlete } = await adminClient
      .from('athletes')
      .select('role')
      .eq('id', user.id)
      .maybeSingle();

    if (dbAthlete?.role === 'admin') {
      isCoachAdmin = true;
      // Sincronizar app_metadata preservando claims previos
      await adminClient.auth.admin.updateUserById(user.id, {
        app_metadata: { ...(user.app_metadata || {}), role: 'admin' }
      });
    }
  }

  if (!isCoachAdmin) {
    return jsonResponse(req, { code: 'FORBIDDEN_ADMIN_ONLY', error: 'Acceso denegado: solo el Head Coach puede invitar atletas' }, 403);
  }

  // 3. Validar tamaño máximo de payload (16 KB) y esquema con Zod
  const contentLengthHeader = Number(req.headers.get('content-length') || 0);
  if (Number.isFinite(contentLengthHeader) && contentLengthHeader > MAX_BODY_BYTES) {
    return jsonResponse(req, { code: 'PAYLOAD_TOO_LARGE', error: 'La petición supera el tamaño máximo permitido.' }, 413);
  }

  const rawText = await req.text().catch(() => '');
  if (!rawText || new TextEncoder().encode(rawText).byteLength > MAX_BODY_BYTES) {
    return jsonResponse(req, { code: 'PAYLOAD_TOO_LARGE', error: 'La petición supera el tamaño máximo permitido o está vacía.' }, 413);
  }

  let rawBody: unknown = null;
  try {
    rawBody = JSON.parse(rawText);
  } catch {
    rawBody = null;
  }
  const parsed = InvitePayloadSchema.safeParse(rawBody);

  if (!parsed.success) {
    return jsonResponse(req, {
      code: 'VALIDATION_ERROR',
      error: parsed.error.issues[0]?.message || 'Datos no válidos'
    }, 400);
  }

  const { name, email, zone, focus } = parsed.data;
  const isCompetitor = zone === 'competitors';
  const effectiveName = name && name.length >= 2 ? name : email.split('@')[0];
  // Aislamiento estricto: Competidores solo acceden a 'competitors' y Gimnasio solo a 'traditional'
  const accessZones = isCompetitor ? ['competitors'] : ['traditional'];
  const membership = isCompetitor ? 'CrossFit Competitors' : 'Gimnasio Fitness';

  // 4. Invitar al usuario mediante el sistema oficial seguro de invitaciones de Supabase Auth
  const reqOrigin = req.headers.get('Origin');
  const validOrigin = getAllowedOrigin(reqOrigin);
  const envRoute = isCompetitor ? '/competidores' : '/gimnasio';
  const redirectTarget = validOrigin !== 'null' ? `${validOrigin.replace(/\/+$/, '')}${envRoute}` : undefined;

  const { data: inviteData, error: inviteError } = await adminClient.auth.admin.inviteUserByEmail(email, {
    data: { name: effectiveName },
    redirectTo: redirectTarget,
  });

  if (inviteError || !inviteData.user) {
    const rawCode = String(inviteError?.code || '').toLowerCase();
    const rawMsg = String(inviteError?.message || '').toLowerCase();
    const rawStatus = Number(inviteError?.status || 400);
    console.error('[invite-athlete error]:', rawStatus, rawCode || 'INVITE_FAILED');

    if (
      rawCode === 'email_exists' ||
      rawCode === 'user_already_exists' ||
      /already.*registered|already.*exists/i.test(rawMsg)
    ) {
      return jsonResponse(req, {
        code: 'EMAIL_EXISTS',
        error: 'Ya existe una cuenta registrada con este correo electrónico.'
      }, 409);
    }

    if (rawStatus === 429 || rawCode === 'over_email_send_rate_limit' || /rate limit/i.test(rawMsg)) {
      return jsonResponse(req, {
        code: 'EMAIL_RATE_LIMIT',
        error: 'Límite de envío de correos de Supabase alcanzado. Espera unos minutos antes de reintentar.'
      }, 429);
    }

    if (rawCode === 'unexpected_failure' || /database error/i.test(rawMsg)) {
      return jsonResponse(req, {
        code: 'DB_TRIGGER_ERROR',
        error: 'Error en la base de datos al crear el perfil del atleta.'
      }, 500);
    }

    return jsonResponse(req, {
      code: 'INVITE_FAILED',
      error: 'No se pudo crear la invitación para este correo.'
    }, 400);
  }

  const newUserId = inviteData.user.id;

  // 5. Asignar zonas y membresía en app_metadata del servidor
  await adminClient.auth.admin.updateUserById(newUserId, {
    app_metadata: {
      access_zones: accessZones,
      membership: membership,
      role: 'athlete'
    }
  });

  // 6. Actualizar fila en public.athletes (Competidores entran con onboarding obligatorio pendiente)
  const { error: profileUpdateError } = await adminClient
    .from('athletes')
    .update({
      access_zones: accessZones,
      membership: membership,
      focus: focus || (isCompetitor ? 'Halterofilia & WODs' : 'Hipertrofia & Fuerza'),
      onboarding_completed: !isCompetitor,
      billing_status: 'active',
      trial_started_at: null,
      trial_ends_at: null
    })
    .eq('id', newUserId);

  if (profileUpdateError) {
    console.error('[invite-athlete profile_update]:', profileUpdateError.code || 'UPDATE_FAILED');
    await adminClient.auth.admin.deleteUser(newUserId).catch((delErr: unknown) => {
      console.error('[invite-athlete rollback_failed]:', delErr instanceof Error ? delErr.message : 'UNKNOWN');
    });
    return jsonResponse(req, {
      code: 'DB_TRIGGER_ERROR',
      error: 'Error al configurar el perfil del atleta.'
    }, 500);
  }

  return jsonResponse(req, {
    success: true,
    id: newUserId,
    email: email,
    name: effectiveName,
    zone: zone,
    onboardingCompleted: !isCompetitor,
    accessLink: redirectTarget || null
  }, 201);
});
