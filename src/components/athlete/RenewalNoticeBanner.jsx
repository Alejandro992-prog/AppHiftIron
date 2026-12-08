import React, { useState } from 'react';
import { RefreshCw, Calendar, AlertCircle, CheckCircle2, ChevronRight, X, ShieldAlert } from 'lucide-react';
import { membershipService } from '../../services/membershipService';
import { useAuth } from '../../context/AuthContext';

export default function RenewalNoticeBanner() {
  const { currentSubscription, refreshSubscription } = useAuth();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState(null);

  if (!currentSubscription || !currentSubscription.end_date) {
    return null;
  }

  // Calcular días restantes hasta la fecha de fin
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const [year, month, day] = currentSubscription.end_date.split('-').map(Number);
  const endDate = new Date(year, month - 1, day);
  const diffTime = endDate - today;
  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

  // Solo mostrar aviso previo si faltan 5 días o menos y no está cancelada/expirada
  const isUpcomingRenewal = diffDays >= 0 && diffDays <= 5;
  const isAutoRenewActive = currentSubscription.auto_renew === true;

  if (!isUpcomingRenewal && isAutoRenewActive) {
    return null;
  }

  const formattedDate = endDate.toLocaleDateString('es-ES', {
    day: 'numeric',
    month: 'long'
  });

  const planName = currentSubscription.plan?.name || 'Tarifa de Box';
  const priceCents = currentSubscription.plan?.price_cents;
  const priceFormatted = typeof priceCents === 'number'
    ? `${(priceCents / 100).toFixed(2).replace('.', ',')} €`
    : null;

  const handleToggleAutoRenew = async (enable) => {
    setIsProcessing(true);
    setFeedbackMsg(null);
    try {
      if (enable) {
        await membershipService.reactivateAutoRenew(currentSubscription.id, currentSubscription.athlete_id);
        setFeedbackMsg({ type: 'success', text: 'Renovación automática reactivada con éxito.' });
      } else {
        await membershipService.cancelAutoRenew(currentSubscription.id, currentSubscription.athlete_id);
        setFeedbackMsg({ type: 'info', text: 'Renovación automática pausada. Mantendrás tu acceso completo hasta el ' + formattedDate + '.' });
      }
      await refreshSubscription();
    } catch (err) {
      setFeedbackMsg({ type: 'error', text: err.message || 'Error al actualizar el estado de renovación.' });
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <>
      {/* Banner Preventivo Discreto */}
      <div style={{
        background: isAutoRenewActive ? '#ffffff' : '#f8fafc',
        border: isAutoRenewActive ? '1px solid var(--brand-purple-border)' : '1px solid var(--border-subtle)',
        borderRadius: 'var(--radius-md)',
        padding: '10px 14px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '12px',
        boxShadow: '0 2px 8px rgba(15, 23, 42, 0.04)',
        transition: 'all 0.2s ease'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flex: 1 }}>
          <div style={{
            width: '30px',
            height: '30px',
            borderRadius: '50%',
            background: isAutoRenewActive ? 'var(--brand-purple-tint)' : '#e2e8f0',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: isAutoRenewActive ? 'var(--brand-purple)' : 'var(--text-muted)',
            flexShrink: 0
          }}>
            <RefreshCw size={14} className={isAutoRenewActive ? '' : ''} />
          </div>

          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <span style={{ fontSize: '12px', fontWeight: '700', color: 'var(--text-primary)' }}>
              {isAutoRenewActive ? (
                <>
                  Renovación programada el <strong>{formattedDate}</strong>
                </>
              ) : (
                <>
                  Renovación pausada • Acceso hasta el {formattedDate}
                </>
              )}
            </span>
            <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
              {isAutoRenewActive
                ? `${planName}${priceFormatted ? ` (${priceFormatted})` : ''} continuará automáticamente`
                : 'No se realizará ningún cargo automático al finalizar el ciclo'}
            </span>
          </div>
        </div>

        {/* Botón sutil y discreto para gestionar sin invitar a cancelar */}
        <button
          onClick={() => setIsModalOpen(true)}
          style={{
            fontSize: '11px',
            fontWeight: '700',
            color: isAutoRenewActive ? 'var(--brand-purple)' : 'var(--text-secondary)',
            background: isAutoRenewActive ? 'var(--brand-purple-tint)' : 'var(--bg-surface)',
            border: '1px solid ' + (isAutoRenewActive ? 'var(--brand-purple-border)' : 'var(--border-subtle)'),
            padding: '5px 10px',
            borderRadius: 'var(--radius-sm)',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '4px',
            whiteSpace: 'nowrap'
          }}
        >
          <span>Gestionar</span>
          <ChevronRight size={13} />
        </button>
      </div>

      {/* Modal de Gestión Informativa de Suscripción */}
      {isModalOpen && (
        <div 
          className="modal-overlay-accessible"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsModalOpen(false);
          }}
        >
          <div 
            className="animate-fade-in modal-card-accessible"
            onClick={(e) => e.stopPropagation()}
            style={{
              background: '#ffffff',
              border: '1px solid var(--border-subtle)',
              borderRadius: '20px',
              boxShadow: '0 20px 40px -15px rgba(15, 23, 42, 0.2)',
              display: 'flex',
              flexDirection: 'column'
            }}
          >
            {/* Modal Header */}
            <div style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '16px 20px',
              borderBottom: '1px solid var(--border-subtle)',
              background: '#ffffff'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <div style={{
                  width: '32px',
                  height: '32px',
                  borderRadius: '8px',
                  background: 'var(--brand-purple-tint)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: 'var(--brand-purple)'
                }}>
                  <RefreshCw size={16} />
                </div>
                <div>
                  <h3 style={{ fontSize: '15px', fontWeight: '800', color: 'var(--text-primary)', margin: 0 }}>
                    Estado de tu Suscripción
                  </h3>
                  <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                    Detalles del ciclo y renovación de tarifa
                  </span>
                </div>
              </div>

              <button
                onClick={() => setIsModalOpen(false)}
                style={{
                  background: 'var(--bg-secondary)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: '50%',
                  width: '28px',
                  height: '28px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: 'var(--text-muted)',
                  cursor: 'pointer'
                }}
              >
                <X size={15} />
              </button>
            </div>

            {/* Modal Body */}
            <div style={{
              padding: '18px 20px',
              overflowY: 'auto',
              display: 'flex',
              flexDirection: 'column',
              gap: '14px'
            }}>
              {/* Tarjeta de Resumen */}
              <div style={{
                background: 'var(--bg-secondary)',
                border: '1px solid var(--border-subtle)',
                borderRadius: 'var(--radius-md)',
                padding: '14px 16px',
                display: 'flex',
                flexDirection: 'column',
                gap: '8px'
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: '11px', fontWeight: '800', color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                    Tarifa Contratada
                  </span>
                  <span style={{
                    fontSize: '10.5px',
                    fontWeight: '800',
                    padding: '2px 8px',
                    borderRadius: 'var(--radius-full)',
                    background: isAutoRenewActive ? 'rgba(16, 185, 129, 0.12)' : 'rgba(245, 158, 11, 0.12)',
                    color: isAutoRenewActive ? '#059669' : '#d97706'
                  }}>
                    {isAutoRenewActive ? 'Renovación Automática Activa' : 'Renovación Pausada'}
                  </span>
                </div>

                <div style={{ fontSize: '16px', fontWeight: '800', color: 'var(--text-primary)' }}>
                  {planName}
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginTop: '4px', fontSize: '11.5px' }}>
                  <div style={{ background: '#ffffff', padding: '8px 10px', borderRadius: 'var(--radius-xs)', border: '1px solid var(--border-subtle)' }}>
                    <span style={{ color: 'var(--text-muted)', display: 'block', fontSize: '10.5px' }}>Importe</span>
                    <strong style={{ color: 'var(--brand-purple)', fontSize: '13px' }}>{priceFormatted || 'Incluido'}</strong>
                  </div>
                  <div style={{ background: '#ffffff', padding: '8px 10px', borderRadius: 'var(--radius-xs)', border: '1px solid var(--border-subtle)' }}>
                    <span style={{ color: 'var(--text-muted)', display: 'block', fontSize: '10.5px' }}>Próxima fecha</span>
                    <strong style={{ color: 'var(--text-primary)', fontSize: '12px' }}>{formattedDate}</strong>
                  </div>
                </div>
              </div>

              {/* Explicación institucional */}
              <div style={{
                background: '#ffffff',
                border: '1px solid var(--border-subtle)',
                borderRadius: 'var(--radius-sm)',
                padding: '12px',
                fontSize: '11.5px',
                color: 'var(--text-secondary)',
                lineHeight: 1.5
              }}>
                <p style={{ margin: 0 }}>
                  ℹ️ Las renovaciones automáticas garantizan que tu acceso a la programación deportiva, el registro de tus marcas (PRs) y las reservas se mantengan activos sin interrupción mes a mes.
                </p>
              </div>

              {/* Feedback Alert */}
              {feedbackMsg && (
                <div style={{
                  padding: '10px 12px',
                  borderRadius: 'var(--radius-sm)',
                  background: feedbackMsg.type === 'error' ? 'rgba(239, 68, 68, 0.1)' : 'rgba(16, 185, 129, 0.1)',
                  border: '1px solid ' + (feedbackMsg.type === 'error' ? 'rgba(239, 68, 68, 0.3)' : 'rgba(16, 185, 129, 0.3)'),
                  color: feedbackMsg.type === 'error' ? '#dc2626' : '#059669',
                  fontSize: '11.5px',
                  fontWeight: '600'
                }}>
                  {feedbackMsg.text}
                </div>
              )}

              {/* Opción de Gestión / Cancelación (discreta, sin invitar activamente) */}
              <div style={{
                marginTop: '6px',
                borderTop: '1px solid var(--border-subtle)',
                paddingTop: '12px',
                display: 'flex',
                flexDirection: 'column',
                gap: '8px'
              }}>
                {isAutoRenewActive ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                      Si no deseas que tu tarifa se renueve el {formattedDate}, puedes pausarla:
                    </span>
                    <button
                      onClick={() => handleToggleAutoRenew(false)}
                      disabled={isProcessing}
                      style={{
                        padding: '9px 14px',
                        borderRadius: 'var(--radius-sm)',
                        background: '#ffffff',
                        border: '1px solid #cbd5e1',
                        color: 'var(--text-secondary)',
                        fontSize: '12px',
                        fontWeight: '600',
                        cursor: isProcessing ? 'not-allowed' : 'pointer',
                        textAlign: 'center',
                        transition: 'all 0.15s ease'
                      }}
                      onMouseEnter={(e) => e.currentTarget.style.borderColor = '#94a3b8'}
                      onMouseLeave={(e) => e.currentTarget.style.borderColor = '#cbd5e1'}
                    >
                      {isProcessing ? 'Actualizando...' : 'Desactivar renovación automática'}
                    </button>
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                      La renovación está desactivada. Puedes reactivarla cuando quieras:
                    </span>
                    <button
                      onClick={() => handleToggleAutoRenew(true)}
                      disabled={isProcessing}
                      style={{
                        padding: '9px 14px',
                        borderRadius: 'var(--radius-sm)',
                        background: 'var(--brand-purple-tint)',
                        border: '1px solid var(--brand-purple-border)',
                        color: 'var(--brand-purple)',
                        fontSize: '12px',
                        fontWeight: '700',
                        cursor: isProcessing ? 'not-allowed' : 'pointer',
                        textAlign: 'center'
                      }}
                    >
                      {isProcessing ? 'Actualizando...' : 'Reactivar renovación automática'}
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Modal Footer */}
            <div style={{
              padding: '12px 20px 16px 20px',
              borderTop: '1px solid var(--border-subtle)',
              display: 'flex',
              justifyContent: 'flex-end'
            }}>
              <button
                onClick={() => setIsModalOpen(false)}
                className="btn-secondary"
                style={{ padding: '8px 16px', fontSize: '12px' }}
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
