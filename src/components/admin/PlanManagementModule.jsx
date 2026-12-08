import React, { useState, useEffect } from 'react';
import { 
  Plus, 
  Tag, 
  CheckCircle2, 
  XCircle, 
  Clock, 
  Dumbbell, 
  ShieldAlert, 
  Edit2, 
  UserPlus,
  TrendingUp
} from 'lucide-react';
import { membershipService } from '../../services/membershipService';
import PlanFormModal from './PlanFormModal';
import AssignPlanModal from './AssignPlanModal';
import RevenueAnalyticsModule from './RevenueAnalyticsModule';
import { useAuth } from '../../context/AuthContext';

export default function PlanManagementModule() {
  const { athletes } = useAuth();
  const [plans, setPlans] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState(null);
  const [isFormModalOpen, setIsFormModalOpen] = useState(false);
  const [isAssignModalOpen, setIsAssignModalOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState(null);
  const [filterType, setFilterType] = useState('all'); // 'all' | 'sessions' | 'time_based'
  const [moduleTab, setModuleTab] = useState('catalog'); // 'catalog' | 'revenue'

  const loadPlans = async () => {
    try {
      setLoading(true);
      setErrorMsg(null);
      const data = await membershipService.getPlans();
      setPlans(data || []);
    } catch (err) {
      setErrorMsg(err.message || 'No se pudieron cargar las tarifas.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPlans();
  }, []);

  const handleToggleStatus = async (plan) => {
    try {
      const newStatus = await membershipService.togglePlanStatus(plan.id, plan.is_active);
      setPlans(prev =>
        prev.map(p => (p.id === plan.id ? { ...p, is_active: newStatus } : p))
      );
    } catch (err) {
      alert(`Error al cambiar visibilidad: ${err.message}`);
    }
  };

  const handleOpenCreate = () => {
    setEditingPlan(null);
    setIsFormModalOpen(true);
  };

  const handleOpenEdit = (plan) => {
    setEditingPlan(plan);
    setIsFormModalOpen(true);
  };

  const formatPrice = (cents, currency = 'EUR') => {
    return new Intl.NumberFormat('es-ES', {
      style: 'currency',
      currency: currency || 'EUR'
    }).format((cents || 0) / 100);
  };

  const filteredPlans = plans.filter(p => {
    if (filterType === 'all') return true;
    return p.billing_type === filterType;
  });

  const activeCount = plans.filter(p => p.is_active).length;
  const sessionsCount = plans.filter(p => p.billing_type === 'sessions').length;
  const unlimitedCount = plans.filter(p => p.billing_type === 'time_based').length;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }} className="animate-fade-in">
      {/* Sub-navigation: Catálogo de Tarifas vs Ganancia Estimada por Fechas */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: '1fr 1fr',
          gap: '8px',
          padding: '5px',
          borderRadius: 'var(--radius-md)',
          background: '#ffffff',
          border: '1px solid var(--border-subtle)',
          boxShadow: 'var(--shadow-sm)'
        }}
      >
        <button
          type="button"
          onClick={() => setModuleTab('catalog')}
          style={{
            padding: '10px 14px',
            borderRadius: 'var(--radius-sm)',
            border: 'none',
            background: moduleTab === 'catalog' ? 'var(--brand-purple)' : 'transparent',
            color: moduleTab === 'catalog' ? '#ffffff' : 'var(--text-secondary)',
            fontSize: '12.5px',
            fontWeight: '800',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '8px',
            cursor: 'pointer'
          }}
        >
          <Tag size={15} />
          <span>Catálogo de Tarifas y Bonos ({plans.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setModuleTab('revenue')}
          style={{
            padding: '10px 14px',
            borderRadius: 'var(--radius-sm)',
            border: 'none',
            background: moduleTab === 'revenue' ? '#059669' : 'transparent',
            color: moduleTab === 'revenue' ? '#ffffff' : 'var(--text-secondary)',
            fontSize: '12.5px',
            fontWeight: '800',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '8px',
            cursor: 'pointer'
          }}
        >
          <TrendingUp size={15} />
          <span>💶 Ganancia Estimada y Cobros por Fechas</span>
        </button>
      </div>

      {moduleTab === 'revenue' ? (
        <RevenueAnalyticsModule />
      ) : (
        <>
      {/* Top Banner & Actions */}
      <div
        style={{
          background: 'linear-gradient(135deg, rgba(245, 158, 11, 0.12) 0%, rgba(168, 85, 247, 0.08) 100%)',
          border: '1px solid rgba(245, 158, 11, 0.3)',
          borderRadius: 'var(--radius-lg)',
          padding: '16px 18px',
          display: 'flex',
          flexDirection: 'column',
          gap: '12px'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div
              style={{
                width: '38px',
                height: '38px',
                borderRadius: '10px',
                background: 'rgba(245, 158, 11, 0.2)',
                border: '1px solid rgba(245, 158, 11, 0.4)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#f59e0b',
                flexShrink: 0
              }}
            >
              <Tag size={20} />
            </div>
            <div>
              <h2 style={{ fontSize: '16px', fontWeight: '900', color: 'var(--text-primary)', margin: 0 }}>
                Módulo de Tarifas & Membresías
              </h2>
              <p style={{ fontSize: '11.5px', color: 'var(--text-secondary)', margin: '2px 0 0 0' }}>
                Crea y edita cuotas mensuales, límites de sesiones y control de accesos a zonas
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <button
              onClick={() => setIsAssignModalOpen(true)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '8px 14px',
                borderRadius: 'var(--radius-full)',
                background: 'rgba(168, 85, 247, 0.15)',
                border: '1px solid rgba(168, 85, 247, 0.4)',
                color: 'var(--brand-lilac-light)',
                fontSize: '12px',
                fontWeight: '800',
                cursor: 'pointer'
              }}
            >
              <UserPlus size={14} />
              <span>Asignar a Alumno</span>
            </button>

            <button
              onClick={handleOpenCreate}
              className="btn-primary"
              style={{
                padding: '8px 16px',
                fontSize: '12px',
                borderRadius: 'var(--radius-full)'
              }}
            >
              <Plus size={15} />
              <span>Nueva Tarifa</span>
            </button>
          </div>
        </div>

        {/* Quick summary stats */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(100px, 1fr))', gap: '8px', paddingTop: '4px' }}>
          <div style={{ background: '#ffffff', padding: '10px 12px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-subtle)', boxShadow: 'var(--shadow-sm)' }}>
            <span style={{ fontSize: '10px', color: 'var(--text-muted)', display: 'block', textTransform: 'uppercase', fontWeight: '800' }}>
              Tarifas Activas
            </span>
            <span style={{ fontSize: '15px', fontWeight: '900', color: '#059669' }}>
              {activeCount} de {plans.length}
            </span>
          </div>

          <div style={{ background: '#ffffff', padding: '10px 12px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-subtle)', boxShadow: 'var(--shadow-sm)' }}>
            <span style={{ fontSize: '10px', color: 'var(--text-muted)', display: 'block', textTransform: 'uppercase', fontWeight: '800' }}>
              Bonos Sesiones
            </span>
            <span style={{ fontSize: '15px', fontWeight: '900', color: 'var(--brand-purple)' }}>
              {sessionsCount} tipos
            </span>
          </div>

          <div style={{ background: '#ffffff', padding: '10px 12px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-subtle)', boxShadow: 'var(--shadow-sm)' }}>
            <span style={{ fontSize: '10px', color: 'var(--text-muted)', display: 'block', textTransform: 'uppercase', fontWeight: '800' }}>
              Ilimitadas
            </span>
            <span style={{ fontSize: '15px', fontWeight: '900', color: '#0284c7' }}>
              {unlimitedCount} tipos
            </span>
          </div>

          <div style={{ background: '#ffffff', padding: '10px 12px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-subtle)', boxShadow: 'var(--shadow-sm)' }}>
            <span style={{ fontSize: '10px', color: 'var(--text-muted)', display: 'block', textTransform: 'uppercase', fontWeight: '800' }}>
              Alumnos Registrados
            </span>
            <span style={{ fontSize: '15px', fontWeight: '900', color: 'var(--text-primary)' }}>
              {athletes.length}
            </span>
          </div>
        </div>
      </div>

      {/* Error alert */}
      {errorMsg && (
        <div
          style={{
            padding: '12px 14px',
            background: 'rgba(239, 68, 68, 0.15)',
            border: '1px solid rgba(239, 68, 68, 0.4)',
            borderRadius: 'var(--radius-md)',
            color: '#fca5a5',
            fontSize: '12px',
            display: 'flex',
            alignItems: 'center',
            gap: '8px'
          }}
        >
          <ShieldAlert size={18} style={{ flexShrink: 0 }} />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Filter Tabs */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', overflowX: 'auto', paddingBottom: '2px' }}>
        <button
          onClick={() => setFilterType('all')}
          style={{
            padding: '6px 14px',
            borderRadius: 'var(--radius-full)',
            border: '1px solid var(--border-subtle)',
            background: filterType === 'all' ? 'var(--brand-purple)' : 'var(--bg-secondary)',
            color: filterType === 'all' ? '#ffffff' : 'var(--text-secondary)',
            fontSize: '11.5px',
            fontWeight: '800',
            cursor: 'pointer'
          }}
        >
          Todas ({plans.length})
        </button>
        <button
          onClick={() => setFilterType('sessions')}
          style={{
            padding: '6px 14px',
            borderRadius: 'var(--radius-full)',
            border: 'none',
            background: filterType === 'sessions' ? 'rgba(168, 85, 247, 0.2)' : 'var(--bg-secondary)',
            color: filterType === 'sessions' ? 'var(--brand-lilac-light)' : 'var(--text-secondary)',
            fontSize: '11.5px',
            fontWeight: '800',
            cursor: 'pointer'
          }}
        >
          Por Sesiones ({sessionsCount})
        </button>
        <button
          onClick={() => setFilterType('time_based')}
          style={{
            padding: '6px 14px',
            borderRadius: 'var(--radius-full)',
            border: 'none',
            background: filterType === 'time_based' ? 'rgba(56, 189, 248, 0.2)' : 'var(--bg-secondary)',
            color: filterType === 'time_based' ? '#38bdf8' : 'var(--text-secondary)',
            fontSize: '11.5px',
            fontWeight: '800',
            cursor: 'pointer'
          }}
        >
          Tiempo Libre / Ilimitadas ({unlimitedCount})
        </button>
      </div>

      {/* Plans List / Grid */}
      {loading ? (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '12px' }}>
          {[1, 2, 3].map(n => (
            <div
              key={n}
              style={{
                height: '180px',
                borderRadius: 'var(--radius-lg)',
                background: 'var(--bg-secondary)',
                border: '1px solid var(--border-subtle)',
                opacity: 0.5
              }}
              className="animate-pulse"
            />
          ))}
        </div>
      ) : filteredPlans.length === 0 ? (
        <div
          style={{
            textAlign: 'center',
            padding: '40px 20px',
            background: 'var(--bg-secondary)',
            borderRadius: 'var(--radius-lg)',
            border: '1px dashed var(--border-subtle)'
          }}
        >
          <Dumbbell size={36} color="var(--text-muted)" style={{ margin: '0 auto 10px auto' }} />
          <h4 style={{ fontSize: '14px', fontWeight: '800', color: 'var(--text-primary)', margin: 0 }}>
            No hay tarifas en esta categoría
          </h4>
          <p style={{ fontSize: '12px', color: 'var(--text-secondary)', margin: '4px 0 14px 0' }}>
            Pulsa en "Nueva Tarifa" para crear una opción configurable para tus atletas.
          </p>
          <button
            onClick={handleOpenCreate}
            style={{
              padding: '8px 16px',
              borderRadius: 'var(--radius-full)',
              background: '#f59e0b',
              border: 'none',
              color: '#000000',
              fontSize: '12px',
              fontWeight: '800',
              cursor: 'pointer'
            }}
          >
            + Crear Tarifa
          </button>
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: '12px' }}>
          {filteredPlans.map(plan => {
            const isSessions = plan.billing_type === 'sessions';
            const zones = Array.isArray(plan.access_zones) ? plan.access_zones : ['traditional'];

            return (
              <div
                key={plan.id}
                style={{
                  background: 'var(--bg-secondary)',
                  border: plan.is_active ? '1px solid var(--border-medium)' : '1px solid var(--border-subtle)',
                  borderRadius: 'var(--radius-lg)',
                  padding: '16px',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  gap: '12px',
                  opacity: plan.is_active ? 1 : 0.6,
                  transition: 'all 0.2s ease',
                  boxShadow: plan.is_active ? 'var(--shadow-sm)' : 'none'
                }}
              >
                <div>
                  {/* Badge & Status Toggle */}
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '5px',
                        padding: '3px 8px',
                        borderRadius: 'var(--radius-full)',
                        fontSize: '10.5px',
                        fontWeight: '800',
                        background: isSessions ? 'rgba(168, 85, 247, 0.15)' : 'rgba(34, 197, 94, 0.15)',
                        color: isSessions ? 'var(--brand-lilac-light)' : '#22c55e',
                        border: isSessions ? '1px solid rgba(168, 85, 247, 0.3)' : '1px solid rgba(34, 197, 94, 0.3)'
                      }}
                    >
                      {isSessions ? (
                        <>
                          <Dumbbell size={12} />
                          <span>{plan.session_limit || 12} Sesiones / Mes</span>
                        </>
                      ) : (
                        <>
                          <Clock size={12} />
                          <span>Acceso Libre ({plan.duration_days || 30} días)</span>
                        </>
                      )}
                    </span>

                    <button
                      onClick={() => handleToggleStatus(plan)}
                      title={plan.is_active ? 'Desactivar tarifa' : 'Activar tarifa'}
                      style={{
                        background: 'transparent',
                        border: 'none',
                        cursor: 'pointer',
                        padding: 0,
                        display: 'flex',
                        alignItems: 'center',
                        gap: '4px',
                        fontSize: '11px',
                        fontWeight: '700',
                        color: plan.is_active ? '#22c55e' : 'var(--text-muted)'
                      }}
                    >
                      {plan.is_active ? <CheckCircle2 size={16} /> : <XCircle size={16} />}
                      <span>{plan.is_active ? 'Activa' : 'Oculta'}</span>
                    </button>
                  </div>

                  {/* Plan Name & Description */}
                  <h3 style={{ fontSize: '15px', fontWeight: '800', color: 'var(--text-primary)', margin: 0 }}>
                    {plan.name}
                  </h3>
                  <p style={{ fontSize: '11.5px', color: 'var(--text-secondary)', margin: '4px 0 0 0', minHeight: '32px' }}>
                    {plan.description || 'Sin descripción detallada.'}
                  </p>

                  {/* Price */}
                  <div style={{ marginTop: '10px', display: 'flex', alignItems: 'baseline', gap: '4px' }}>
                    <span style={{ fontSize: '22px', fontWeight: '900', color: '#f59e0b', letterSpacing: '-0.02em' }}>
                      {formatPrice(plan.price_cents, plan.currency)}
                    </span>
                    <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                      / {isSessions ? 'bono' : 'mes'}
                    </span>
                  </div>

                  {/* Permisos de Zona */}
                  <div style={{ marginTop: '12px' }}>
                    <span style={{ fontSize: '10px', fontWeight: '800', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em', display: 'block', marginBottom: '4px' }}>
                      Zonas Habilitadas:
                    </span>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
                      {zones.map(z => (
                        <span
                          key={z}
                          style={{
                            fontSize: '10px',
                            fontWeight: '700',
                            padding: '2px 7px',
                            borderRadius: '4px',
                            background: z === 'competitors' ? 'rgba(255, 45, 120, 0.15)' : z === 'traditional' ? 'rgba(56, 189, 248, 0.15)' : 'rgba(255, 255, 255, 0.08)',
                            color: z === 'competitors' ? 'var(--brand-pink)' : z === 'traditional' ? '#38bdf8' : '#ffffff',
                            border: z === 'competitors' ? '1px solid rgba(255, 45, 120, 0.3)' : z === 'traditional' ? '1px solid rgba(56, 189, 248, 0.3)' : '1px solid var(--border-subtle)'
                          }}
                        >
                          {z === 'competitors' ? '🔥 Competitors Hub' : z === 'traditional' ? '🏋️ Gym / Musculación' : '⚡ Open Box'}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Footer Actions */}
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    paddingTop: '10px',
                    borderTop: '1px solid var(--border-subtle)'
                  }}
                >
                  <button
                    onClick={() => handleOpenEdit(plan)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '5px',
                      background: 'transparent',
                      border: 'none',
                      color: 'var(--text-secondary)',
                      fontSize: '11.5px',
                      fontWeight: '700',
                      cursor: 'pointer',
                      padding: 0
                    }}
                    onMouseEnter={(e) => e.currentTarget.style.color = '#f59e0b'}
                    onMouseLeave={(e) => e.currentTarget.style.color = 'var(--text-secondary)'}
                  >
                    <Edit2 size={13} />
                    <span>Modificar</span>
                  </button>

                  <button
                    onClick={() => setIsAssignModalOpen(true)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '4px',
                      background: 'var(--bg-surface)',
                      border: '1px solid var(--border-subtle)',
                      padding: '4px 8px',
                      borderRadius: 'var(--radius-xs)',
                      color: 'var(--text-primary)',
                      fontSize: '11px',
                      fontWeight: '700',
                      cursor: 'pointer'
                    }}
                  >
                    <span>Asignar</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modals */}
      <PlanFormModal
        isOpen={isFormModalOpen}
        planToEdit={editingPlan}
        onClose={() => setIsFormModalOpen(false)}
        onSuccess={() => {
          setIsFormModalOpen(false);
          loadPlans();
        }}
      />

      <AssignPlanModal
        isOpen={isAssignModalOpen}
        athletesList={athletes}
        onClose={() => setIsAssignModalOpen(false)}
        onSuccess={() => {
          setIsAssignModalOpen(false);
          alert('Tarifa asignada con éxito al alumno.');
        }}
      />
        </>
      )}
    </div>
  );
}
