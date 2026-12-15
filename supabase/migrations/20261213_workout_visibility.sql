-- ============================================================================
-- MIGRACIÓN: VISIBILIDAD ESTRICTA DE ENTRENAMIENTOS (competidor | gimnasio | ambos)
-- ============================================================================
-- 100% Idempotente y atómica. Ejecutar en Supabase SQL Editor.

BEGIN;

-- 1. Columna obligatoria `visibility` en public.workouts + backfill coherente
ALTER TABLE public.workouts
  ADD COLUMN IF NOT EXISTS visibility TEXT;

UPDATE public.workouts
SET visibility = CASE
  WHEN zone = 'competitors' THEN 'competidor'
  ELSE 'gimnasio'
END
WHERE visibility IS NULL
   OR visibility NOT IN ('competidor', 'gimnasio', 'ambos');

ALTER TABLE public.workouts
  ALTER COLUMN visibility SET NOT NULL;

ALTER TABLE public.workouts
  ALTER COLUMN visibility DROP DEFAULT;

-- 2. Constraints estrictas de dominio y coherencia visibility <-> zone (sin silenciar errores)
ALTER TABLE public.workouts DROP CONSTRAINT IF EXISTS workouts_visibility_chk;
ALTER TABLE public.workouts
  ADD CONSTRAINT workouts_visibility_chk
  CHECK (visibility IN ('competidor', 'gimnasio', 'ambos'));

ALTER TABLE public.workouts DROP CONSTRAINT IF EXISTS workouts_visibility_zone_chk;
ALTER TABLE public.workouts
  ADD CONSTRAINT workouts_visibility_zone_chk
  CHECK (
    (visibility = 'competidor' AND zone = 'competitors')
    OR (visibility = 'gimnasio' AND zone = 'traditional')
    OR (visibility = 'ambos' AND zone IN ('competitors', 'traditional'))
  );

CREATE INDEX IF NOT EXISTS idx_workouts_visibility
  ON public.workouts (visibility);

-- 3. Perfil exclusivo determinista en servidor ('admin' | 'competidor' | 'gimnasio' | NULL)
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

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  IF NOT v_onboarding THEN
    RETURN NULL;
  END IF;

  IF NOT (
    v_billing = 'active'
    OR (v_billing = 'trial' AND v_trial_ends IS NOT NULL AND v_trial_ends > NOW())
  ) THEN
    RETURN NULL;
  END IF;

  -- Exclusividad determinista: aunque un plan heredado incluya ambas zonas,
  -- un atleta no-admin nunca resuelve a ambos perfiles simultáneamente.
  IF COALESCE(v_zones, '[]'::jsonb) ? 'competitors' THEN
    RETURN 'competidor';
  ELSIF COALESCE(v_zones, '[]'::jsonb) ? 'traditional' THEN
    RETURN 'gimnasio';
  END IF;

  RETURN NULL;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, auth, pg_temp STABLE;

REVOKE ALL ON FUNCTION public.resolve_user_workout_profile() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.resolve_user_workout_profile() TO authenticated;

-- 4. Verificación estricta de visibilidad por perfil (deny-by-default)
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

REVOKE ALL ON FUNCTION public.can_view_workout_visibility(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_view_workout_visibility(TEXT) TO authenticated;

-- 5. Endurecer RLS en public.workouts, public.box_weekly_schedules y public.weekly_athlete_plans
DROP POLICY IF EXISTS "workouts_read" ON public.workouts;
CREATE POLICY "workouts_read" ON public.workouts
  FOR SELECT TO authenticated USING (
    public.can_view_workout_visibility(visibility)
  );

DROP POLICY IF EXISTS "box_schedule_read" ON public.box_weekly_schedules;
CREATE POLICY "box_schedule_read" ON public.box_weekly_schedules
  FOR SELECT TO authenticated USING (
    public.resolve_user_workout_profile() IN ('admin', 'competidor')
    AND (
      workout_id IS NULL
      OR EXISTS (
        SELECT 1 FROM public.workouts w
        WHERE w.id = public.box_weekly_schedules.workout_id
          AND w.visibility IN ('competidor', 'ambos')
      )
    )
  );

DROP POLICY IF EXISTS "weekly_plans_select" ON public.weekly_athlete_plans;
CREATE POLICY "weekly_plans_select" ON public.weekly_athlete_plans
  FOR SELECT TO authenticated USING (
    public.is_admin()
    OR (
      athlete_id = auth.uid()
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

-- 6. Triggers de integridad en escritura: impedir asignaciones cruzadas en BD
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

COMMIT;
