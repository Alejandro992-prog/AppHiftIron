import React, { useState, useEffect, useMemo } from 'react';
import {
  TrendingUp,
  Calendar,
  Users,
  Tag,
  CheckCircle2,
  AlertCircle,
  Clock,
  Filter,
  Search,
  Edit2,
  ArrowUpRight,
  Wallet,
  Sparkles
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { membershipService } from '../../services/membershipService';
import { groupService } from '../../services/groupService';
import AssignPlanModal from './AssignPlanModal';
import AthleteProfileModal from './AthleteProfileModal';

// Helper para formatear YYYY-MM-DD en hora local
function toLocalISODate(dateObj) {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

// Helper para obtener rango del mes actual
function getCurrentMonthRange() {
  const now = new Date();
  const firstDay = new Date(now.getFullYear(), now.getMonth(), 1);
  const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0);
  return {
    start: toLocalISODate(firstDay),
    end: toLocalISODate(lastDay)
  };
}

// Helper para formatear moneda en EUR
export function formatCurrencyEUR(cents, currency = 'EUR') {
  return new Intl.NumberFormat('es-ES', {
    style: 'currency',
    currency: currency || 'EUR',
    minimumFractionDigits: 2
  }).format((cents || 0) / 100);
}

// Helper para resolver la tarifa y precio de cada atleta
export function resolveAthleteTariff(athlete, plans = [], subscriptions = []) {
  // 1. Buscar suscripción activa directa
  const sub = subscriptions.find(s => s.athlete_id === athlete.id && s.status === 'active');
  if (sub) {
    const matchedPlan = sub.plans || plans.find(p => p.id === sub.plan_id);
    if (matchedPlan) {
      return {
        planId: matchedPlan.id,
        planName: matchedPlan.name,
        priceCents: matchedPlan.price_cents ?? 6500,
        durationDays: matchedPlan.duration_days || 30,
        billingType: matchedPlan.billing_type || 'time_based',
        renewalDate: athlete.subscriptionRenewalDate || sub.end_date || null,
        isEstimatedDefault: false
      };
    }
  }

  // 2. Buscar coincidencia por nombre de membresía en el perfil del atleta
  const rawMembership = (athlete.membership || '').trim().toLowerCase();
  if (rawMembership && plans.length > 0) {
    const exactOrPartial = plans.find(
      p =>
        p.name.toLowerCase() === rawMembership ||
        rawMembership.includes(p.name.toLowerCase()) ||
        p.name.toLowerCase().includes(rawMembership)
    );
    if (exactOrPartial) {
      return {
        planId: exactOrPartial.id,
        planName: exactOrPartial.name,
        priceCents: exactOrPartial.price_cents ?? 6500,
        durationDays: exactOrPartial.duration_days || 30,
        billingType: exactOrPartial.billing_type || 'time_based',
        renewalDate: athlete.subscriptionRenewalDate || null,
        isEstimatedDefault: false
      };
    }

    // Heurística por palabras clave si el nombre fue personalizado antes
    if (rawMembership.includes('competitor') || rawMembership.includes('ilimitad') || rawMembership.includes('rx')) {
      const compPlan = plans.find(p => p.name.toLowerCase().includes('competitor')) || {
        id: 'heuristic-comp',
        name: athlete.membership,
        price_cents: 8500,
        duration_days: 30,
        billing_type: 'time_based'
      };
      return {
        planId: compPlan.id,
        planName: athlete.membership || compPlan.name,
        priceCents: compPlan.price_cents ?? 8500,
        durationDays: compPlan.duration_days || 30,
        billingType: compPlan.billing_type || 'time_based',
        renewalDate: athlete.subscriptionRenewalDate || null,
        isEstimatedDefault: false
      };
    }

    if (rawMembership.includes('12') || rawMembership.includes('bono mensual')) {
      return {
        planId: 'heuristic-12',
        planName: athlete.membership,
        priceCents: 6500,
        durationDays: 30,
        billingType: 'sessions',
        renewalDate: athlete.subscriptionRenewalDate || null,
        isEstimatedDefault: false
      };
    }

    if (rawMembership.includes('8')) {
      return {
        planId: 'heuristic-8',
        planName: athlete.membership,
        priceCents: 5000,
        durationDays: 30,
        billingType: 'sessions',
        renewalDate: athlete.subscriptionRenewalDate || null,
        isEstimatedDefault: false
      };
    }

    if (rawMembership.includes('gym') || rawMembership.includes('tradicional') || rawMembership.includes('fitness')) {
      const gymPlan = plans.find(p => p.name.toLowerCase().includes('gym')) || {
        id: 'heuristic-gym',
        name: athlete.membership,
        price_cents: 4500,
        duration_days: 30,
        billing_type: 'time_based'
      };
      return {
        planId: gymPlan.id,
        planName: athlete.membership || gymPlan.name,
        priceCents: gymPlan.price_cents ?? 4500,
        durationDays: gymPlan.duration_days || 30,
        billingType: gymPlan.billing_type || 'time_based',
        renewalDate: athlete.subscriptionRenewalDate || null,
        isEstimatedDefault: false
      };
    }
  }

  // 3. Fallback a la tarifa estándar activa del Box (para alumnos activos que aún tienen "Atleta Hift Box")
  const defaultPlan =
    plans.find(p => p.is_active && p.name.toLowerCase().includes('12')) ||
    plans.find(p => p.is_active) || {
      id: 'default-plan',
      name: 'Cuota Estándar Box',
      price_cents: 6500,
      duration_days: 30,
      billing_type: 'time_based'
    };

  return {
    planId: defaultPlan.id,
    planName: athlete.membership && athlete.membership !== 'Atleta Hift Box' ? athlete.membership : defaultPlan.name,
    priceCents: defaultPlan.price_cents ?? 6500,
    durationDays: defaultPlan.duration_days || 30,
    billingType: defaultPlan.billing_type || 'time_based',
    renewalDate: athlete.subscriptionRenewalDate || null,
    isEstimatedDefault: true
  };
}

// Calcula cuántos ciclos de cobro de un atleta caen dentro del rango [startStr, endStr]
function calculateCyclesInRange(renewalDateStr, durationDays = 30, startStr, endStr, includeUnscheduled = true) {
  if (!startStr || !endStr) return { count: 1, datesInWindow: [] };

  const start = new Date(`${startStr}T00:00:00`);
  const end = new Date(`${endStr}T23:59:59`);
  if (isNaN(start.getTime()) || isNaN(end.getTime()) || end < start) {
    return { count: 0, datesInWindow: [] };
  }

  const rangeDays = Math.max(1, Math.round((end - start) / (1000 * 60 * 60 * 24)));

  // Si el atleta no tiene fecha de cobro concreta asignada:
  if (!renewalDateStr) {
    if (!includeUnscheduled) {
      return { count: 0, datesInWindow: [], unscheduledIncluded: false };
    }
    // Estimación proporcional según los ciclos de 30 días del rango (mínimo 1 si es ~1 mes)
    const estimatedCycles = Math.max(1, Math.round(rangeDays / (durationDays || 30)));
    return {
      count: estimatedCycles,
      datesInWindow: [],
      unscheduledIncluded: true
    };
  }

  // Si tiene fecha de cobro asignada, proyectamos sus fechas de renovación hacia atrás y adelante cada `durationDays` (o mes a mes)
  const anchor = new Date(`${renewalDateStr}T12:00:00`);
  if (isNaN(anchor.getTime())) {
    return { count: includeUnscheduled ? 1 : 0, datesInWindow: [] };
  }

  const datesInWindow = [];
  const stepDays = durationDays > 0 ? durationDays : 30;

  // Retroceder desde anchor hasta antes de `start`
  let cursor = new Date(anchor);
  let safety = 0;
  while (cursor > start && safety < 120) {
    cursor.setDate(cursor.getDate() - stepDays);
    safety++;
  }

  // Avanzar desde antes de `start` hasta `end`
  safety = 0;
  while (cursor <= end && safety < 240) {
    if (cursor >= start && cursor <= end) {
      datesInWindow.push(toLocalISODate(cursor));
    }
    cursor.setDate(cursor.getDate() + stepDays);
    safety++;
  }

  return {
    count: datesInWindow.length,
    datesInWindow,
    unscheduledIncluded: false
  };
}

export default function RevenueAnalyticsModule() {
  const { athletes, refreshAthletes } = useAuth();

  const [plans, setPlans] = useState([]);
  const [subscriptions, setSubscriptions] = useState([]);
  const [groups, setGroups] = useState([]);
  const [loading, setLoading] = useState(true);

  // Rango de fechas seleccionadas (Por defecto: Este Mes completo)
  const initialRange = useMemo(() => getCurrentMonthRange(), []);
  const [startDate, setStartDate] = useState(initialRange.start);
  const [endDate, setEndDate] = useState(initialRange.end);
  const [activePreset, setActivePreset] = useState('this_month'); // 'this_month' | 'next_month' | 'next_7' | 'next_30' | 'quarter' | 'custom'

  // Filtros
  const [onlyActiveAthletes, setOnlyActiveAthletes] = useState(true);
  const [includeUnscheduledInRange, setIncludeUnscheduledInRange] = useState(true);
  const [selectedGroupFilter, setSelectedGroupFilter] = useState('all');
  const [selectedPlanFilter, setSelectedPlanFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Modales rápidos para editar tarifa o fecha de cobro de un alumno
  const [athleteForTariff, setAthleteForTariff] = useState(null);
  const [athleteForProfile, setAthleteForProfile] = useState(null);

  const loadFinancialData = async () => {
    setLoading(true);
    try {
      const [loadedPlans, loadedSubs, loadedGroups] = await Promise.all([
        membershipService.getPlans(),
        membershipService.getAllActiveSubscriptions(),
        groupService.getGroups()
      ]);
      setPlans(loadedPlans || []);
      setSubscriptions(loadedSubs || []);
      setGroups(loadedGroups || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadFinancialData();
  }, []);

  // Presets de fechas
  const applyDatePreset = (presetKey) => {
    const now = new Date();
    setActivePreset(presetKey);

    if (presetKey === 'this_month') {
      const first = new Date(now.getFullYear(), now.getMonth(), 1);
      const last = new Date(now.getFullYear(), now.getMonth() + 1, 0);
      setStartDate(toLocalISODate(first));
      setEndDate(toLocalISODate(last));
    } else if (presetKey === 'next_month') {
      const first = new Date(now.getFullYear(), now.getMonth() + 1, 1);
      const last = new Date(now.getFullYear(), now.getMonth() + 2, 0);
      setStartDate(toLocalISODate(first));
      setEndDate(toLocalISODate(last));
    } else if (presetKey === 'next_7') {
      const end = new Date(now);
      end.setDate(end.getDate() + 7);
      setStartDate(toLocalISODate(now));
      setEndDate(toLocalISODate(end));
    } else if (presetKey === 'next_30') {
      const end = new Date(now);
      end.setDate(end.getDate() + 30);
      setStartDate(toLocalISODate(now));
      setEndDate(toLocalISODate(end));
    } else if (presetKey === 'quarter') {
      const first = new Date(now.getFullYear(), now.getMonth(), 1);
      const last = new Date(now.getFullYear(), now.getMonth() + 3, 0);
      setStartDate(toLocalISODate(first));
      setEndDate(toLocalISODate(last));
    }
  };

  // Enriquecer cada atleta con su tarifa, cuota mensual y cobros en el rango seleccionado
  const enrichedAthletes = useMemo(() => {
    return athletes
      .filter(a => a.role !== 'admin')
      .map(athlete => {
        const isPending = athlete.status === 'invited';
        const isActive = !isPending;
        const tariff = resolveAthleteTariff(athlete, plans, subscriptions);
        const cycleInfo = calculateCyclesInRange(
          tariff.renewalDate,
          tariff.durationDays,
          startDate,
          endDate,
          includeUnscheduledInRange
        );

        const periodRevenueCents = tariff.priceCents * cycleInfo.count;
        const groupObj = groups.find(g => g.id === athlete.groupId) || null;

        return {
          ...athlete,
          isActive,
          isPending,
          tariff,
          cycleInfo,
          periodRevenueCents,
          groupObj
        };
      });
  }, [athletes, plans, subscriptions, groups, startDate, endDate, includeUnscheduledInRange]);

  // Filtrado según los controles del Coach
  const filteredAthletes = useMemo(() => {
    return enrichedAthletes.filter(item => {
      if (onlyActiveAthletes && !item.isActive) return false;
      if (selectedGroupFilter !== 'all') {
        if (selectedGroupFilter === 'none' && item.groupId) return false;
        if (selectedGroupFilter !== 'none' && item.groupId !== selectedGroupFilter) return false;
      }
      if (selectedPlanFilter !== 'all' && item.tariff.planName !== selectedPlanFilter) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchName = item.name?.toLowerCase().includes(q);
        const matchEmail = item.email?.toLowerCase().includes(q);
        const matchPlan = item.tariff.planName?.toLowerCase().includes(q);
        if (!matchName && !matchEmail && !matchPlan) return false;
      }
      return true;
    });
  }, [enrichedAthletes, onlyActiveAthletes, selectedGroupFilter, selectedPlanFilter, searchQuery]);

  // Métricas Globales (KPIs)
  const metrics = useMemo(() => {
    const activeList = enrichedAthletes.filter(a => a.isActive);
    const totalActiveCount = activeList.length;
    const totalPendingCount = enrichedAthletes.filter(a => a.isPending).length;

    // MRR (Ingreso Mensual Recurrente de todos los alumnos activos)
    const mrrCents = activeList.reduce((acc, a) => acc + a.tariff.priceCents, 0);

    // Ganancia Estimada en el Rango de Fechas Seleccionado (sobre los atletas filtrados)
    const periodEstimatedCents = filteredAthletes.reduce((acc, a) => acc + a.periodRevenueCents, 0);
    const athletesContributingInPeriod = filteredAthletes.filter(a => a.periodRevenueCents > 0).length;
    const totalChargesInPeriod = filteredAthletes.reduce((acc, a) => acc + a.cycleInfo.count, 0);

    // Cobros próximos en los siguientes 7 días
    const todayStr = toLocalISODate(new Date());
    const next7Date = new Date();
    next7Date.setDate(next7Date.getDate() + 7);
    const next7Str = toLocalISODate(next7Date);

    const upcoming7DaysAthletes = activeList.filter(a => {
      if (!a.tariff.renewalDate) return false;
      return a.tariff.renewalDate >= todayStr && a.tariff.renewalDate <= next7Str;
    });
    const upcoming7DaysCents = upcoming7DaysAthletes.reduce((acc, a) => acc + a.tariff.priceCents, 0);

    // Cobros vencidos (fecha de renovación anterior a hoy)
    const overdueAthletes = activeList.filter(a => {
      if (!a.tariff.renewalDate) return false;
      return a.tariff.renewalDate < todayStr;
    });
    const overdueCents = overdueAthletes.reduce((acc, a) => acc + a.tariff.priceCents, 0);

    // Ticket medio por alumno activo (ARPU)
    const arpuCents = totalActiveCount > 0 ? Math.round(mrrCents / totalActiveCount) : 0;

    // Desglose por tarifa
    const byTariffMap = {};
    filteredAthletes.forEach(a => {
      const key = a.tariff.planName || 'Tarifa General';
      if (!byTariffMap[key]) {
        byTariffMap[key] = {
          planName: key,
          unitPriceCents: a.tariff.priceCents,
          athletesCount: 0,
          monthlyTotalCents: 0,
          periodTotalCents: 0
        };
      }
      byTariffMap[key].athletesCount += 1;
      byTariffMap[key].monthlyTotalCents += a.tariff.priceCents;
      byTariffMap[key].periodTotalCents += a.periodRevenueCents;
    });

    const tariffBreakdown = Object.values(byTariffMap).sort(
      (a, b) => b.periodTotalCents - a.periodTotalCents
    );

    // Días del rango seleccionado
    const startObj = new Date(`${startDate}T00:00:00`);
    const endObj = new Date(`${endDate}T23:59:59`);
    const rangeDays =
      !isNaN(startObj) && !isNaN(endObj) && endObj >= startObj
        ? Math.max(1, Math.round((endObj - startObj) / (1000 * 60 * 60 * 24)))
        : 30;

    return {
      totalActiveCount,
      totalPendingCount,
      mrrCents,
      periodEstimatedCents,
      athletesContributingInPeriod,
      totalChargesInPeriod,
      upcoming7DaysCount: upcoming7DaysAthletes.length,
      upcoming7DaysCents,
      overdueCount: overdueAthletes.length,
      overdueCents,
      arpuCents,
      tariffBreakdown,
      rangeDays
    };
  }, [enrichedAthletes, filteredAthletes, startDate, endDate]);

  const uniquePlanNames = useMemo(() => {
    const set = new Set(enrichedAthletes.map(a => a.tariff.planName).filter(Boolean));
    return Array.from(set);
  }, [enrichedAthletes]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }} className="animate-fade-in">
      {/* =====================================================================
          1. BARRA DE CONTROL DE FECHAS PERSONALIZADAS Y PRESETS
         ===================================================================== */}
      <div
        className="coach-web-card"
        style={{
          padding: '20px 22px',
          background: '#ffffff',
          border: '1px solid var(--border-subtle)',
          display: 'flex',
          flexDirection: 'column',
          gap: '16px'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div
              style={{
                width: '42px',
                height: '42px',
                borderRadius: '12px',
                background: 'rgba(16, 185, 129, 0.12)',
                border: '1px solid rgba(16, 185, 129, 0.3)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#059669',
                flexShrink: 0
              }}
            >
              <TrendingUp size={22} />
            </div>
            <div>
              <h2 style={{ fontSize: '17px', fontWeight: '900', color: 'var(--text-primary)', margin: 0 }}>
                Calculadora de Ganancia Estimada y Control de Cobros
              </h2>
              <p style={{ fontSize: '12.5px', color: 'var(--text-secondary)', margin: '2px 0 0 0' }}>
                Selecciona el mes actual o cualquier rango de fechas personalizado para proyectar la facturación de tus alumnos activos.
              </p>
            </div>
          </div>

          {/* Botones de Periodos Rápidos */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
            {[
              { id: 'this_month', label: '📅 Este Mes' },
              { id: 'next_month', label: '⏭️ Mes Siguiente' },
              { id: 'next_7', label: '⚡ Próximos 7 Días' },
              { id: 'next_30', label: '📆 Próximos 30 Días' },
              { id: 'quarter', label: '📊 Trimestre (90d)' }
            ].map(preset => {
              const isSelected = activePreset === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyDatePreset(preset.id)}
                  style={{
                    padding: '7px 12px',
                    borderRadius: 'var(--radius-full)',
                    border: isSelected ? '1px solid var(--brand-purple)' : '1px solid var(--border-subtle)',
                    background: isSelected ? 'var(--brand-purple)' : 'var(--bg-secondary)',
                    color: isSelected ? '#ffffff' : 'var(--text-secondary)',
                    fontSize: '12px',
                    fontWeight: '800',
                    cursor: 'pointer',
                    transition: 'all 0.15s ease'
                  }}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Selector de Fechas Personalizadas + Interruptores */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '14px',
            padding: '14px 16px',
            borderRadius: 'var(--radius-md)',
            background: 'var(--bg-secondary)',
            border: '1px solid var(--border-subtle)'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <Calendar size={15} color="var(--brand-purple)" />
              <span style={{ fontSize: '12px', fontWeight: '800', color: 'var(--text-primary)', textTransform: 'uppercase' }}>
                Fechas Personalizadas:
              </span>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontWeight: '700', color: 'var(--text-secondary)' }}>
                <span>Desde:</span>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => {
                    setStartDate(e.target.value);
                    setActivePreset('custom');
                  }}
                  style={{
                    padding: '6px 10px',
                    borderRadius: 'var(--radius-sm)',
                    border: '1px solid var(--border-subtle)',
                    background: '#ffffff',
                    color: 'var(--text-primary)',
                    fontSize: '12.5px',
                    fontWeight: '800'
                  }}
                />
              </label>

              <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontWeight: '700', color: 'var(--text-secondary)' }}>
                <span>Hasta:</span>
                <input
                  type="date"
                  value={endDate}
                  min={startDate}
                  onChange={(e) => {
                    setEndDate(e.target.value);
                    setActivePreset('custom');
                  }}
                  style={{
                    padding: '6px 10px',
                    borderRadius: 'var(--radius-sm)',
                    border: '1px solid var(--border-subtle)',
                    background: '#ffffff',
                    color: 'var(--text-primary)',
                    fontSize: '12.5px',
                    fontWeight: '800'
                  }}
                />
              </label>

              <span
                style={{
                  fontSize: '11px',
                  fontWeight: '800',
                  padding: '4px 10px',
                  borderRadius: 'var(--radius-full)',
                  background: '#ffffff',
                  border: '1px solid var(--border-subtle)',
                  color: 'var(--brand-purple)'
                }}
              >
                {metrics.rangeDays} {metrics.rangeDays === 1 ? 'día seleccionado' : 'días seleccionados'}
              </span>
            </div>
          </div>

          {/* Toggles de precisión de cálculo */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '16px', flexWrap: 'wrap' }}>
            <label
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '7px',
                fontSize: '12px',
                fontWeight: '700',
                color: 'var(--text-primary)',
                cursor: 'pointer'
              }}
              title="Solo contabiliza los alumnos que ya están activos (excluye invitaciones pendientes)"
            >
              <input
                type="checkbox"
                checked={onlyActiveAthletes}
                onChange={(e) => setOnlyActiveAthletes(e.target.checked)}
                style={{ accentColor: 'var(--brand-purple)', width: '15px', height: '15px' }}
              />
              <span>Solo alumnos activos ({metrics.totalActiveCount})</span>
            </label>

            <label
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '7px',
                fontSize: '12px',
                fontWeight: '700',
                color: 'var(--text-primary)',
                cursor: 'pointer'
              }}
              title="Si un alumno activo aún no tiene día exacto de cobro fijado, incluye su cuota mensual en la estimación"
            >
              <input
                type="checkbox"
                checked={includeUnscheduledInRange}
                onChange={(e) => setIncludeUnscheduledInRange(e.target.checked)}
                style={{ accentColor: '#059669', width: '15px', height: '15px' }}
              />
              <span>Incluir activos sin día de cobro fijado</span>
            </label>
          </div>
        </div>
      </div>

      {/* =====================================================================
          2. TARJETAS KPI FINANCIERAS (GANANCIA ESTIMADA DEL PERIODO Y MRR)
         ===================================================================== */}
      <div className="coach-web-kpi-grid">
        {/* KPI 1: Ganancia Estimada en las Fechas Seleccionadas */}
        <div
          className="coach-web-kpi-card"
          style={{
            borderLeft: '4px solid #10b981',
            background: 'linear-gradient(135deg, rgba(16, 185, 129, 0.06) 0%, #ffffff 100%)'
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <div>
              <span className="coach-web-kpi-label" style={{ color: '#059669' }}>
                GANANCIA ESTIMADA ({startDate} → {endDate})
              </span>
              <div className="coach-web-kpi-value" style={{ color: '#059669', fontSize: '28px' }}>
                {formatCurrencyEUR(metrics.periodEstimatedCents)}
              </div>
            </div>
            <div className="coach-web-kpi-icon" style={{ background: 'rgba(16, 185, 129, 0.14)', color: '#059669' }}>
              <Wallet size={22} />
            </div>
          </div>
          <span className="coach-web-kpi-foot" style={{ color: 'var(--text-secondary)' }}>
            {metrics.totalChargesInPeriod} cobro(s) de {metrics.athletesContributingInPeriod} alumno(s) en {metrics.rangeDays} días
          </span>
        </div>

        {/* KPI 2: Ingreso Mensual Recurrente Base (MRR Plantilla Activa) */}
        <div className="coach-web-kpi-card" style={{ borderLeft: '4px solid var(--brand-purple)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <div>
              <span className="coach-web-kpi-label" style={{ color: 'var(--brand-purple)' }}>
                FACTURACIÓN MENSUAL BASE (MRR ACTIVO)
              </span>
              <div className="coach-web-kpi-value">
                {formatCurrencyEUR(metrics.mrrCents)}
              </div>
            </div>
            <div className="coach-web-kpi-icon" style={{ background: 'rgba(88, 50, 230, 0.1)', color: 'var(--brand-purple)' }}>
              <TrendingUp size={22} />
            </div>
          </div>
          <span className="coach-web-kpi-foot">
            Con {metrics.totalActiveCount} alumnos activos ({metrics.totalPendingCount} pendientes)
          </span>
        </div>

        {/* KPI 3: Renovaciones Próximos 7 Días & Vencidos */}
        <div className="coach-web-kpi-card" style={{ borderLeft: '4px solid #f59e0b' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <div>
              <span className="coach-web-kpi-label" style={{ color: '#d97706' }}>
                COBROS PRÓXIMOS 7 DÍAS
              </span>
              <div className="coach-web-kpi-value" style={{ color: '#d97706' }}>
                {formatCurrencyEUR(metrics.upcoming7DaysCents)}
              </div>
            </div>
            <div className="coach-web-kpi-icon" style={{ background: 'rgba(245, 158, 11, 0.14)', color: '#d97706' }}>
              <Clock size={22} />
            </div>
          </div>
          <span className="coach-web-kpi-foot" style={{ color: metrics.overdueCount > 0 ? '#dc2626' : 'var(--text-secondary)' }}>
            {metrics.upcoming7DaysCount} renuevan pronto
            {metrics.overdueCount > 0 ? ` • ⚠️ ${metrics.overdueCount} vencido(s) (${formatCurrencyEUR(metrics.overdueCents)})` : ''}
          </span>
        </div>

        {/* KPI 4: Ticket Medio por Alumno & Proyección Anual */}
        <div className="coach-web-kpi-card" style={{ borderLeft: '4px solid #0284c7' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <div>
              <span className="coach-web-kpi-label" style={{ color: '#0284c7' }}>
                TICKET MEDIO / PROYECCIÓN ANUAL
              </span>
              <div className="coach-web-kpi-value" style={{ fontSize: '24px' }}>
                {formatCurrencyEUR(metrics.arpuCents)} <span style={{ fontSize: '12px', fontWeight: '700', color: 'var(--text-muted)' }}>/ mes</span>
              </div>
            </div>
            <div className="coach-web-kpi-icon" style={{ background: 'rgba(2, 132, 199, 0.12)', color: '#0284c7' }}>
              <Sparkles size={22} />
            </div>
          </div>
          <span className="coach-web-kpi-foot">
            Proyección 12 meses: <strong>{formatCurrencyEUR(metrics.mrrCents * 12)}</strong>
          </span>
        </div>
      </div>

      {/* =====================================================================
          3. DESGLOSE DE INGRESOS POR TIPO DE TARIFA / MEMBRESÍA
         ===================================================================== */}
      <div className="coach-web-card" style={{ padding: '18px 22px' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px', flexWrap: 'wrap', gap: '8px' }}>
          <div>
            <h3 style={{ fontSize: '15.5px', fontWeight: '900', color: 'var(--text-primary)', margin: 0 }}>
              Desglose de Ganancia por Tarifa / Membresía
            </h3>
            <p style={{ fontSize: '12px', color: 'var(--text-secondary)', margin: '2px 0 0 0' }}>
              Distribución de ingresos según el plan asignado a cada alumno en el periodo seleccionado
            </p>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px' }}>
          {metrics.tariffBreakdown.map(tb => {
            const sharePercent =
              metrics.periodEstimatedCents > 0
                ? Math.round((tb.periodTotalCents / metrics.periodEstimatedCents) * 100)
                : 0;

            return (
              <div
                key={tb.planName}
                style={{
                  padding: '14px 16px',
                  borderRadius: 'var(--radius-md)',
                  background: 'var(--bg-secondary)',
                  border: '1px solid var(--border-subtle)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '8px'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                  <span style={{ fontSize: '13px', fontWeight: '800', color: 'var(--text-primary)' }}>
                    {tb.planName}
                  </span>
                  <span
                    style={{
                      fontSize: '11px',
                      fontWeight: '800',
                      padding: '2px 8px',
                      borderRadius: 'var(--radius-full)',
                      background: 'var(--brand-purple-tint)',
                      color: 'var(--brand-purple)'
                    }}
                  >
                    {tb.athletesCount} {tb.athletesCount === 1 ? 'alumno' : 'alumnos'}
                  </span>
                </div>

                <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between' }}>
                  <span style={{ fontSize: '20px', fontWeight: '900', color: '#059669' }}>
                    {formatCurrencyEUR(tb.periodTotalCents)}
                  </span>
                  <span style={{ fontSize: '11.5px', color: 'var(--text-muted)', fontWeight: '700' }}>
                    Cuota: {formatCurrencyEUR(tb.unitPriceCents)} ({sharePercent}%)
                  </span>
                </div>

                {/* Barra de porcentaje */}
                <div style={{ width: '100%', height: '6px', borderRadius: '999px', background: '#e2e8f0', overflow: 'hidden' }}>
                  <div
                    style={{
                      width: `${Math.min(100, Math.max(4, sharePercent))}%`,
                      height: '100%',
                      background: 'var(--brand-purple)',
                      borderRadius: '999px'
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* =====================================================================
          4. TABLA DETALLADA DE ALUMNOS, CUOTAS Y FECHAS DE COBRO EN EL PERIODO
         ===================================================================== */}
      <div className="coach-web-card" style={{ padding: 0, overflow: 'hidden' }}>
        {/* Filtros de tabla */}
        <div
          style={{
            padding: '16px 20px',
            borderBottom: '1px solid var(--border-subtle)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '12px'
          }}
        >
          <div>
            <h3 style={{ fontSize: '15.5px', fontWeight: '900', color: 'var(--text-primary)', margin: 0 }}>
              Detalle de Alumnos y Cobros ({filteredAthletes.length})
            </h3>
            <p style={{ fontSize: '12px', color: 'var(--text-secondary)', margin: '2px 0 0 0' }}>
              Haz clic en la tarifa o en la fecha de cobro de cualquier alumno para actualizarla al instante.
            </p>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            {/* Buscador */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                padding: '7px 12px',
                borderRadius: 'var(--radius-sm)',
                background: 'var(--bg-secondary)',
                border: '1px solid var(--border-subtle)',
                minWidth: '210px'
              }}
            >
              <Search size={14} color="var(--text-muted)" />
              <input
                type="text"
                placeholder="Buscar alumno o tarifa..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                style={{ border: 'none', outline: 'none', background: 'transparent', fontSize: '12.5px', width: '100%' }}
              />
            </div>

            {/* Filtro por Grupo */}
            <select
              value={selectedGroupFilter}
              onChange={(e) => setSelectedGroupFilter(e.target.value)}
              style={{
                padding: '7px 10px',
                borderRadius: 'var(--radius-sm)',
                border: '1px solid var(--border-subtle)',
                background: 'var(--bg-secondary)',
                fontSize: '12px',
                fontWeight: '700'
              }}
            >
              <option value="all">Todos los grupos</option>
              {groups.map(g => (
                <option key={g.id} value={g.id}>
                  Grupo: {g.name}
                </option>
              ))}
              <option value="none">Sin grupo</option>
            </select>

            {/* Filtro por Tarifa */}
            <select
              value={selectedPlanFilter}
              onChange={(e) => setSelectedPlanFilter(e.target.value)}
              style={{
                padding: '7px 10px',
                borderRadius: 'var(--radius-sm)',
                border: '1px solid var(--border-subtle)',
                background: 'var(--bg-secondary)',
                fontSize: '12px',
                fontWeight: '700'
              }}
            >
              <option value="all">Todas las tarifas</option>
              {uniquePlanNames.map(pName => (
                <option key={pName} value={pName}>
                  {pName}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Tabla */}
        <div className="coach-web-table-wrapper">
          <table className="coach-web-table">
            <thead>
              <tr>
                <th>Alumno</th>
                <th>Estado</th>
                <th>Grupo</th>
                <th>Tarifa / Membresía</th>
                <th>Cuota Mensual</th>
                <th>Próximo Cobro</th>
                <th>En Fechas Seleccionadas</th>
                <th style={{ textAlign: 'right' }}>Subtotal Periodo</th>
              </tr>
            </thead>
            <tbody>
              {filteredAthletes.map(item => {
                const todayStr = toLocalISODate(new Date());
                const isOverdue = item.tariff.renewalDate && item.tariff.renewalDate < todayStr;

                return (
                  <tr key={item.id}>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <div className="coach-web-avatar-sm">
                          {item.avatar || 'AL'}
                        </div>
                        <div>
                          <div style={{ fontWeight: '800', fontSize: '13px', color: 'var(--text-primary)' }}>
                            {item.name}
                          </div>
                          <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                            {item.email}
                          </div>
                        </div>
                      </div>
                    </td>

                    <td>
                      {item.isActive ? (
                        <span
                          style={{
                            fontSize: '11px',
                            fontWeight: '800',
                            color: '#059669',
                            background: 'rgba(16, 185, 129, 0.12)',
                            padding: '3px 8px',
                            borderRadius: 'var(--radius-full)'
                          }}
                        >
                          Activo
                        </span>
                      ) : (
                        <span
                          style={{
                            fontSize: '11px',
                            fontWeight: '800',
                            color: '#d97706',
                            background: 'rgba(245, 158, 11, 0.12)',
                            padding: '3px 8px',
                            borderRadius: 'var(--radius-full)'
                          }}
                        >
                          Pendiente
                        </span>
                      )}
                    </td>

                    <td>
                      {item.groupObj ? (
                        <span
                          style={{
                            fontSize: '11px',
                            fontWeight: '800',
                            color: item.groupObj.color || 'var(--brand-purple)',
                            background: `${item.groupObj.color || '#5832e6'}15`,
                            padding: '3px 9px',
                            borderRadius: 'var(--radius-full)'
                          }}
                        >
                          {item.groupObj.name}
                        </span>
                      ) : (
                        <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>—</span>
                      )}
                    </td>

                    <td>
                      <button
                        type="button"
                        onClick={() => setAthleteForTariff(item)}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '5px',
                          padding: '4px 10px',
                          borderRadius: 'var(--radius-full)',
                          background: 'var(--brand-purple-tint)',
                          color: 'var(--brand-purple)',
                          fontSize: '11.5px',
                          fontWeight: '800',
                          border: '1px solid transparent',
                          cursor: 'pointer'
                        }}
                        title="Haz clic para cambiar la tarifa asignada a este alumno"
                      >
                        <Tag size={11} />
                        <span>{item.tariff.planName}</span>
                      </button>
                    </td>

                    <td>
                      <strong style={{ fontSize: '13.5px', color: 'var(--text-primary)' }}>
                        {formatCurrencyEUR(item.tariff.priceCents)}
                      </strong>
                    </td>

                    <td>
                      <button
                        type="button"
                        onClick={() => setAthleteForProfile(item)}
                        style={{
                          padding: '4px 9px',
                          borderRadius: 'var(--radius-sm)',
                          background: isOverdue
                            ? 'rgba(239, 68, 68, 0.1)'
                            : item.tariff.renewalDate
                            ? 'rgba(16, 185, 129, 0.1)'
                            : 'var(--bg-secondary)',
                          border: '1px solid var(--border-subtle)',
                          color: isOverdue
                            ? '#dc2626'
                            : item.tariff.renewalDate
                            ? '#059669'
                            : 'var(--text-muted)',
                          fontSize: '11.5px',
                          fontWeight: '800',
                          cursor: 'pointer'
                        }}
                        title="Haz clic para cambiar la fecha de cobro / renovación"
                      >
                        📅 {item.tariff.renewalDate || 'Fijar día de cobro'}
                      </button>
                    </td>

                    <td>
                      {item.cycleInfo.datesInWindow.length > 0 ? (
                        <span style={{ fontSize: '11.5px', fontWeight: '700', color: '#059669' }}>
                          ✅ {item.cycleInfo.count} cobro(s) ({item.cycleInfo.datesInWindow.join(', ')})
                        </span>
                      ) : item.cycleInfo.unscheduledIncluded ? (
                        <span style={{ fontSize: '11.5px', fontWeight: '700', color: 'var(--text-secondary)' }}>
                          📌 Cuota activa ({item.cycleInfo.count} mes/ciclo)
                        </span>
                      ) : (
                        <span style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>
                          Fuera del rango seleccionado
                        </span>
                      )}
                    </td>

                    <td style={{ textAlign: 'right' }}>
                      <strong
                        style={{
                          fontSize: '14px',
                          fontWeight: '900',
                          color: item.periodRevenueCents > 0 ? '#059669' : 'var(--text-muted)'
                        }}
                      >
                        {formatCurrencyEUR(item.periodRevenueCents)}
                      </strong>
                    </td>
                  </tr>
                );
              })}
            </tbody>

            {/* Fila Resumen Total al pie de la tabla */}
            <tfoot>
              <tr style={{ background: 'var(--bg-secondary)', borderTop: '2px solid var(--border-subtle)' }}>
                <td colSpan={4} style={{ fontWeight: '900', fontSize: '13px', color: 'var(--text-primary)' }}>
                  TOTALES ({filteredAthletes.length} alumnos listados)
                </td>
                <td style={{ fontWeight: '900', fontSize: '13.5px', color: 'var(--brand-purple)' }}>
                  {formatCurrencyEUR(filteredAthletes.reduce((acc, a) => acc + a.tariff.priceCents, 0))} / mes
                </td>
                <td colSpan={2} style={{ fontWeight: '800', fontSize: '12px', color: 'var(--text-secondary)' }}>
                  Total estimado en rango ({startDate} a {endDate}):
                </td>
                <td style={{ textAlign: 'right', fontWeight: '900', fontSize: '16px', color: '#059669' }}>
                  {formatCurrencyEUR(metrics.periodEstimatedCents)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      {/* Modal para asignar/cambiar tarifa */}
      <AssignPlanModal
        athlete={athleteForTariff}
        athletesList={athletes}
        isOpen={Boolean(athleteForTariff)}
        onClose={() => setAthleteForTariff(null)}
        onSuccess={async () => {
          setAthleteForTariff(null);
          await loadFinancialData();
          if (refreshAthletes) await refreshAthletes();
        }}
      />

      {/* Modal para editar ficha / fecha de renovación */}
      <AthleteProfileModal
        athlete={athleteForProfile}
        isOpen={Boolean(athleteForProfile)}
        onClose={async () => {
          setAthleteForProfile(null);
          await loadFinancialData();
          if (refreshAthletes) await refreshAthletes();
        }}
        onOpenAssignTariff={(ath) => {
          setAthleteForProfile(null);
          setAthleteForTariff(ath);
        }}
      />
    </div>
  );
}

