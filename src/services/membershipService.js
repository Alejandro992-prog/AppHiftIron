import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { INITIAL_PLANS } from '../data/initialPlans';
import {
  validatePlanPayload,
  validateSubscriptionPayload,
  formatSafeErrorMessage,
  safeLogger,
  generateSecureId
} from '../utils/validators';

const STORAGE_KEY_PLANS = 'hift_plans_v1';
const STORAGE_KEY_SUBS = 'hift_subscriptions_v1';
const STORAGE_KEY_LOGS = 'hift_session_logs_v1';

// Helpers locales para persistencia en modo sin conexión / local
function getLocalPlans() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_PLANS);
    if (!raw) {
      localStorage.setItem(STORAGE_KEY_PLANS, JSON.stringify(INITIAL_PLANS));
      return [...INITIAL_PLANS];
    }
    return JSON.parse(raw);
  } catch (e) {
    safeLogger.warn('Error leyendo planes locales:', e);
    return [...INITIAL_PLANS];
  }
}

function saveLocalPlans(plans) {
  try {
    localStorage.setItem(STORAGE_KEY_PLANS, JSON.stringify(plans));
  } catch (e) {
    safeLogger.warn('Error guardando planes locales:', e);
  }
}

function getLocalSubscriptions() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_SUBS);
    return raw ? JSON.parse(raw) : [];
  } catch (e) {
    return [];
  }
}

function saveLocalSubscriptions(subs) {
  try {
    localStorage.setItem(STORAGE_KEY_SUBS, JSON.stringify(subs));
  } catch (e) {
    safeLogger.warn('Error guardando suscripciones locales:', e);
  }
}

export const membershipService = {
  /**
   * 1. Obtener todas las tarifas configuradas (Coach o Atleta)
   */
  async getPlans() {
    if (!isSupabaseConfigured || !supabase) {
      return getLocalPlans();
    }

    try {
      const { data, error } = await supabase
        .from('plans')
        .select('*')
        .order('is_active', { ascending: false })
        .order('price_cents', { ascending: true });

      if (error) throw error;
      if (!data || data.length === 0) {
        return getLocalPlans();
      }

      // Sincronizar copia local
      saveLocalPlans(data);
      return data;
    } catch (err) {
      safeLogger.error('[membershipService.getPlans]:', err);
      return getLocalPlans();
    }
  },

  /**
   * 2. Crear una nueva tarifa
   */
  async createPlan(inputDto) {
    const validated = validatePlanPayload(inputDto);
    const planId = validated.id || generateSecureId();
    const payload = { ...validated, id: planId };

    if (!isSupabaseConfigured || !supabase) {
      const current = getLocalPlans();
      const updated = [payload, ...current];
      saveLocalPlans(updated);
      return payload;
    }

    try {
      const { data, error } = await supabase
        .from('plans')
        .insert(payload)
        .select()
        .single();

      if (error) throw error;

      // Actualizar cache local
      const current = getLocalPlans();
      saveLocalPlans([data, ...current.filter(p => p.id !== data.id)]);
      return data;
    } catch (err) {
      safeLogger.error('[membershipService.createPlan]:', err);
      throw new Error(formatSafeErrorMessage(err, 'No se pudo crear la tarifa en la base de datos.'));
    }
  },

  /**
   * 3. Actualizar una tarifa existente
   */
  async updatePlan(id, inputDto) {
    const validated = validatePlanPayload({ ...inputDto, id });

    if (!isSupabaseConfigured || !supabase) {
      const current = getLocalPlans();
      const updated = current.map(p => (p.id === id ? { ...p, ...validated } : p));
      saveLocalPlans(updated);
      return validated;
    }

    try {
      const { data, error } = await supabase
        .from('plans')
        .update(validated)
        .eq('id', id)
        .select()
        .single();

      if (error) throw error;

      const current = getLocalPlans();
      saveLocalPlans(current.map(p => (p.id === id ? data : p)));
      return data;
    } catch (err) {
      safeLogger.error('[membershipService.updatePlan]:', err);
      throw new Error(formatSafeErrorMessage(err, 'No se pudo actualizar la tarifa.'));
    }
  },

  /**
   * 4. Activar o desactivar una tarifa
   */
  async togglePlanStatus(id, currentStatus) {
    const newStatus = !currentStatus;

    if (!isSupabaseConfigured || !supabase) {
      const current = getLocalPlans();
      const updated = current.map(p => (p.id === id ? { ...p, is_active: newStatus } : p));
      saveLocalPlans(updated);
      return newStatus;
    }

    try {
      const { error } = await supabase
        .from('plans')
        .update({ is_active: newStatus, updated_at: new Date().toISOString() })
        .eq('id', id);

      if (error) throw error;

      const current = getLocalPlans();
      saveLocalPlans(current.map(p => (p.id === id ? { ...p, is_active: newStatus } : p)));
      return newStatus;
    } catch (err) {
      safeLogger.error('[membershipService.togglePlanStatus]:', err);
      throw new Error(formatSafeErrorMessage(err, 'Error cambiando visibilidad de la tarifa.'));
    }
  },

  /**
   * 5. Obtener la suscripción activa de un atleta (con renovación automática si venció y auto_renew está activo)
   */
  async getAthleteSubscription(athleteId) {
    if (!athleteId) return null;

    const today = new Date().toISOString().split('T')[0];

    if (!isSupabaseConfigured || !supabase) {
      let subs = getLocalSubscriptions();
      let active = subs.find(
        s => s.athlete_id === athleteId && s.status === 'active' && s.end_date >= today
      );

      // Si no hay activa vigente, pero hay una vencida con auto_renew = true, renovarla automáticamente
      if (!active) {
        const expiredWithRenewal = subs.find(
          s => s.athlete_id === athleteId && s.status === 'active' && s.end_date < today && s.auto_renew === true
        );

        if (expiredWithRenewal) {
          const plans = getLocalPlans();
          const plan = plans.find(p => p.id === expiredWithRenewal.plan_id);
          const durationDays = plan?.duration_days || 30;

          const newStart = today;
          const newEndObj = new Date(newStart);
          newEndObj.setDate(newEndObj.getDate() + durationDays);
          const newEnd = newEndObj.toISOString().split('T')[0];

          const isSessions = plan?.billing_type === 'sessions';
          const newSessions = isSessions ? (plan?.session_limit || 12) : null;

          active = {
            ...expiredWithRenewal,
            start_date: newStart,
            end_date: newEnd,
            remaining_sessions: newSessions,
            total_sessions: newSessions,
            updated_at: new Date().toISOString()
          };

          subs = subs.map(s => s.id === active.id ? active : s);
          saveLocalSubscriptions(subs);
        }
      }

      if (!active) return null;

      const plans = getLocalPlans();
      const plan = plans.find(p => p.id === active.plan_id) || null;
      return { ...active, plan };
    }

    try {
      // 1. Buscar suscripción vigente
      const { data, error } = await supabase
        .from('athlete_subscriptions')
        .select('*, plans(*)')
        .eq('athlete_id', athleteId)
        .eq('status', 'active')
        .gte('end_date', today)
        .order('end_date', { ascending: true })
        .limit(1)
        .maybeSingle();

      if (error) throw error;
      if (data) {
        return {
          ...data,
          plan: data.plans
        };
      }

      // 2. Si no hay suscripción vigente pero hay una con auto_renew activa vencida, renovarla
      const { data: expiredRenewable } = await supabase
        .from('athlete_subscriptions')
        .select('*, plans(*)')
        .eq('athlete_id', athleteId)
        .eq('status', 'active')
        .eq('auto_renew', true)
        .lt('end_date', today)
        .order('end_date', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (expiredRenewable && expiredRenewable.plans) {
        const plan = expiredRenewable.plans;
        const durationDays = plan.duration_days || 30;
        const newStart = today;
        const newEndObj = new Date(newStart);
        newEndObj.setDate(newEndObj.getDate() + durationDays);
        const newEnd = newEndObj.toISOString().split('T')[0];
        const isSessions = plan.billing_type === 'sessions';
        const newSessions = isSessions ? (plan.session_limit || 12) : null;

        const { data: renewedSub, error: renewErr } = await supabase
          .from('athlete_subscriptions')
          .update({
            start_date: newStart,
            end_date: newEnd,
            remaining_sessions: newSessions,
            total_sessions: newSessions,
            updated_at: new Date().toISOString()
          })
          .eq('id', expiredRenewable.id)
          .select('*, plans(*)')
          .single();

        if (!renewErr && renewedSub) {
          return {
            ...renewedSub,
            plan: renewedSub.plans
          };
        }
      }

      return null;
    } catch (err) {
      safeLogger.warn('[membershipService.getAthleteSubscription]:', err);
      return null;
    }
  },

  /**
   * 5.1 Cancelar renovación automática (el cliente mantiene el acceso hasta end_date sin renovarse)
   */
  async cancelAutoRenew(subscriptionId, athleteId) {
    if (!subscriptionId) throw new Error('ID de suscripción no válido.');

    if (!isSupabaseConfigured || !supabase) {
      const subs = getLocalSubscriptions();
      const updated = subs.map(s => {
        if (s.id === subscriptionId) {
          return { ...s, auto_renew: false, updated_at: new Date().toISOString() };
        }
        return s;
      });
      saveLocalSubscriptions(updated);
      return true;
    }

    try {
      // Invocación a función atómica con verificación estricta de propiedad
      const { data, error } = await supabase.rpc('set_subscription_auto_renew', {
        p_subscription_id: subscriptionId,
        p_auto_renew: false
      });

      if (error) throw error;
      if (data && data.success === false) {
        throw new Error(data.message || 'No se pudo cancelar la renovación automática.');
      }
      return true;
    } catch (err) {
      safeLogger.error('[membershipService.cancelAutoRenew]:', err);
      throw new Error(formatSafeErrorMessage(err, 'No se pudo cancelar la renovación automática.'));
    }
  },

  /**
   * 5.2 Reactivar renovación automática
   */
  async reactivateAutoRenew(subscriptionId, athleteId) {
    if (!subscriptionId) throw new Error('ID de suscripción no válido.');

    if (!isSupabaseConfigured || !supabase) {
      const subs = getLocalSubscriptions();
      const updated = subs.map(s => {
        if (s.id === subscriptionId) {
          return { ...s, auto_renew: true, updated_at: new Date().toISOString() };
        }
        return s;
      });
      saveLocalSubscriptions(updated);
      return true;
    }

    try {
      // Invocación a función atómica con verificación estricta de propiedad
      const { data, error } = await supabase.rpc('set_subscription_auto_renew', {
        p_subscription_id: subscriptionId,
        p_auto_renew: true
      });

      if (error) throw error;
      if (data && data.success === false) {
        throw new Error(data.message || 'No se pudo reactivar la renovación automática.');
      }
      return true;
    } catch (err) {
      safeLogger.error('[membershipService.reactivateAutoRenew]:', err);
      throw new Error(formatSafeErrorMessage(err, 'No se pudo reactivar la renovación automática.'));
    }
  },

  /**
   * 6. Asignar tarifa/membresía a un atleta (Coach)
   */
  async assignPlanToAthlete(athleteId, planId, customOptions = {}) {
    const plans = await this.getPlans();
    const selectedPlan = plans.find(p => p.id === planId);
    if (!selectedPlan) {
      throw new Error('La tarifa seleccionada no existe.');
    }

    const startDate = customOptions.startDate || new Date().toISOString().split('T')[0];
    const durationDays = customOptions.durationDays || selectedPlan.duration_days || 30;

    const endDateObj = new Date(startDate);
    endDateObj.setDate(endDateObj.getDate() + durationDays);
    const endDate = endDateObj.toISOString().split('T')[0];

    const isSessions = selectedPlan.billing_type === 'sessions';
    const totalSessions = isSessions ? (customOptions.sessions || selectedPlan.session_limit || 12) : null;
    const remainingSessions = isSessions ? totalSessions : null;

    const subPayload = validateSubscriptionPayload({
      athlete_id: athleteId,
      plan_id: planId,
      status: 'active',
      start_date: startDate,
      end_date: endDate,
      total_sessions: totalSessions,
      remaining_sessions: remainingSessions,
      auto_renew: customOptions.autoRenew !== undefined ? customOptions.autoRenew : true
    });

    if (!isSupabaseConfigured || !supabase) {
      const subs = getLocalSubscriptions();
      const filtered = subs.filter(s => s.athlete_id !== athleteId);
      const newSub = { ...subPayload, id: generateSecureId(), created_at: new Date().toISOString() };
      saveLocalSubscriptions([...filtered, newSub]);
      return newSub;
    }

    try {
      // 1. Desactivar suscripciones previas activas del atleta
      await supabase
        .from('athlete_subscriptions')
        .update({ status: 'cancelled', updated_at: new Date().toISOString() })
        .eq('athlete_id', athleteId)
        .eq('status', 'active');

      // 2. Insertar nueva suscripción
      const { data: newSub, error: subError } = await supabase
        .from('athlete_subscriptions')
        .insert(subPayload)
        .select()
        .single();

      if (subError) throw subError;

      // 3. Sincronizar public.athletes (membership, access_zones y subscription_renewal_date)
      await supabase
        .from('athletes')
        .update({
          membership: selectedPlan.name,
          access_zones: selectedPlan.access_zones,
          subscription_renewal_date: endDate,
          updated_at: new Date().toISOString()
        })
        .eq('id', athleteId);

      return newSub;
    } catch (err) {
      safeLogger.error('[membershipService.assignPlanToAthlete]:', err);
      throw new Error(formatSafeErrorMessage(err, 'No se pudo asignar la tarifa al atleta.'));
    }
  },

  /**
   * 6.1 Obtener todas las suscripciones activas para cálculo de ingresos del Coach
   */
  async getAllActiveSubscriptions() {
    if (!isSupabaseConfigured || !supabase) {
      return getLocalSubscriptions().filter(s => s.status === 'active');
    }

    try {
      const { data, error } = await supabase
        .from('athlete_subscriptions')
        .select('*, plans(*)')
        .eq('status', 'active')
        .order('end_date', { ascending: true });

      if (error) throw error;
      return data || [];
    } catch (err) {
      safeLogger.warn('[membershipService.getAllActiveSubscriptions]:', err);
      return getLocalSubscriptions().filter(s => s.status === 'active');
    }
  },

  /**
   * 7. Validar acceso y descontar sesión atómicamente al reservar o entrar
   */
  async validateAndConsumeAccess(athleteId, targetZone, reservationId = null) {
    if (!athleteId) {
      return {
        allowed: false,
        reason: 'NO_ACTIVE_MEMBERSHIP',
        message: 'No hay usuario autenticado.'
      };
    }

    // Modo conectado: RPC con bloqueo de fila en PostgreSQL
    if (isSupabaseConfigured && supabase) {
      try {
        const { data, error } = await supabase.rpc('consume_membership_session', {
          p_athlete_id: athleteId,
          p_required_zone: targetZone,
          p_reservation_id: reservationId,
          p_action: 'booking_deduction'
        });

        if (error) throw error;
        return data;
      } catch (err) {
        safeLogger.error('[consume_membership_session RPC failed, falling back]:', err);
      }
    }

    // Modo local / Fallback
    const sub = await this.getAthleteSubscription(athleteId);
    if (!sub) {
      return {
        allowed: false,
        reason: 'NO_ACTIVE_MEMBERSHIP',
        message: 'No tienes ninguna tarifa o membresía activa en este momento.'
      };
    }

    const plan = sub.plan;
    const allowedZones = Array.isArray(plan?.access_zones) ? plan.access_zones : ['traditional'];

    if (!allowedZones.includes(targetZone)) {
      return {
        allowed: false,
        reason: 'ZONE_RESTRICTED',
        message: `Tu tarifa (${plan?.name || 'Actual'}) no incluye acceso a la zona: ${targetZone}.`
      };
    }

    if (plan?.billing_type === 'time_based') {
      return {
        allowed: true,
        billing_type: 'time_based',
        subscription_id: sub.id,
        message: 'Acceso libre válido.'
      };
    }

    if (plan?.billing_type === 'sessions') {
      const remaining = sub.remaining_sessions !== null ? sub.remaining_sessions : 0;
      if (remaining <= 0) {
        return {
          allowed: false,
          reason: 'NO_SESSIONS_LEFT',
          message: 'Has agotado las sesiones de tu bono mensual.'
        };
      }

      const newBalance = remaining - 1;
      const subs = getLocalSubscriptions();
      const updated = subs.map(s =>
        s.id === sub.id
          ? {
              ...s,
              remaining_sessions: newBalance,
              status: newBalance === 0 ? 'exhausted' : 'active',
              updated_at: new Date().toISOString()
            }
          : s
      );
      saveLocalSubscriptions(updated);

      return {
        allowed: true,
        billing_type: 'sessions',
        subscription_id: sub.id,
        remaining_sessions: newBalance,
        message: `Sesión descontada correctamente. Te quedan ${newBalance} sesiones.`
      };
    }

    return { allowed: true, message: 'Acceso autorizado.' };
  },

  /**
   * 8. Reembolsar sesión por cancelación dentro del horario permitido
   */
  async refundSession(subscriptionId, athleteId, reservationId, zone) {
    if (!subscriptionId) return;

    if (isSupabaseConfigured && supabase) {
      try {
        const { data, error } = await supabase.rpc('refund_membership_session', {
          p_subscription_id: subscriptionId,
          p_athlete_id: athleteId,
          p_reservation_id: reservationId,
          p_zone: zone || 'traditional',
          p_notes: 'Sesión devuelta por cancelación dentro de plazo'
        });

        if (error) throw error;
        return data;
      } catch (e) {
        safeLogger.warn('Error reembolsando sesión en Supabase:', e);
      }
    } else {
      const subs = getLocalSubscriptions();
      const updated = subs.map(s => {
        if (s.id === subscriptionId && s.remaining_sessions !== null) {
          const newBal = Math.min((s.remaining_sessions || 0) + 1, s.total_sessions || 999);
          return { ...s, remaining_sessions: newBal, status: 'active' };
        }
        return s;
      });
      saveLocalSubscriptions(updated);
    }
  }
};
