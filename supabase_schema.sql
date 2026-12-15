-- ============================================================================
-- HIFT IRON BOX APP - ESQUEMA DEFINITIVO CON SUPABASE AUTH (RLS + BCRYPT)
-- ============================================================================
-- Este script es 100% IDEMPOTENTE: puedes ejecutarlo cuantas veces necesites
-- en el "SQL Editor" de Supabase sin que genere errores de duplicados ni
-- borre tus datos existentes.
-- ============================================================================

-- 1. EXTENSIONES
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 2. TABLA: GRUPOS DE ALUMNOS (Turnos, Niveles, Clases)
CREATE TABLE IF NOT EXISTS public.groups (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name TEXT NOT NULL,
    description TEXT,
    color TEXT DEFAULT '#ff2d78',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2.1 TABLA: ATLETAS (VINCULADA A auth.users)
CREATE TABLE IF NOT EXISTS public.athletes (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    email TEXT UNIQUE NOT NULL,
    username TEXT,
    name TEXT NOT NULL,
    role TEXT DEFAULT 'athlete', -- 'admin' | 'athlete'
    membership TEXT DEFAULT 'Fitness & Musculación General',
    access_zones JSONB DEFAULT '["traditional"]'::jsonb,
    avatar TEXT DEFAULT 'AL',
    focus TEXT DEFAULT 'Entrenamiento General',
    phone TEXT,
    experience TEXT,
    injuries TEXT,
    subscription_renewal_date DATE,
    group_id UUID REFERENCES public.groups(id) ON DELETE SET NULL,
    onboarding_completed BOOLEAN DEFAULT FALSE,
    trial_started_at TIMESTAMPTZ,
    trial_ends_at TIMESTAMPTZ,
    billing_status TEXT DEFAULT 'active' CHECK (billing_status IN ('trial', 'active', 'expired', 'past_due', 'cancelled')),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 3. TABLA: CATÁLOGO DE RUTINAS Y ENTRENAMIENTOS (WODs & Gym)
CREATE TABLE IF NOT EXISTS public.workouts (
    id TEXT PRIMARY KEY,
    visibility TEXT NOT NULL CHECK (visibility IN ('competidor', 'gimnasio', 'ambos')),
    zone TEXT NOT NULL, -- 'competitors' | 'traditional'
    day_id TEXT,        -- 'mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'
    muscle_group TEXT,
    title TEXT NOT NULL,
    category TEXT,
    type TEXT,
    duration TEXT,
    level TEXT,
    description TEXT,
    sections JSONB NOT NULL DEFAULT '[]'::jsonb,
    view_mode TEXT DEFAULT 'structured' CHECK (view_mode IN ('structured', 'classic')),
    classic_content TEXT,
    timer_settings JSONB DEFAULT '{}'::jsonb CHECK (timer_settings IS NULL OR (jsonb_typeof(timer_settings) = 'object' AND pg_column_size(timer_settings) < 2500000)),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    CONSTRAINT workouts_visibility_zone_chk CHECK (
      (visibility = 'competidor' AND zone = 'competitors')
      OR (visibility = 'gimnasio' AND zone = 'traditional')
      OR (visibility = 'ambos' AND zone IN ('competitors', 'traditional'))
    )
);

-- 4. TABLA: PLANES SEMANALES ASIGNADOS POR ATLETA
CREATE TABLE IF NOT EXISTS public.weekly_athlete_plans (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    athlete_id UUID REFERENCES public.athletes(id) ON DELETE CASCADE,
    week_key TEXT NOT NULL, -- Ej: '2026-10-12'
    day_id TEXT NOT NULL,   -- 'mon', 'tue', etc.
    workout_id TEXT REFERENCES public.workouts(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(athlete_id, week_key, day_id)
);

-- 5. TABLA: PROGRAMACIÓN GENERAL SEMANAL DEL BOX (Competitors Hub)
CREATE TABLE IF NOT EXISTS public.box_weekly_schedules (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    week_key TEXT NOT NULL,
    day_id TEXT NOT NULL,
    workout_id TEXT REFERENCES public.workouts(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(week_key, day_id)
);

-- 6. TABLA: MARCAS PERSONALES (PRs / Records)
CREATE TABLE IF NOT EXISTS public.prs (
    id TEXT PRIMARY KEY,
    athlete_id UUID REFERENCES public.athletes(id) ON DELETE CASCADE,
    exercise TEXT NOT NULL,
    weight TEXT NOT NULL,
    date TEXT,
    category TEXT,
    zone TEXT DEFAULT 'traditional',
    notes TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 7. TABLA: REGISTROS DE RENDIMIENTO DIARIO (Logs de entreno)
CREATE TABLE IF NOT EXISTS public.performance_logs (
    id TEXT PRIMARY KEY,
    athlete_id UUID REFERENCES public.athletes(id) ON DELETE CASCADE,
    zone TEXT NOT NULL,
    workout_id TEXT,
    exercise_name TEXT NOT NULL,
    score_type TEXT,
    value TEXT NOT NULL,
    rpe NUMERIC,
    notes TEXT,
    date TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 8. TABLA: CHECK-IN DE RECUPERACIÓN Y READINESS (Iron Program - Datos de salud)
CREATE TABLE IF NOT EXISTS public.readiness_logs (
    id TEXT PRIMARY KEY, -- formato: `${date}_${athleteId}`
    athlete_id UUID REFERENCES public.athletes(id) ON DELETE CASCADE,
    date TEXT NOT NULL,
    final_state TEXT,
    level TEXT,
    has_pain BOOLEAN DEFAULT FALSE,
    details JSONB DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 9. TABLA: EJERCICIOS COMPLETADOS (Checkmarks de rutinas)
CREATE TABLE IF NOT EXISTS public.completed_exercises (
    id TEXT PRIMARY KEY, -- formato: `${athlete_id}_${exercise_key}`
    athlete_id UUID REFERENCES public.athletes(id) ON DELETE CASCADE,
    exercise_key TEXT NOT NULL,
    completed BOOLEAN DEFAULT TRUE,
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 10. TABLA: CONSENTIMIENTOS RGPD / PRIVACIDAD
CREATE TABLE IF NOT EXISTS public.user_consents (
    athlete_id UUID PRIMARY KEY REFERENCES public.athletes(id) ON DELETE CASCADE,
    terms BOOLEAN DEFAULT TRUE,
    health_readiness BOOLEAN DEFAULT FALSE,
    leaderboard BOOLEAN DEFAULT TRUE,
    policy_version TEXT DEFAULT 'v1.0_2026_ES',
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 11. TABLA: RESERVAS DE CLASES
CREATE TABLE IF NOT EXISTS public.reservations (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    athlete_id UUID REFERENCES public.athletes(id) ON DELETE CASCADE,
    reservation_date DATE NOT NULL,
    time_slot TEXT NOT NULL,
    zone TEXT NOT NULL,
    status TEXT DEFAULT 'confirmed',
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================================
-- 12. FUNCIÓN AUXILIAR: DETERMINAR SI EL USUARIO ES ADMIN / COACH
-- ============================================================================
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN AS $$
DECLARE
  v_role TEXT;
BEGIN
  -- 0. Comprobación rápida: si no hay usuario autenticado, nunca es admin
  IF auth.uid() IS NULL THEN
    RETURN FALSE;
  END IF;

  -- 1. Solo confiar en app_metadata (gestionado exclusivamente en el servidor/dashboard de Supabase)
  IF (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin' THEN
    RETURN TRUE;
  END IF;

  -- 2. Consultar public.athletes con privilegios de definidor (bypassa RLS de forma segura)
  SELECT role INTO v_role FROM public.athletes WHERE id = auth.uid();
  RETURN COALESCE(v_role = 'admin', FALSE);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, auth, pg_temp STABLE;

REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated, service_role;

-- ============================================================================
-- 12b. FUNCIÓN AUXILIAR: ACCESO ACTIVO POR ENTORNO (AISLAMIENTO + ONBOARDING + TRIAL)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.has_active_zone_access(p_zone TEXT)
RETURNS BOOLEAN AS $$
DECLARE
  v_zones JSONB;
  v_onboarding BOOLEAN;
  v_billing TEXT;
  v_trial_ends TIMESTAMPTZ;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN FALSE;
  END IF;

  IF public.is_admin() THEN
    RETURN TRUE;
  END IF;

  SELECT access_zones, COALESCE(onboarding_completed, FALSE), COALESCE(billing_status, 'active'), trial_ends_at
    INTO v_zones, v_onboarding, v_billing, v_trial_ends
  FROM public.athletes
  WHERE id = auth.uid();

  IF NOT FOUND THEN
    RETURN FALSE;
  END IF;

  IF NOT (COALESCE(v_zones, '[]'::jsonb) ? p_zone) THEN
    RETURN FALSE;
  END IF;

  IF NOT v_onboarding THEN
    RETURN FALSE;
  END IF;

  IF v_billing = 'active' THEN
    RETURN TRUE;
  END IF;

  IF v_billing = 'trial' AND v_trial_ends IS NOT NULL AND v_trial_ends > NOW() THEN
    RETURN TRUE;
  END IF;

  RETURN FALSE;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, auth, pg_temp STABLE;

-- ============================================================================
-- 12c. PERFIL EXCLUSIVO Y VISIBILIDAD ESTRICTA DE ENTRENAMIENTOS
-- ============================================================================
CREATE OR REPLACE FUNCTION public.resolve_user_workout_profile()
RETURNS TEXT AS $$
DECLARE
  v_zones JSONB;
  v_onboarding BOOLEAN;
  v_billing TEXT;
  v_trial_ends TIMESTAMPTZ;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN NULL;
  END IF;

  IF public.is_admin() THEN
    RETURN 'admin';
  END IF;

  SELECT access_zones, COALESCE(onboarding_completed, FALSE), COALESCE(billing_status, 'active'), trial_ends_at
    INTO v_zones, v_onboarding, v_billing, v_trial_ends
  FROM public.athletes
  WHERE id = auth.uid();

  IF NOT FOUND OR NOT v_onboarding THEN
    RETURN NULL;
  END IF;

  IF NOT (
    v_billing = 'active'
    OR (v_billing = 'trial' AND v_trial_ends IS NOT NULL AND v_trial_ends > NOW())
  ) THEN
    RETURN NULL;
  END IF;

  IF COALESCE(v_zones, '[]'::jsonb) ? 'competitors' THEN
    RETURN 'competidor';
  ELSIF COALESCE(v_zones, '[]'::jsonb) ? 'traditional' THEN
    RETURN 'gimnasio';
  END IF;

  RETURN NULL;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, auth, pg_temp STABLE;

CREATE OR REPLACE FUNCTION public.can_view_workout_visibility(p_visibility TEXT)
RETURNS BOOLEAN AS $$
DECLARE
  v_profile TEXT;
BEGIN
  IF p_visibility IS NULL OR p_visibility NOT IN ('competidor', 'gimnasio', 'ambos') THEN
    RETURN FALSE;
  END IF;

  v_profile := public.resolve_user_workout_profile();
  IF v_profile IS NULL THEN
    RETURN FALSE;
  END IF;

  IF v_profile = 'admin' THEN
    RETURN TRUE;
  ELSIF v_profile = 'competidor' THEN
    RETURN p_visibility IN ('competidor', 'ambos');
  ELSIF v_profile = 'gimnasio' THEN
    RETURN p_visibility IN ('gimnasio', 'ambos');
  END IF;

  RETURN FALSE;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, auth, pg_temp STABLE;
-- ============================================================================
-- Se elimina cualquier función pública que permita a usuarios anónimos resolver
-- emails mediante nombres de usuario (vector de enumeración y recolección de PII)
DROP FUNCTION IF EXISTS public.get_email_by_username(TEXT);

-- ============================================================================
-- 14. TRIGGER: PROTECCIÓN DE ROL EN public.athletes (ANTI-ESCALADA DE PRIVILEGIOS)
-- ============================================================================
-- ============================================================================
-- 14. TRIGGER: PROTECCIÓN DE ROL EN public.athletes (ANTI-ESCALADA DE PRIVILEGIOS)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.protect_athlete_role()
RETURNS TRIGGER AS $$
BEGIN
  -- Si la llamada proviene de mantenimiento/auth sin uid, service_role, cascada interna o admin, permitir
  IF COALESCE(auth.jwt() ->> 'role', '') = 'service_role'
     OR (session_user IN ('postgres', 'supabase_admin', 'supabase_auth_admin') AND auth.uid() IS NULL)
     OR pg_trigger_depth() > 1
     OR public.is_admin() THEN
    RETURN NEW;
  END IF;

  -- Si es un usuario ordinario autenticado:
  -- En UPDATE: no puede modificar id, email, rol, membresía ni zonas de acceso ni fechas de cobro ni grupo
  IF TG_OP = 'UPDATE' THEN
    NEW.id                        := OLD.id;
    NEW.email                     := OLD.email;
    NEW.role                      := OLD.role;
    NEW.membership                := OLD.membership;
    NEW.access_zones              := OLD.access_zones;
    NEW.subscription_renewal_date := OLD.subscription_renewal_date;
    NEW.group_id                  := OLD.group_id;
    NEW.created_at                := OLD.created_at;
    NEW.billing_status            := OLD.billing_status;
    NEW.trial_started_at          := OLD.trial_started_at;
    NEW.trial_ends_at             := OLD.trial_ends_at;

    IF COALESCE(OLD.onboarding_completed, FALSE) = TRUE THEN
      NEW.onboarding_completed := TRUE;
    ELSIF COALESCE(NEW.onboarding_completed, FALSE) = TRUE THEN
      IF char_length(trim(coalesce(NEW.name, ''))) < 2 OR char_length(trim(coalesce(NEW.phone, ''))) < 6 THEN
        RAISE EXCEPTION 'Debes completar nombre y teléfono válidos para finalizar el onboarding.';
      END IF;
    END IF;
  -- En INSERT: forzar rol 'athlete', entorno tradicional y trial de 15 días
  ELSIF TG_OP = 'INSERT' THEN
    NEW.role                      := 'athlete';
    NEW.access_zones              := '["traditional"]'::jsonb;
    NEW.membership                := 'Gimnasio Trial 15 Días';
    NEW.subscription_renewal_date := NULL;
    NEW.group_id                  := NULL;
    NEW.billing_status            := 'trial';
    NEW.trial_started_at          := NOW();
    NEW.trial_ends_at             := NOW() + INTERVAL '15 days';
    NEW.onboarding_completed      := FALSE;
  END IF;

  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, auth, pg_temp;

DROP TRIGGER IF EXISTS tr_protect_athlete_role ON public.athletes;
CREATE TRIGGER tr_protect_athlete_role
  BEFORE INSERT OR UPDATE ON public.athletes
  FOR EACH ROW EXECUTE FUNCTION public.protect_athlete_role();

REVOKE ALL ON FUNCTION public.protect_athlete_role() FROM PUBLIC, anon, authenticated;

-- ============================================================================
-- 14.1 SINCRONIZACIÓN AUTOMÁTICA DE ROLES: public.athletes -> auth.users
-- ============================================================================
CREATE OR REPLACE FUNCTION public.sync_athlete_role_to_auth()
RETURNS TRIGGER AS $$
BEGIN
  -- Mantener sincronizado raw_app_meta_data en auth.users para Edge Functions y JWT claims
  UPDATE auth.users
  SET raw_app_meta_data = 
    COALESCE(raw_app_meta_data, '{}'::jsonb) || 
    jsonb_build_object(
      'role', NEW.role,
      'access_zones', NEW.access_zones,
      'membership', NEW.membership
    )
  WHERE id = NEW.id;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, auth, pg_temp;

DROP TRIGGER IF EXISTS tr_sync_athlete_role_to_auth ON public.athletes;
CREATE TRIGGER tr_sync_athlete_role_to_auth
  AFTER UPDATE OF role, access_zones, membership ON public.athletes
  FOR EACH ROW EXECUTE FUNCTION public.sync_athlete_role_to_auth();

REVOKE ALL ON FUNCTION public.sync_athlete_role_to_auth() FROM PUBLIC, anon, authenticated;

-- Función administrativa segura para promover formalmente al Head Coach
CREATE OR REPLACE FUNCTION public.promote_user_to_admin(target_email TEXT)
RETURNS BOOLEAN AS $$
DECLARE
  v_user_id UUID;
BEGIN
  -- 1. Validación estricta de autorización: Solo service_role o un admin existente pueden promover
  IF auth.role() <> 'service_role' AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'Acceso denegado: únicamente administradores autenticados pueden promover otros usuarios.';
  END IF;

  SELECT id INTO v_user_id FROM auth.users WHERE lower(email) = lower(trim(target_email));
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Usuario con email % no encontrado.', target_email;
  END IF;

  UPDATE auth.users
  SET raw_app_meta_data = COALESCE(raw_app_meta_data, '{}'::jsonb) || 
    '{"role": "admin", "access_zones": ["competitors", "traditional"], "membership": "Head Coach & Administrador"}'::jsonb
  WHERE id = v_user_id;

  UPDATE public.athletes
  SET role = 'admin',
      access_zones = '["competitors", "traditional"]'::jsonb,
      membership = 'Head Coach & Administrador',
      updated_at = NOW()
  WHERE id = v_user_id;

  RETURN TRUE;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, auth, pg_temp;

REVOKE ALL ON FUNCTION public.promote_user_to_admin(TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.promote_user_to_admin(TEXT) TO service_role;

-- ============================================================================
-- 14b. FUNCIÓN SEGURA: DERECHO AL OLVIDO Y SUPRESIÓN DE CUENTA PROPIA (RGPD ART. 17)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.delete_own_account()
RETURNS BOOLEAN AS $$
DECLARE
  v_user_id UUID;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Usuario no autenticado.';
  END IF;

  -- Impedir que un administrador se autodestruya mediante la autogestión de atleta
  IF EXISTS (SELECT 1 FROM public.athletes WHERE id = v_user_id AND role = 'admin') THEN
    RAISE EXCEPTION 'Acción denegada: una cuenta de Administrador / Head Coach no puede ser eliminada mediante la autogestión de usuario. Contacta con soporte técnico.';
  END IF;

  -- Borrar de auth.users (cascada hacia public.athletes, logs, prs, etc.)
  DELETE FROM auth.users WHERE id = v_user_id;
  RETURN TRUE;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, auth, pg_temp;

REVOKE ALL ON FUNCTION public.delete_own_account() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delete_own_account() TO authenticated;

-- ============================================================================
-- 14c. FUNCIÓN SEGURA: ELIMINACIÓN DE ATLETA POR PARTE DEL COACH / ADMIN
-- ============================================================================
CREATE OR REPLACE FUNCTION public.admin_delete_athlete(target_athlete_id UUID)
RETURNS BOOLEAN AS $$
BEGIN
  -- 1. Validar estrictamente privilegios de Administrador / Coach
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Acceso denegado: únicamente administradores pueden dar de baja a usuarios.';
  END IF;

  -- 2. Impedir que el administrador se elimine por error a sí mismo
  IF target_athlete_id = auth.uid() THEN
    RAISE EXCEPTION 'No puedes eliminar tu propia cuenta de administrador mediante esta acción.';
  END IF;

  -- 3. Impedir que un administrador elimine a otro administrador
  IF EXISTS (SELECT 1 FROM public.athletes WHERE id = target_athlete_id AND role = 'admin') THEN
    RAISE EXCEPTION 'Operación no permitida: no se puede eliminar a otro administrador del Box.';
  END IF;

  -- 4. Borrar de auth.users (el ON DELETE CASCADE purga public.athletes y dependencias)
  DELETE FROM auth.users WHERE id = target_athlete_id;
  RETURN TRUE;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, auth, pg_temp;

REVOKE ALL ON FUNCTION public.admin_delete_athlete(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_delete_athlete(UUID) TO authenticated;

-- ============================================================================
-- 14d. TRIGGER: PREVENIR BORRADO DIRECTO EN public.athletes (PREVENCIÓN DE HUÉRFANOS)
-- ============================================================================
-- Garantiza que las bajas siempre se sincronicen purgando auth.users primero
CREATE OR REPLACE FUNCTION public.prevent_direct_athlete_delete()
RETURNS TRIGGER AS $$
BEGIN
  -- Permitir si la llamada proviene de mantenimiento/auth sin uid, service_role o cascada activa (pg_trigger_depth() > 1)
  IF COALESCE(auth.jwt() ->> 'role', '') = 'service_role'
     OR (session_user IN ('postgres', 'supabase_admin', 'supabase_auth_admin') AND auth.uid() IS NULL)
     OR pg_trigger_depth() > 1 THEN
    RETURN OLD;
  END IF;

  RAISE EXCEPTION 'Operación no permitida: las bajas de atletas deben realizarse mediante la función segura admin_delete_athlete o delete_own_account.';
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, auth, pg_temp;

REVOKE ALL ON FUNCTION public.prevent_direct_athlete_delete() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS tr_prevent_direct_athlete_delete ON public.athletes;
CREATE TRIGGER tr_prevent_direct_athlete_delete
  BEFORE DELETE ON public.athletes
  FOR EACH ROW EXECUTE FUNCTION public.prevent_direct_athlete_delete();

-- ============================================================================
-- 15. TRIGGER: CREAR PERFIL DE ATLETA AUTOMÁTICAMENTE AL CREAR USUARIO EN AUTH
-- ============================================================================
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
DECLARE
  v_is_admin      BOOLEAN := (NEW.raw_app_meta_data->>'role') = 'admin';
  v_is_competitor BOOLEAN := (
    NEW.invited_at IS NOT NULL
    OR (COALESCE(NEW.raw_app_meta_data->'access_zones', '[]'::jsonb) ? 'competitors')
  );
  v_zones         JSONB;
  v_membership    TEXT;
  v_name          TEXT    := LEFT(COALESCE(NULLIF(TRIM(NEW.raw_user_meta_data->>'name'), ''), split_part(NEW.email, '@', 1)), 100);
  v_phone         TEXT    := LEFT(NULLIF(TRIM(NEW.raw_user_meta_data->>'phone'), ''), 30);
  v_experience    TEXT    := LEFT(NULLIF(TRIM(NEW.raw_user_meta_data->>'experience'), ''), 50);
  v_focus         TEXT;
  v_onboarding    BOOLEAN;
  v_billing       TEXT;
  v_trial_start   TIMESTAMPTZ;
  v_trial_end     TIMESTAMPTZ;
BEGIN
  IF v_is_admin THEN
    v_zones       := '["competitors", "traditional"]'::jsonb;
    v_membership  := 'Head Coach & Administrador';
    v_focus       := 'Gestión Global del Box';
    v_onboarding  := TRUE;
    v_billing     := 'active';
    v_trial_start := NULL;
    v_trial_end   := NULL;
  ELSIF v_is_competitor THEN
    v_zones       := '["competitors"]'::jsonb;
    v_membership  := 'CrossFit Competitors';
    v_focus       := 'Halterofilia & WODs';
    v_onboarding  := FALSE;
    v_billing     := 'active';
    v_trial_start := NULL;
    v_trial_end   := NULL;
  ELSE
    v_zones       := '["traditional"]'::jsonb;
    v_membership  := 'Gimnasio (Prueba 15 Días)';
    v_focus       := LEFT(COALESCE(NULLIF(TRIM(NEW.raw_user_meta_data->>'focus'), ''), 'Hipertrofia & Fuerza'), 100);
    v_onboarding  := (char_length(trim(coalesce(NEW.raw_user_meta_data->>'name', ''))) >= 2 AND char_length(trim(coalesce(v_phone, ''))) >= 6);
    v_billing     := 'trial';
    v_trial_start := NOW();
    v_trial_end   := NOW() + INTERVAL '15 days';
  END IF;

  INSERT INTO public.athletes (
    id,
    email,
    name,
    username,
    role,
    membership,
    access_zones,
    avatar,
    focus,
    phone,
    experience,
    onboarding_completed,
    billing_status,
    trial_started_at,
    trial_ends_at
  ) VALUES (
    NEW.id,
    NEW.email,
    v_name,
    LEFT(COALESCE(NULLIF(TRIM(NEW.raw_user_meta_data->>'username'), ''), split_part(NEW.email, '@', 1)), 50),
    CASE WHEN v_is_admin THEN 'admin' ELSE 'athlete' END,
    v_membership,
    v_zones,
    CASE WHEN v_is_admin THEN 'HC' ELSE UPPER(LEFT(split_part(NEW.email, '@', 1), 2)) END,
    v_focus,
    v_phone,
    v_experience,
    v_onboarding,
    v_billing,
    v_trial_start,
    v_trial_end
  )
  ON CONFLICT (id) DO UPDATE SET
    email = EXCLUDED.email,
    name = COALESCE(EXCLUDED.name, public.athletes.name),
    updated_at = NOW();

  -- Consentimientos RGPD iniciales: leaderboard en false por defecto según principio de privacidad por diseño
  INSERT INTO public.user_consents (athlete_id, terms, health_readiness, leaderboard, policy_version)
  VALUES (NEW.id, true, false, false, 'v1.0_2026_ES')
  ON CONFLICT (athlete_id) DO NOTHING;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, auth, pg_temp;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;

-- ============================================================================
-- 16. ACTIVAR ROW LEVEL SECURITY (RLS) EN TODAS LAS TABLAS
-- ============================================================================
ALTER TABLE public.groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.athletes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workouts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.weekly_athlete_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.box_weekly_schedules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.prs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.performance_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.readiness_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.completed_exercises ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_consents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reservations ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- 17. POLÍTICAS RLS IDEMPOTENTES (CON DROP POLICY IF EXISTS)
-- ============================================================================

-- A. WORKOUTS (Rutinas del Box - Visibilidad Estricta por Perfil)
DROP POLICY IF EXISTS "Public access for workouts" ON public.workouts;
DROP POLICY IF EXISTS "workouts_read" ON public.workouts;
DROP POLICY IF EXISTS "workouts_admin_manage" ON public.workouts;
DROP POLICY IF EXISTS "workouts_admin_insert" ON public.workouts;
DROP POLICY IF EXISTS "workouts_admin_update" ON public.workouts;
DROP POLICY IF EXISTS "workouts_admin_delete" ON public.workouts;

CREATE POLICY "workouts_read" ON public.workouts
  FOR SELECT TO authenticated USING (
    public.is_admin() OR public.can_view_workout_visibility(visibility)
  );
CREATE POLICY "workouts_admin_insert" ON public.workouts
  FOR INSERT TO authenticated WITH CHECK (public.is_admin());
CREATE POLICY "workouts_admin_update" ON public.workouts
  FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "workouts_admin_delete" ON public.workouts
  FOR DELETE TO authenticated USING (public.is_admin());

-- B. BOX WEEKLY SCHEDULES (Programación semanal general - Exclusiva Competitors)
DROP POLICY IF EXISTS "Public access for box_weekly_schedules" ON public.box_weekly_schedules;
DROP POLICY IF EXISTS "box_schedule_read" ON public.box_weekly_schedules;
DROP POLICY IF EXISTS "box_schedule_admin_manage" ON public.box_weekly_schedules;
DROP POLICY IF EXISTS "box_schedule_admin_insert" ON public.box_weekly_schedules;
DROP POLICY IF EXISTS "box_schedule_admin_update" ON public.box_weekly_schedules;
DROP POLICY IF EXISTS "box_schedule_admin_delete" ON public.box_weekly_schedules;

CREATE POLICY "box_schedule_read" ON public.box_weekly_schedules
  FOR SELECT TO authenticated USING (
    public.is_admin()
    OR (
      public.resolve_user_workout_profile() = 'competidor'
      AND (
        workout_id IS NULL
        OR EXISTS (
          SELECT 1 FROM public.workouts w
          WHERE w.id = public.box_weekly_schedules.workout_id
            AND w.visibility IN ('competidor', 'ambos')
        )
      )
    )
  );
CREATE POLICY "box_schedule_admin_insert" ON public.box_weekly_schedules
  FOR INSERT TO authenticated WITH CHECK (public.is_admin());
CREATE POLICY "box_schedule_admin_update" ON public.box_weekly_schedules
  FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "box_schedule_admin_delete" ON public.box_weekly_schedules
  FOR DELETE TO authenticated USING (public.is_admin());

-- C. ATLETAS (Perfiles de usuario)
DROP POLICY IF EXISTS "Public access for athletes" ON public.athletes;
DROP POLICY IF EXISTS "athletes_select" ON public.athletes;
CREATE POLICY "athletes_select" ON public.athletes
  FOR SELECT TO authenticated USING (id = (select auth.uid()) OR public.is_admin());

DROP POLICY IF EXISTS "athletes_insert" ON public.athletes;
CREATE POLICY "athletes_insert" ON public.athletes
  FOR INSERT TO authenticated WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "athletes_update" ON public.athletes;
CREATE POLICY "athletes_update" ON public.athletes
  FOR UPDATE TO authenticated
  USING (id = (select auth.uid()) OR public.is_admin())
  WITH CHECK (id = (select auth.uid()) OR public.is_admin());

DROP POLICY IF EXISTS "athletes_delete" ON public.athletes;
CREATE POLICY "athletes_delete" ON public.athletes
  FOR DELETE TO authenticated USING (public.is_admin());

-- C2. GRUPOS DE ALUMNOS (Mínimo privilegio: solo su propio grupo o Admin)
DROP POLICY IF EXISTS "groups_read" ON public.groups;
DROP POLICY IF EXISTS "groups_admin_manage" ON public.groups;
DROP POLICY IF EXISTS "groups_admin_insert" ON public.groups;
DROP POLICY IF EXISTS "groups_admin_update" ON public.groups;
DROP POLICY IF EXISTS "groups_admin_delete" ON public.groups;

CREATE POLICY "groups_read" ON public.groups
  FOR SELECT TO authenticated USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.athletes a
      WHERE a.id = (select auth.uid())
        AND a.group_id = public.groups.id
    )
  );
CREATE POLICY "groups_admin_insert" ON public.groups
  FOR INSERT TO authenticated WITH CHECK (public.is_admin());
CREATE POLICY "groups_admin_update" ON public.groups
  FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "groups_admin_delete" ON public.groups
  FOR DELETE TO authenticated USING (public.is_admin());

-- D. PLANES ASIGNADOS POR ATLETA
DROP POLICY IF EXISTS "Public access for weekly_athlete_plans" ON public.weekly_athlete_plans;
DROP POLICY IF EXISTS "weekly_plans_select" ON public.weekly_athlete_plans;
DROP POLICY IF EXISTS "weekly_plans_admin_manage" ON public.weekly_athlete_plans;
DROP POLICY IF EXISTS "weekly_plans_admin_insert" ON public.weekly_athlete_plans;
DROP POLICY IF EXISTS "weekly_plans_admin_update" ON public.weekly_athlete_plans;
DROP POLICY IF EXISTS "weekly_plans_admin_delete" ON public.weekly_athlete_plans;

CREATE POLICY "weekly_plans_select" ON public.weekly_athlete_plans
  FOR SELECT TO authenticated USING (
    public.is_admin()
    OR (
      athlete_id = (select auth.uid())
      AND public.resolve_user_workout_profile() IN ('competidor', 'gimnasio')
      AND (
        workout_id IS NULL
        OR EXISTS (
          SELECT 1 FROM public.workouts w
          WHERE w.id = public.weekly_athlete_plans.workout_id
            AND public.can_view_workout_visibility(w.visibility)
        )
      )
    )
  );
CREATE POLICY "weekly_plans_admin_insert" ON public.weekly_athlete_plans
  FOR INSERT TO authenticated WITH CHECK (public.is_admin());
CREATE POLICY "weekly_plans_admin_update" ON public.weekly_athlete_plans
  FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "weekly_plans_admin_delete" ON public.weekly_athlete_plans
  FOR DELETE TO authenticated USING (public.is_admin());

-- E. MARCAS PERSONALES (PRs)
DROP POLICY IF EXISTS "Public access for prs" ON public.prs;
DROP POLICY IF EXISTS "prs_select" ON public.prs;
CREATE POLICY "prs_select" ON public.prs
  FOR SELECT TO authenticated USING (athlete_id = (select auth.uid()) OR public.is_admin());

DROP POLICY IF EXISTS "prs_insert" ON public.prs;
CREATE POLICY "prs_insert" ON public.prs
  FOR INSERT TO authenticated WITH CHECK (athlete_id = (select auth.uid()) OR public.is_admin());

DROP POLICY IF EXISTS "prs_update" ON public.prs;
CREATE POLICY "prs_update" ON public.prs
  FOR UPDATE TO authenticated
  USING (athlete_id = (select auth.uid()) OR public.is_admin())
  WITH CHECK (athlete_id = (select auth.uid()) OR public.is_admin());

DROP POLICY IF EXISTS "prs_delete" ON public.prs;
CREATE POLICY "prs_delete" ON public.prs
  FOR DELETE TO authenticated USING (athlete_id = (select auth.uid()) OR public.is_admin());

-- F. LOGS DE RENDIMIENTO
DROP POLICY IF EXISTS "Public access for performance_logs" ON public.performance_logs;
DROP POLICY IF EXISTS "perf_logs_select" ON public.performance_logs;
DROP POLICY IF EXISTS "perf_logs_manage" ON public.performance_logs;
CREATE POLICY "perf_logs_manage" ON public.performance_logs
  FOR ALL TO authenticated
  USING (athlete_id = (select auth.uid()) OR public.is_admin())
  WITH CHECK (athlete_id = (select auth.uid()) OR public.is_admin());

-- G. READINESS CHECK-INS (Datos de salud RGPD Art. 9 - Consentimiento explícito requerido)
DROP POLICY IF EXISTS "Public access for readiness_logs" ON public.readiness_logs;
DROP POLICY IF EXISTS "readiness_select" ON public.readiness_logs;
CREATE POLICY "readiness_select" ON public.readiness_logs
  FOR SELECT TO authenticated USING (
    athlete_id = (select auth.uid())
    OR (
      public.is_admin()
      AND EXISTS (
        SELECT 1 FROM public.user_consents
        WHERE public.user_consents.athlete_id = public.readiness_logs.athlete_id
          AND public.user_consents.health_readiness = TRUE
      )
    )
  );

DROP POLICY IF EXISTS "readiness_insert" ON public.readiness_logs;
CREATE POLICY "readiness_insert" ON public.readiness_logs
  FOR INSERT TO authenticated WITH CHECK (
    athlete_id = (select auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.user_consents uc
      WHERE uc.athlete_id = (select auth.uid())
        AND uc.health_readiness = TRUE
    )
  );

DROP POLICY IF EXISTS "readiness_update" ON public.readiness_logs;
CREATE POLICY "readiness_update" ON public.readiness_logs
  FOR UPDATE TO authenticated
  USING (athlete_id = (select auth.uid()))
  WITH CHECK (
    athlete_id = (select auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.user_consents uc
      WHERE uc.athlete_id = (select auth.uid())
        AND uc.health_readiness = TRUE
    )
  );

DROP POLICY IF EXISTS "readiness_delete" ON public.readiness_logs;
CREATE POLICY "readiness_delete" ON public.readiness_logs
  FOR DELETE TO authenticated USING (athlete_id = (select auth.uid()));

-- H. EJERCICIOS COMPLETADOS
DROP POLICY IF EXISTS "Public access for completed_exercises" ON public.completed_exercises;
DROP POLICY IF EXISTS "completed_ex_select" ON public.completed_exercises;
DROP POLICY IF EXISTS "completed_ex_manage" ON public.completed_exercises;
CREATE POLICY "completed_ex_manage" ON public.completed_exercises
  FOR ALL TO authenticated
  USING (athlete_id = (select auth.uid()) OR public.is_admin())
  WITH CHECK (athlete_id = (select auth.uid()) OR public.is_admin());

-- I. CONSENTIMIENTOS RGPD (Modificación exclusiva del titular de los datos)
DROP POLICY IF EXISTS "Public access for user_consents" ON public.user_consents;
DROP POLICY IF EXISTS "consents_select" ON public.user_consents;
CREATE POLICY "consents_select" ON public.user_consents
  FOR SELECT TO authenticated USING (athlete_id = (select auth.uid()) OR public.is_admin());

DROP POLICY IF EXISTS "consents_manage" ON public.user_consents;
DROP POLICY IF EXISTS "consents_insert_own" ON public.user_consents;
CREATE POLICY "consents_insert_own" ON public.user_consents
  FOR INSERT TO authenticated WITH CHECK (athlete_id = (select auth.uid()));

DROP POLICY IF EXISTS "consents_update_own" ON public.user_consents;
CREATE POLICY "consents_update_own" ON public.user_consents
  FOR UPDATE TO authenticated
  USING (athlete_id = (select auth.uid()))
  WITH CHECK (athlete_id = (select auth.uid()));

-- J. RESERVAS
DROP POLICY IF EXISTS "Public access for reservations" ON public.reservations;
DROP POLICY IF EXISTS "reservations_select" ON public.reservations;
CREATE POLICY "reservations_select" ON public.reservations
  FOR SELECT TO authenticated USING (athlete_id = (select auth.uid()) OR public.is_admin());

DROP POLICY IF EXISTS "reservations_manage" ON public.reservations;
DROP POLICY IF EXISTS "reservations_insert" ON public.reservations;
CREATE POLICY "reservations_insert" ON public.reservations
  FOR INSERT TO authenticated WITH CHECK (
    public.is_admin()
    OR (
      athlete_id = (select auth.uid())
      AND reservation_date >= CURRENT_DATE
      AND status = 'confirmed'
      AND public.has_active_zone_access(zone)
    )
  );

DROP POLICY IF EXISTS "reservations_update" ON public.reservations;
CREATE POLICY "reservations_update" ON public.reservations
  FOR UPDATE TO authenticated
  USING (
    public.is_admin()
    OR (athlete_id = (select auth.uid()) AND reservation_date >= CURRENT_DATE)
  )
  WITH CHECK (
    public.is_admin()
    OR (
      athlete_id = (select auth.uid())
      AND reservation_date >= CURRENT_DATE
      AND status IN ('confirmed', 'cancelled')
      AND public.has_active_zone_access(zone)
    )
  );

DROP POLICY IF EXISTS "reservations_delete" ON public.reservations;
CREATE POLICY "reservations_delete" ON public.reservations
  FOR DELETE TO authenticated USING (public.is_admin());

-- ============================================================================
-- 18. REVOCAR PRIVILEGIOS AL ROL ANÓNIMO EN TABLAS PRIVADAS (DEFENSA EN PROFUNDIDAD)
-- ============================================================================
REVOKE ALL ON public.groups FROM anon;
REVOKE ALL ON public.athletes FROM anon;
REVOKE ALL ON public.workouts FROM anon;
REVOKE ALL ON public.box_weekly_schedules FROM anon;
REVOKE ALL ON public.readiness_logs FROM anon;
REVOKE ALL ON public.user_consents FROM anon;
REVOKE ALL ON public.prs FROM anon;
REVOKE ALL ON public.performance_logs FROM anon;
REVOKE ALL ON public.reservations FROM anon;
REVOKE ALL ON public.weekly_athlete_plans FROM anon;
REVOKE ALL ON public.completed_exercises FROM anon;

-- Revocar funciones RPC críticas a anon y authenticated
REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.has_active_zone_access(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_active_zone_access(TEXT) TO authenticated;
REVOKE ALL ON FUNCTION public.resolve_user_workout_profile() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.resolve_user_workout_profile() TO authenticated;
REVOKE ALL ON FUNCTION public.can_view_workout_visibility(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_view_workout_visibility(TEXT) TO authenticated;
REVOKE ALL ON FUNCTION public.promote_user_to_admin(TEXT) FROM anon, authenticated;
REVOKE ALL ON FUNCTION public.delete_own_account() FROM anon;
REVOKE ALL ON FUNCTION public.admin_delete_athlete(UUID) FROM anon;

-- ============================================================================
-- 18b. TRIGGERS DE INTEGRIDAD: VISIBILIDAD EN ASIGNACIONES SEMANALES Y BOX
-- ============================================================================
CREATE OR REPLACE FUNCTION public.validate_box_schedule_visibility()
RETURNS TRIGGER AS $$
DECLARE
  v_vis TEXT;
BEGIN
  IF NEW.workout_id IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT visibility INTO v_vis
  FROM public.workouts
  WHERE id = NEW.workout_id;

  IF NOT FOUND OR v_vis NOT IN ('competidor', 'ambos') THEN
    RAISE EXCEPTION 'Solo se pueden programar en Competidores entrenamientos con visibilidad competidor o ambos.';
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, auth, pg_temp;

REVOKE ALL ON FUNCTION public.validate_box_schedule_visibility() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS tr_validate_box_schedule_visibility ON public.box_weekly_schedules;
CREATE TRIGGER tr_validate_box_schedule_visibility
  BEFORE INSERT OR UPDATE ON public.box_weekly_schedules
  FOR EACH ROW EXECUTE FUNCTION public.validate_box_schedule_visibility();

CREATE OR REPLACE FUNCTION public.validate_weekly_plan_visibility()
RETURNS TRIGGER AS $$
DECLARE
  v_role TEXT;
  v_zones JSONB;
  v_target_profile TEXT;
  v_vis TEXT;
BEGIN
  IF NEW.workout_id IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT role, access_zones
    INTO v_role, v_zones
  FROM public.athletes
  WHERE id = NEW.athlete_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Atleta destino no encontrado para asignar entrenamiento.';
  END IF;

  IF v_role = 'admin' THEN
    RETURN NEW;
  END IF;

  IF COALESCE(v_zones, '[]'::jsonb) ? 'competitors' THEN
    v_target_profile := 'competidor';
  ELSIF COALESCE(v_zones, '[]'::jsonb) ? 'traditional' THEN
    v_target_profile := 'gimnasio';
  ELSE
    v_target_profile := NULL;
  END IF;

  SELECT visibility INTO v_vis
  FROM public.workouts
  WHERE id = NEW.workout_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Entrenamiento no encontrado para asignar al plan semanal.';
  END IF;

  IF v_target_profile = 'competidor' AND v_vis NOT IN ('competidor', 'ambos') THEN
    RAISE EXCEPTION 'No se puede asignar un entrenamiento exclusivo de gimnasio a un usuario competidor.';
  ELSIF v_target_profile = 'gimnasio' AND v_vis NOT IN ('gimnasio', 'ambos') THEN
    RAISE EXCEPTION 'No se puede asignar un entrenamiento exclusivo de competidor a un usuario gimnasio.';
  ELSIF v_target_profile IS NULL THEN
    RAISE EXCEPTION 'El atleta destino no tiene un perfil de entrenamiento válido.';
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, auth, pg_temp;

REVOKE ALL ON FUNCTION public.validate_weekly_plan_visibility() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS tr_validate_weekly_plan_visibility ON public.weekly_athlete_plans;
CREATE TRIGGER tr_validate_weekly_plan_visibility
  BEFORE INSERT OR UPDATE ON public.weekly_athlete_plans
  FOR EACH ROW EXECUTE FUNCTION public.validate_weekly_plan_visibility();

-- ============================================================================
-- 19. INTEGRIDAD Y VALIDACIÓN EN EL SERVIDOR (CHECK CONSTRAINTS INDIVIDUALES)
-- ============================================================================
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'athletes_role_chk') THEN
    ALTER TABLE public.athletes ADD CONSTRAINT athletes_role_chk
      CHECK (role IN ('admin', 'athlete')) NOT VALID;
  END IF;
  ALTER TABLE public.athletes VALIDATE CONSTRAINT athletes_role_chk;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'athletes_len_chk') THEN
    ALTER TABLE public.athletes ADD CONSTRAINT athletes_len_chk
      CHECK (
        char_length(name) <= 100
        AND char_length(coalesce(username, '')) <= 50
        AND char_length(coalesce(focus, '')) <= 100
        AND char_length(coalesce(avatar, '')) <= 4
        AND char_length(coalesce(phone, '')) <= 30
        AND char_length(coalesce(experience, '')) <= 50
        AND char_length(coalesce(injuries, '')) <= 300
        AND jsonb_typeof(access_zones) = 'array'
      ) NOT VALID;
  END IF;
  ALTER TABLE public.athletes VALIDATE CONSTRAINT athletes_len_chk;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'workouts_chk') THEN
    ALTER TABLE public.workouts ADD CONSTRAINT workouts_chk
      CHECK (
        zone IN ('competitors', 'traditional')
        AND (day_id IS NULL OR day_id IN ('mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'))
        AND char_length(title) <= 120
        AND char_length(coalesce(description, '')) <= 500
        AND jsonb_typeof(sections) = 'array'
        AND pg_column_size(sections) < 200000
      ) NOT VALID;
  END IF;
  ALTER TABLE public.workouts VALIDATE CONSTRAINT workouts_chk;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'prs_chk') THEN
    ALTER TABLE public.prs ADD CONSTRAINT prs_chk
      CHECK (
        zone IN ('competitors', 'traditional')
        AND char_length(exercise) <= 100
        AND char_length(weight) <= 50
        AND char_length(coalesce(notes, '')) <= 500
      ) NOT VALID;
  END IF;
  ALTER TABLE public.prs VALIDATE CONSTRAINT prs_chk;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'perf_chk') THEN
    ALTER TABLE public.performance_logs ADD CONSTRAINT perf_chk
      CHECK (
        zone IN ('competitors', 'traditional')
        AND char_length(exercise_name) <= 100
        AND char_length(value) <= 50
        AND (rpe IS NULL OR (rpe >= 1 AND rpe <= 10))
        AND char_length(coalesce(notes, '')) <= 500
      ) NOT VALID;
  END IF;
  ALTER TABLE public.performance_logs VALIDATE CONSTRAINT perf_chk;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'readiness_chk') THEN
    ALTER TABLE public.readiness_logs ADD CONSTRAINT readiness_chk
      CHECK (
        jsonb_typeof(details) = 'object'
        AND pg_column_size(details) < 8192
        AND id = date || '_' || athlete_id::text
      ) NOT VALID;
  END IF;
  ALTER TABLE public.readiness_logs VALIDATE CONSTRAINT readiness_chk;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'completed_chk') THEN
    ALTER TABLE public.completed_exercises ADD CONSTRAINT completed_chk
      CHECK (
        char_length(exercise_key) <= 200
        AND id = athlete_id::text || '_' || exercise_key
      ) NOT VALID;
  END IF;
  ALTER TABLE public.completed_exercises VALIDATE CONSTRAINT completed_chk;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'wap_day_chk') THEN
    ALTER TABLE public.weekly_athlete_plans ADD CONSTRAINT wap_day_chk
      CHECK (day_id IN ('mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun')) NOT VALID;
  END IF;
  ALTER TABLE public.weekly_athlete_plans VALIDATE CONSTRAINT wap_day_chk;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'bws_day_chk') THEN
    ALTER TABLE public.box_weekly_schedules ADD CONSTRAINT bws_day_chk
      CHECK (day_id IN ('mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun')) NOT VALID;
  END IF;
  ALTER TABLE public.box_weekly_schedules VALIDATE CONSTRAINT bws_day_chk;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'reservations_chk') THEN
    ALTER TABLE public.reservations ADD CONSTRAINT reservations_chk
      CHECK (
        zone IN ('competitors', 'traditional')
        AND status IN ('confirmed', 'cancelled')
      ) NOT VALID;
  END IF;
  ALTER TABLE public.reservations VALIDATE CONSTRAINT reservations_chk;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'groups_len_check'
  ) THEN
    ALTER TABLE public.groups
      ADD CONSTRAINT groups_len_check
      CHECK (
        char_length(name) <= 100
        AND char_length(coalesce(description, '')) <= 500
        AND char_length(coalesce(color, '')) <= 30
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'workouts_classic_content_len_check'
  ) THEN
    ALTER TABLE public.workouts
      ADD CONSTRAINT workouts_classic_content_len_check
      CHECK (classic_content IS NULL OR char_length(classic_content) <= 20000);
  END IF;
END $$;

-- ============================================================================
-- 21. MÓDULO DE GESTIÓN DE TARIFAS Y MEMBRESÍAS (HIFT IRON BOX)
-- ============================================================================

DO $$ BEGIN
    CREATE TYPE plan_billing_type AS ENUM ('sessions', 'time_based');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE membership_status AS ENUM ('active', 'expired', 'exhausted', 'cancelled', 'paused');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

-- 21.1 TABLA: CATÁLOGO DE PLANES / TARIFAS (Configurable por el Coach)
CREATE TABLE IF NOT EXISTS public.plans (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name TEXT NOT NULL,
    description TEXT,
    billing_type plan_billing_type NOT NULL DEFAULT 'time_based',
    price_cents INTEGER NOT NULL CHECK (price_cents >= 0),
    currency TEXT NOT NULL DEFAULT 'EUR',
    duration_days INTEGER NOT NULL DEFAULT 30 CHECK (duration_days > 0),
    session_limit INTEGER DEFAULT NULL CHECK (session_limit IS NULL OR session_limit > 0),
    access_zones JSONB NOT NULL DEFAULT '["traditional"]'::jsonb,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 21.2 TABLA: SUSCRIPCIONES / ASIGNACIONES DE ATLETAS
CREATE TABLE IF NOT EXISTS public.athlete_subscriptions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    athlete_id UUID NOT NULL REFERENCES public.athletes(id) ON DELETE CASCADE,
    plan_id UUID NOT NULL REFERENCES public.plans(id) ON DELETE RESTRICT,
    status membership_status NOT NULL DEFAULT 'active',
    start_date DATE NOT NULL DEFAULT CURRENT_DATE,
    end_date DATE NOT NULL,
    total_sessions INTEGER DEFAULT NULL,
    remaining_sessions INTEGER DEFAULT NULL CHECK (remaining_sessions IS NULL OR remaining_sessions >= 0),
    auto_renew BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 21.3 TABLA: AUDITORÍA DE USO Y CONSUMO DE SESIONES
CREATE TABLE IF NOT EXISTS public.membership_session_logs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    subscription_id UUID NOT NULL REFERENCES public.athlete_subscriptions(id) ON DELETE CASCADE,
    athlete_id UUID NOT NULL REFERENCES public.athletes(id) ON DELETE CASCADE,
    reservation_id UUID REFERENCES public.reservations(id) ON DELETE SET NULL,
    action TEXT NOT NULL, -- 'booking_deduction', 'refund_cancellation', 'manual_adjustment', 'checkin'
    sessions_delta INTEGER NOT NULL, -- -1 para consumo, +1 para reembolso
    balance_after INTEGER,
    zone TEXT NOT NULL,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_athlete_subscriptions_lookup 
    ON public.athlete_subscriptions(athlete_id, status, end_date);
CREATE INDEX IF NOT EXISTS idx_plans_active 
    ON public.plans(is_active);
CREATE INDEX IF NOT EXISTS idx_athlete_subscriptions_plan_id ON public.athlete_subscriptions(plan_id);
CREATE INDEX IF NOT EXISTS idx_athletes_group_id ON public.athletes(group_id);
CREATE INDEX IF NOT EXISTS idx_box_weekly_schedules_workout_id ON public.box_weekly_schedules(workout_id);
CREATE INDEX IF NOT EXISTS idx_completed_exercises_athlete_id ON public.completed_exercises(athlete_id);
CREATE INDEX IF NOT EXISTS idx_membership_session_logs_athlete_id ON public.membership_session_logs(athlete_id);
CREATE INDEX IF NOT EXISTS idx_membership_session_logs_reservation_id ON public.membership_session_logs(reservation_id);
CREATE INDEX IF NOT EXISTS idx_membership_session_logs_subscription_id ON public.membership_session_logs(subscription_id);
CREATE INDEX IF NOT EXISTS idx_performance_logs_athlete_id ON public.performance_logs(athlete_id);
CREATE INDEX IF NOT EXISTS idx_prs_athlete_id ON public.prs(athlete_id);
CREATE INDEX IF NOT EXISTS idx_readiness_logs_athlete_id ON public.readiness_logs(athlete_id);
CREATE INDEX IF NOT EXISTS idx_reservations_athlete_id ON public.reservations(athlete_id);
CREATE INDEX IF NOT EXISTS idx_weekly_athlete_plans_workout_id ON public.weekly_athlete_plans(workout_id);

CREATE UNIQUE INDEX IF NOT EXISTS uq_membership_session_logs_deduction_reservation
  ON public.membership_session_logs (reservation_id)
  WHERE action = 'booking_deduction' AND reservation_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_membership_session_logs_refund_reservation
  ON public.membership_session_logs (reservation_id)
  WHERE action = 'refund_cancellation' AND reservation_id IS NOT NULL;

-- ============================================================================
-- 22. FUNCIÓN PL/PGSQL: VALIDAR ACCESO Y CONSUMIR SESIÓN ATÓMICAMENTE
-- ============================================================================
CREATE OR REPLACE FUNCTION public.consume_membership_session(
    p_athlete_id UUID,
    p_required_zone TEXT,
    p_reservation_id UUID DEFAULT NULL,
    p_action TEXT DEFAULT 'booking_deduction'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth, pg_temp
AS $$
DECLARE
    v_sub RECORD;
    v_new_balance INTEGER;
    v_caller_uid UUID := auth.uid();
    v_is_service BOOLEAN := (
        COALESCE(auth.jwt() ->> 'role', '') = 'service_role'
        OR (session_user IN ('postgres', 'supabase_admin', 'supabase_auth_admin') AND auth.uid() IS NULL)
    );
BEGIN
    -- 0. Control de Acceso Estricto (Anti-IDOR + Anti-anónimo / OWASP A01)
    IF NOT v_is_service THEN
        IF v_caller_uid IS NULL OR (v_caller_uid <> p_athlete_id AND NOT public.is_admin()) THEN
            RAISE EXCEPTION 'Acceso denegado: Violación de aislamiento de datos (IDOR)'
                USING ERRCODE = 'insufficient_privilege';
        END IF;
    END IF;

    -- Validar formato de zona admitida
    IF p_required_zone NOT IN ('traditional', 'competitors', 'open_box') THEN
        RETURN jsonb_build_object(
            'allowed', FALSE,
            'reason', 'INVALID_ZONE',
            'message', 'Zona de entrenamiento especificada no es válida.'
        );
    END IF;

    -- 1. Buscar suscripción activa con bloqueo de fila (FOR UPDATE)
    SELECT s.*, p.billing_type, p.access_zones, p.name as plan_name
    INTO v_sub
    FROM public.athlete_subscriptions s
    JOIN public.plans p ON p.id = s.plan_id
    WHERE s.athlete_id = p_athlete_id
      AND s.status = 'active'
      AND s.start_date <= CURRENT_DATE
      AND s.end_date >= CURRENT_DATE
    ORDER BY s.end_date ASC
    LIMIT 1
    FOR UPDATE OF s;

    -- 2. Validar existencia de membresía
    IF NOT FOUND THEN
        RETURN jsonb_build_object(
            'allowed', FALSE,
            'reason', 'NO_ACTIVE_MEMBERSHIP',
            'message', 'No tienes ninguna tarifa o membresía activa.'
        );
    END IF;

    -- 3. Validar permisos de zona
    IF NOT (v_sub.access_zones ? p_required_zone) THEN
        RETURN jsonb_build_object(
            'allowed', FALSE,
            'reason', 'ZONE_RESTRICTED',
            'message', 'Tu tarifa actual (' || v_sub.plan_name || ') no incluye acceso a la zona: ' || p_required_zone
        );
    END IF;

    -- 4. Si la tarifa es por tiempo ilimitado, acceso garantizado sin descontar
    IF v_sub.billing_type = 'time_based' THEN
        RETURN jsonb_build_object(
            'allowed', TRUE,
            'billing_type', 'time_based',
            'subscription_id', v_sub.id,
            'message', 'Acceso ilimitado válido.'
        );
    END IF;

    -- 5. Si es por sesiones, verificar saldo
    IF v_sub.billing_type = 'sessions' THEN
        IF v_sub.remaining_sessions <= 0 THEN
            UPDATE public.athlete_subscriptions
            SET status = 'exhausted', updated_at = NOW()
            WHERE id = v_sub.id;

            RETURN jsonb_build_object(
                'allowed', FALSE,
                'reason', 'NO_SESSIONS_LEFT',
                'message', 'Has agotado las sesiones de tu tarifa actual.'
            );
        END IF;

        v_new_balance := v_sub.remaining_sessions - 1;

        UPDATE public.athlete_subscriptions
        SET remaining_sessions = v_new_balance,
            status = CASE WHEN v_new_balance = 0 THEN 'exhausted' ELSE 'active' END,
            updated_at = NOW()
        WHERE id = v_sub.id;

        INSERT INTO public.membership_session_logs (
            subscription_id,
            athlete_id,
            reservation_id,
            action,
            sessions_delta,
            balance_after,
            zone,
            notes
        ) VALUES (
            v_sub.id,
            p_athlete_id,
            p_reservation_id,
            p_action,
            -1,
            v_new_balance,
            p_required_zone,
            'Sesión consumida en ' || p_required_zone
        );

        RETURN jsonb_build_object(
            'allowed', TRUE,
            'billing_type', 'sessions',
            'subscription_id', v_sub.id,
            'remaining_sessions', v_new_balance,
            'message', 'Sesión descontada correctamente. Quedan ' || v_new_balance || ' sesiones.'
        );
    END IF;

    RETURN jsonb_build_object('allowed', FALSE, 'reason', 'UNKNOWN_ERROR');
END;
$$;

-- Restricción de privilegios de ejecución para la función atómica
REVOKE ALL ON FUNCTION public.consume_membership_session(UUID, TEXT, UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.consume_membership_session(UUID, TEXT, UUID, TEXT) TO authenticated, service_role;

-- ============================================================================
-- 22b. FUNCIÓN SEGURA: MODIFICAR RENOVACIÓN AUTOMÁTICA (PREVIENE MANIPULACIÓN DE SALDO)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.set_subscription_auto_renew(
    p_subscription_id UUID,
    p_auto_renew BOOLEAN
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth, pg_temp
AS $$
DECLARE
    v_caller_uid UUID := auth.uid();
    v_sub RECORD;
BEGIN
    IF v_caller_uid IS NULL THEN
        RAISE EXCEPTION 'Usuario no autenticado' USING ERRCODE = 'insufficient_privilege';
    END IF;

    SELECT * INTO v_sub
    FROM public.athlete_subscriptions
    WHERE id = p_subscription_id;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'message', 'Suscripción no encontrada');
    END IF;

    -- Solo el titular de la suscripción o un administrador pueden alternar la renovación
    IF v_sub.athlete_id <> v_caller_uid AND NOT public.is_admin() THEN
        RAISE EXCEPTION 'Acceso denegado: Violación de aislamiento de datos (IDOR)'
            USING ERRCODE = 'insufficient_privilege';
    END IF;

    UPDATE public.athlete_subscriptions
    SET auto_renew = p_auto_renew,
        updated_at = NOW()
    WHERE id = p_subscription_id;

    RETURN jsonb_build_object('success', true, 'auto_renew', p_auto_renew);
END;
$$;

REVOKE ALL ON FUNCTION public.set_subscription_auto_renew(UUID, BOOLEAN) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_subscription_auto_renew(UUID, BOOLEAN) TO authenticated, service_role;

-- ============================================================================
-- 22c. FUNCIÓN SEGURA: REEMBOLSAR SESIÓN POR CANCELACIÓN
-- ============================================================================
CREATE OR REPLACE FUNCTION public.refund_membership_session(
    p_subscription_id UUID,
    p_athlete_id UUID,
    p_reservation_id UUID DEFAULT NULL,
    p_zone TEXT DEFAULT 'traditional',
    p_notes TEXT DEFAULT 'Sesión devuelta por cancelación dentro de plazo'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth, pg_temp
AS $$
DECLARE
    v_caller_uid UUID := auth.uid();
    v_is_service BOOLEAN := (
        COALESCE(auth.jwt() ->> 'role', '') = 'service_role'
        OR (session_user IN ('postgres', 'supabase_admin', 'supabase_auth_admin') AND auth.uid() IS NULL)
    );
    v_is_privileged BOOLEAN := v_is_service OR public.is_admin();
    v_sub RECORD;
    v_new_bal INTEGER;
BEGIN
    IF NOT v_is_service THEN
        IF v_caller_uid IS NULL OR (v_caller_uid <> p_athlete_id AND NOT public.is_admin()) THEN
            RAISE EXCEPTION 'Acceso denegado: Violación de aislamiento de datos (IDOR)'
                USING ERRCODE = 'insufficient_privilege';
        END IF;
    END IF;

    IF NOT v_is_privileged THEN
        IF p_reservation_id IS NULL THEN
            RETURN jsonb_build_object('success', false, 'message', 'Se requiere una reserva cancelada válida para el reembolso.');
        END IF;

        IF NOT EXISTS (
            SELECT 1 FROM public.reservations r
            WHERE r.id = p_reservation_id
              AND r.athlete_id = p_athlete_id
              AND r.status = 'cancelled'
        ) THEN
            RETURN jsonb_build_object('success', false, 'message', 'No existe una reserva cancelada válida para reembolsar.');
        END IF;

        IF NOT EXISTS (
            SELECT 1 FROM public.membership_session_logs l
            WHERE l.subscription_id = p_subscription_id
              AND l.athlete_id = p_athlete_id
              AND l.reservation_id = p_reservation_id
              AND l.action = 'booking_deduction'
        ) THEN
            RETURN jsonb_build_object('success', false, 'message', 'No hay consumo previo registrado para esta reserva.');
        END IF;

        IF EXISTS (
            SELECT 1 FROM public.membership_session_logs l
            WHERE l.reservation_id = p_reservation_id
              AND l.action = 'refund_cancellation'
        ) THEN
            RETURN jsonb_build_object('success', false, 'message', 'La sesión de esta reserva ya fue reembolsada.');
        END IF;
    END IF;

    SELECT * INTO v_sub
    FROM public.athlete_subscriptions
    WHERE id = p_subscription_id AND athlete_id = p_athlete_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'message', 'Suscripción no encontrada');
    END IF;

    IF v_sub.status NOT IN ('active', 'exhausted') OR v_sub.end_date < CURRENT_DATE THEN
        RETURN jsonb_build_object('success', false, 'message', 'La suscripción no admite reembolso de sesiones.');
    END IF;

    IF v_sub.remaining_sessions IS NOT NULL THEN
        v_new_bal := LEAST(v_sub.remaining_sessions + 1, COALESCE(v_sub.total_sessions, 999));

        UPDATE public.athlete_subscriptions
        SET remaining_sessions = v_new_bal,
            status = 'active',
            updated_at = NOW()
        WHERE id = v_sub.id;

        INSERT INTO public.membership_session_logs (
            subscription_id,
            athlete_id,
            reservation_id,
            action,
            sessions_delta,
            balance_after,
            zone,
            notes
        ) VALUES (
            v_sub.id,
            p_athlete_id,
            p_reservation_id,
            'refund_cancellation',
            1,
            v_new_bal,
            p_zone,
            p_notes
        );

        RETURN jsonb_build_object('success', true, 'remaining_sessions', v_new_bal);
    END IF;

    RETURN jsonb_build_object('success', true, 'message', 'Tarifa por tiempo, sin cargo por sesión');
END;
$$;

REVOKE ALL ON FUNCTION public.refund_membership_session(UUID, UUID, UUID, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.refund_membership_session(UUID, UUID, UUID, TEXT, TEXT) TO authenticated, service_role;

-- ============================================================================
-- 23. RLS PARA EL MÓDULO DE TARIFAS Y MEMBRESÍAS
-- ============================================================================
ALTER TABLE public.plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.athlete_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.membership_session_logs ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.plans, public.athlete_subscriptions, public.membership_session_logs FROM anon;

DROP POLICY IF EXISTS "Cualquiera autenticado puede ver planes activos" ON public.plans;
DROP POLICY IF EXISTS "Solo coach puede gestionar planes" ON public.plans;
DROP POLICY IF EXISTS "plans_admin_insert" ON public.plans;
DROP POLICY IF EXISTS "plans_admin_update" ON public.plans;
DROP POLICY IF EXISTS "plans_admin_delete" ON public.plans;

CREATE POLICY "Cualquiera autenticado puede ver planes activos"
    ON public.plans FOR SELECT
    TO authenticated
    USING (is_active = TRUE OR public.is_admin());
CREATE POLICY "plans_admin_insert"
    ON public.plans FOR INSERT TO authenticated WITH CHECK (public.is_admin());
CREATE POLICY "plans_admin_update"
    ON public.plans FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "plans_admin_delete"
    ON public.plans FOR DELETE TO authenticated USING (public.is_admin());

DROP POLICY IF EXISTS "Atleta ve sus suscripciones" ON public.athlete_subscriptions;
DROP POLICY IF EXISTS "Admin gestiona suscripciones" ON public.athlete_subscriptions;
DROP POLICY IF EXISTS "athlete_subscriptions_admin_insert" ON public.athlete_subscriptions;
DROP POLICY IF EXISTS "athlete_subscriptions_admin_update" ON public.athlete_subscriptions;
DROP POLICY IF EXISTS "athlete_subscriptions_admin_delete" ON public.athlete_subscriptions;

CREATE POLICY "Atleta ve sus suscripciones"
    ON public.athlete_subscriptions FOR SELECT
    TO authenticated
    USING (athlete_id = (select auth.uid()) OR public.is_admin());
CREATE POLICY "athlete_subscriptions_admin_insert"
    ON public.athlete_subscriptions FOR INSERT TO authenticated WITH CHECK (public.is_admin());
CREATE POLICY "athlete_subscriptions_admin_update"
    ON public.athlete_subscriptions FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "athlete_subscriptions_admin_delete"
    ON public.athlete_subscriptions FOR DELETE TO authenticated USING (public.is_admin());

DROP POLICY IF EXISTS "Atleta ve sus logs de sesiones" ON public.membership_session_logs;
DROP POLICY IF EXISTS "Admin gestiona logs de sesiones" ON public.membership_session_logs;
DROP POLICY IF EXISTS "membership_session_logs_admin_insert" ON public.membership_session_logs;
DROP POLICY IF EXISTS "membership_session_logs_admin_update" ON public.membership_session_logs;
DROP POLICY IF EXISTS "membership_session_logs_admin_delete" ON public.membership_session_logs;

CREATE POLICY "Atleta ve sus logs de sesiones"
    ON public.membership_session_logs FOR SELECT
    TO authenticated
    USING (athlete_id = (select auth.uid()) OR public.is_admin());
CREATE POLICY "membership_session_logs_admin_insert"
    ON public.membership_session_logs FOR INSERT TO authenticated WITH CHECK (public.is_admin());
CREATE POLICY "membership_session_logs_admin_update"
    ON public.membership_session_logs FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "membership_session_logs_admin_delete"
    ON public.membership_session_logs FOR DELETE TO authenticated USING (public.is_admin());

-- Datos semilla iniciales idempotentes
INSERT INTO public.plans (id, name, description, billing_type, price_cents, duration_days, session_limit, access_zones, is_active)
VALUES
    ('11111111-1111-4111-a111-111111111111', 'Bono Mensual 12 Sesiones', 'Acceso a 12 clases al mes con reserva en WODs y Musculación', 'sessions', 6500, 30, 12, '["competitors", "traditional"]'::jsonb, true),
    ('22222222-2222-4222-a222-222222222222', 'Membresía Ilimitada Competitor', 'Acceso libre e ilimitado 30 días a Competitors Hub, Gym y Open Box', 'time_based', 8500, 30, NULL, '["competitors", "traditional", "open_box"]'::jsonb, true),
    ('33333333-3333-4333-a333-333333333333', 'Gym Fitness Tradicional', 'Acceso libre a zona de musculación y rutinas guiadas por grupos musculares', 'time_based', 4500, 30, NULL, '["traditional"]'::jsonb, true),
    ('44444444-4444-4444-a444-444444444444', 'Bono 8 Sesiones', 'Ideal para atletas que combinan con otros deportes (2 días / semana)', 'sessions', 5000, 30, 8, '["competitors", "traditional"]'::jsonb, true)
ON CONFLICT (id) DO NOTHING;

-- ============================================================================
-- 24. APROVISIONAMIENTO Y PROMOCIÓN AUTOMÁTICA DE SUPERADMINISTRADOR
--     Cuenta: jx.pedrosa@gmail.com
-- ============================================================================
DO $$
DECLARE
  v_superadmin_id UUID;
BEGIN
  SELECT id INTO v_superadmin_id
  FROM auth.users
  WHERE lower(email) = 'jx.pedrosa@gmail.com'
  LIMIT 1;

  IF v_superadmin_id IS NOT NULL THEN
    -- Confirmar email automáticamente y asignar claims de Superadministrador en auth.users
    UPDATE auth.users
    SET email_confirmed_at = COALESCE(email_confirmed_at, NOW()),
        raw_app_meta_data = COALESCE(raw_app_meta_data, '{}'::jsonb) ||
          '{"role": "admin", "is_superadmin": true, "access_zones": ["competitors", "traditional"], "membership": "Superadministrador & Head Coach"}'::jsonb,
        raw_user_meta_data = COALESCE(raw_user_meta_data, '{}'::jsonb) ||
          '{"name": "J. Pedrosa (Superadmin)", "role": "admin"}'::jsonb,
        updated_at = NOW()
    WHERE id = v_superadmin_id;

    -- Asegurar perfil con rol 'admin' en public.athletes
    INSERT INTO public.athletes (
      id, email, username, name, role, membership, access_zones, avatar, focus, onboarding_completed, billing_status
    ) VALUES (
      v_superadmin_id,
      'jx.pedrosa@gmail.com',
      'jx.pedrosa',
      'J. Pedrosa (Superadmin)',
      'admin',
      'Superadministrador & Head Coach',
      '["competitors", "traditional"]'::jsonb,
      'JP',
      'Superadministración Global del Box',
      true,
      'active'
    )
    ON CONFLICT (id) DO UPDATE SET
      role = 'admin',
      name = 'J. Pedrosa (Superadmin)',
      membership = 'Superadministrador & Head Coach',
      access_zones = '["competitors", "traditional"]'::jsonb,
      onboarding_completed = true,
      billing_status = 'active',
      avatar = 'JP',
      updated_at = NOW();
  END IF;
END $$;





