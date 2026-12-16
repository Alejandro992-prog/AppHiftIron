-- ============================================================================
-- MIGRACIÓN: GARANTIZAR ORDEN DE SECURITY DEFINER (session_user) Y RGPD ART. 9
-- ============================================================================
-- 1. Asegura que un replay lexicográfico posterior a
--    20261214_security_performance_hardening.sql mantenga session_user +
--    auth.uid() IS NULL en lugar de current_user = 'postgres'.
-- 2. Exige consentimiento RGPD Art. 9 (health_readiness = TRUE) también en
--    lectura (readiness_select) para el atleta titular y para admin.
-- ============================================================================

-- 1. protect_athlete_role()
CREATE OR REPLACE FUNCTION public.protect_athlete_role()
RETURNS TRIGGER AS $$
BEGIN
  IF COALESCE(auth.jwt() ->> 'role', '') = 'service_role'
     OR (session_user IN ('postgres', 'supabase_admin', 'supabase_auth_admin') AND auth.uid() IS NULL)
     OR pg_trigger_depth() > 1
     OR public.is_admin() THEN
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

REVOKE ALL ON FUNCTION public.protect_athlete_role() FROM PUBLIC, anon, authenticated;

-- 2. prevent_direct_athlete_delete()
CREATE OR REPLACE FUNCTION public.prevent_direct_athlete_delete()
RETURNS TRIGGER AS $$
BEGIN
  IF COALESCE(auth.jwt() ->> 'role', '') = 'service_role'
     OR (session_user IN ('postgres', 'supabase_admin', 'supabase_auth_admin') AND auth.uid() IS NULL)
     OR pg_trigger_depth() > 1 THEN
    RETURN OLD;
  END IF;

  RAISE EXCEPTION 'Operación no permitida: las bajas de atletas deben realizarse mediante la función segura admin_delete_athlete o delete_own_account.';
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, auth, pg_temp;

REVOKE ALL ON FUNCTION public.prevent_direct_athlete_delete() FROM PUBLIC, anon, authenticated;

-- 3. consume_membership_session()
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
    IF NOT v_is_service THEN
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

-- 4. refund_membership_session()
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

-- 5. RGPD Art. 9: exigir health_readiness = TRUE también al alumno en SELECT sobre readiness_logs
DROP POLICY IF EXISTS "readiness_select" ON public.readiness_logs;
CREATE POLICY "readiness_select" ON public.readiness_logs
  FOR SELECT TO authenticated USING (
    (athlete_id = (select auth.uid()) OR public.is_admin())
    AND EXISTS (
      SELECT 1 FROM public.user_consents uc
      WHERE uc.athlete_id = public.readiness_logs.athlete_id
        AND uc.health_readiness = TRUE
    )
  );
