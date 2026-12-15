-- ============================================================================
-- MIGRACIÓN: ENDURECIMIENTO DE SEGURIDAD, RLS Y RENDIMIENTO (CYBERGUARD)
-- ============================================================================
-- 100% Idempotente. Aplica:
-- 1. Revocación de privilegios anon en tablas de membresías y funciones SECURITY DEFINER.
-- 2. Endurecimiento de is_admin(), prevent_direct_athlete_delete() y RPCs de sesiones.
-- 3. Optimización de políticas RLS con (select auth.uid()) y separación de FOR ALL.
-- 4. Consentimiento RGPD Art. 9 obligatorio en escritura de readiness_logs.
-- 5. Índices en claves foráneas y unicidad de logs por reserva.
-- ============================================================================

-- 1.1 Revocar privilegios del rol anónimo en tablas de tarifas y suscripciones
REVOKE ALL ON TABLE public.plans, public.athlete_subscriptions, public.membership_session_logs FROM anon;

-- 1.2 Ajustar default de access_zones y constraint de longitudes en public.athletes
ALTER TABLE public.athletes
  ALTER COLUMN access_zones SET DEFAULT '["traditional"]'::jsonb;

ALTER TABLE public.athletes DROP CONSTRAINT IF EXISTS athletes_len_chk;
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
ALTER TABLE public.athletes VALIDATE CONSTRAINT athletes_len_chk;

-- 1.3 Endurecer public.is_admin() sin email hardcodeado
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN AS $$
DECLARE
  v_role TEXT;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN FALSE;
  END IF;

  -- Confiar exclusivamente en app_metadata (gestionado en servidor) o public.athletes.role
  IF (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin' THEN
    RETURN TRUE;
  END IF;

  SELECT role INTO v_role FROM public.athletes WHERE id = auth.uid();
  RETURN COALESCE(v_role = 'admin', FALSE);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, auth, pg_temp STABLE;

REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated, service_role;

-- 1.4 Asegurar prevent_direct_athlete_delete() y revocar EXECUTE público/anónimo en triggers
CREATE OR REPLACE FUNCTION public.prevent_direct_athlete_delete()
RETURNS TRIGGER AS $$
BEGIN
  IF current_user IN ('postgres', 'supabase_auth_admin')
     OR COALESCE(auth.jwt() ->> 'role', '') = 'service_role'
     OR pg_trigger_depth() > 1 THEN
    RETURN OLD;
  END IF;

  RAISE EXCEPTION 'Operación no permitida: las bajas de atletas deben realizarse mediante la función segura admin_delete_athlete o delete_own_account.';
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, auth, pg_temp;

REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.protect_athlete_role() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.prevent_direct_athlete_delete() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.sync_athlete_role_to_auth() FROM PUBLIC, anon, authenticated;

-- 1.5 Índices únicos parciales de idempotencia y endurecimiento de RPCs de membresías
CREATE UNIQUE INDEX IF NOT EXISTS uq_membership_session_logs_deduction_reservation
  ON public.membership_session_logs (reservation_id)
  WHERE action = 'booking_deduction' AND reservation_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_membership_session_logs_refund_reservation
  ON public.membership_session_logs (reservation_id)
  WHERE action = 'refund_cancellation' AND reservation_id IS NOT NULL;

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
    v_caller_uid UUID;
BEGIN
    v_caller_uid := auth.uid();

    IF current_user <> 'postgres' AND COALESCE(auth.jwt() ->> 'role', '') <> 'service_role' THEN
        IF v_caller_uid IS NULL OR (v_caller_uid <> p_athlete_id AND NOT public.is_admin()) THEN
            RAISE EXCEPTION 'Acceso denegado: Violación de aislamiento de datos (IDOR)'
                USING ERRCODE = 'insufficient_privilege';
        END IF;
    END IF;

    IF p_required_zone NOT IN ('traditional', 'competitors', 'open_box') THEN
        RETURN jsonb_build_object(
            'allowed', FALSE,
            'reason', 'INVALID_ZONE',
            'message', 'Zona de entrenamiento especificada no es válida.'
        );
    END IF;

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

    IF NOT FOUND THEN
        RETURN jsonb_build_object(
            'allowed', FALSE,
            'reason', 'NO_ACTIVE_MEMBERSHIP',
            'message', 'No tienes ninguna tarifa o membresía activa.'
        );
    END IF;

    IF NOT (v_sub.access_zones ? p_required_zone) THEN
        RETURN jsonb_build_object(
            'allowed', FALSE,
            'reason', 'ZONE_RESTRICTED',
            'message', 'Tu tarifa actual (' || v_sub.plan_name || ') no incluye acceso a la zona: ' || p_required_zone
        );
    END IF;

    IF v_sub.billing_type = 'time_based' THEN
        RETURN jsonb_build_object(
            'allowed', TRUE,
            'billing_type', 'time_based',
            'subscription_id', v_sub.id,
            'message', 'Acceso ilimitado válido.'
        );
    END IF;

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

REVOKE ALL ON FUNCTION public.consume_membership_session(UUID, TEXT, UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.consume_membership_session(UUID, TEXT, UUID, TEXT) TO authenticated, service_role;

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
    v_is_privileged BOOLEAN := (
        current_user = 'postgres'
        OR COALESCE(auth.jwt() ->> 'role', '') = 'service_role'
        OR public.is_admin()
    );
    v_sub RECORD;
    v_new_bal INTEGER;
BEGIN
    IF current_user <> 'postgres' AND COALESCE(auth.jwt() ->> 'role', '') <> 'service_role' THEN
        IF v_caller_uid IS NULL OR (v_caller_uid <> p_athlete_id AND NOT public.is_admin()) THEN
            RAISE EXCEPTION 'Acceso denegado: Violación de aislamiento de datos (IDOR)'
                USING ERRCODE = 'insufficient_privilege';
        END IF;
    END IF;

    -- Los usuarios no administradores solo pueden solicitar reembolso sobre una reserva suya cancelada y previamente descontada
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

REVOKE ALL ON FUNCTION public.set_subscription_auto_renew(UUID, BOOLEAN) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_subscription_auto_renew(UUID, BOOLEAN) TO authenticated, service_role;

-- 1.6 Optimización de políticas RLS: (select auth.uid()) + eliminación de solapamientos FOR ALL

-- A. WORKOUTS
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

-- B. BOX WEEKLY SCHEDULES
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

-- C. ATLETAS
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

-- C2. GRUPOS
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

-- D. WEEKLY ATHLETE PLANS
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

-- E. PRS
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

-- F. PERFORMANCE LOGS
DROP POLICY IF EXISTS "perf_logs_manage" ON public.performance_logs;
CREATE POLICY "perf_logs_manage" ON public.performance_logs
  FOR ALL TO authenticated
  USING (athlete_id = (select auth.uid()) OR public.is_admin())
  WITH CHECK (athlete_id = (select auth.uid()) OR public.is_admin());

-- G. READINESS LOGS (RGPD Art. 9: consentimiento requerido también en escritura)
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

-- H. COMPLETED EXERCISES
DROP POLICY IF EXISTS "completed_ex_manage" ON public.completed_exercises;
CREATE POLICY "completed_ex_manage" ON public.completed_exercises
  FOR ALL TO authenticated
  USING (athlete_id = (select auth.uid()) OR public.is_admin())
  WITH CHECK (athlete_id = (select auth.uid()) OR public.is_admin());

-- I. USER CONSENTS
DROP POLICY IF EXISTS "consents_select" ON public.user_consents;
CREATE POLICY "consents_select" ON public.user_consents
  FOR SELECT TO authenticated USING (athlete_id = (select auth.uid()) OR public.is_admin());

DROP POLICY IF EXISTS "consents_insert_own" ON public.user_consents;
CREATE POLICY "consents_insert_own" ON public.user_consents
  FOR INSERT TO authenticated WITH CHECK (athlete_id = (select auth.uid()));

DROP POLICY IF EXISTS "consents_update_own" ON public.user_consents;
CREATE POLICY "consents_update_own" ON public.user_consents
  FOR UPDATE TO authenticated
  USING (athlete_id = (select auth.uid()))
  WITH CHECK (athlete_id = (select auth.uid()));

-- J. RESERVATIONS
DROP POLICY IF EXISTS "reservations_select" ON public.reservations;
CREATE POLICY "reservations_select" ON public.reservations
  FOR SELECT TO authenticated USING (athlete_id = (select auth.uid()) OR public.is_admin());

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

-- K. PLANS
DROP POLICY IF EXISTS "Cualquiera autenticado puede ver planes activos" ON public.plans;
DROP POLICY IF EXISTS "Solo coach puede gestionar planes" ON public.plans;
DROP POLICY IF EXISTS "plans_admin_insert" ON public.plans;
DROP POLICY IF EXISTS "plans_admin_update" ON public.plans;
DROP POLICY IF EXISTS "plans_admin_delete" ON public.plans;

CREATE POLICY "Cualquiera autenticado puede ver planes activos"
  ON public.plans FOR SELECT TO authenticated
  USING (is_active = TRUE OR public.is_admin());
CREATE POLICY "plans_admin_insert"
  ON public.plans FOR INSERT TO authenticated WITH CHECK (public.is_admin());
CREATE POLICY "plans_admin_update"
  ON public.plans FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "plans_admin_delete"
  ON public.plans FOR DELETE TO authenticated USING (public.is_admin());

-- L. ATHLETE SUBSCRIPTIONS
DROP POLICY IF EXISTS "Atleta ve sus suscripciones" ON public.athlete_subscriptions;
DROP POLICY IF EXISTS "Admin gestiona suscripciones" ON public.athlete_subscriptions;
DROP POLICY IF EXISTS "athlete_subscriptions_admin_insert" ON public.athlete_subscriptions;
DROP POLICY IF EXISTS "athlete_subscriptions_admin_update" ON public.athlete_subscriptions;
DROP POLICY IF EXISTS "athlete_subscriptions_admin_delete" ON public.athlete_subscriptions;

CREATE POLICY "Atleta ve sus suscripciones"
  ON public.athlete_subscriptions FOR SELECT TO authenticated
  USING (athlete_id = (select auth.uid()) OR public.is_admin());
CREATE POLICY "athlete_subscriptions_admin_insert"
  ON public.athlete_subscriptions FOR INSERT TO authenticated WITH CHECK (public.is_admin());
CREATE POLICY "athlete_subscriptions_admin_update"
  ON public.athlete_subscriptions FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "athlete_subscriptions_admin_delete"
  ON public.athlete_subscriptions FOR DELETE TO authenticated USING (public.is_admin());

-- M. MEMBERSHIP SESSION LOGS
DROP POLICY IF EXISTS "Atleta ve sus logs de sesiones" ON public.membership_session_logs;
DROP POLICY IF EXISTS "Admin gestiona logs de sesiones" ON public.membership_session_logs;
DROP POLICY IF EXISTS "membership_session_logs_admin_insert" ON public.membership_session_logs;
DROP POLICY IF EXISTS "membership_session_logs_admin_update" ON public.membership_session_logs;
DROP POLICY IF EXISTS "membership_session_logs_admin_delete" ON public.membership_session_logs;

CREATE POLICY "Atleta ve sus logs de sesiones"
  ON public.membership_session_logs FOR SELECT TO authenticated
  USING (athlete_id = (select auth.uid()) OR public.is_admin());
CREATE POLICY "membership_session_logs_admin_insert"
  ON public.membership_session_logs FOR INSERT TO authenticated WITH CHECK (public.is_admin());
CREATE POLICY "membership_session_logs_admin_update"
  ON public.membership_session_logs FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "membership_session_logs_admin_delete"
  ON public.membership_session_logs FOR DELETE TO authenticated USING (public.is_admin());

-- 1.7 Índices en claves foráneas sin cobertura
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

-- 1.8 Datos semilla de planes (idempotente)
INSERT INTO public.plans (id, name, description, billing_type, price_cents, duration_days, session_limit, access_zones, is_active)
VALUES
    ('11111111-1111-4111-a111-111111111111', 'Bono Mensual 12 Sesiones', 'Acceso a 12 clases al mes con reserva en WODs y Musculación', 'sessions', 6500, 30, 12, '["competitors", "traditional"]'::jsonb, true),
    ('22222222-2222-4222-a222-222222222222', 'Membresía Ilimitada Competitor', 'Acceso libre e ilimitado 30 días a Competitors Hub, Gym y Open Box', 'time_based', 8500, 30, NULL, '["competitors", "traditional", "open_box"]'::jsonb, true),
    ('33333333-3333-4333-a333-333333333333', 'Gym Fitness Tradicional', 'Acceso libre a zona de musculación y rutinas guiadas por grupos musculares', 'time_based', 4500, 30, NULL, '["traditional"]'::jsonb, true),
    ('44444444-4444-4444-a444-444444444444', 'Bono 8 Sesiones', 'Ideal para atletas que combinan con otros deportes (2 días / semana)', 'sessions', 5000, 30, 8, '["competitors", "traditional"]'::jsonb, true)
ON CONFLICT (id) DO NOTHING;
