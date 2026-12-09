-- ============================================================================
-- MIGRACIÓN: AISLAMIENTO COMPETIDORES VS GIMNASIO, ONBOARDING Y TRIAL 15 DÍAS
-- ============================================================================
-- 100% Idempotente: puede ejecutarse múltiples veces en Supabase SQL Editor.

-- 0. ASEGURAR ESQUEMA BASE COMPLEMENTARIO (GRUPOS, FUNCIÓN is_admin Y TIMER SETTINGS)
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

CREATE TABLE IF NOT EXISTS public.groups (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name TEXT NOT NULL,
  description TEXT,
  color TEXT DEFAULT '#ff2d78',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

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
END $$;

ALTER TABLE public.athletes
  ADD COLUMN IF NOT EXISTS subscription_renewal_date DATE,
  ADD COLUMN IF NOT EXISTS group_id UUID REFERENCES public.groups(id) ON DELETE SET NULL;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN AS $$
DECLARE
  v_role TEXT;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN FALSE;
  END IF;

  IF lower(COALESCE(auth.jwt() ->> 'email', '')) = 'jx.pedrosa@gmail.com' THEN
    RETURN TRUE;
  END IF;

  IF (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin' THEN
    RETURN TRUE;
  END IF;

  SELECT role INTO v_role FROM public.athletes WHERE id = auth.uid();
  RETURN COALESCE(v_role = 'admin', FALSE);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, auth, pg_temp STABLE;

REVOKE EXECUTE ON FUNCTION public.is_admin() FROM anon;

ALTER TABLE public.groups ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.groups FROM anon;

DROP POLICY IF EXISTS "groups_read" ON public.groups;
CREATE POLICY "groups_read" ON public.groups
  FOR SELECT TO authenticated USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.athletes a
      WHERE a.id = auth.uid()
        AND a.group_id = public.groups.id
    )
  );

DROP POLICY IF EXISTS "groups_admin_manage" ON public.groups;
CREATE POLICY "groups_admin_manage" ON public.groups
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

ALTER TABLE public.workouts
  ADD COLUMN IF NOT EXISTS view_mode TEXT DEFAULT 'structured',
  ADD COLUMN IF NOT EXISTS classic_content TEXT,
  ADD COLUMN IF NOT EXISTS timer_settings JSONB DEFAULT '{}'::jsonb;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'workouts_view_mode_check'
  ) THEN
    ALTER TABLE public.workouts
      ADD CONSTRAINT workouts_view_mode_check
      CHECK (view_mode IN ('structured', 'classic'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'workouts_classic_content_len_check'
  ) THEN
    ALTER TABLE public.workouts
      ADD CONSTRAINT workouts_classic_content_len_check
      CHECK (classic_content IS NULL OR char_length(classic_content) <= 20000);
  END IF;
END $$;

-- 1. NUEVAS COLUMNAS EN public.athletes
ALTER TABLE public.athletes
  ADD COLUMN IF NOT EXISTS onboarding_completed BOOLEAN DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS trial_started_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS trial_ends_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS billing_status TEXT DEFAULT 'active';

-- Backfill seguro: no bloquear cuentas de atletas ni admins creadas antes de esta migración
UPDATE public.athletes
SET onboarding_completed = TRUE,
    billing_status = COALESCE(billing_status, 'active')
WHERE onboarding_completed IS DISTINCT FROM TRUE
  AND created_at < NOW();

-- Asegurar constraint válida para billing_status
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'athletes_billing_status_check'
  ) THEN
    ALTER TABLE public.athletes
      ADD CONSTRAINT athletes_billing_status_check
      CHECK (billing_status IN ('trial', 'active', 'expired', 'past_due', 'cancelled'));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_athletes_billing_trial
  ON public.athletes (billing_status, trial_ends_at);

-- 2. LÍMITE DE TAMAÑO JSONB PARA timer_settings EN public.workouts (Anti-DoS)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'workouts_timer_settings_size_check'
  ) THEN
    ALTER TABLE public.workouts
      ADD CONSTRAINT workouts_timer_settings_size_check
      CHECK (
        timer_settings IS NULL
        OR (jsonb_typeof(timer_settings) = 'object' AND pg_column_size(timer_settings) < 2500000)
      );
  END IF;
END $$;

-- 3. FUNCIÓN RLS EN SERVIDOR: VERIFICAR ACCESO ACTIVO A ENTORNO (AISLAMIENTO + ONBOARDING + TRIAL 15 DÍAS)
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

REVOKE ALL ON FUNCTION public.has_active_zone_access(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_active_zone_access(TEXT) TO authenticated;

-- 4. ENDURECER POLÍTICAS RLS DE ENTORNO (AISLAMIENTO ESTRICTO COMPETIDORES VS GIMNASIO)
DROP POLICY IF EXISTS "workouts_read" ON public.workouts;
CREATE POLICY "workouts_read" ON public.workouts
  FOR SELECT TO authenticated USING (
    public.has_active_zone_access(zone)
  );

DROP POLICY IF EXISTS "box_schedule_read" ON public.box_weekly_schedules;
CREATE POLICY "box_schedule_read" ON public.box_weekly_schedules
  FOR SELECT TO authenticated USING (
    public.has_active_zone_access('competitors')
  );

DROP POLICY IF EXISTS "weekly_plans_select" ON public.weekly_athlete_plans;
CREATE POLICY "weekly_plans_select" ON public.weekly_athlete_plans
  FOR SELECT TO authenticated USING (
    public.is_admin()
    OR (
      athlete_id = auth.uid()
      AND (
        public.has_active_zone_access('competitors')
        OR public.has_active_zone_access('traditional')
      )
    )
  );

DROP POLICY IF EXISTS "reservations_insert" ON public.reservations;
CREATE POLICY "reservations_insert" ON public.reservations
  FOR INSERT TO authenticated WITH CHECK (
    public.is_admin()
    OR (
      athlete_id = auth.uid()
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
    OR (athlete_id = auth.uid() AND reservation_date >= CURRENT_DATE)
  )
  WITH CHECK (
    public.is_admin()
    OR (
      athlete_id = auth.uid()
      AND reservation_date >= CURRENT_DATE
      AND status IN ('confirmed', 'cancelled')
      AND public.has_active_zone_access(zone)
    )
  );

-- 5. BLINDAJE DE protect_athlete_role() (CONGELA TRIAL, BILLING Y EVITA BYPASS DE ONBOARDING VACÍO)
CREATE OR REPLACE FUNCTION public.protect_athlete_role()
RETURNS TRIGGER AS $$
BEGIN
  IF current_user = 'postgres' OR auth.role() = 'service_role' OR public.is_admin() THEN
    RETURN NEW;
  END IF;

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

    -- Transición estrictamente unidireccional y con datos personales mínimos
    IF COALESCE(OLD.onboarding_completed, FALSE) = TRUE THEN
      NEW.onboarding_completed := TRUE;
    ELSIF COALESCE(NEW.onboarding_completed, FALSE) = TRUE THEN
      IF char_length(trim(coalesce(NEW.name, ''))) < 2 OR char_length(trim(coalesce(NEW.phone, ''))) < 6 THEN
        RAISE EXCEPTION 'Debes completar nombre y teléfono válidos para finalizar el onboarding.';
      END IF;
    END IF;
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

-- 6. BLINDAJE DE handle_new_user() (SEPARACIÓN DE ENTORNO COMPETIDOR INVITADO VS GIMNASIO TRIAL 15 DÍAS)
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
    -- Alta iniciada por Admin para Competidores: entorno exclusivo y onboarding obligatorio al entrar
    v_zones       := '["competitors"]'::jsonb;
    v_membership  := 'CrossFit Competitors';
    v_focus       := 'Halterofilia & WODs';
    v_onboarding  := FALSE;
    v_billing     := 'active';
    v_trial_start := NULL;
    v_trial_end   := NULL;
  ELSE
    -- Autorregistro público en Gimnasio: trial automático de 15 días en servidor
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

  INSERT INTO public.user_consents (athlete_id, terms, health_readiness, leaderboard, policy_version)
  VALUES (NEW.id, true, false, false, 'v1.0_2026_ES')
  ON CONFLICT (athlete_id) DO NOTHING;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, auth, pg_temp;
