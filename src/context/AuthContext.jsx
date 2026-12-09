import React, { createContext, useContext, useState, useEffect, useMemo } from 'react';
import { 
  fetchAthletesFromSupabase, 
  loginWithSupabaseAuth,
  logoutSupabaseAuth,
  fetchAthleteProfile,
  registerAthleteInSupabaseAuth,
  registerGymTrialInSupabase,
  completeCompetitorOnboardingInSupabase,
  deleteAthleteFromSupabase,
  fetchConsentsFromSupabase,
  upsertConsentsInSupabase,
  requestPasswordReset,
  updateUserPassword,
  updateAthleteRenewalDateInSupabase,
  updateAthleteGroupInSupabase
} from '../services/supabaseService';
import { membershipService } from '../services/membershipService';
import { supabase, isSupabaseConfigured, initialAuthFlowType } from '../lib/supabase';
import { safeLogger } from '../utils/validators';

const AuthContext = createContext();

/**
 * Calcula el estado de la prueba gratuita de 15 días en Gimnasio.
 * Al expirar (día 15+), isExpired pasa a true para bloquear acceso hasta integrar pasarela de pago.
 */
export function computeGymTrialState(user, subscription = null, nowMs = Date.now()) {
  if (!user || user.role === 'admin' || user.isPreviewMode) {
    return { isTrial: false, isExpired: false, daysRemaining: null, daysElapsed: 0, trialEndsAt: null };
  }

  if (subscription?.status === 'active' && (subscription?.plan?.price_cents ?? 0) > 0) {
    return { isTrial: false, isExpired: false, daysRemaining: null, daysElapsed: 0, trialEndsAt: null };
  }

  const billingStatus = user.billingStatus || 'active';

  if (billingStatus === 'expired' || billingStatus === 'past_due' || billingStatus === 'cancelled') {
    return { isTrial: true, isExpired: true, daysRemaining: 0, daysElapsed: 15, trialEndsAt: user.trialEndsAt || null };
  }

  if (billingStatus === 'active' && !user.trialEndsAt) {
    return { isTrial: false, isExpired: false, daysRemaining: null, daysElapsed: 0, trialEndsAt: null };
  }

  const fallbackOriginStr = user.trialStartedAt || user.createdAt || null;
  const startMs = fallbackOriginStr ? Date.parse(fallbackOriginStr) : null;
  const endMs = user.trialEndsAt
    ? Date.parse(user.trialEndsAt)
    : startMs && !Number.isNaN(startMs)
      ? startMs + 15 * 86400000
      : null;

  // Fail-secure: si está en modo trial pero no hay fechas verificables, bloquear hasta confirmar perfil real
  if (!endMs || Number.isNaN(endMs)) {
    return { isTrial: true, isExpired: true, daysRemaining: 0, daysElapsed: 15, trialEndsAt: null };
  }

  const diffMs = endMs - nowMs;
  const isExpired = diffMs <= 0;
  const daysRemaining = isExpired ? 0 : Math.max(1, Math.ceil(diffMs / 86400000));
  const originMs = startMs && !Number.isNaN(startMs) ? startMs : endMs - 15 * 86400000;
  const daysElapsed = Math.max(0, Math.min(15, Math.floor((nowMs - originMs) / 86400000)));

  return {
    isTrial: true,
    isExpired,
    daysRemaining,
    daysElapsed,
    trialEndsAt: new Date(endMs).toISOString()
  };
}

export function AuthProvider({ children }) {
  // Lista de atletas sincronizados desde Supabase
  const [athletes, setAthletes] = useState([]);

  // Sesión activa del usuario autenticado
  const [currentUser, setCurrentUser] = useState(null);

  // Estado de carga inicial mientras se verifica la sesión en Supabase Auth
  const [isLoadingAuth, setIsLoadingAuth] = useState(() => Boolean(isSupabaseConfigured && supabase));

  // Modo de recuperación de contraseña y enlace de invitación
  const [isRecoveryMode, setIsRecoveryMode] = useState(() => initialAuthFlowType === 'recovery');
  const [isInviteFlow] = useState(() => initialAuthFlowType === 'invite');

  // Sesión de coach original cuando se previsualiza la app como alumno
  const [coachSessionUser, setCoachSessionUser] = useState(null);

  // Suscripción activa del atleta
  const [currentSubscription, setCurrentSubscription] = useState(null);

  // RGPD & LOPDGDD Consents state: { [userId]: { terms: true, health_readiness: bool, leaderboard: bool, updatedAt: string } }
  const [consents, setConsents] = useState({});

  // Limpieza de claves obsoletas que pudieran existir de versiones anteriores
  useEffect(() => {
    try {
      [
        'hift_athletes_list_v2',
        'hift_current_session',
        'hift_user_consents_v1',
        'hift_workouts_v3',
        'hift_athlete_plans_v2',
        'hift_weekly_athlete_plans_v1',
        'hift_box_weekly_schedule_v1',
        'hift_prs_v3',
        'hift_athlete_prs_v1',
        'hift_performance_logs_v1',
        'hift_completed_exercises',
        'hift_readiness_logs_v1',
        'hift_custom_logo',
        'hift_active_zone_v3'
      ].forEach(k => localStorage.removeItem(k));
    } catch (e) {
      safeLogger.warn('Error limpiando almacenamiento local anterior:', e);
    }
  }, []);

  // Función auxiliar para cargar atletas
  const refreshAthletes = async () => {
    if (!isSupabaseConfigured) return;
    try {
      const remoteAthletes = await fetchAthletesFromSupabase();
      if (remoteAthletes) {
        setAthletes(remoteAthletes);
      }
    } catch (err) {
      safeLogger.error('Error refrescando atletas:', err);
    }
  };

  const refreshSubscription = async (userId = currentUser?.id) => {
    if (!userId) {
      setCurrentSubscription(null);
      return;
    }
    try {
      const sub = await membershipService.getAthleteSubscription(userId);
      setCurrentSubscription(sub);
    } catch (e) {
      safeLogger.warn('Error cargando suscripción:', e);
    }
  };

  useEffect(() => {
    if (currentUser?.id) {
      refreshSubscription(currentUser.id);
    } else {
      setCurrentSubscription(null);
    }
  }, [currentUser?.id]);

  // Helper para normalizar el usuario según su rol estricto verificado
  const buildUserObject = (sessionUser, profile) => {
    const isSuperAdminEmail =
      (sessionUser?.email || profile?.email || '').trim().toLowerCase() === 'jx.pedrosa@gmail.com';

    const isStrictAdmin = Boolean(
      isSuperAdminEmail ||
      profile?.role === 'admin' ||
      sessionUser?.app_metadata?.role === 'admin'
    );

    if (profile) {
      return {
        ...profile,
        role: isStrictAdmin ? 'admin' : (profile.role || 'athlete'),
        isSuperAdmin: isSuperAdminEmail,
        membership: isSuperAdminEmail
          ? 'Superadministrador & Head Coach'
          : (profile.membership || (isStrictAdmin ? 'Head Coach & Administrador' : 'Atleta Hift Box')),
        accessZones: isStrictAdmin
          ? ['competitors', 'traditional']
          : (Array.isArray(profile.accessZones) ? profile.accessZones : ['traditional']),
        subscriptionRenewalDate: profile.subscriptionRenewalDate || null,
        groupId: profile.groupId || null,
        onboardingCompleted: isStrictAdmin ? true : profile.onboardingCompleted !== false,
        billingStatus: isStrictAdmin ? 'active' : (profile.billingStatus || 'active'),
        trialStartedAt: profile.trialStartedAt || null,
        trialEndsAt: profile.trialEndsAt || null,
        createdAt: profile.createdAt || null
      };
    }

    const verifiedZones = Array.isArray(sessionUser.app_metadata?.access_zones)
      ? sessionUser.app_metadata.access_zones
      : ['traditional'];

    const isCompetitorFallback = verifiedZones.includes('competitors') && !verifiedZones.includes('traditional');
    return {
      id: sessionUser.id,
      email: sessionUser.email,
      name: isSuperAdminEmail
        ? 'J. Pedrosa (Superadmin)'
        : (sessionUser.user_metadata?.name || sessionUser.email.split('@')[0]),
      role: isStrictAdmin ? 'admin' : 'athlete',
      isSuperAdmin: isSuperAdminEmail,
      membership: isSuperAdminEmail
        ? 'Superadministrador & Head Coach'
        : (isStrictAdmin ? 'Head Coach & Administrador' : (sessionUser.app_metadata?.membership || 'Atleta Hift Box')),
      accessZones: isStrictAdmin ? ['competitors', 'traditional'] : verifiedZones,
      avatar: isSuperAdminEmail ? 'JP' : (isStrictAdmin ? 'HC' : (sessionUser.user_metadata?.avatar || 'A')),
      focus: isSuperAdminEmail ? 'Gestión Global del Box' : (sessionUser.user_metadata?.focus || ''),
      onboardingCompleted: isStrictAdmin ? true : (isCompetitorFallback ? false : true),
      billingStatus: isStrictAdmin ? 'active' : (isCompetitorFallback ? 'active' : 'trial'),
      trialStartedAt: null,
      trialEndsAt: null
    };
  };

  // 1. Escuchar el estado de autenticación oficial de Supabase Auth
  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      return;
    }

    let isMounted = true;

    // Verificar si ya existe una sesión guardada y válida al cargar la aplicación
    supabase.auth.getSession().then(async ({ data: { session }, error }) => {
      if (!isMounted) return;
      if (error) {
        safeLogger.warn('Error recuperando sesión Supabase:', error);
        setIsLoadingAuth(false);
        return;
      }

      if (session?.user) {
        const profile = await fetchAthleteProfile(session.user.id);
        if (isMounted) {
          const userObj = buildUserObject(session.user, profile);
          setCurrentUser(userObj);

          // Cargar consentimientos
          fetchConsentsFromSupabase(userObj.id).then(userConsent => {
            if (userConsent && isMounted) {
              setConsents(prev => ({ ...prev, [userObj.id]: userConsent }));
            }
          });

          // Si el usuario es Coach/Admin, cargar lista completa de atletas
          if (userObj.role === 'admin') {
            refreshAthletes();
          }
        }
      }
      if (isMounted) setIsLoadingAuth(false);
    });

    // Suscribirse a cambios en tiempo real (login, logout, refresh de token, recuperación)
    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (!isMounted) return;

      if (event === 'PASSWORD_RECOVERY') {
        setIsRecoveryMode(true);
      } else if (event === 'SIGNED_IN' && session?.user) {
        const profile = await fetchAthleteProfile(session.user.id);
        const userObj = buildUserObject(session.user, profile);
        setCurrentUser(userObj);
        if (userObj.role === 'admin') {
          refreshAthletes();
        }
      } else if (event === 'SIGNED_OUT') {
        setCurrentUser(null);
        setAthletes([]);
        setCoachSessionUser(null);
        setIsRecoveryMode(false);
      }
      setIsLoadingAuth(false);
    });

    return () => {
      isMounted = false;
      subscription?.unsubscribe();
    };
  }, []);

  // Login Seguro contra Supabase Auth (Bcrypt en servidor + JWT)
  const loginWithCredentials = async (identifier, password) => {
    if (!isSupabaseConfigured) {
      return { 
        success: false, 
        error: 'Supabase no está configurado en .env. Verifica tus claves.' 
      };
    }

    const res = await loginWithSupabaseAuth(identifier, password);
    if (res.success && res.user) {
      setCurrentUser(res.user);
      
      // Cargar consentimientos del usuario
      fetchConsentsFromSupabase(res.user.id).then(userConsent => {
        if (userConsent) {
          setConsents(prev => ({ ...prev, [res.user.id]: userConsent }));
        }
      });

      // Si es admin, refrescar catálogo de atletas
      if (res.user.role === 'admin') {
        refreshAthletes();
      }

      return { success: true, user: res.user };
    }

    return { 
      success: false, 
      error: res.error || 'Credenciales no válidas.' 
    };
  };

  // Alta de nuevo atleta mediante invitación criptográfica oficial de Supabase Auth
  const addAthlete = async (name = '', email = '', membershipZone = 'traditional', focus = 'Musculación General', planId = null, subscriptionRenewalDate = null, groupId = null) => {
    const cleanName = (name || '').trim();
    const cleanEmail = (email || '').trim().toLowerCase();
    if (!cleanEmail) {
      throw new Error('El correo electrónico es obligatorio para generar la invitación.');
    }

    // Si se indicó una tarifa previa, comprobar sus zonas y nombre
    let selectedPlan = null;
    if (planId) {
      try {
        const plans = await membershipService.getPlans();
        selectedPlan = plans.find(p => p.id === planId) || null;
      } catch (e) {
        safeLogger.warn('Error obteniendo plan seleccionado:', e);
      }
    }

    const isCompetitor = membershipZone === 'competitors' || Boolean(selectedPlan?.access_zones?.includes('competitors'));
    const assignedZones = isCompetitor ? ['competitors'] : ['traditional'];
    const assignedMembership = selectedPlan?.name || (isCompetitor ? 'CrossFit Competitors' : 'Gimnasio Fitness');

    const res = await registerAthleteInSupabaseAuth({
      name: cleanName,
      email: cleanEmail,
      role: 'athlete',
      membership: assignedMembership,
      accessZones: assignedZones,
      focus: focus || (isCompetitor ? 'Halterofilia & WODs' : 'Hipertrofia & Fuerza'),
      subscriptionRenewalDate,
      groupId
    });

    if (res.success && res.user) {
      let assignedSub = null;
      if (planId) {
        try {
          assignedSub = await membershipService.assignPlanToAthlete(res.user.id, planId, { 
            autoRenew: true,
            startDate: subscriptionRenewalDate || new Date().toISOString().split('T')[0]
          });
        } catch (planErr) {
          safeLogger.warn('Error asignando tarifa al alta del atleta:', planErr);
        }
      }

      // Refrescar lista de atletas
      await refreshAthletes();
      return {
        ...res.user,
        assignedPlan: selectedPlan,
        subscription: assignedSub
      };
    } else {
      safeLogger.error('Error registrando atleta:', res.error);
      throw new Error(res.error || 'No se pudo crear la invitación para el atleta.');
    }
  };

  // Autorregistro público en entorno Gimnasio con trial de 15 días
  const registerGymTrial = async (payload) => {
    const res = await registerGymTrialInSupabase(payload);
    if (res.success && res.user) {
      setCurrentUser(res.user);
      const userConsent = await fetchConsentsFromSupabase(res.user.id);
      if (userConsent) {
        setConsents(prev => ({ ...prev, [res.user.id]: userConsent }));
      }
    }
    return res;
  };

  // Finalización de onboarding obligatorio para Competidores
  const completeCompetitorOnboarding = async (payload) => {
    if (!currentUser?.id) {
      return { success: false, error: 'Sesión no iniciada.' };
    }
    const res = await completeCompetitorOnboardingInSupabase(currentUser.id, payload, {
      requirePassword: isInviteFlow
    });
    if (res.success) {
      setCurrentUser(prev => ({
        ...prev,
        ...(res.profile || {}),
        onboardingCompleted: true
      }));
      const userConsent = await fetchConsentsFromSupabase(currentUser.id);
      if (userConsent) {
        setConsents(prev => ({ ...prev, [currentUser.id]: userConsent }));
      }
    }
    return res;
  };

  // Actualizar fecha de cobro / renovación de un alumno
  const updateAthleteRenewalDate = async (athleteId, renewalDate) => {
    if (!athleteId) return false;
    setAthletes(prev => prev.map(a => a.id === athleteId ? { ...a, subscriptionRenewalDate: renewalDate } : a));
    if (currentUser && currentUser.id === athleteId) {
      setCurrentUser(prev => ({ ...prev, subscriptionRenewalDate: renewalDate }));
    }
    if (isSupabaseConfigured) {
      await updateAthleteRenewalDateInSupabase(athleteId, renewalDate);
    }
    return true;
  };

  // Asignar o cambiar grupo a un alumno
  const updateAthleteGroup = async (athleteId, groupId) => {
    if (!athleteId) return false;
    setAthletes(prev => prev.map(a => a.id === athleteId ? { ...a, groupId } : a));
    if (currentUser && currentUser.id === athleteId) {
      setCurrentUser(prev => ({ ...prev, groupId }));
    }
    if (isSupabaseConfigured) {
      await updateAthleteGroupInSupabase(athleteId, groupId);
    }
    return true;
  };

  const completeProfile = (athleteId, profileData) => {
    // Proteger contra manipulación: solo el propio atleta o un administrador pueden actualizar el perfil
    const isSelf = currentUser && currentUser.id === athleteId;
    const isCoach = currentUser && (currentUser.role === 'admin' || Boolean(coachSessionUser));

    if (!isSelf && !isCoach) {
      safeLogger.warn('Violación de autorización: No tienes permisos para actualizar este perfil de atleta.');
      return;
    }

    // Proteger contra escalada de privilegios: los atletas no pueden modificar rol ni zonas
    const { role: _r, accessZones: _az, membership: _m, id: _i, email: _e, ...safeProfileData } = profileData || {};

    let updatedTarget = null;
    setAthletes(prev => prev.map(a => {
      if (a.id === athleteId) {
        updatedTarget = {
          ...a,
          ...safeProfileData,
          status: 'active'
        };
        return updatedTarget;
      }
      return a;
    }));

    if (isSupabaseConfigured && supabase && athleteId) {
      // Persistir perfil completo en la base de datos
      supabase
        .from('athletes')
        .update({
          focus: safeProfileData.focus || safeProfileData.goal || 'Entrenamiento General',
          phone: safeProfileData.phone || null,
          experience: safeProfileData.experience || null,
          injuries: safeProfileData.injuries || null
        })
        .eq('id', athleteId)
        .then(({ error }) => {
          if (error) safeLogger.warn('Aviso persistiendo perfil de atleta:', error);
        });
    }

    if (currentUser && currentUser.id === athleteId) {
      setCurrentUser(prev => ({
        ...prev,
        ...safeProfileData,
        status: 'active'
      }));
    }
  };

  // Check if current user has access to a specific zone ('competitors' | 'traditional')
  const canAccessZone = (zone) => {
    if (!currentUser) return false;
    if (currentUser.role === 'admin' || Boolean(coachSessionUser)) return true;
    
    // Si tiene suscripción activa cargada, verificar tipo y balance de sesiones
    if (currentSubscription) {
      const plan = currentSubscription.plan;
      const allowedZones = Array.isArray(plan?.access_zones) 
        ? plan.access_zones 
        : (currentUser.accessZones || ['traditional']);

      if (!allowedZones.includes(zone)) {
        return false;
      }

      if (plan?.billing_type === 'sessions') {
        const remaining = currentSubscription.remaining_sessions !== null ? currentSubscription.remaining_sessions : 0;
        if (remaining <= 0) return false;
      }

      return true;
    }

    // Verificación por perfil del atleta alineada con PostgreSQL
    if (currentUser.accessZones && Array.isArray(currentUser.accessZones)) {
      return currentUser.accessZones.includes(zone);
    }

    return zone === 'traditional';
  };

  const consumeSession = async (zone, reservationId = null) => {
    if (!currentUser?.id) return { allowed: false, message: 'No hay usuario autenticado.' };
    const res = await membershipService.validateAndConsumeAccess(currentUser.id, zone, reservationId);
    if (res.allowed) {
      await refreshSubscription(currentUser.id);
    }
    return res;
  };

  const DEFAULT_CONSENTS = Object.freeze({
    terms: true,
    health_readiness: false,
    leaderboard: false, // RGPD Art. 25: Privacidad desde el diseño (Opt-in estricto)
    policyVersion: 'v1.0_2026_ES'
  });

  const isEffectiveAdmin = currentUser?.role === 'admin' || Boolean(coachSessionUser);

  const userEnvironment = useMemo(() => {
    if (!currentUser) return null;
    if (isEffectiveAdmin && !currentUser.isPreviewMode) return 'all';
    const zones = Array.isArray(currentUser.accessZones) ? currentUser.accessZones : ['traditional'];
    if (zones.includes('competitors') && !zones.includes('traditional')) return 'competitors';
    if (zones.includes('traditional') && !zones.includes('competitors')) return 'traditional';
    return zones.includes('competitors') ? 'competitors' : 'traditional';
  }, [currentUser, isEffectiveAdmin]);

  const requiresCompetitorOnboarding = useMemo(() => {
    if (!currentUser || isEffectiveAdmin || currentUser.isPreviewMode) return false;
    if (userEnvironment !== 'competitors') return false;
    return currentUser.onboardingCompleted === false;
  }, [currentUser, isEffectiveAdmin, userEnvironment]);

  const gymTrialState = useMemo(() => {
    return computeGymTrialState(currentUser, currentSubscription);
  }, [currentUser, currentSubscription]);

  // RGPD & LOPDGDD Consents helpers
  const getUserConsents = (userId = currentUser?.id) => {
    if (!userId) return { ...DEFAULT_CONSENTS };
    return consents[userId] || { ...DEFAULT_CONSENTS };
  };

  const updateConsent = async (consentKey, value, userId = currentUser?.id) => {
    if (!userId) return false;
    const newConsentData = {
      ...(consents[userId] || DEFAULT_CONSENTS),
      [consentKey]: value,
      updatedAt: new Date().toISOString(),
      policyVersion: 'v1.0_2026_ES'
    };
    setConsents(prev => ({ ...prev, [userId]: newConsentData }));
    if (isSupabaseConfigured) {
      return await upsertConsentsInSupabase(userId, newConsentData);
    }
    return true;
  };

  // Portabilidad de Datos (Art. 20 RGPD): Genera y descarga un JSON con todos los datos personales
  const exportUserData = (userId = currentUser?.id) => {
    if (!userId) return;
    try {
      const athleteInfo = athletes.find(a => a.id === userId) || currentUser;
      const userConsentData = consents[userId] || {};

      const exportPayload = {
        title: 'Copia de Seguridad y Portabilidad de Datos Personales (RGPD Art. 20)',
        source: 'Hift Iron Box App',
        exportedAt: new Date().toISOString(),
        regulation: 'Reglamento General de Protección de Datos (UE 2016/679) & LOPDGDD 3/2018 (España)',
        dataSubject: {
          id: athleteInfo.id,
          name: athleteInfo.name,
          username: athleteInfo.username,
          email: athleteInfo.email,
          membership: athleteInfo.membership,
          role: athleteInfo.role,
          focus: athleteInfo.focus || null,
          phone: athleteInfo.phone || null,
          injuriesReported: athleteInfo.injuries || 'Ninguna'
        },
        consentsAuditLog: userConsentData
      };

      const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(exportPayload, null, 2));
      const downloadAnchor = document.createElement('a');
      const safeName = (athleteInfo.username || athleteInfo.name || 'usuario').replace(/[^a-zA-Z0-9_-]/g, '_');
      downloadAnchor.setAttribute('href', dataStr);
      downloadAnchor.setAttribute('download', `mis_datos_hift_box_${safeName}.json`);
      document.body.appendChild(downloadAnchor);
      downloadAnchor.click();
      downloadAnchor.remove();
      return true;
    } catch (err) {
      safeLogger.error('Error al exportar datos RGPD:', err);
      return false;
    }
  };

  // Derecho de Supresión / "Derecho al Olvido" (Art. 17 RGPD)
  const deleteUserAccount = async (userId = currentUser?.id) => {
    // Si el Coach está previsualizando a un alumno, bloquear para no borrarlo por error
    if (coachSessionUser || currentUser?.isPreviewMode) {
      safeLogger.warn('Operación bloqueada: No se puede eliminar una cuenta en modo previsualización.');
      return false;
    }

    if (!userId) return false;

    // Control de acceso: solo el propio titular o un administrador pueden solicitar la supresión
    const isSelf = currentUser && currentUser.id === userId;
    if (!isSelf && !isEffectiveAdmin) {
      safeLogger.warn('Violación de autorización: No tienes permisos para eliminar la cuenta de otro atleta.');
      return false;
    }

    // Eliminar de lista de atletas
    setAthletes(prev => prev.filter(a => a.id !== userId));
    
    // Purgar consentimientos
    setConsents(prev => {
      const copy = { ...prev };
      delete copy[userId];
      return copy;
    });

    // Purgar en Supabase (ejecuta RPC delete_own_account o admin_delete_athlete que purga auth.users en cascada)
    if (isSupabaseConfigured) {
      try {
        await deleteAthleteFromSupabase(userId);
      } catch (err) {
        safeLogger.warn('Error purgando cuenta en Supabase:', err);
      }
    }

    // Si es el usuario activo actual, cerrar sesión y purgar JWT
    if (currentUser?.id === userId) {
      await logoutSupabaseAuth();
      setCurrentUser(null);
    }
    return true;
  };

  // Previsualizar programación como alumno desde el panel de Coach sin perder la sesión original
  const loginAsAthlete = (athleteId) => {
    // Verificación de control de acceso: solo administradores pueden suplantar la vista previa
    if (!isEffectiveAdmin) {
      safeLogger.warn('Violación de autorización: Se requieren privilegios de Administrador / Head Coach para previsualizar como alumno.');
      return false;
    }

    const target = athletes.find(a => a.id === athleteId);
    if (target) {
      if (currentUser?.role === 'admin' && !coachSessionUser) {
        setCoachSessionUser(currentUser);
      }
      setCurrentUser({
        ...target,
        isPreviewMode: true // Flag de seguridad para prevenir mutación de datos reales en previsualización
      });
      return true;
    }
    return false;
  };

  // Volver a la sesión de Coach tras previsualizar
  const revertToCoach = () => {
    if (coachSessionUser) {
      setCurrentUser(coachSessionUser);
      setCoachSessionUser(null);
      return true;
    }
    return false;
  };

  const logout = async () => {
    setCoachSessionUser(null);
    await logoutSupabaseAuth();
    setCurrentUser(null);
  };

  return (
    <AuthContext.Provider value={{
      currentUser,
      athletes,
      isSupabaseConfigured,
      isLoadingAuth,
      isAuthenticated: !!currentUser,
      isAdmin: isEffectiveAdmin,
      isImpersonatingAthlete: Boolean(coachSessionUser),
      userEnvironment,
      requiresCompetitorOnboarding,
      gymTrialState,
      isInviteFlow,
      revertToCoach,
      canAccessZone,
      currentSubscription,
      refreshSubscription,
      consumeSession,
      loginWithCredentials,
      registerGymTrial,
      completeCompetitorOnboarding,
      loginAsAthlete,
      logout,
      addAthlete,
      updateAthleteRenewalDate,
      updateAthleteGroup,
      refreshAthletes,
      completeProfile,
      setCurrentUser,
      getUserConsents,
      updateConsent,
      exportUserData,
      deleteUserAccount,
      isRecoveryMode,
      setIsRecoveryMode,
      requestPasswordReset,
      updateUserPassword
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within an AuthProvider');
  return ctx;
}
