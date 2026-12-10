// Supabase Edge Function (Deno Runtime)
declare const Deno: any;
import { createClient } from 'npm:@supabase/supabase-js@2';
import { z } from 'npm:zod@3';

const rawAllowedOrigin = Deno.env.get('APP_ORIGIN');

/**
 * Validador estricto de origen CORS (Fail-secure):
 * Evita la exposición de endpoints administrativos mediante wildcard '*'
 */
const LOCALHOST_ORIGIN_REGEX = /^http:\/\/(localhost|127\.0\.0\.1)(:[0-9]{2,5})?$/;

const getAllowedOrigin = (requestOrigin: string | null): string => {
  if (rawAllowedOrigin) {
    const allowedList = rawAllowedOrigin.split(',').map((o: string) => o.trim().replace(/\/+$/, ''));
    if (requestOrigin) {
      const cleanReqOrigin = requestOrigin.trim().replace(/\/+$/, '');
      if (allowedList.includes(cleanReqOrigin)) {
        return cleanReqOrigin;
      }
    }
    return allowedList[0] || 'null';
  }

  // Fallback seguro si APP_ORIGIN no está definido en secrets:
  // Solo permitir localhost / 127.0.0.1 en entornos locales de desarrollo.
  // En producción sin APP_ORIGIN definido, retornar 'null' para forzar fail-secure.
  if (requestOrigin && LOCALHOST_ORIGIN_REGEX.test(requestOrigin)) {
    return requestOrigin;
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
    return jsonResponse(req, { error: 'No autenticado' }, 401);
  }

  const { data: { user }, error: authError } = await adminClient.auth.getUser(jwt);
  if (authError || !user) {
    return jsonResponse(req, { error: 'Sesión no válida o expirada' }, 401);
  }

  // 2. Validar privilegios de administrador en app_metadata o public.athletes
  let isCoachAdmin = user.app_metadata?.role === 'admin';
  if (!isCoachAdmin) {
    const { data: dbAthlete } = await adminClient
      .from('athletes')
      .select('role')
      .eq('id', user.id)
      .maybeSingle();

    if (dbAthlete?.role === 'admin') {
      isCoachAdmin = true;
      // Sincronizar app_metadata para futuras peticiones
      await adminClient.auth.admin.updateUserById(user.id, {
        app_metadata: { role: 'admin' }
      });
    }
  }

  if (!isCoachAdmin) {
    return jsonResponse(req, { error: 'Acceso denegado: solo el Head Coach puede invitar atletas' }, 403);
  }

  // 3. Validar payload recibido con Zod
  const rawBody = await req.json().catch(() => null);
  const parsed = InvitePayloadSchema.safeParse(rawBody);

  if (!parsed.success) {
    return jsonResponse(req, {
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
    console.error('[invite-athlete error]:', inviteError?.status || 400, inviteError?.code || 'INVITE_FAILED');
    return jsonResponse(req, { error: 'No se pudo crear la invitación para este correo.' }, 400);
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
  await adminClient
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
