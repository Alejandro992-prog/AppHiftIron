import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X, Check, AlertCircle, UserCheck } from 'lucide-react';
import { membershipService } from '../../services/membershipService';

export default function AssignPlanModal({ athlete, isOpen, onClose, onSuccess, athletesList = [] }) {
  const [plans, setPlans] = useState([]);
  const [selectedAthleteId, setSelectedAthleteId] = useState(athlete?.id || '');
  const [selectedPlanId, setSelectedPlanId] = useState('');
  const [customSessions, setCustomSessions] = useState('');
  const [startDate, setStartDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [durationDays, setDurationDays] = useState(30);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState(null);

  useEffect(() => {
    if (isOpen) {
      membershipService.getPlans().then(loadedPlans => {
        const active = loadedPlans.filter(p => p.is_active);
        setPlans(active);
        if (active.length > 0 && !selectedPlanId) {
          setSelectedPlanId(active[0].id);
          if (active[0].billing_type === 'sessions') {
            setCustomSessions(active[0].session_limit || 12);
          }
        }
        setLoading(false);
      });
      if (athlete?.id) {
        setSelectedAthleteId(athlete.id);
      }
    }
  }, [isOpen, athlete]);

  if (!isOpen) return null;

  const currentPlan = plans.find(p => p.id === selectedPlanId);

  const handlePlanChange = (planId) => {
    setSelectedPlanId(planId);
    const p = plans.find(item => item.id === planId);
    if (p) {
      setDurationDays(p.duration_days || 30);
      if (p.billing_type === 'sessions') {
        setCustomSessions(p.session_limit || 12);
      }
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!selectedAthleteId) {
      setErrorMsg('Selecciona un atleta.');
      return;
    }
    if (!selectedPlanId) {
      setErrorMsg('Selecciona una tarifa.');
      return;
    }

    try {
      setSubmitting(true);
      setErrorMsg(null);
      await membershipService.assignPlanToAthlete(selectedAthleteId, selectedPlanId, {
        startDate,
        durationDays: parseInt(durationDays, 10) || 30,
        sessions: currentPlan?.billing_type === 'sessions' ? (parseInt(customSessions, 10) || 12) : null
      });
      onSuccess();
    } catch (err) {
      setErrorMsg(err.message || 'Error al asignar la tarifa.');
    } finally {
      setSubmitting(false);
    }
  };

  const selectedAthlete = athletesList.find(a => a.id === selectedAthleteId) || athlete;

  const modalContent = (
    <div
      className="modal-overlay-accessible"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        width: '100vw',
        height: '100vh',
        height: '100dvh',
        zIndex: 999999,
        background: 'rgba(15, 23, 42, 0.65)',
        backdropFilter: 'blur(8px)',
        WebkitBackdropFilter: 'blur(8px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px',
        overflowY: 'auto'
      }}
    >
      <div
        className="modal-card-accessible animate-fade-in"
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: '500px',
          maxHeight: '90vh',
          maxHeight: '90dvh',
          backgroundColor: '#ffffff',
          border: '1px solid var(--border-subtle)',
          borderRadius: '20px',
          boxShadow: '0 25px 60px -15px rgba(15, 23, 42, 0.35)',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          margin: 'auto'
        }}
      >
        {/* Header */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '16px 20px',
            borderBottom: '1px solid var(--border-subtle)',
            background: '#ffffff'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <div
              style={{
                width: '32px',
                height: '32px',
                borderRadius: '8px',
                background: 'var(--brand-purple-tint)',
                border: '1px solid var(--brand-purple-border)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: 'var(--brand-purple)'
              }}
            >
              <UserCheck size={16} />
            </div>
            <div>
              <h2 style={{ fontSize: '15px', fontWeight: '800', color: 'var(--text-primary)', margin: 0 }}>
                Asignar Tarifa / Membresía
              </h2>
              <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                {selectedAthlete ? selectedAthlete.name : 'Configurar acceso para alumno'}
              </span>
            </div>
          </div>

          <button
            onClick={onClose}
            style={{
              background: 'transparent',
              border: 'none',
              color: 'var(--text-muted)',
              cursor: 'pointer',
              padding: '6px'
            }}
          >
            <X size={18} />
          </button>
        </div>

        {/* Formulario */}
        <form onSubmit={handleSubmit} style={{ padding: '20px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {errorMsg && (
            <div
              style={{
                padding: '10px 12px',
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
              <AlertCircle size={16} style={{ flexShrink: 0 }} />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Selector de Atleta si hay lista */}
          {athletesList.length > 0 && !athlete && (
            <div>
              <label style={{ display: 'block', fontSize: '11px', fontWeight: '800', color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '6px' }}>
                Seleccionar Alumno *
              </label>
              <select
                value={selectedAthleteId}
                onChange={(e) => setSelectedAthleteId(e.target.value)}
                style={{
                  width: '100%',
                  padding: '10px 14px',
                  background: '#ffffff',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: 'var(--radius-md)',
                  color: 'var(--text-primary)',
                  fontSize: '13px',
                  outline: 'none'
                }}
              >
                <option value="">-- Elige un alumno --</option>
                {athletesList.map(a => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({a.email})
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Selector de Tarifa */}
          <div>
            <label style={{ display: 'block', fontSize: '11px', fontWeight: '800', color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '6px' }}>
              Tarifa a Asignar *
            </label>
            {loading ? (
              <div style={{ padding: '12px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '12px' }}>
                Cargando tarifas...
              </div>
            ) : plans.length === 0 ? (
              <div style={{ padding: '12px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '12px' }}>
                No hay tarifas activas configuradas. Crea una primero en el panel.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {plans.map(p => {
                  const isSelected = p.id === selectedPlanId;
                  const priceFormatted = (p.price_cents / 100).toFixed(2);
                  return (
                    <div
                      key={p.id}
                      onClick={() => handlePlanChange(p.id)}
                      style={{
                        padding: '12px 14px',
                        borderRadius: 'var(--radius-md)',
                        border: isSelected ? '1.5px solid var(--brand-purple)' : '1px solid var(--border-subtle)',
                        background: isSelected ? 'var(--brand-purple-tint)' : '#ffffff',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        transition: 'all 0.15s ease'
                      }}
                    >
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <span style={{ fontSize: '13px', fontWeight: '800', color: 'var(--text-primary)' }}>
                            {p.name}
                          </span>
                          <span
                            style={{
                              fontSize: '10px',
                              fontWeight: '700',
                              padding: '2px 6px',
                              borderRadius: '4px',
                              background: p.billing_type === 'sessions' ? 'rgba(88, 50, 230, 0.1)' : 'rgba(34, 197, 94, 0.12)',
                              color: p.billing_type === 'sessions' ? 'var(--brand-purple)' : '#059669'
                            }}
                          >
                            {p.billing_type === 'sessions' ? `${p.session_limit} Sesiones` : `${p.duration_days} días`}
                          </span>
                        </div>
                        <span style={{ fontSize: '11px', color: 'var(--text-secondary)', display: 'block', marginTop: '2px' }}>
                          {p.description || 'Sin descripción'}
                        </span>
                      </div>

                      <div style={{ textAlign: 'right' }}>
                        <span style={{ fontSize: '14px', fontWeight: '900', color: '#f59e0b' }}>
                          {priceFormatted}€
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Campos de Fecha y Sesiones personalizables */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
            <div>
              <label style={{ display: 'block', fontSize: '11px', fontWeight: '800', color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '6px' }}>
                Fecha de Inicio
              </label>
              <input
                type="date"
                required
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                style={{
                  width: '100%',
                  padding: '9px 12px',
                  background: 'var(--bg-surface)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: 'var(--radius-md)',
                  color: 'var(--text-primary)',
                  fontSize: '12.5px',
                  outline: 'none'
                }}
              />
            </div>

            {currentPlan?.billing_type === 'sessions' ? (
              <div>
                <label style={{ display: 'block', fontSize: '11px', fontWeight: '800', color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '6px' }}>
                  Sesiones Asignadas
                </label>
                <input
                  type="number"
                  min="1"
                  max="100"
                  value={customSessions}
                  onChange={(e) => setCustomSessions(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '9px 12px',
                    background: 'var(--bg-surface)',
                    border: '1px solid var(--border-subtle)',
                    borderRadius: 'var(--radius-md)',
                    color: 'var(--text-primary)',
                    fontSize: '12.5px',
                    outline: 'none'
                  }}
                />
              </div>
            ) : (
              <div>
                <label style={{ display: 'block', fontSize: '11px', fontWeight: '800', color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '6px' }}>
                  Validez (Días)
                </label>
                <input
                  type="number"
                  min="1"
                  value={durationDays}
                  onChange={(e) => setDurationDays(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '9px 12px',
                    background: 'var(--bg-surface)',
                    border: '1px solid var(--border-subtle)',
                    borderRadius: 'var(--radius-md)',
                    color: 'var(--text-primary)',
                    fontSize: '12.5px',
                    outline: 'none'
                  }}
                />
              </div>
            )}
          </div>

          {/* Botones */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'flex-end',
              gap: '10px',
              paddingTop: '8px',
              borderTop: '1px solid var(--border-subtle)'
            }}
          >
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              style={{
                padding: '9px 16px',
                borderRadius: 'var(--radius-md)',
                background: 'transparent',
                border: '1px solid var(--border-subtle)',
                color: 'var(--text-secondary)',
                fontSize: '12px',
                fontWeight: '700',
                cursor: 'pointer'
              }}
            >
              Cancelar
            </button>

            <button
              type="submit"
              disabled={submitting || plans.length === 0}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '9px 20px',
                borderRadius: 'var(--radius-md)',
                background: 'var(--brand-lilac-light)',
                border: 'none',
                color: '#ffffff',
                fontSize: '12px',
                fontWeight: '800',
                cursor: 'pointer',
                boxShadow: '0 4px 14px rgba(168, 85, 247, 0.35)',
                opacity: submitting ? 0.6 : 1
              }}
            >
              <Check size={14} />
              <span>{submitting ? 'Asignando...' : 'Confirmar Asignación'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
}
