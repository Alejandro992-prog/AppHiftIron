import React, { useState, useEffect, useMemo } from 'react';
import {
  LayoutDashboard,
  Calendar,
  Users,
  Layers,
  Activity,
  Tag,
  UploadCloud,
  Dumbbell,
  Settings,
  Plus,
  UserPlus,
  Search,
  Copy,
  Check,
  CheckCircle2,
  ShieldAlert,
  Eye,
  LogOut,
  Database,
  Image as ImageIcon,
  Timer,
  Calculator,
  Smartphone,
  ChevronRight,
  Lock,
  FileText,
  Filter,
  Pencil,
  Trash2,
  TrendingUp,
  Wallet
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useWorkouts } from '../../context/WorkoutContext';
import BrandLogo from '../common/BrandLogo';
import GroupManagementModule from './GroupManagementModule';
import PlanManagementModule from './PlanManagementModule';
import RevenueAnalyticsModule, { formatCurrencyEUR, resolveAthleteTariff } from './RevenueAnalyticsModule';
import WordImporter from './WordImporter';
import InviteAthleteModal from './InviteAthleteModal';
import CreateRoutineModal from './CreateRoutineModal';
import SupabaseSyncModal from './SupabaseSyncModal';
import AssignPlanModal from './AssignPlanModal';
import AthleteProfileModal from './AthleteProfileModal';
import RoutineDetail from '../athlete/RoutineDetail';
import BoxTimer from '../timer/BoxTimer';
import WeekNavigator from '../shared/WeekNavigator';
import { groupService } from '../../services/groupService';
import { membershipService } from '../../services/membershipService';
import { RECOVERY_STATES, calculateThreeDayMovingAverage } from '../../utils/recoveryScore';
import { formatLocalDate, getWeekDays, shiftWeekKey } from '../../utils/weekManager';
import {
  VISIBILITY_LABELS,
  resolveWorkoutVisibility,
  resolveUserProfileType,
  filterWorkoutsByProfile,
  filterWorkoutsForGroupAthletes
} from '../../utils/workoutVisibility';

export default function CoachWebPortal({
  onSwitchToMobileSimulator,
  onOpenPrivacy
}) {
  const {
    currentUser,
    isAdmin,
    athletes,
    logout,
    loginAsAthlete,
    isImpersonatingAthlete,
    revertToCoach
  } = useAuth();

  const {
    workouts,
    deleteWorkout,
    weeklyAthletePlans,
    weeklyGroupPlans,
    selectedWeek,
    setSelectedWeek,
    assignWorkoutToAthleteDay,
    copyAthleteWeekPlan,
    assignWorkoutToGroupDay,
    copyGroupWeekPlan,
    applyAthleteWeekToGroup,
    managingAthleteId,
    setManagingAthleteId,
    customLogoUrl,
    updateCustomLogo,
    readinessLogs,
    getAthleteReadinessHistory,
    isSupabaseConfigured,
    openPercentageCalc
  } = useWorkouts();

  // Active desktop section:
  // 'overview' | 'planner' | 'routines' | 'athletes' | 'groups' | 'readiness' | 'importer' | 'memberships' | 'timer' | 'settings'
  const [activeSection, setActiveSection] = useState('overview');

  // Modals state
  const [isInviteModalOpen, setIsInviteModalOpen] = useState(false);
  const [isCreateRoutineModalOpen, setIsCreateRoutineModalOpen] = useState(false);
  const [routineToEdit, setRoutineToEdit] = useState(null);
  const [isSupabaseModalOpen, setIsSupabaseModalOpen] = useState(false);
  const [isAssignTariffModalOpen, setIsAssignTariffModalOpen] = useState(false);
  const [selectedAthleteForTariff, setSelectedAthleteForTariff] = useState(null);
  const [selectedAthleteForProfile, setSelectedAthleteForProfile] = useState(null);

  const handleOpenCreateRoutine = () => {
    setRoutineToEdit(null);
    setIsCreateRoutineModalOpen(true);
  };

  const handleEditRoutine = (workout, e) => {
    if (e) e.stopPropagation();
    setRoutineToEdit(workout);
    setIsCreateRoutineModalOpen(true);
  };

  const handleDeleteRoutine = (workout, e) => {
    if (e) e.stopPropagation();
    if (!workout?.id) return;
    if (window.confirm(`¿Estás seguro de que quieres eliminar la rutina "${workout.title}" del catálogo?`)) {
      deleteWorkout(workout.id);
      if (selectedRoutinePreview?.id === workout.id) {
        setSelectedRoutinePreview(null);
      }
    }
  };

  // Desktop filters & search
  const [athleteSearch, setAthleteSearch] = useState('');
  const [athleteGroupFilter, setAthleteGroupFilter] = useState('all');
  const [athleteZoneFilter, setAthleteZoneFilter] = useState('all');
  const [readinessFilter, setReadinessFilter] = useState('all');
  const [routineSearch, setRoutineSearch] = useState('');
  const [routineCategoryFilter, setRoutineCategoryFilter] = useState('all');
  const [selectedRoutinePreview, setSelectedRoutinePreview] = useState(null);
  const [plannerAthleteSearch, setPlannerAthleteSearch] = useState('');
  const [plannerGroupFilter, setPlannerGroupFilter] = useState('all');
  const [plannerMode, setPlannerMode] = useState('athlete'); // 'athlete' | 'group'
  const [managingGroupId, setManagingGroupId] = useState('');
  const [groupPlanToast, setGroupPlanToast] = useState(null);

  const [groupsList, setGroupsList] = useState([]);
  const [plansList, setPlansList] = useState([]);
  const [subscriptionsList, setSubscriptionsList] = useState([]);
  const [copiedId, setCopiedId] = useState(null);
  const [timerPreset, setTimerPreset] = useState(null);

  useEffect(() => {
    groupService.getGroups().then(data => {
      const list = data || [];
      setGroupsList(list);
      if (list.length > 0 && !managingGroupId) {
        setManagingGroupId(list[0].id);
      }
    });
    membershipService.getPlans().then(data => setPlansList(data || []));
    membershipService.getAllActiveSubscriptions().then(data => setSubscriptionsList(data || []));
  }, [activeSection]);

  const activeAthletesList = useMemo(
    () => athletes.filter(a => a.role !== 'admin' && a.status !== 'invited'),
    [athletes]
  );

  const estimatedMonthlyRevenueCents = useMemo(() => {
    return activeAthletesList.reduce((acc, ath) => {
      const tariff = resolveAthleteTariff(ath, plansList, subscriptionsList);
      return acc + (tariff.priceCents || 0);
    }, 0);
  }, [activeAthletesList, plansList, subscriptionsList]);

  // Process today's readiness reports for all athletes
  const todayDateStr = formatLocalDate(new Date());
  const athletesWithReadiness = useMemo(() => {
    return athletes.map(ath => {
      const key = `${todayDateStr}_${ath.id}`;
      const log = readinessLogs[key] || null;
      const history = getAthleteReadinessHistory ? getAthleteReadinessHistory(ath.id) : [];
      const threeDayAvg = calculateThreeDayMovingAverage(history);

      let stateKey = log?.finalState;
      if (!stateKey && log) {
        if (log.level === 'fatigue') stateKey = 'low';
        else if (log.level === 'moderate') stateKey = 'adequate';
        else stateKey = 'optimal';
      }

      const stateData = stateKey ? RECOVERY_STATES[stateKey] : null;
      const isAttentionRequired = stateKey === 'limited' || stateKey === 'low' || Boolean(log?.hasPain);

      return {
        ...ath,
        readiness: log,
        stateKey,
        stateData,
        threeDayAvg,
        historyCount: history.length,
        isAttentionRequired
      };
    });
  }, [athletes, readinessLogs, todayDateStr, getAthleteReadinessHistory]);

  const highFatigueAthletes = athletesWithReadiness.filter(a => a.stateKey === 'low' || a.stateKey === 'limited');
  const athletesWithPain = athletesWithReadiness.filter(a => a.readiness?.hasPain);
  const athletesRequiringAttention = athletesWithReadiness.filter(a => a.isAttentionRequired);
  const loggedTodayCount = athletesWithReadiness.filter(a => a.readiness !== null).length;

  // Guard: If a non-admin athlete somehow has an active session in the Coach Web Portal
  if (!isAdmin && !isImpersonatingAthlete) {
    return (
      <div className="coach-web-restricted-screen">
        <div className="coach-web-restricted-card">
          <div style={{
            width: '56px',
            height: '56px',
            borderRadius: '16px',
            background: 'rgba(239, 68, 68, 0.12)',
            border: '1px solid rgba(239, 68, 68, 0.3)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#ef4444',
            margin: '0 auto 16px auto'
          }}>
            <Lock size={28} />
          </div>
          <h2 style={{ fontSize: '22px', fontWeight: '900', color: 'var(--text-primary)', marginBottom: '8px' }}>
            Portal Web Exclusivo para el Head Coach
          </h2>
          <p style={{ fontSize: '14px', color: 'var(--text-secondary)', lineHeight: 1.55, marginBottom: '20px' }}>
            Hola <strong>{currentUser?.name || currentUser?.email}</strong>. Has iniciado sesión con una cuenta de atleta.
            La versión web de escritorio está diseñada únicamente para el trabajo de planificación y gestión del entrenador desde PC.
          </p>
          <div style={{ display: 'flex', gap: '12px', justifyContent: 'center', flexWrap: 'wrap' }}>
            <button
              onClick={logout}
              className="btn-primary"
              style={{ padding: '12px 20px', fontSize: '13.5px' }}
            >
              <LogOut size={16} />
              <span>Cerrar sesión e ingresar como Coach</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  const handleCopyLink = (athlete) => {
    const portalUrl = window.location.origin;
    navigator.clipboard.writeText(portalUrl);
    setCopiedId(athlete.id);
    setTimeout(() => setCopiedId(null), 2500);
  };

  const handleImageUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const allowedMimeTypes = ['image/png', 'image/jpeg', 'image/webp'];
    if (!allowedMimeTypes.includes(file.type)) {
      alert('Por seguridad, solo se admiten imágenes en formato PNG, JPEG o WEBP.');
      return;
    }

    const MAX_IMAGE_SIZE_BYTES = 2 * 1024 * 1024;
    if (file.size > MAX_IMAGE_SIZE_BYTES) {
      alert('La imagen no puede superar los 2 MB de tamaño.');
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      updateCustomLogo(event.target.result);
    };
    reader.readAsDataURL(file);
  };

  // Filtered athletes for the desktop table
  const filteredAthletes = athletesWithReadiness.filter(a => {
    const matchesSearch =
      !athleteSearch.trim() ||
      a.name?.toLowerCase().includes(athleteSearch.toLowerCase()) ||
      a.email?.toLowerCase().includes(athleteSearch.toLowerCase()) ||
      a.focus?.toLowerCase().includes(athleteSearch.toLowerCase());

    const matchesGroup =
      athleteGroupFilter === 'all' ||
      (athleteGroupFilter === 'none' ? !a.groupId : a.groupId === athleteGroupFilter);

    const isComp = a.membership?.toLowerCase().includes('competitor') || a.membership?.toLowerCase().includes('crossfit');
    const matchesZone =
      athleteZoneFilter === 'all' ||
      (athleteZoneFilter === 'competitors' && isComp) ||
      (athleteZoneFilter === 'gym' && !isComp);

    return matchesSearch && matchesGroup && matchesZone;
  });

  // Filtered routines for catalog
  const filteredRoutines = workouts.filter(w => {
    const matchesSearch =
      !routineSearch.trim() ||
      w.title?.toLowerCase().includes(routineSearch.toLowerCase()) ||
      w.type?.toLowerCase().includes(routineSearch.toLowerCase());

    const vis = resolveWorkoutVisibility(w);
    const matchesCat =
      routineCategoryFilter === 'all' ||
      vis === routineCategoryFilter;

    return matchesSearch && matchesCat;
  });

  // Planner current athlete & week
  const plannerFilteredAthletes = athletes.filter(a => {
    const matchesSearch =
      !plannerAthleteSearch.trim() ||
      a.name?.toLowerCase().includes(plannerAthleteSearch.toLowerCase()) ||
      a.email?.toLowerCase().includes(plannerAthleteSearch.toLowerCase());
    const matchesGroup =
      plannerGroupFilter === 'all' ||
      (plannerGroupFilter === 'none' ? !a.groupId : a.groupId === plannerGroupFilter);
    return matchesSearch && matchesGroup;
  });

  const currentManagedAthlete =
    athletes.find(a => a.id === managingAthleteId) ||
    plannerFilteredAthletes[0] ||
    athletes[0] ||
    null;

  const currentAthleteWeekPlan =
    (currentManagedAthlete &&
      weeklyAthletePlans[currentManagedAthlete.id] &&
      weeklyAthletePlans[currentManagedAthlete.id][selectedWeek]) ||
    {};

  const currentManagedAthleteGroup =
    (currentManagedAthlete?.groupId && groupsList.find(g => g.id === currentManagedAthlete.groupId)) || null;

  const currentManagedGroup =
    groupsList.find(g => g.id === managingGroupId) ||
    groupsList[0] ||
    null;

  const currentGroupAthletes = currentManagedGroup
    ? athletes.filter(a => a.groupId && a.groupId === currentManagedGroup.id)
    : [];

  const currentGroupWeekPlan =
    (currentManagedGroup &&
      weeklyGroupPlans[currentManagedGroup.id] &&
      weeklyGroupPlans[currentManagedGroup.id][selectedWeek]) ||
    (currentGroupAthletes[0] &&
      weeklyAthletePlans[currentGroupAthletes[0].id] &&
      weeklyAthletePlans[currentGroupAthletes[0].id][selectedWeek]) ||
    {};

  const showGroupToast = (msg) => {
    setGroupPlanToast(msg);
    setTimeout(() => setGroupPlanToast(null), 3500);
  };

  const weekDays = getWeekDays(selectedWeek);

  const navItems = [
    {
      group: 'CENTRO DE TRABAJO',
      items: [
        { id: 'overview', label: 'Panel General', icon: LayoutDashboard, badge: null },
        { id: 'planner', label: 'Planificador Semanal', icon: Calendar, badge: '7 Días' },
        { id: 'routines', label: 'Catálogo de Rutinas', icon: Dumbbell, badge: `${workouts.length}` },
        { id: 'importer', label: 'Importador de entrenamientos', icon: UploadCloud, badge: '2 Modos' }
      ]
    },
    {
      group: 'ATLETAS & RENDIMIENTO',
      items: [
        { id: 'athletes', label: 'Alumnos y Altas', icon: Users, badge: `${athletes.length}` },
        { id: 'groups', label: 'Grupos y Turnos', icon: Layers, badge: `${groupsList.length}` },
        {
          id: 'readiness',
          label: 'Radar Iron Program',
          icon: Activity,
          badge: athletesRequiringAttention.length > 0 ? `⚠️ ${athletesRequiringAttention.length}` : `${loggedTodayCount} hoy`,
          alert: athletesRequiringAttention.length > 0
        }
      ]
    },
    {
      group: 'NEGOCIO & HERRAMIENTAS',
      items: [
        {
          id: 'revenue',
          label: 'Ingresos y Ganancias',
          icon: TrendingUp,
          badge: formatCurrencyEUR(estimatedMonthlyRevenueCents)
        },
        { id: 'memberships', label: 'Tarifas y Membresías', icon: Tag, badge: null },
        { id: 'timer', label: 'Cronómetro de Pista', icon: Timer, badge: null },
        { id: 'settings', label: 'Marca y Base de Datos', icon: Settings, badge: isSupabaseConfigured ? 'Online' : 'Local' }
      ]
    }
  ];

  const sectionHeaders = {
    overview: {
      title: 'Panel de Control del Head Coach',
      subtitle: 'Resumen operativo en tiempo real del Box, estado de la plantilla y programación activa.'
    },
    revenue: {
      title: 'Ingresos, Ganancia Estimada y Control de Cobros',
      subtitle: 'Proyección financiera en tiempo real con tus alumnos activos y selector de fechas personalizadas.'
    },
    planner: {
      title: 'Planificador Semanal de Escritorio',
      subtitle: 'Selecciona un alumno o grupo a la izquierda y asigna sus entrenamientos en la cuadrícula semanal.'
    },
    routines: {
      title: 'Catálogo de Rutinas y Creador de WODs',
      subtitle: 'Explora, previsualiza y diseña nuevas sesiones estructuradas por bloques o formato clásico.'
    },
    importer: {
      title: 'Importador de entrenamientos',
      subtitle: 'Modo ventana (PDF enmarcado + cronómetros encadenados) o Modo lectura de documento con Gemini IA en hasta 3 partes opcionales.'
    },
    athletes: {
      title: 'Directorio de Alumnos, Altas y Renovaciones',
      subtitle: 'Gestiona inscripciones, fechas de cobro, grupos asignados, tarifas e invitaciones por correo.'
    },
    groups: {
      title: 'Gestión de Grupos Horarios y Niveles',
      subtitle: 'Organiza tu Box en turnos (Mañanas, Tardes, Competitors, Iniciación) y vincula atletas.'
    },
    readiness: {
      title: 'Radar Iron Program — Recuperación y Salud Diaria',
      subtitle: 'Monitorización confidencial (RGPD Art. 9) de fatiga, sueño, PRS y alertas tempranas de dolor.'
    },
    memberships: {
      title: 'Gestión de Tarifas, Bonos y Membresías',
      subtitle: 'Configura precios, límites de sesiones, zonas de acceso y asigna planes a tus alumnos.'
    },
    timer: {
      title: 'Cronómetro Profesional de Box (Pantalla Grande)',
      subtitle: 'Temporizador de alta visibilidad para proyectar en pantalla de PC o TV del Box.'
    },
    settings: {
      title: 'Personalización de Marca y Sincronización Cloud',
      subtitle: 'Configura el logotipo oficial del Box y supervisa la conexión con Supabase PostgreSQL.'
    }
  };

  const activeHeader = sectionHeaders[activeSection] || sectionHeaders.overview;

  return (
    <div className="coach-web-shell">
      {/* =====================================================================
          LEFT SIDEBAR (FIXED DESKTOP NAVIGATION)
         ===================================================================== */}
      <aside className="coach-web-sidebar">
        {/* Brand Header */}
        <div className="coach-web-sidebar-brand">
          <BrandLogo size="sm" layout="horizontal" />
          <span className="coach-web-version-tag">WEB PC</span>
        </div>

        {/* Navigation Groups */}
        <nav className="coach-web-sidebar-nav">
          {navItems.map((group) => (
            <div key={group.group} className="coach-web-nav-group">
              <span className="coach-web-nav-group-title">{group.group}</span>
              {group.items.map((item) => {
                const Icon = item.icon;
                const isActive = activeSection === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => {
                      setSelectedRoutinePreview(null);
                      setActiveSection(item.id);
                    }}
                    className={`coach-web-nav-item ${isActive ? 'active' : ''}`}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                      <Icon size={18} />
                      <span>{item.label}</span>
                    </div>
                    {item.badge && (
                      <span
                        className={`coach-web-nav-badge ${item.alert ? 'alert' : ''} ${isActive ? 'active' : ''}`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        {/* Bottom Coach Profile & Cloud Status */}
        <div className="coach-web-sidebar-footer">
          <div
            onClick={() => setIsSupabaseModalOpen(true)}
            className="coach-web-cloud-pill"
            title="Haz clic para ver el diagnóstico de Supabase Cloud"
          >
            <span
              style={{
                width: '8px',
                height: '8px',
                borderRadius: '50%',
                background: isSupabaseConfigured ? '#10b981' : '#f59e0b',
                boxShadow: isSupabaseConfigured ? '0 0 8px #10b981' : 'none'
              }}
            />
            <span style={{ fontSize: '11.5px', fontWeight: '700', color: '#e2e8f0' }}>
              {isSupabaseConfigured ? 'Supabase Cloud Conectado' : 'Modo Local Activo'}
            </span>
          </div>

          <div className="coach-web-user-box">
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
              <div className="coach-web-user-avatar">
                {currentUser?.avatar || 'HC'}
              </div>
              <div style={{ minWidth: 0 }}>
                <div style={{
                  fontSize: '13px',
                  fontWeight: '800',
                  color: '#ffffff',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis'
                }}>
                  {currentUser?.name || 'Head Coach'}
                </div>
                <div style={{ fontSize: '11px', color: '#94a3b8' }}>
                  Administrador del Box
                </div>
              </div>
            </div>

            <button
              onClick={logout}
              title="Cerrar sesión"
              className="coach-web-logout-btn"
            >
              <LogOut size={16} />
            </button>
          </div>
        </div>
      </aside>

      {/* =====================================================================
          MAIN DESKTOP WORKSPACE AREA
         ===================================================================== */}
      <div className="coach-web-main">
        {/* Top Action Bar */}
        <header className="coach-web-topbar">
          <div>
            <h1 className="coach-web-topbar-title">{activeHeader.title}</h1>
            <p className="coach-web-topbar-subtitle">{activeHeader.subtitle}</p>
          </div>

          <div className="coach-web-topbar-actions">
            <button
              onClick={() => openPercentageCalc()}
              className="coach-web-action-btn secondary"
              title="Abrir Calculadora de Porcentajes y Discos"
            >
              <Calculator size={15} />
              <span>Calc. % RM</span>
            </button>

            {onSwitchToMobileSimulator && (
              <button
                onClick={onSwitchToMobileSimulator}
                className="coach-web-action-btn secondary"
                title="Previsualizar cómo ven la app los alumnos en su móvil"
              >
                <Smartphone size={15} />
                <span>Simulador App Alumno</span>
              </button>
            )}

            <button
              onClick={() => setIsInviteModalOpen(true)}
              className="coach-web-action-btn secondary"
            >
              <UserPlus size={15} />
              <span>+ Alta Alumno</span>
            </button>

            <button
              onClick={handleOpenCreateRoutine}
              className="coach-web-action-btn primary"
            >
              <Plus size={16} />
              <span>Nueva Rutina / WOD</span>
            </button>
          </div>
        </header>

        {/* Impersonation Notice if active */}
        {isImpersonatingAthlete && (
          <div style={{
            margin: '16px 28px 0 28px',
            padding: '10px 16px',
            borderRadius: 'var(--radius-md)',
            background: 'rgba(234, 179, 8, 0.15)',
            border: '1px solid rgba(234, 179, 8, 0.4)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between'
          }}>
            <span style={{ fontSize: '13px', fontWeight: '700', color: 'var(--text-primary)' }}>
              👁️ Estás previsualizando la sesión activa del alumno: <strong>{currentUser?.name}</strong>
            </span>
            <button
              onClick={revertToCoach}
              style={{
                padding: '6px 12px',
                borderRadius: 'var(--radius-sm)',
                background: '#eab308',
                color: '#000',
                fontWeight: '800',
                fontSize: '12px'
              }}
            >
              Restaurar Sesión Head Coach
            </button>
          </div>
        )}

        {/* Scrollable Workspace Content */}
        <div className="coach-web-content">
          {/* If Coach clicked a routine to inspect its detail */}
          {selectedRoutinePreview ? (
            <div className="coach-web-card" style={{ maxWidth: '900px', margin: '0 auto', width: '100%' }}>
              <div style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: '10px',
                paddingBottom: '14px',
                marginBottom: '14px',
                borderBottom: '1px solid var(--border-subtle)'
              }}>
                <div>
                  <span style={{ fontSize: '11px', fontWeight: '800', color: 'var(--brand-purple)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                    INSPECCIÓN DE RUTINA DEL CATÁLOGO
                  </span>
                  <div style={{ fontSize: '15px', fontWeight: '900', color: 'var(--text-primary)' }}>
                    {(workouts.find(w => w.id === selectedRoutinePreview.id) || selectedRoutinePreview).title}
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <button
                    onClick={(e) => handleEditRoutine(workouts.find(w => w.id === selectedRoutinePreview.id) || selectedRoutinePreview, e)}
                    className="coach-web-action-btn secondary"
                  >
                    <Pencil size={14} />
                    <span>Editar Rutina</span>
                  </button>

                  <button
                    onClick={(e) => handleDeleteRoutine(workouts.find(w => w.id === selectedRoutinePreview.id) || selectedRoutinePreview, e)}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      padding: '8px 14px',
                      borderRadius: 'var(--radius-sm)',
                      border: '1px solid rgba(239, 68, 68, 0.35)',
                      background: 'rgba(239, 68, 68, 0.08)',
                      color: '#dc2626',
                      fontSize: '12.5px',
                      fontWeight: '800',
                      cursor: 'pointer'
                    }}
                  >
                    <Trash2 size={14} />
                    <span>Borrar Rutina</span>
                  </button>
                </div>
              </div>

              <RoutineDetail
                workout={workouts.find(w => w.id === selectedRoutinePreview.id) || selectedRoutinePreview}
                onBack={() => setSelectedRoutinePreview(null)}
                onOpenTimerWithPreset={(preset) => {
                  setTimerPreset(preset);
                  setSelectedRoutinePreview(null);
                  setActiveSection('timer');
                }}
              />
            </div>
          ) : (
            <>
              {/* ===============================================================
                  SECTION 1: OVERVIEW (DASHBOARD EJECUTIVO DE ESCRITORIO)
                 =============================================================== */}
              {activeSection === 'overview' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
                  {/* High Alert Banner if any athlete requires attention */}
                  {athletesRequiringAttention.length > 0 && (
                    <div
                      onClick={() => {
                        setReadinessFilter('attention');
                        setActiveSection('readiness');
                      }}
                      className="coach-web-alert-banner"
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                        <div style={{
                          width: '44px',
                          height: '44px',
                          borderRadius: '12px',
                          background: 'rgba(239, 68, 68, 0.15)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          color: '#ef4444',
                          flexShrink: 0
                        }}>
                          <ShieldAlert size={24} />
                        </div>
                        <div>
                          <div style={{ fontSize: '15px', fontWeight: '900', color: '#dc2626' }}>
                            ⚠️ {athletesRequiringAttention.length} Atleta{athletesRequiringAttention.length > 1 ? 's' : ''} Requiere{athletesRequiringAttention.length > 1 ? 'n' : ''} Adaptación de Carga Hoy (Radar Iron Program)
                          </div>
                          <div style={{ fontSize: '13px', color: 'var(--text-secondary)', marginTop: '2px' }}>
                            <strong>{athletesRequiringAttention.map(a => a.name).join(', ')}</strong> presentan estado Naranja/Rojo o han reportado dolor articular hoy.
                          </div>
                        </div>
                      </div>

                      <div style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '6px',
                        padding: '8px 14px',
                        borderRadius: 'var(--radius-full)',
                        background: '#ef4444',
                        color: '#ffffff',
                        fontSize: '12px',
                        fontWeight: '800',
                        whiteSpace: 'nowrap'
                      }}>
                        <span>Inspeccionar Radar</span>
                        <ChevronRight size={15} />
                      </div>
                    </div>
                  )}

                  {/* Top 4 KPI Cards */}
                  <div className="coach-web-kpi-grid">
                    <div
                      className="coach-web-kpi-card"
                      onClick={() => setActiveSection('revenue')}
                      style={{
                        borderLeft: '4px solid #10b981',
                        background: 'linear-gradient(135deg, rgba(16, 185, 129, 0.06) 0%, #ffffff 100%)'
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                        <div>
                          <span className="coach-web-kpi-label" style={{ color: '#059669' }}>
                            GANANCIA ESTIMADA DEL MES
                          </span>
                          <div className="coach-web-kpi-value" style={{ color: '#059669' }}>
                            {formatCurrencyEUR(estimatedMonthlyRevenueCents)}
                          </div>
                        </div>
                        <div className="coach-web-kpi-icon" style={{ background: 'rgba(16, 185, 129, 0.14)', color: '#059669' }}>
                          <TrendingUp size={22} />
                        </div>
                      </div>
                      <span className="coach-web-kpi-foot" style={{ color: '#059669', fontWeight: '700' }}>
                        {activeAthletesList.length} alumnos activos • Filtrar por fechas →
                      </span>
                    </div>

                    <div className="coach-web-kpi-card" onClick={() => setActiveSection('athletes')}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                        <div>
                          <span className="coach-web-kpi-label">ALUMNOS INSCRITOS</span>
                          <div className="coach-web-kpi-value">{athletes.length}</div>
                        </div>
                        <div className="coach-web-kpi-icon" style={{ background: 'rgba(88, 50, 230, 0.1)', color: 'var(--brand-purple)' }}>
                          <Users size={22} />
                        </div>
                      </div>
                      <span className="coach-web-kpi-foot">
                        {groupsList.length} grupos horarios configurados →
                      </span>
                    </div>

                    <div className="coach-web-kpi-card" onClick={() => setActiveSection('routines')}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                        <div>
                          <span className="coach-web-kpi-label">CATÁLOGO DE RUTINAS</span>
                          <div className="coach-web-kpi-value">{workouts.length}</div>
                        </div>
                        <div className="coach-web-kpi-icon" style={{ background: 'rgba(245, 158, 11, 0.12)', color: '#d97706' }}>
                          <Dumbbell size={22} />
                        </div>
                      </div>
                      <span className="coach-web-kpi-foot">
                        WODs Competitors y Musculación →
                      </span>
                    </div>

                    <div className="coach-web-kpi-card" onClick={() => setActiveSection('readiness')}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                        <div>
                          <span className="coach-web-kpi-label">CHECK-INS READINESS HOY</span>
                          <div className="coach-web-kpi-value">{loggedTodayCount} / {athletes.length}</div>
                        </div>
                        <div className="coach-web-kpi-icon" style={{ background: 'rgba(16, 185, 129, 0.12)', color: '#059669' }}>
                          <Activity size={22} />
                        </div>
                      </div>
                      <span className="coach-web-kpi-foot" style={{ color: athletesRequiringAttention.length > 0 ? '#dc2626' : '#059669' }}>
                        {athletesRequiringAttention.length > 0
                          ? `${athletesRequiringAttention.length} con alerta de fatiga/dolor`
                          : 'Todos en parámetros adecuados'}
                      </span>
                    </div>
                  </div>

                  {/* Two-Column Desktop Overview: Left = Quick Athlete & Readiness Table, Right = Quick Actions & Recent Routines */}
                  <div className="coach-web-two-col">
                    {/* Left Column: Estado de la Plantilla Hoy */}
                    <div className="coach-web-card">
                      <div className="coach-web-card-header">
                        <div>
                          <h3 style={{ fontSize: '16px', fontWeight: '800', margin: 0 }}>
                            Estado de Atletas y Renovaciones
                          </h3>
                          <p style={{ fontSize: '12px', color: 'var(--text-secondary)', margin: '2px 0 0 0' }}>
                            Vista rápida de tus alumnos, su grupo horario y su evaluación de hoy
                          </p>
                        </div>
                        <button
                          onClick={() => setActiveSection('athletes')}
                          className="coach-web-link-btn"
                        >
                          <span>Ver todos ({athletes.length})</span>
                          <ChevronRight size={14} />
                        </button>
                      </div>

                      {athletesWithReadiness.length === 0 ? (
                        <div style={{ padding: '32px', textAlign: 'center', color: 'var(--text-muted)' }}>
                          No hay alumnos registrados todavía. Pulsa en "+ Alta Alumno" para invitar al primero.
                        </div>
                      ) : (
                        <div className="coach-web-table-wrapper">
                          <table className="coach-web-table">
                            <thead>
                              <tr>
                                <th>Atleta</th>
                                <th>Grupo / Zona</th>
                                <th>Readiness Hoy</th>
                                <th>Próximo Cobro</th>
                                <th style={{ textAlign: 'right' }}>Acción</th>
                              </tr>
                            </thead>
                            <tbody>
                              {athletesWithReadiness.slice(0, 7).map((ath) => {
                                const group = groupsList.find(g => g.id === ath.groupId);
                                const stateData = ath.stateData;
                                return (
                                  <tr key={ath.id}>
                                    <td>
                                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                        <div className="coach-web-avatar-sm">
                                          {ath.avatar || 'AL'}
                                        </div>
                                        <div>
                                          <div style={{ fontWeight: '800', fontSize: '13px', color: 'var(--text-primary)' }}>
                                            {ath.name}
                                          </div>
                                          <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                                            {ath.email}
                                          </div>
                                        </div>
                                      </div>
                                    </td>
                                    <td>
                                      <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                                        {group ? (
                                          <span style={{
                                            fontSize: '11px',
                                            fontWeight: '700',
                                            padding: '2px 8px',
                                            borderRadius: 'var(--radius-full)',
                                            background: `${group.color || '#5832e6'}15`,
                                            color: group.color || '#5832e6',
                                            border: `1px solid ${group.color || '#5832e6'}35`
                                          }}>
                                            {group.name}
                                          </span>
                                        ) : (
                                          <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Sin grupo</span>
                                        )}
                                      </div>
                                    </td>
                                    <td>
                                      {ath.readiness && stateData ? (
                                        <span style={{
                                          display: 'inline-flex',
                                          alignItems: 'center',
                                          gap: '5px',
                                          fontSize: '11.5px',
                                          fontWeight: '800',
                                          color: stateData.color
                                        }}>
                                          <span>{stateData.iconEmoji}</span>
                                          <span>{stateData.name}</span>
                                          {ath.readiness.hasPain && <span>🚨</span>}
                                        </span>
                                      ) : (
                                        <span style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>Pendiente</span>
                                      )}
                                    </td>
                                    <td>
                                      <span style={{ fontSize: '12px', fontWeight: '600', color: ath.subscriptionRenewalDate ? 'var(--text-primary)' : 'var(--text-muted)' }}>
                                        {ath.subscriptionRenewalDate || 'No definida'}
                                      </span>
                                    </td>
                                    <td style={{ textAlign: 'right' }}>
                                      <button
                                        onClick={() => {
                                          setManagingAthleteId(ath.id);
                                          setActiveSection('planner');
                                        }}
                                        className="coach-web-mini-btn"
                                      >
                                        Programar Semana
                                      </button>
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>

                    {/* Right Column: Accesos Rápidos de Trabajo en PC & Últimas Rutinas */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                      <div className="coach-web-card">
                        <h3 style={{ fontSize: '15px', fontWeight: '800', marginBottom: '12px' }}>
                          Herramientas Rápidas de Escritorio
                        </h3>
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                          <button
                            onClick={handleOpenCreateRoutine}
                            className="coach-web-quick-tile"
                          >
                            <Plus size={18} color="var(--brand-purple)" />
                            <span>Crear WOD / Rutina</span>
                          </button>

                          <button
                            onClick={() => setActiveSection('planner')}
                            className="coach-web-quick-tile"
                          >
                            <Calendar size={18} color="#7c3aed" />
                            <span>Planificar Semana</span>
                          </button>

                          <button
                            onClick={() => setActiveSection('importer')}
                            className="coach-web-quick-tile"
                          >
                            <FileText size={18} color="#10b981" />
                            <span>Importar Word / PDF</span>
                          </button>

                          <button
                            onClick={() => setActiveSection('groups')}
                            className="coach-web-quick-tile"
                          >
                            <Layers size={18} color="#f59e0b" />
                            <span>Gestionar Grupos</span>
                          </button>
                        </div>
                      </div>

                      <div className="coach-web-card">
                        <div className="coach-web-card-header" style={{ marginBottom: '12px' }}>
                          <h3 style={{ fontSize: '15px', fontWeight: '800', margin: 0 }}>
                            Últimas Rutinas en el Catálogo
                          </h3>
                          <button onClick={() => setActiveSection('routines')} className="coach-web-link-btn">
                            <span>Ver catálogo</span>
                            <ChevronRight size={14} />
                          </button>
                        </div>

                        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                          {workouts.slice(0, 5).map(w => (
                            <div
                              key={w.id}
                              onClick={() => setSelectedRoutinePreview(w)}
                              style={{
                                padding: '10px 12px',
                                borderRadius: 'var(--radius-sm)',
                                border: '1px solid var(--border-subtle)',
                                background: 'var(--bg-secondary)',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                cursor: 'pointer',
                                gap: '10px'
                              }}
                            >
                              <div style={{ minWidth: 0, flex: 1 }}>
                                <div style={{ fontSize: '13px', fontWeight: '800', color: 'var(--text-primary)' }}>
                                  {w.title}
                                </div>
                                <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                                  {w.type} • {w.duration || '60 MIN'} • {w.viewMode === 'classic' ? 'Pizarra Clásica' : `${w.sections?.length || 0} bloques`}
                                </div>
                              </div>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexShrink: 0 }}>
                                <button
                                  type="button"
                                  onClick={(e) => handleEditRoutine(w, e)}
                                  title="Editar rutina"
                                  style={{
                                    padding: '6px',
                                    borderRadius: '6px',
                                    border: '1px solid var(--border-subtle)',
                                    background: '#ffffff',
                                    color: 'var(--text-secondary)',
                                    cursor: 'pointer',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    justifyContent: 'center'
                                  }}
                                >
                                  <Pencil size={13} />
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => handleDeleteRoutine(w, e)}
                                  title="Eliminar rutina"
                                  style={{
                                    padding: '6px',
                                    borderRadius: '6px',
                                    border: '1px solid rgba(239, 68, 68, 0.25)',
                                    background: 'rgba(239, 68, 68, 0.06)',
                                    color: '#dc2626',
                                    cursor: 'pointer',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    justifyContent: 'center'
                                  }}
                                >
                                  <Trash2 size={13} />
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* ===============================================================
                  SECTION 2: DESKTOP WEEKLY PLANNER (2-COLUMN WORKSTATION)
                 =============================================================== */}
              {activeSection === 'planner' && (
                <div className="coach-web-planner-layout">
                  {/* Left Sidebar of Planner: Mode Switcher + Athlete or Group Directory */}
                  <div className="coach-web-planner-roster">
                    {/* Mode Switcher: Por Alumno vs Por Grupo */}
                    <div style={{ padding: '14px 16px 12px', borderBottom: '1px solid var(--border-subtle)', background: 'var(--bg-secondary)' }}>
                      <div style={{ fontSize: '10.5px', fontWeight: '800', textTransform: 'uppercase', color: 'var(--text-muted)', letterSpacing: '0.06em', marginBottom: '8px' }}>
                        MODO DE ASIGNACIÓN SEMANAL
                      </div>
                      <div style={{
                        display: 'grid',
                        gridTemplateColumns: '1fr 1fr',
                        gap: '6px',
                        padding: '4px',
                        borderRadius: 'var(--radius-md)',
                        background: '#ffffff',
                        border: '1px solid var(--border-subtle)'
                      }}>
                        <button
                          type="button"
                          onClick={() => setPlannerMode('athlete')}
                          style={{
                            padding: '8px 10px',
                            borderRadius: 'var(--radius-sm)',
                            fontSize: '12px',
                            fontWeight: '800',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: '6px',
                            background: plannerMode === 'athlete' ? 'var(--brand-purple)' : 'transparent',
                            color: plannerMode === 'athlete' ? '#ffffff' : 'var(--text-secondary)',
                            transition: 'all 0.15s ease'
                          }}
                        >
                          <Users size={14} />
                          <span>Por Alumno</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setPlannerMode('group')}
                          style={{
                            padding: '8px 10px',
                            borderRadius: 'var(--radius-sm)',
                            fontSize: '12px',
                            fontWeight: '800',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: '6px',
                            background: plannerMode === 'group' ? 'var(--brand-purple)' : 'transparent',
                            color: plannerMode === 'group' ? '#ffffff' : 'var(--text-secondary)',
                            transition: 'all 0.15s ease'
                          }}
                        >
                          <Layers size={14} />
                          <span>Por Grupo</span>
                        </button>
                      </div>
                    </div>

                    {plannerMode === 'athlete' ? (
                      <>
                        <div style={{ padding: '14px 16px', borderBottom: '1px solid var(--border-subtle)', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                            <span style={{ fontSize: '11px', fontWeight: '800', textTransform: 'uppercase', color: 'var(--brand-purple)', letterSpacing: '0.05em' }}>
                              1. SELECCIONA ALUMNO ({plannerFilteredAthletes.length})
                            </span>
                            <button
                              onClick={() => setIsInviteModalOpen(true)}
                              style={{ fontSize: '11px', fontWeight: '800', color: 'var(--brand-purple)' }}
                            >
                              + Nuevo
                            </button>
                          </div>

                          {/* Search input */}
                          <div style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '8px',
                            padding: '8px 10px',
                            borderRadius: 'var(--radius-sm)',
                            background: 'var(--bg-secondary)',
                            border: '1px solid var(--border-subtle)'
                          }}>
                            <Search size={14} color="var(--text-muted)" />
                            <input
                              type="text"
                              placeholder="Buscar atleta..."
                              value={plannerAthleteSearch}
                              onChange={(e) => setPlannerAthleteSearch(e.target.value)}
                              style={{ border: 'none', outline: 'none', background: 'transparent', width: '100%', fontSize: '12.5px' }}
                            />
                          </div>

                          {/* Filter by Group */}
                          <select
                            value={plannerGroupFilter}
                            onChange={(e) => setPlannerGroupFilter(e.target.value)}
                            style={{
                              padding: '7px 10px',
                              borderRadius: 'var(--radius-sm)',
                              border: '1px solid var(--border-subtle)',
                              background: 'var(--bg-secondary)',
                              fontSize: '12px',
                              fontWeight: '600'
                            }}
                          >
                            <option value="all">Todos los grupos horarios</option>
                            {groupsList.map(g => (
                              <option key={g.id} value={g.id}>Grupo: {g.name}</option>
                            ))}
                            <option value="none">Sin grupo asignado</option>
                          </select>
                        </div>

                        <div className="coach-web-planner-athlete-list">
                          {plannerFilteredAthletes.map(a => {
                            const isSelected = a.id === currentManagedAthlete?.id;
                            const group = groupsList.find(g => g.id === a.groupId);
                            const athPlan = (weeklyAthletePlans[a.id] && weeklyAthletePlans[a.id][selectedWeek]) || {};
                            const assignedDaysCount = Object.values(athPlan).filter(Boolean).length;

                            return (
                              <button
                                key={a.id}
                                onClick={() => setManagingAthleteId(a.id)}
                                className={`coach-web-planner-athlete-item ${isSelected ? 'active' : ''}`}
                              >
                                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                                  <div className="coach-web-avatar-sm" style={{
                                    background: isSelected ? '#ffffff' : 'var(--brand-purple-tint)',
                                    color: 'var(--brand-purple)'
                                  }}>
                                    {a.avatar || 'AL'}
                                  </div>
                                  <div style={{ textAlign: 'left', minWidth: 0 }}>
                                    <div style={{
                                      fontSize: '13px',
                                      fontWeight: '800',
                                      color: isSelected ? '#ffffff' : 'var(--text-primary)',
                                      whiteSpace: 'nowrap',
                                      overflow: 'hidden',
                                      textOverflow: 'ellipsis'
                                    }}>
                                      {a.name}
                                    </div>
                                    <div style={{
                                      fontSize: '11px',
                                      color: isSelected ? 'rgba(255,255,255,0.8)' : 'var(--text-muted)'
                                    }}>
                                      {group ? `👥 ${group.name}` : (a.focus || 'General')}
                                    </div>
                                  </div>
                                </div>

                                <span style={{
                                  fontSize: '10.5px',
                                  fontWeight: '800',
                                  padding: '2px 7px',
                                  borderRadius: 'var(--radius-full)',
                                  background: isSelected
                                    ? 'rgba(255,255,255,0.22)'
                                    : (assignedDaysCount > 0 ? 'rgba(16, 185, 129, 0.12)' : 'var(--bg-secondary)'),
                                  color: isSelected
                                    ? '#ffffff'
                                    : (assignedDaysCount > 0 ? '#059669' : 'var(--text-muted)')
                                }}>
                                  {assignedDaysCount}/7d
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </>
                    ) : (
                      <>
                        <div style={{ padding: '14px 16px', borderBottom: '1px solid var(--border-subtle)', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                            <span style={{ fontSize: '11px', fontWeight: '800', textTransform: 'uppercase', color: 'var(--brand-purple)', letterSpacing: '0.05em' }}>
                              1. SELECCIONA GRUPO ({groupsList.length})
                            </span>
                            <button
                              onClick={() => setActiveSection('groups')}
                              style={{ fontSize: '11px', fontWeight: '800', color: 'var(--brand-purple)' }}
                            >
                              + Gestionar
                            </button>
                          </div>
                          <p style={{ fontSize: '11.5px', color: 'var(--text-secondary)', margin: 0, lineHeight: 1.35 }}>
                            Al asignar una rutina a un día del grupo, se aplicará automáticamente a todos sus alumnos.
                          </p>
                        </div>

                        <div className="coach-web-planner-athlete-list">
                          {groupsList.map(g => {
                            const isSelected = g.id === currentManagedGroup?.id;
                            const members = athletes.filter(a => a.groupId && a.groupId === g.id);
                            const grpPlan =
                              (weeklyGroupPlans[g.id] && weeklyGroupPlans[g.id][selectedWeek]) ||
                              (members[0] && weeklyAthletePlans[members[0].id]?.[selectedWeek]) ||
                              {};
                            const assignedDaysCount = Object.values(grpPlan).filter(Boolean).length;

                            return (
                              <button
                                key={g.id}
                                onClick={() => setManagingGroupId(g.id)}
                                className={`coach-web-planner-athlete-item ${isSelected ? 'active' : ''}`}
                              >
                                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                                  <div className="coach-web-avatar-sm" style={{
                                    background: isSelected ? '#ffffff' : (g.color || 'var(--brand-purple)'),
                                    color: isSelected ? (g.color || 'var(--brand-purple)') : '#ffffff',
                                    fontWeight: '900'
                                  }}>
                                    {g.name.substring(0, 2).toUpperCase()}
                                  </div>
                                  <div style={{ textAlign: 'left', minWidth: 0 }}>
                                    <div style={{
                                      fontSize: '13px',
                                      fontWeight: '800',
                                      color: isSelected ? '#ffffff' : 'var(--text-primary)',
                                      whiteSpace: 'nowrap',
                                      overflow: 'hidden',
                                      textOverflow: 'ellipsis'
                                    }}>
                                      {g.name}
                                    </div>
                                    <div style={{
                                      fontSize: '11px',
                                      color: isSelected ? 'rgba(255,255,255,0.85)' : 'var(--text-muted)'
                                    }}>
                                      {members.length} {members.length === 1 ? 'alumno asignado' : 'alumnos asignados'}
                                    </div>
                                  </div>
                                </div>

                                <span style={{
                                  fontSize: '10.5px',
                                  fontWeight: '800',
                                  padding: '2px 7px',
                                  borderRadius: 'var(--radius-full)',
                                  background: isSelected
                                    ? 'rgba(255,255,255,0.22)'
                                    : (assignedDaysCount > 0 ? 'rgba(16, 185, 129, 0.12)' : 'var(--bg-secondary)'),
                                  color: isSelected
                                    ? '#ffffff'
                                    : (assignedDaysCount > 0 ? '#059669' : 'var(--text-muted)')
                                }}>
                                  {assignedDaysCount}/7d
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </>
                    )}
                  </div>

                  {/* Right Main Area of Planner: Week Navigator & 7-Day Desktop Grid */}
                  <div className="coach-web-planner-board">
                    {groupPlanToast && (
                      <div style={{
                        padding: '12px 16px',
                        borderRadius: 'var(--radius-md)',
                        background: 'rgba(16, 185, 129, 0.12)',
                        border: '1px solid rgba(16, 185, 129, 0.35)',
                        color: '#065F46',
                        fontSize: '13px',
                        fontWeight: '700',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px'
                      }}>
                        <CheckCircle2 size={16} color="#059669" />
                        <span>{groupPlanToast}</span>
                      </div>
                    )}

                    {plannerMode === 'athlete' ? (
                      currentManagedAthlete ? (
                        <>
                          {/* Athlete Header & Week Controls */}
                          <div className="coach-web-card" style={{ padding: '18px 20px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px', marginBottom: '16px' }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                                <div className="coach-web-avatar-md">
                                  {currentManagedAthlete.avatar || 'AL'}
                                </div>
                                <div>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                                    <h3 style={{ fontSize: '18px', fontWeight: '900', margin: 0 }}>
                                      Plan Individual de {currentManagedAthlete.name}
                                    </h3>
                                    <span className="badge-brand">
                                      {currentManagedAthlete.membership || 'Atleta'}
                                    </span>
                                    {currentManagedAthleteGroup && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setManagingGroupId(currentManagedAthleteGroup.id);
                                          setPlannerMode('group');
                                        }}
                                        style={{
                                          fontSize: '11px',
                                          fontWeight: '800',
                                          padding: '3px 9px',
                                          borderRadius: 'var(--radius-full)',
                                          background: 'var(--bg-secondary)',
                                          border: '1px solid var(--border-subtle)',
                                          color: 'var(--text-primary)',
                                          cursor: 'pointer'
                                        }}
                                        title="Haz clic para editar el plan de todo este grupo"
                                      >
                                        👥 Grupo: {currentManagedAthleteGroup.name}
                                      </button>
                                    )}
                                  </div>
                                  <p style={{ fontSize: '12.5px', color: 'var(--text-secondary)', margin: '2px 0 0 0' }}>
                                    Foco: <strong>{currentManagedAthlete.focus || 'General'}</strong> • Correo: {currentManagedAthlete.email}
                                  </p>
                                </div>
                              </div>

                              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                                {currentManagedAthleteGroup && (
                                  <button
                                    onClick={() => {
                                      const groupMemberIds = athletes
                                        .filter(a => a.groupId && a.groupId === currentManagedAthleteGroup.id)
                                        .map(a => a.id);
                                      applyAthleteWeekToGroup(
                                        currentManagedAthlete.id,
                                        currentManagedAthleteGroup.id,
                                        groupMemberIds,
                                        selectedWeek
                                      );
                                      showGroupToast(
                                        `Semana de ${currentManagedAthlete.name} replicada a los ${groupMemberIds.length} alumnos del grupo "${currentManagedAthleteGroup.name}".`
                                      );
                                    }}
                                    className="coach-web-action-btn secondary"
                                    title="Copia las rutinas de esta semana de este alumno a todos sus compañeros de grupo"
                                  >
                                    <Layers size={14} />
                                    <span>Replicar semana a {currentManagedAthleteGroup.name}</span>
                                  </button>
                                )}

                                <button
                                  onClick={() => setSelectedAthleteForProfile(currentManagedAthlete)}
                                  className="coach-web-action-btn secondary"
                                >
                                  <Calendar size={14} />
                                  <span>Ficha / Cobro</span>
                                </button>

                                {onSwitchToMobileSimulator && (
                                  <button
                                    onClick={() => {
                                      loginAsAthlete(currentManagedAthlete.id);
                                      onSwitchToMobileSimulator();
                                    }}
                                    className="coach-web-action-btn secondary"
                                  >
                                    <Eye size={14} />
                                    <span>Ver como {currentManagedAthlete.name.split(' ')[0]}</span>
                                  </button>
                                )}
                              </div>
                            </div>

                            <WeekNavigator
                              selectedWeek={selectedWeek}
                              onSelectWeek={setSelectedWeek}
                              showCopyButton={true}
                              onCopyWeekToNext={() => {
                                const nextWeekKey = shiftWeekKey(selectedWeek, 1);
                                copyAthleteWeekPlan(currentManagedAthlete.id, selectedWeek, nextWeekKey);
                                showGroupToast(`Semana copiada a la semana siguiente para ${currentManagedAthlete.name}.`);
                              }}
                            />
                          </div>

                          {/* 7-Day Desktop Grid (Individual Athlete) */}
                          <div className="coach-web-week-grid">
                            {weekDays.map(day => {
                              const assignedId = currentAthleteWeekPlan[day.id];
                              const assignedWorkout = workouts.find(w => w.id === assignedId);

                              return (
                                <div
                                  key={day.id}
                                  className={`coach-web-day-card ${day.isToday ? 'today' : ''} ${assignedWorkout ? 'assigned' : ''}`}
                                >
                                  <div className="coach-web-day-header">
                                    <div>
                                      <span style={{ fontSize: '14px', fontWeight: '900', color: 'var(--text-primary)' }}>
                                        {day.fullLabel}
                                      </span>
                                      <span style={{
                                        display: 'block',
                                        fontSize: '11px',
                                        fontWeight: day.isToday ? '800' : '600',
                                        color: day.isToday ? 'var(--brand-purple)' : 'var(--text-muted)'
                                      }}>
                                        {day.dateStr} {day.isToday ? '• HOY' : ''}
                                      </span>
                                    </div>

                                    {assignedWorkout && (
                                      <button
                                        onClick={() => setSelectedRoutinePreview(assignedWorkout)}
                                        className="coach-web-mini-btn"
                                        title="Abrir vista detallada de la rutina"
                                      >
                                        <Eye size={12} />
                                        <span>Ver WOD</span>
                                      </button>
                                    )}
                                  </div>

                                  <select
                                    value={assignedId || ''}
                                    onChange={(e) =>
                                      assignWorkoutToAthleteDay(
                                        currentManagedAthlete.id,
                                        day.id,
                                        e.target.value || null,
                                        selectedWeek
                                      )
                                    }
                                    className="coach-web-day-select"
                                  >
                                    <option value="">-- Día de Descanso / Libre --</option>
                                    {filterWorkoutsByProfile(workouts, resolveUserProfileType(currentManagedAthlete)).map(w => {
                                      const vis = resolveWorkoutVisibility(w);
                                      return (
                                        <option key={w.id} value={w.id}>
                                          {w.title} ({VISIBILITY_LABELS[vis] || w.type})
                                        </option>
                                      );
                                    })}
                                  </select>

                                  {assignedWorkout ? (
                                    <div className="coach-web-day-preview">
                                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px' }}>
                                        <span style={{
                                          fontSize: '10px',
                                          fontWeight: '800',
                                          textTransform: 'uppercase',
                                          color: 'var(--brand-purple)'
                                        }}>
                                          {assignedWorkout.type}
                                        </span>
                                        <span style={{ fontSize: '10.5px', color: 'var(--text-muted)', fontWeight: '700' }}>
                                          ⏱️ {assignedWorkout.duration || '60 MIN'}
                                        </span>
                                      </div>

                                      {assignedWorkout.viewMode === 'classic' && assignedWorkout.classicContent ? (
                                        <div style={{
                                          fontSize: '11.5px',
                                          color: 'var(--text-secondary)',
                                          whiteSpace: 'pre-line',
                                          maxHeight: '110px',
                                          overflowY: 'auto',
                                          lineHeight: 1.4
                                        }}>
                                          {assignedWorkout.classicContent}
                                        </div>
                                      ) : (
                                        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                                          {(assignedWorkout.sections || []).slice(0, 4).map((sec, idx) => (
                                            <div key={idx} style={{ fontSize: '11.5px', color: 'var(--text-secondary)' }}>
                                              <strong style={{ color: 'var(--text-primary)' }}>{sec.name}:</strong>{' '}
                                              {(sec.exercises || []).map(ex => ex.name).join(', ')}
                                            </div>
                                          ))}
                                        </div>
                                      )}
                                    </div>
                                  ) : (
                                    <div className="coach-web-day-empty">
                                      <span>🛌 Sin sesión asignada</span>
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </>
                      ) : (
                        <div className="coach-web-card" style={{ textAlign: 'center', padding: '48px' }}>
                          <p>No hay alumnos que coincidan con el filtro seleccionado.</p>
                        </div>
                      )
                    ) : (
                      /* GROUP PLANNER MODE */
                      currentManagedGroup ? (
                        <>
                          {/* Group Header & Week Controls */}
                          <div className="coach-web-card" style={{ padding: '18px 20px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px', marginBottom: '14px' }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                                <div className="coach-web-avatar-md" style={{
                                  background: currentManagedGroup.color || 'var(--brand-purple)',
                                  color: '#ffffff'
                                }}>
                                  {currentManagedGroup.name.substring(0, 2).toUpperCase()}
                                </div>
                                <div>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                                    <h3 style={{ fontSize: '18px', fontWeight: '900', margin: 0 }}>
                                      Plan Grupal: {currentManagedGroup.name}
                                    </h3>
                                    <span className="badge-brand">
                                      {currentGroupAthletes.length} {currentGroupAthletes.length === 1 ? 'Alumno' : 'Alumnos'}
                                    </span>
                                  </div>
                                  <p style={{ fontSize: '12.5px', color: 'var(--text-secondary)', margin: '2px 0 0 0' }}>
                                    {currentManagedGroup.description || 'Cualquier rutina que asignes aquí se programará automáticamente en el calendario de todos los integrantes del grupo.'}
                                  </p>
                                </div>
                              </div>

                              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                <button
                                  onClick={() => setActiveSection('groups')}
                                  className="coach-web-action-btn secondary"
                                >
                                  <Users size={14} />
                                  <span>Gestionar Integrantes ({currentGroupAthletes.length})</span>
                                </button>
                              </div>
                            </div>

                            {/* Member chips preview — click any member to customize their individual week */}
                            <div style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: '6px',
                              flexWrap: 'wrap',
                              padding: '10px 12px',
                              borderRadius: 'var(--radius-sm)',
                              background: 'var(--bg-secondary)',
                              border: '1px solid var(--border-subtle)',
                              marginBottom: '14px'
                            }}>
                              <span style={{ fontSize: '11px', fontWeight: '800', color: 'var(--text-secondary)', marginRight: '4px' }}>
                                👥 Alumnos que reciben este plan (clic para personalizar individualmente):
                              </span>
                              {currentGroupAthletes.length > 0 ? (
                                currentGroupAthletes.map(member => (
                                  <button
                                    key={member.id}
                                    type="button"
                                    onClick={() => {
                                      setManagingAthleteId(member.id);
                                      setPlannerMode('athlete');
                                    }}
                                    style={{
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: '5px',
                                      padding: '3px 9px',
                                      borderRadius: 'var(--radius-full)',
                                      background: '#ffffff',
                                      border: '1px solid var(--border-subtle)',
                                      fontSize: '11.5px',
                                      fontWeight: '700',
                                      color: 'var(--text-primary)',
                                      cursor: 'pointer'
                                    }}
                                    title={`Personalizar el plan individual de ${member.name}`}
                                  >
                                    <span style={{ color: 'var(--brand-purple)', fontWeight: '900' }}>{member.avatar || 'AL'}</span>
                                    <span>{member.name}</span>
                                  </button>
                                ))
                              ) : (
                                <span style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>
                                  Aún no hay alumnos en este grupo. Ve a &quot;Grupos y Turnos&quot; para añadir atletas.
                                </span>
                              )}
                            </div>

                            <WeekNavigator
                              selectedWeek={selectedWeek}
                              onSelectWeek={setSelectedWeek}
                              showCopyButton={true}
                              onCopyWeekToNext={() => {
                                const nextWeekKey = shiftWeekKey(selectedWeek, 1);
                                const memberIds = currentGroupAthletes.map(a => a.id);
                                copyGroupWeekPlan(currentManagedGroup.id, memberIds, selectedWeek, nextWeekKey);
                                showGroupToast(
                                  `Semana del grupo "${currentManagedGroup.name}" copiada a la semana siguiente (${memberIds.length} alumnos actualizados).`
                                );
                              }}
                            />
                          </div>

                          {/* 7-Day Desktop Grid (Group Mode) */}
                          <div className="coach-web-week-grid">
                            {weekDays.map(day => {
                              const assignedId = currentGroupWeekPlan[day.id];
                              const assignedWorkout = workouts.find(w => w.id === assignedId);

                              return (
                                <div
                                  key={day.id}
                                  className={`coach-web-day-card ${day.isToday ? 'today' : ''} ${assignedWorkout ? 'assigned' : ''}`}
                                >
                                  <div className="coach-web-day-header">
                                    <div>
                                      <span style={{ fontSize: '14px', fontWeight: '900', color: 'var(--text-primary)' }}>
                                        {day.fullLabel}
                                      </span>
                                      <span style={{
                                        display: 'block',
                                        fontSize: '11px',
                                        fontWeight: day.isToday ? '800' : '600',
                                        color: day.isToday ? 'var(--brand-purple)' : 'var(--text-muted)'
                                      }}>
                                        {day.dateStr} {day.isToday ? '• HOY' : ''}
                                      </span>
                                    </div>

                                    {assignedWorkout && (
                                      <button
                                        onClick={() => setSelectedRoutinePreview(assignedWorkout)}
                                        className="coach-web-mini-btn"
                                        title="Abrir vista detallada de la rutina"
                                      >
                                        <Eye size={12} />
                                        <span>Ver WOD</span>
                                      </button>
                                    )}
                                  </div>

                                  <select
                                    value={assignedId || ''}
                                    onChange={(e) => {
                                      const newWorkoutId = e.target.value || null;
                                      const memberIds = currentGroupAthletes.map(a => a.id);
                                      assignWorkoutToGroupDay(
                                        currentManagedGroup.id,
                                        memberIds,
                                        day.id,
                                        newWorkoutId,
                                        selectedWeek
                                      );
                                      const wObj = workouts.find(w => w.id === newWorkoutId);
                                      showGroupToast(
                                        wObj
                                          ? `"${wObj.title}" asignada el ${day.fullLabel} a "${currentManagedGroup.name}" (${memberIds.length} alumnos).`
                                          : `Descanso asignado el ${day.fullLabel} a "${currentManagedGroup.name}".`
                                      );
                                    }}
                                    className="coach-web-day-select"
                                  >
                                    <option value="">-- Día de Descanso / Libre --</option>
                                    {filterWorkoutsForGroupAthletes(workouts, currentGroupAthletes).map(w => {
                                      const vis = resolveWorkoutVisibility(w);
                                      return (
                                        <option key={w.id} value={w.id}>
                                          {w.title} ({VISIBILITY_LABELS[vis] || w.type})
                                        </option>
                                      );
                                    })}
                                  </select>

                                  {assignedWorkout ? (
                                    <div className="coach-web-day-preview">
                                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px' }}>
                                        <span style={{
                                          fontSize: '10px',
                                          fontWeight: '800',
                                          textTransform: 'uppercase',
                                          color: 'var(--brand-purple)'
                                        }}>
                                          {assignedWorkout.type}
                                        </span>
                                        <span style={{ fontSize: '10.5px', color: 'var(--text-muted)', fontWeight: '700' }}>
                                          👥 {currentGroupAthletes.length} atl. • ⏱️ {assignedWorkout.duration || '60 MIN'}
                                        </span>
                                      </div>

                                      {assignedWorkout.viewMode === 'classic' && assignedWorkout.classicContent ? (
                                        <div style={{
                                          fontSize: '11.5px',
                                          color: 'var(--text-secondary)',
                                          whiteSpace: 'pre-line',
                                          maxHeight: '110px',
                                          overflowY: 'auto',
                                          lineHeight: 1.4
                                        }}>
                                          {assignedWorkout.classicContent}
                                        </div>
                                      ) : (
                                        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                                          {(assignedWorkout.sections || []).slice(0, 4).map((sec, idx) => (
                                            <div key={idx} style={{ fontSize: '11.5px', color: 'var(--text-secondary)' }}>
                                              <strong style={{ color: 'var(--text-primary)' }}>{sec.name}:</strong>{' '}
                                              {(sec.exercises || []).map(ex => ex.name).join(', ')}
                                            </div>
                                          ))}
                                        </div>
                                      )}
                                    </div>
                                  ) : (
                                    <div className="coach-web-day-empty">
                                      <span>🛌 Sin sesión grupal asignada</span>
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </>
                      ) : (
                        <div className="coach-web-card" style={{ textAlign: 'center', padding: '48px' }}>
                          <p>No hay grupos creados todavía.</p>
                        </div>
                      )
                    )}
                  </div>
                </div>
              )}

              {/* ===============================================================
                  SECTION 3: ROUTINES CATALOG & BUILDER
                 =============================================================== */}
              {activeSection === 'routines' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                  {/* Search & Filter Toolbar */}
                  <div className="coach-web-card" style={{ padding: '16px 20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flex: 1, minWidth: '260px' }}>
                      <div style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px',
                        padding: '9px 14px',
                        borderRadius: 'var(--radius-sm)',
                        background: 'var(--bg-secondary)',
                        border: '1px solid var(--border-subtle)',
                        flex: 1,
                        maxWidth: '420px'
                      }}>
                        <Search size={16} color="var(--text-muted)" />
                        <input
                          type="text"
                          placeholder="Buscar rutina por título o categoría..."
                          value={routineSearch}
                          onChange={(e) => setRoutineSearch(e.target.value)}
                          style={{ border: 'none', outline: 'none', background: 'transparent', width: '100%', fontSize: '13.5px' }}
                        />
                      </div>

                      <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                        {[
                          { id: 'all', label: `Todas (${workouts.length})` },
                          { id: 'competidor', label: 'Competidor' },
                          { id: 'gimnasio', label: 'Gimnasio' },
                          { id: 'ambos', label: 'Ambos' }
                        ].map(tab => (
                          <button
                            key={tab.id}
                            onClick={() => setRoutineCategoryFilter(tab.id)}
                            className={`coach-web-filter-pill ${routineCategoryFilter === tab.id ? 'active' : ''}`}
                          >
                            {tab.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <button
                      onClick={handleOpenCreateRoutine}
                      className="coach-web-action-btn primary"
                    >
                      <Plus size={16} />
                      <span>Diseñar Nueva Rutina</span>
                    </button>
                  </div>

                  {/* Routines Grid */}
                  <div className="coach-web-routines-grid">
                    {filteredRoutines.map(w => {
                      const vis = resolveWorkoutVisibility(w);
                      const isComp = vis === 'competidor';
                      const isBoth = vis === 'ambos';
                      const isClassic = w.viewMode === 'classic';
                      const badgeBg = isComp
                        ? 'var(--brand-purple-tint)'
                        : isBoth
                          ? 'rgba(16, 185, 129, 0.12)'
                          : 'rgba(2, 132, 199, 0.1)';
                      const badgeColor = isComp
                        ? 'var(--brand-purple)'
                        : isBoth
                          ? '#059669'
                          : '#0284c7';
                      return (
                        <div key={w.id} className="coach-web-routine-card">
                          <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '8px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                              <span style={{
                                fontSize: '10.5px',
                                fontWeight: '800',
                                padding: '3px 9px',
                                borderRadius: 'var(--radius-full)',
                                background: badgeBg,
                                color: badgeColor
                              }}>
                                {VISIBILITY_LABELS[vis] || 'Sin visibilidad'}
                              </span>
                              <span style={{
                                fontSize: '10px',
                                fontWeight: '700',
                                color: 'var(--text-muted)'
                              }}>
                                {w.type || (isComp ? 'COMPETITORS' : 'GIMNASIO')}
                              </span>
                            </div>

                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                              <span style={{
                                fontSize: '10.5px',
                                fontWeight: '700',
                                color: 'var(--text-muted)'
                              }}>
                                {isClassic ? '📋 Pizarra Libre' : `🧱 ${w.sections?.length || 0} bloques`} • {w.duration || '60 MIN'}
                              </span>

                              <button
                                type="button"
                                onClick={(e) => handleEditRoutine(w, e)}
                                title="Editar rutina"
                                style={{
                                  padding: '5px 8px',
                                  borderRadius: '6px',
                                  border: '1px solid var(--border-subtle)',
                                  background: 'var(--bg-secondary)',
                                  color: 'var(--text-primary)',
                                  fontSize: '11px',
                                  fontWeight: '800',
                                  cursor: 'pointer',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '4px'
                                }}
                              >
                                <Pencil size={12} />
                                <span>Editar</span>
                              </button>

                              <button
                                type="button"
                                onClick={(e) => handleDeleteRoutine(w, e)}
                                title="Borrar rutina del catálogo"
                                style={{
                                  padding: '5px 8px',
                                  borderRadius: '6px',
                                  border: '1px solid rgba(239, 68, 68, 0.3)',
                                  background: 'rgba(239, 68, 68, 0.08)',
                                  color: '#dc2626',
                                  fontSize: '11px',
                                  fontWeight: '800',
                                  cursor: 'pointer',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '4px'
                                }}
                              >
                                <Trash2 size={12} />
                                <span>Borrar</span>
                              </button>
                            </div>
                          </div>

                          <h3 style={{ fontSize: '16px', fontWeight: '900', color: 'var(--text-primary)', margin: '10px 0 6px 0' }}>
                            {w.title}
                          </h3>

                          <div style={{ flex: 1, fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '14px' }}>
                            {isClassic && w.classicContent ? (
                              <p style={{
                                whiteSpace: 'pre-line',
                                display: '-webkit-box',
                                WebkitLineClamp: 4,
                                WebkitBoxOrient: 'vertical',
                                overflow: 'hidden',
                                margin: 0
                              }}>
                                {w.classicContent}
                              </p>
                            ) : (
                              <ul style={{ margin: 0, paddingLeft: '16px', display: 'flex', flexDirection: 'column', gap: '3px' }}>
                                {(w.sections || []).slice(0, 3).map((s, i) => (
                                  <li key={i}>
                                    <strong>{s.name}:</strong> {(s.exercises || []).length} ejercicio(s)
                                  </li>
                                ))}
                              </ul>
                            )}
                          </div>

                          <div style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            paddingTop: '12px',
                            borderTop: '1px solid var(--border-subtle)',
                            gap: '8px',
                            flexWrap: 'wrap'
                          }}>
                            <button
                              onClick={() => setSelectedRoutinePreview(w)}
                              className="coach-web-link-btn"
                            >
                              <Eye size={14} />
                              <span>Inspeccionar Sesión</span>
                            </button>

                            <button
                              onClick={() => setActiveSection('planner')}
                              className="coach-web-mini-btn"
                            >
                              Asignar en Semana
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* ===============================================================
                  SECTION 4: ATHLETES DIRECTORY (WIDESCREEN TABLE & FILTERS)
                 =============================================================== */}
              {activeSection === 'athletes' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                  {/* Filter Bar */}
                  <div className="coach-web-card" style={{ padding: '16px 20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flex: 1, flexWrap: 'wrap' }}>
                      <div style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px',
                        padding: '9px 14px',
                        borderRadius: 'var(--radius-sm)',
                        background: 'var(--bg-secondary)',
                        border: '1px solid var(--border-subtle)',
                        minWidth: '280px',
                        flex: 1,
                        maxWidth: '380px'
                      }}>
                        <Search size={16} color="var(--text-muted)" />
                        <input
                          type="text"
                          placeholder="Buscar por nombre, email o foco..."
                          value={athleteSearch}
                          onChange={(e) => setAthleteSearch(e.target.value)}
                          style={{ border: 'none', outline: 'none', background: 'transparent', width: '100%', fontSize: '13.5px' }}
                        />
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <Filter size={15} color="var(--text-muted)" />
                        <select
                          value={athleteGroupFilter}
                          onChange={(e) => setAthleteGroupFilter(e.target.value)}
                          style={{
                            padding: '8px 12px',
                            borderRadius: 'var(--radius-sm)',
                            border: '1px solid var(--border-subtle)',
                            background: 'var(--bg-secondary)',
                            fontSize: '12.5px',
                            fontWeight: '600'
                          }}
                        >
                          <option value="all">Todos los Grupos ({athletes.length})</option>
                          {groupsList.map(g => (
                            <option key={g.id} value={g.id}>Grupo: {g.name}</option>
                          ))}
                          <option value="none">Sin grupo asignado</option>
                        </select>

                        <select
                          value={athleteZoneFilter}
                          onChange={(e) => setAthleteZoneFilter(e.target.value)}
                          style={{
                            padding: '8px 12px',
                            borderRadius: 'var(--radius-sm)',
                            border: '1px solid var(--border-subtle)',
                            background: 'var(--bg-secondary)',
                            fontSize: '12.5px',
                            fontWeight: '600'
                          }}
                        >
                          <option value="all">Todas las Zonas</option>
                          <option value="competitors">CrossFit Competitors</option>
                          <option value="gym">Gimnasio / Musculación</option>
                        </select>
                      </div>
                    </div>

                    <button
                      onClick={() => setIsInviteModalOpen(true)}
                      className="coach-web-action-btn primary"
                    >
                      <UserPlus size={16} />
                      <span>Dar de Alta Nuevo Alumno</span>
                    </button>
                  </div>

                  {/* Full Desktop Table */}
                  <div className="coach-web-card" style={{ padding: 0, overflow: 'hidden' }}>
                    <div className="coach-web-table-wrapper">
                      <table className="coach-web-table">
                        <thead>
                          <tr>
                            <th>Alumno</th>
                            <th>Estado</th>
                            <th>Grupo / Turno</th>
                            <th>Tarifa / Membresía</th>
                            <th>Fecha de Cobro</th>
                            <th>Readiness Hoy</th>
                            <th style={{ textAlign: 'right' }}>Acciones de Gestión</th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredAthletes.map(athlete => {
                            const isCompetitor =
                              athlete.membership?.toLowerCase().includes('competitor') ||
                              athlete.membership?.toLowerCase().includes('crossfit');
                            const isPending = athlete.status === 'invited';
                            const athleteGroup = groupsList.find(g => g.id === athlete.groupId);
                            const stateData = athlete.stateData;

                            return (
                              <tr key={athlete.id}>
                                <td>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                    <div className="coach-web-avatar-sm">
                                      {athlete.avatar || 'AL'}
                                    </div>
                                    <div>
                                      <div style={{ fontWeight: '800', fontSize: '13.5px', color: 'var(--text-primary)' }}>
                                        {athlete.name}
                                      </div>
                                      <div style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>
                                        {athlete.email}
                                      </div>
                                    </div>
                                  </div>
                                </td>

                                <td>
                                  {isPending ? (
                                    <span style={{
                                      fontSize: '11px',
                                      fontWeight: '700',
                                      color: '#d97706',
                                      background: 'rgba(245, 158, 11, 0.12)',
                                      padding: '3px 8px',
                                      borderRadius: 'var(--radius-full)'
                                    }}>
                                      Alta pendiente
                                    </span>
                                  ) : (
                                    <span style={{
                                      fontSize: '11px',
                                      fontWeight: '700',
                                      color: '#059669',
                                      background: 'rgba(16, 185, 129, 0.12)',
                                      padding: '3px 8px',
                                      borderRadius: 'var(--radius-full)'
                                    }}>
                                      Activo
                                    </span>
                                  )}
                                </td>

                                <td>
                                  {athleteGroup ? (
                                    <span style={{
                                      fontSize: '11.5px',
                                      fontWeight: '800',
                                      color: athleteGroup.color || 'var(--brand-purple)',
                                      background: `${athleteGroup.color || '#5832e6'}15`,
                                      border: `1px solid ${athleteGroup.color || '#5832e6'}35`,
                                      padding: '3px 10px',
                                      borderRadius: 'var(--radius-full)'
                                    }}>
                                      {athleteGroup.name}
                                    </span>
                                  ) : (
                                    <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>—</span>
                                  )}
                                </td>

                                <td>
                                  <button
                                    onClick={() => {
                                      setSelectedAthleteForTariff(athlete);
                                      setIsAssignTariffModalOpen(true);
                                    }}
                                    style={{
                                      fontSize: '11.5px',
                                      fontWeight: '800',
                                      color: isCompetitor ? 'var(--brand-purple)' : '#0284c7',
                                      background: isCompetitor ? 'var(--brand-purple-tint)' : 'rgba(2, 132, 199, 0.1)',
                                      padding: '4px 10px',
                                      borderRadius: 'var(--radius-full)',
                                      border: '1px solid transparent'
                                    }}
                                    title="Haz clic para cambiar tarifa"
                                  >
                                    {athlete.membership || 'Asignar Tarifa'}
                                  </button>
                                </td>

                                <td>
                                  <button
                                    onClick={() => setSelectedAthleteForProfile(athlete)}
                                    style={{
                                      fontSize: '12px',
                                      fontWeight: '700',
                                      color: athlete.subscriptionRenewalDate ? '#d97706' : 'var(--text-muted)',
                                      background: athlete.subscriptionRenewalDate ? 'rgba(245, 158, 11, 0.1)' : 'var(--bg-secondary)',
                                      padding: '4px 9px',
                                      borderRadius: 'var(--radius-sm)',
                                      border: '1px solid var(--border-subtle)'
                                    }}
                                  >
                                    📅 {athlete.subscriptionRenewalDate || 'Fijar fecha'}
                                  </button>
                                </td>

                                <td>
                                  {athlete.readiness && stateData ? (
                                    <span style={{
                                      fontSize: '12px',
                                      fontWeight: '800',
                                      color: stateData.color
                                    }}>
                                      {stateData.iconEmoji} {stateData.name}
                                    </span>
                                  ) : (
                                    <span style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>Sin registro hoy</span>
                                  )}
                                </td>

                                <td style={{ textAlign: 'right' }}>
                                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '6px' }}>
                                    <button
                                      onClick={() => handleCopyLink(athlete)}
                                      className="coach-web-mini-btn"
                                      title="Copiar enlace de acceso"
                                    >
                                      {copiedId === athlete.id ? <Check size={13} color="#10b981" /> : <Copy size={13} />}
                                      <span>{copiedId === athlete.id ? 'Copiado' : 'URL'}</span>
                                    </button>

                                    <button
                                      onClick={() => setSelectedAthleteForProfile(athlete)}
                                      className="coach-web-mini-btn"
                                    >
                                      Ficha / Cobro
                                    </button>

                                    <button
                                      onClick={() => {
                                        setManagingAthleteId(athlete.id);
                                        setActiveSection('planner');
                                      }}
                                      className="coach-web-mini-btn primary"
                                    >
                                      Planificar Semana
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}

              {/* ===============================================================
                  SECTION 5: GROUPS MANAGEMENT
                 =============================================================== */}
              {activeSection === 'groups' && (
                <div className="coach-web-module-container">
                  <GroupManagementModule />
                </div>
              )}

              {/* ===============================================================
                  SECTION 6: RADAR IRON PROGRAM (READINESS DESKTOP GRID)
                 =============================================================== */}
              {activeSection === 'readiness' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                  {/* 4 States Metric Bar */}
                  <div className="coach-web-kpi-grid">
                    <div className="coach-web-kpi-card" style={{ borderLeft: '4px solid #22c55e' }}>
                      <span className="coach-web-kpi-label" style={{ color: '#16a34a' }}>🟢 ESTADO ÓPTIMO (8,0 - 10)</span>
                      <div className="coach-web-kpi-value">{athletesWithReadiness.filter(a => a.stateKey === 'optimal').length}</div>
                      <span className="coach-web-kpi-foot">100% de volumen e intensidad</span>
                    </div>

                    <div className="coach-web-kpi-card" style={{ borderLeft: '4px solid #eab308' }}>
                      <span className="coach-web-kpi-label" style={{ color: '#ca8a04' }}>🟡 ESTADO ADECUADO (6,5 - 7,9)</span>
                      <div className="coach-web-kpi-value">{athletesWithReadiness.filter(a => a.stateKey === 'adequate').length}</div>
                      <span className="coach-web-kpi-foot">Entrenamiento normal pautado</span>
                    </div>

                    <div className="coach-web-kpi-card" style={{ borderLeft: '4px solid #f97316' }}>
                      <span className="coach-web-kpi-label" style={{ color: '#ea580c' }}>🟠 RECUPERACIÓN LIMITADA (5,0 - 6,4)</span>
                      <div className="coach-web-kpi-value" style={{ color: '#ea580c' }}>{athletesWithReadiness.filter(a => a.stateKey === 'limited').length}</div>
                      <span className="coach-web-kpi-foot">Reducir volumen 15-25% y RPE</span>
                    </div>

                    <div className="coach-web-kpi-card" style={{ borderLeft: '4px solid #ef4444' }}>
                      <span className="coach-web-kpi-label" style={{ color: '#dc2626' }}>🔴 RECUPERACIÓN BAJA (&lt; 5,0)</span>
                      <div className="coach-web-kpi-value" style={{ color: '#dc2626' }}>{athletesWithReadiness.filter(a => a.stateKey === 'low').length}</div>
                      <span className="coach-web-kpi-foot">Reducir carga 30-50% / Técnica</span>
                    </div>
                  </div>

                  {/* Filter Bar */}
                  <div className="coach-web-card" style={{ padding: '14px 20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
                    <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                      <span style={{ fontSize: '12px', fontWeight: '800', color: 'var(--text-secondary)' }}>Filtrar Radar:</span>
                      <button
                        onClick={() => setReadinessFilter('all')}
                        className={`coach-web-filter-pill ${readinessFilter === 'all' ? 'active' : ''}`}
                      >
                        Todos ({athletesWithReadiness.length})
                      </button>
                      <button
                        onClick={() => setReadinessFilter('attention')}
                        className={`coach-web-filter-pill ${readinessFilter === 'attention' ? 'active' : ''}`}
                      >
                        ⚠️ Requieren Ajuste: Naranja / Rojo ({highFatigueAthletes.length})
                      </button>
                      <button
                        onClick={() => setReadinessFilter('pain')}
                        className={`coach-web-filter-pill ${readinessFilter === 'pain' ? 'active' : ''}`}
                      >
                        🚨 Con Dolor Articular ({athletesWithPain.length})
                      </button>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', color: '#059669', fontWeight: '700' }}>
                      <Lock size={14} />
                      <span>Datos confidenciales protegidos por RGPD Art. 9</span>
                    </div>
                  </div>

                  {/* 2-Column Grid of Athlete Readiness Cards */}
                  <div className="coach-web-readiness-grid">
                    {athletesWithReadiness
                      .filter(athlete => {
                        if (readinessFilter === 'attention') return athlete.stateKey === 'limited' || athlete.stateKey === 'low' || athlete.readiness?.hasPain;
                        if (readinessFilter === 'pain') return Boolean(athlete.readiness?.hasPain);
                        return true;
                      })
                      .sort((a, b) => {
                        if (a.isAttentionRequired && !b.isAttentionRequired) return -1;
                        if (!a.isAttentionRequired && b.isAttentionRequired) return 1;
                        return (b.readiness ? 1 : 0) - (a.readiness ? 1 : 0);
                      })
                      .map(athlete => {
                        const log = athlete.readiness;
                        const stateData = athlete.stateData || RECOVERY_STATES.adequate;
                        const statusColor = stateData.color;
                        const isAttention = athlete.isAttentionRequired;

                        const scoreFormatted = log?.scoreDisplay ||
                          (log?.score !== undefined
                            ? (log.score > 10 ? (log.score / 10).toFixed(1) : log.score.toFixed(1)).replace('.', ',')
                            : null);

                        return (
                          <div
                            key={athlete.id}
                            className="coach-web-card"
                            style={{
                              border: isAttention ? `2px solid ${statusColor}` : '1px solid var(--border-subtle)',
                              display: 'flex',
                              flexDirection: 'column',
                              gap: '12px'
                            }}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                <div className="coach-web-avatar-sm" style={{
                                  background: `${statusColor}20`,
                                  color: statusColor,
                                  border: `1.5px solid ${statusColor}`
                                }}>
                                  {athlete.avatar || 'AL'}
                                </div>
                                <div>
                                  <h4 style={{ fontSize: '15px', fontWeight: '900', margin: 0 }}>{athlete.name}</h4>
                                  <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>{athlete.email}</span>
                                </div>
                              </div>

                              {log ? (
                                <div style={{ textAlign: 'right' }}>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', justifyContent: 'flex-end' }}>
                                    <span>{stateData.iconEmoji}</span>
                                    <span style={{ fontSize: '12px', fontWeight: '900', color: statusColor, textTransform: 'uppercase' }}>
                                      {stateData.name}
                                    </span>
                                    <span style={{ fontSize: '20px', fontWeight: '900', fontFamily: 'monospace' }}>
                                      {scoreFormatted}/10
                                    </span>
                                  </div>
                                  <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                                    Hoy {log.loggedAt || '08:00'}
                                    {athlete.threeDayAvg ? ` • Media 3d: ${athlete.threeDayAvg.toFixed(1).replace('.', ',')}` : ''}
                                  </span>
                                </div>
                              ) : (
                                <span style={{ fontSize: '12px', color: 'var(--text-muted)', fontStyle: 'italic' }}>
                                  Sin check-in hoy
                                </span>
                              )}
                            </div>

                            {log && (
                              <>
                                {/* 5 Variables */}
                                <div style={{
                                  display: 'grid',
                                  gridTemplateColumns: 'repeat(5, 1fr)',
                                  gap: '8px',
                                  background: 'var(--bg-secondary)',
                                  padding: '10px',
                                  borderRadius: 'var(--radius-sm)',
                                  border: '1px solid var(--border-subtle)'
                                }}>
                                  <div>
                                    <span style={{ fontSize: '10.5px', color: 'var(--text-muted)', display: 'block' }}>🌙 Sueño</span>
                                    <strong style={{ fontSize: '13px' }}>{log.sleep}/5</strong>
                                  </div>
                                  <div>
                                    <span style={{ fontSize: '10.5px', color: 'var(--text-muted)', display: 'block' }}>💪 Fatiga</span>
                                    <strong style={{ fontSize: '13px' }}>{log.fatigue || log.soreness}/5</strong>
                                  </div>
                                  <div>
                                    <span style={{ fontSize: '10.5px', color: 'var(--text-muted)', display: 'block' }}>⚡ Energía</span>
                                    <strong style={{ fontSize: '13px' }}>{log.energy}/5</strong>
                                  </div>
                                  <div>
                                    <span style={{ fontSize: '10.5px', color: 'var(--text-muted)', display: 'block' }}>🧠 Estrés</span>
                                    <strong style={{ fontSize: '13px' }}>{log.stress || 3}/5</strong>
                                  </div>
                                  <div>
                                    <span style={{ fontSize: '10.5px', color: 'var(--text-muted)', display: 'block' }}>🎯 PRS</span>
                                    <strong style={{ fontSize: '13px', color: '#059669' }}>{log.prs ?? 8}/10</strong>
                                  </div>
                                </div>

                                {/* Recommendation */}
                                <div style={{
                                  padding: '10px 12px',
                                  borderRadius: 'var(--radius-xs)',
                                  background: 'var(--bg-secondary)',
                                  borderLeft: `4px solid ${statusColor}`,
                                  fontSize: '12px'
                                }}>
                                  <div style={{ fontWeight: '800', marginBottom: '4px', display: 'flex', justifyContent: 'space-between' }}>
                                    <span>{log.headline || stateData.headline}</span>
                                    <span style={{ color: statusColor }}>Ajuste: {stateData.volumeReduction}</span>
                                  </div>
                                  <ul style={{ margin: 0, paddingLeft: '16px', color: 'var(--text-secondary)' }}>
                                    {(log.guidelines || stateData.guidelines)?.map((g, i) => (
                                      <li key={i}>{g}</li>
                                    ))}
                                  </ul>
                                </div>

                                {log.hasPain && (
                                  <div style={{
                                    padding: '10px 12px',
                                    borderRadius: 'var(--radius-xs)',
                                    background: 'rgba(239, 68, 68, 0.1)',
                                    border: '1px solid #ef4444',
                                    color: '#dc2626',
                                    fontSize: '12px'
                                  }}>
                                    <strong>🚨 Alerta de Dolor Activa:</strong> {log.painAreas?.join(', ') || 'Zona reportada'}
                                    {log.painDescription && <div>"{log.painDescription}"</div>}
                                  </div>
                                )}
                              </>
                            )}
                          </div>
                        );
                      })}
                  </div>
                </div>
              )}

              {/* ===============================================================
                  SECTION 7: WORD & PDF IMPORTER
                 =============================================================== */}
              {activeSection === 'importer' && (
                <div className="coach-web-module-container">
                  <WordImporter
                    onWorkoutPublished={(workout) => {
                      setSelectedRoutinePreview(workout);
                    }}
                  />
                </div>
              )}

              {/* ===============================================================
                  SECTION 7.5: REVENUE & ESTIMATED EARNINGS BY DATE RANGE
                 =============================================================== */}
              {activeSection === 'revenue' && (
                <div className="coach-web-module-container">
                  <RevenueAnalyticsModule />
                </div>
              )}

              {/* ===============================================================
                  SECTION 8: MEMBERSHIPS & TARIFFS
                 =============================================================== */}
              {activeSection === 'memberships' && (
                <div className="coach-web-module-container">
                  <PlanManagementModule />
                </div>
              )}

              {/* ===============================================================
                  SECTION 9: BOX TIMER ON DESKTOP
                 =============================================================== */}
              {activeSection === 'timer' && (
                <div className="coach-web-card" style={{ maxWidth: '760px', margin: '0 auto', width: '100%' }}>
                  <BoxTimer initialPreset={timerPreset} />
                </div>
              )}

              {/* ===============================================================
                  SECTION 10: BRANDING & SUPABASE CLOUD SETTINGS
                 =============================================================== */}
              {activeSection === 'settings' && (
                <div className="coach-web-two-col">
                  {/* Branding Card */}
                  <div className="coach-web-card">
                    <h3 style={{ fontSize: '17px', fontWeight: '900', marginBottom: '6px' }}>
                      Logotipo e Identidad del Box
                    </h3>
                    <p style={{ fontSize: '13px', color: 'var(--text-secondary)', marginBottom: '18px' }}>
                      Sube el escudo oficial de tu gimnasio o box para mostrarlo en la cabecera de todos los atletas y en el portal web.
                    </p>

                    <label style={{
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      justifyContent: 'center',
                      padding: '36px 24px',
                      border: '2px dashed var(--border-medium)',
                      borderRadius: 'var(--radius-md)',
                      background: 'var(--bg-secondary)',
                      cursor: 'pointer',
                      gap: '10px',
                      textAlign: 'center'
                    }}>
                      <ImageIcon size={34} color="var(--brand-purple)" />
                      <span style={{ fontSize: '13.5px', fontWeight: '800', color: 'var(--text-primary)' }}>
                        Haz clic para subir logotipo desde tu PC (PNG, JPG, WEBP - máx. 2 MB)
                      </span>
                      <input type="file" accept="image/*" onChange={handleImageUpload} style={{ display: 'none' }} />
                    </label>

                    {customLogoUrl && (
                      <button
                        onClick={() => updateCustomLogo(null)}
                        style={{
                          marginTop: '14px',
                          width: '100%',
                          padding: '10px',
                          borderRadius: 'var(--radius-sm)',
                          border: '1px solid rgba(239, 68, 68, 0.4)',
                          color: '#dc2626',
                          fontWeight: '700',
                          fontSize: '12.5px'
                        }}
                      >
                        Restablecer Logotipo Original
                      </button>
                    )}
                  </div>

                  {/* Cloud Database & Privacy Card */}
                  <div className="coach-web-card" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                    <div>
                      <h3 style={{ fontSize: '17px', fontWeight: '900', marginBottom: '6px' }}>
                        Infraestructura Cloud (Supabase) y Privacidad
                      </h3>
                      <p style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>
                        Verifica la sincronización en tiempo real de tus rutinas, planes semanales, atletas y tarifas con la base de datos PostgreSQL.
                      </p>
                    </div>

                    <div style={{
                      padding: '16px',
                      borderRadius: 'var(--radius-md)',
                      background: 'var(--bg-secondary)',
                      border: '1px solid var(--border-subtle)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between'
                    }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                        <Database size={24} color={isSupabaseConfigured ? '#10b981' : '#f59e0b'} />
                        <div>
                          <div style={{ fontSize: '14px', fontWeight: '800' }}>
                            Estado: {isSupabaseConfigured ? 'Conectado a Supabase Cloud' : 'Modo Local'}
                          </div>
                          <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                            PostgreSQL + Row Level Security (RLS) + Edge Functions
                          </div>
                        </div>
                      </div>

                      <button
                        onClick={() => setIsSupabaseModalOpen(true)}
                        className="coach-web-action-btn primary"
                      >
                        Abrir Diagnóstico Cloud
                      </button>
                    </div>

                    {onOpenPrivacy && (
                      <div style={{
                        padding: '16px',
                        borderRadius: 'var(--radius-md)',
                        background: 'var(--bg-secondary)',
                        border: '1px solid var(--border-subtle)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between'
                      }}>
                        <div>
                          <div style={{ fontSize: '14px', fontWeight: '800' }}>
                            Cumplimiento RGPD y LOPDGDD
                          </div>
                          <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                            Exportación de datos y gestión de consentimientos de salud
                          </div>
                        </div>
                        <button onClick={onOpenPrivacy} className="coach-web-action-btn secondary">
                          Centro de Privacidad
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* =====================================================================
          MODALS
         ===================================================================== */}
      <InviteAthleteModal
        isOpen={isInviteModalOpen}
        onClose={() => setIsInviteModalOpen(false)}
      />

      <CreateRoutineModal
        isOpen={isCreateRoutineModalOpen}
        routineToEdit={routineToEdit}
        onClose={() => {
          setIsCreateRoutineModalOpen(false);
          setRoutineToEdit(null);
        }}
      />

      <SupabaseSyncModal
        isOpen={isSupabaseModalOpen}
        onClose={() => setIsSupabaseModalOpen(false)}
      />

      <AssignPlanModal
        athlete={selectedAthleteForTariff}
        athletesList={athletes}
        isOpen={isAssignTariffModalOpen}
        onClose={() => {
          setIsAssignTariffModalOpen(false);
          setSelectedAthleteForTariff(null);
        }}
        onSuccess={() => {
          setIsAssignTariffModalOpen(false);
          setSelectedAthleteForTariff(null);
          alert('Tarifa actualizada correctamente.');
        }}
      />

      <AthleteProfileModal
        athlete={selectedAthleteForProfile}
        isOpen={Boolean(selectedAthleteForProfile)}
        onClose={() => setSelectedAthleteForProfile(null)}
        onOpenAssignTariff={(ath) => {
          setSelectedAthleteForTariff(ath);
          setIsAssignTariffModalOpen(true);
        }}
      />
    </div>
  );
}
