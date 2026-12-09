import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X, Mail, UserPlus, Check, Send, Flame, Dumbbell, Tag, Calendar, RefreshCw, Users, Copy, Sparkles } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { membershipService } from '../../services/membershipService';
import { groupService } from '../../services/groupService';
import confetti from 'canvas-confetti';

export default function InviteAthleteModal({ isOpen, onClose }) {
  const { addAthlete } = useAuth();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [zone, setZone] = useState('traditional'); // 'competitors' | 'traditional'
  const [focus, setFocus] = useState('Hipertrofia & Fuerza');
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState(null);

  // Fecha de Cobro / Renovación
  const [subscriptionRenewalDate, setSubscriptionRenewalDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 30);
    return d.toISOString().split('T')[0];
  });

  // Tarifas previas
  const [availablePlans, setAvailablePlans] = useState([]);
  const [selectedPlanId, setSelectedPlanId] = useState('');
  const [loadingPlans, setLoadingPlans] = useState(false);

  // Grupos de Alumnos
  const [availableGroups, setAvailableGroups] = useState([]);
  const [selectedGroupId, setSelectedGroupId] = useState('');

  // Success state when created
  const [createdAthlete, setCreatedAthlete] = useState(null);
  const [copiedAccessLink, setCopiedAccessLink] = useState(false);

  // Cargar las tarifas y grupos creados al abrir el modal
  useEffect(() => {
    if (!isOpen) return;

    let isMounted = true;
    async function loadData() {
      setLoadingPlans(true);
      try {
        const [plans, groups] = await Promise.all([
          membershipService.getPlans(),
          groupService.getGroups()
        ]);
        if (isMounted) {
          const activeOnes = (plans || []).filter(p => p.is_active !== false);
          setAvailablePlans(activeOnes);
          setAvailableGroups(groups || []);
          // Preseleccionar la primera tarifa activa por defecto si existe
          if (activeOnes.length > 0 && !selectedPlanId) {
            setSelectedPlanId(activeOnes[0].id);
            // Si la tarifa preseleccionada es de competidores, ajustar la zona
            const firstPlanZones = activeOnes[0].access_zones || [];
            if (firstPlanZones.includes('competitors')) {
              setZone('competitors');
              setFocus('Halterofilia & WODs');
            }
          }
        }
      } catch (err) {
        console.error('Error cargando datos en alta de cliente:', err);
      } finally {
        if (isMounted) setLoadingPlans(false);
      }
    }

    loadData();

    return () => {
      isMounted = false;
    };
  }, [isOpen]);

  if (!isOpen) return null;

  // Tarifa seleccionada actualmente
  const currentSelectedPlan = availablePlans.find(p => p.id === selectedPlanId);

  // Manejar cambio de tarifa
  const handlePlanChange = (planId) => {
    setSelectedPlanId(planId);
    const chosen = availablePlans.find(p => p.id === planId);
    if (chosen) {
      const planZones = chosen.access_zones || [];
      if (planZones.includes('competitors')) {
        setZone('competitors');
        setFocus(prev => prev.includes('Hipertrofia') ? 'Halterofilia & WODs' : prev);
      } else {
        setZone('traditional');
        setFocus(prev => prev.includes('WODs') ? 'Hipertrofia & Fuerza' : prev);
      }
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const isCompetitors = zone === 'competitors';
    if (!email.trim()) return;
    if (!isCompetitors && !name.trim()) return;

    setIsLoading(true);
    setErrorMsg(null);
    try {
      const newAthlete = await addAthlete(
        isCompetitors ? '' : name.trim(), 
        email.trim(), 
        zone, 
        isCompetitors ? 'Halterofilia & WODs' : focus,
        isCompetitors ? null : (selectedPlanId || null),
        isCompetitors ? null : (subscriptionRenewalDate || null),
        selectedGroupId || null
      );
      setCreatedAthlete(newAthlete);
      confetti({
        particleCount: 70,
        spread: 60,
        origin: { y: 0.6 }
      });
    } catch (err) {
      setErrorMsg(err.message || 'Error al enviar la invitación al cliente.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleResetAndClose = () => {
    setName('');
    setEmail('');
    setSelectedGroupId('');
    const d = new Date();
    d.setDate(d.getDate() + 30);
    setSubscriptionRenewalDate(d.toISOString().split('T')[0]);
    setErrorMsg(null);
    setCreatedAthlete(null);
    onClose();
  };

  const formatPrice = (cents) => {
    if (typeof cents !== 'number') return '0,00 €';
    return `${(cents / 100).toFixed(2).replace('.', ',')} €`;
  };

  const modalContent = (
    <div 
      className="modal-overlay-accessible"
      onClick={(e) => {
        if (e.target === e.currentTarget) handleResetAndClose();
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
          maxWidth: '460px',
          maxHeight: '90vh',
          maxHeight: '90dvh',
          background: '#ffffff',
          border: '1px solid var(--border-subtle)',
          borderRadius: '20px',
          boxShadow: '0 25px 60px -15px rgba(15, 23, 42, 0.35)',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          margin: 'auto'
        }}
      >
        {/* Header - Fijo arriba para que NUNCA se corte */}
        <div style={{
          flexShrink: 0,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '18px 20px 14px 20px',
          borderBottom: '1px solid var(--border-subtle)',
          background: '#ffffff'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div style={{
              width: '36px',
              height: '36px',
              borderRadius: '10px',
              background: 'var(--brand-gradient)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#ffffff',
              boxShadow: '0 4px 12px rgba(88, 50, 230, 0.25)'
            }}>
              <UserPlus size={18} color="#ffffff" />
            </div>
            <div>
              <h3 style={{ fontSize: '16px', fontWeight: '800', color: 'var(--text-primary)', margin: 0, lineHeight: 1.2 }}>
                Dar de Alta Nuevo Cliente
              </h3>
              <span style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>
                Invitación oficial con asignación de tarifa
              </span>
            </div>
          </div>

          <button
            onClick={handleResetAndClose}
            aria-label="Cerrar modal"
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
            <X size={16} />
          </button>
        </div>

        {/* Scrollable Body - Asegura que todos los campos sean visibles y scrolleables */}
        <div style={{
          flex: 1,
          minHeight: 0,
          overflowY: 'auto',
          WebkitOverflowScrolling: 'touch',
          padding: '18px 20px 22px 20px',
          display: 'flex',
          flexDirection: 'column',
          gap: '14px'
        }}>
          {!createdAthlete ? (
            /* Form to Invite & Assign Membership */
            <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              {/* Selector de Entorno Aislado (Competidores solo Email vs Gimnasio) */}
              <div>
                <label style={{ fontSize: '11px', fontWeight: '800', color: 'var(--text-secondary)', display: 'block', marginBottom: '6px' }}>
                  ENTORNO DE ALTA *
                </label>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                  <button
                    type="button"
                    onClick={() => {
                      setZone('competitors');
                      setFocus('Halterofilia & WODs');
                    }}
                    style={{
                      padding: '10px',
                      borderRadius: 'var(--radius-sm)',
                      border: zone === 'competitors' ? '2px solid #7028D8' : '1px solid var(--border-subtle)',
                      background: zone === 'competitors' ? '#f3eeff' : '#ffffff',
                      color: zone === 'competitors' ? '#7028D8' : 'var(--text-secondary)',
                      fontSize: '12px',
                      fontWeight: '800',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '6px',
                      cursor: 'pointer'
                    }}
                  >
                    <Flame size={15} color={zone === 'competitors' ? '#7028D8' : 'var(--text-muted)'} />
                    <span>Competidores</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setZone('traditional');
                      setFocus('Hipertrofia & Fuerza');
                    }}
                    style={{
                      padding: '10px',
                      borderRadius: 'var(--radius-sm)',
                      border: zone === 'traditional' ? '2px solid #7028D8' : '1px solid var(--border-subtle)',
                      background: zone === 'traditional' ? '#f3eeff' : '#ffffff',
                      color: zone === 'traditional' ? '#7028D8' : 'var(--text-secondary)',
                      fontSize: '12px',
                      fontWeight: '800',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '6px',
                      cursor: 'pointer'
                    }}
                  >
                    <Dumbbell size={15} color={zone === 'traditional' ? '#7028D8' : 'var(--text-muted)'} />
                    <span>Gimnasio</span>
                  </button>
                </div>
              </div>

              {zone === 'competitors' && (
                <div style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: '8px',
                  padding: '10px 12px',
                  borderRadius: '10px',
                  background: '#f3eeff',
                  border: '1px solid #ddd6fe',
                  fontSize: '11.5px',
                  color: '#4c1d95',
                  lineHeight: 1.4
                }}>
                  <Sparkles size={15} color="#7028D8" style={{ flexShrink: 0, marginTop: '2px' }} />
                  <span>
                    <strong>Alta rápida Competidores:</strong> solo necesitas su correo. Se enviará automáticamente su enlace de acceso y deberá completar su onboarding personal obligatorio al entrar antes de desbloquear la app.
                  </span>
                </div>
              )}

              {/* Full Name (Solo necesario en alta manual de Gimnasio) */}
              {zone !== 'competitors' && (
                <div>
                  <label style={{ fontSize: '11px', fontWeight: '800', color: 'var(--text-secondary)', display: 'block', marginBottom: '6px' }}>
                    NOMBRE COMPLETO DEL CLIENTE/A *
                  </label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Ej: Daniel Sánchez, Elena Ramos..."
                    required
                    style={{
                      width: '100%',
                      background: '#ffffff',
                      border: '1px solid var(--border-subtle)',
                      borderRadius: 'var(--radius-sm)',
                      padding: '10px 12px',
                      fontSize: '13px',
                      color: 'var(--text-primary)',
                      outline: 'none'
                    }}
                  />
                </div>
              )}

              {/* Email Address */}
              <div>
                <label style={{ fontSize: '11px', fontWeight: '800', color: 'var(--text-secondary)', display: 'block', marginBottom: '6px' }}>
                  CORREO ELECTRÓNICO (RECIBIRÁ EL ENLACE DE DESCARGA/ACCESO) *
                </label>
                <div style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  background: '#ffffff',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: 'var(--radius-sm)',
                  padding: '10px 12px'
                }}>
                  <Mail size={16} color="var(--brand-purple)" />
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="ejemplo@correo.com"
                    required
                    style={{
                      width: '100%',
                      background: 'none',
                      border: 'none',
                      fontSize: '13px',
                      color: 'var(--text-primary)',
                      outline: 'none',
                      padding: 0
                    }}
                  />
                </div>
              </div>

              {/* Selector de Tarifa Previamente Creada (Solo Gimnasio manual) */}
              {zone !== 'competitors' && (
              <div style={{
                background: 'var(--bg-secondary)',
                border: '1px solid var(--border-subtle)',
                borderRadius: 'var(--radius-md)',
                padding: '12px 14px',
                display: 'flex',
                flexDirection: 'column',
                gap: '8px'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <label style={{ fontSize: '11px', fontWeight: '800', color: 'var(--brand-purple)', display: 'flex', alignItems: 'center', gap: '5px' }}>
                    <Tag size={13} />
                    <span>SELECCIONAR TARIFA PREVIA DEL CLIENTE *</span>
                  </label>
                  {loadingPlans && (
                    <span style={{ fontSize: '10px', color: 'var(--text-muted)' }}>Cargando...</span>
                  )}
                </div>

                {availablePlans.length === 0 && !loadingPlans ? (
                  <div style={{ fontSize: '11.5px', color: 'var(--color-warning)', padding: '6px 0' }}>
                    ⚠️ No hay tarifas activas creadas en el Box. Puedes crear una en la sección de Tarifas del Coach.
                  </div>
                ) : (
                  <select
                    value={selectedPlanId}
                    onChange={(e) => handlePlanChange(e.target.value)}
                    required
                    style={{
                      width: '100%',
                      padding: '10px 12px',
                      borderRadius: 'var(--radius-sm)',
                      background: '#ffffff',
                      border: '1.5px solid var(--brand-purple-border)',
                      fontSize: '13px',
                      fontWeight: '700',
                      color: 'var(--text-primary)',
                      cursor: 'pointer'
                    }}
                  >
                    {availablePlans.map(plan => (
                      <option key={plan.id} value={plan.id}>
                        {plan.name} — {formatPrice(plan.price_cents)} {plan.billing_type === 'sessions' ? `(${plan.session_limit || 12} sesiones)` : `(${plan.duration_days || 30} días)`}
                      </option>
                    ))}
                  </select>
                )}

                {/* Resumen de la Tarifa y Renovación Automática */}
                {currentSelectedPlan && (
                  <div style={{
                    marginTop: '4px',
                    padding: '8px 10px',
                    borderRadius: 'var(--radius-xs)',
                    background: '#ffffff',
                    border: '1px solid var(--border-subtle)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '4px',
                    fontSize: '11px'
                  }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-secondary)' }}>
                      <span>Modalidad:</span>
                      <strong style={{ color: 'var(--text-primary)' }}>
                        {currentSelectedPlan.billing_type === 'sessions' ? 'Bono de sesiones' : 'Acceso por período'}
                      </strong>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-secondary)' }}>
                      <span>Precio y duración:</span>
                      <strong style={{ color: 'var(--brand-purple)' }}>
                        {formatPrice(currentSelectedPlan.price_cents)} / {currentSelectedPlan.duration_days || 30} días
                      </strong>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '5px', marginTop: '3px', color: 'var(--text-muted)', fontSize: '10.5px' }}>
                      <RefreshCw size={11} color="var(--brand-purple)" />
                      <span>Renovación automática mensual programada (el cliente podrá gestionarla o cancelarla antes).</span>
                    </div>
                  </div>
                )}
              </div>
              )}

              {/* Fecha de Cobro / Renovación de Suscripción (Solo Gimnasio manual) */}
              {zone !== 'competitors' && (
              <div>
                <label style={{ fontSize: '11px', fontWeight: '800', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: '5px', marginBottom: '6px' }}>
                  <Calendar size={13} color="var(--brand-purple)" />
                  <span>FECHA DE COBRO / PRÓXIMA RENOVACIÓN *</span>
                </label>
                <input
                  type="date"
                  value={subscriptionRenewalDate}
                  onChange={(e) => setSubscriptionRenewalDate(e.target.value)}
                  required
                  style={{
                    width: '100%',
                    background: '#ffffff',
                    border: '1.5px solid var(--border-subtle)',
                    borderRadius: 'var(--radius-sm)',
                    padding: '10px 12px',
                    fontSize: '13px',
                    fontWeight: '700',
                    color: 'var(--text-primary)',
                    outline: 'none',
                    cursor: 'pointer'
                  }}
                />
                <span style={{ fontSize: '10.5px', color: 'var(--text-muted)', display: 'block', marginTop: '4px' }}>
                  Día en que se le pasará el cobro de la cuota o vencerá el período actual del atleta.
                </span>
              </div>
              )}

              {/* Grupo de Alumnos (Requerimiento 3) */}
              <div>
                <label style={{ fontSize: '11px', fontWeight: '800', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: '5px', marginBottom: '6px' }}>
                  <Users size={13} color="var(--brand-pink)" />
                  <span>GRUPO DE ENTRENAMIENTO (OPCIONAL)</span>
                </label>
                <select
                  value={selectedGroupId}
                  onChange={(e) => setSelectedGroupId(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '10px 12px',
                    borderRadius: 'var(--radius-sm)',
                    background: '#ffffff',
                    border: '1px solid var(--border-subtle)',
                    fontSize: '13px',
                    fontWeight: '600',
                    color: 'var(--text-primary)',
                    cursor: 'pointer',
                    outline: 'none'
                  }}
                >
                  <option value="">Sin grupo asignado (Individual)</option>
                  {availableGroups.map(grp => (
                    <option key={grp.id} value={grp.id}>
                      {grp.name}
                    </option>
                  ))}
                </select>
                <span style={{ fontSize: '10.5px', color: 'var(--text-muted)', display: 'block', marginTop: '4px' }}>
                  Puedes agruparlo por turno (Mañana/Tarde), nivel o clase específica.
                </span>
              </div>

              {/* Objective / Focus (Solo Gimnasio manual) */}
              {zone !== 'competitors' && (
              <div>
                <label style={{ fontSize: '11px', fontWeight: '800', color: 'var(--text-secondary)', display: 'block', marginBottom: '6px' }}>
                  ENFOQUE O NOTA INICIAL
                </label>
                <input
                  type="text"
                  value={focus}
                  onChange={(e) => setFocus(e.target.value)}
                  placeholder="Ej: Aumento de fuerza, WODs, reacondicionamiento..."
                  style={{
                    width: '100%',
                    background: '#ffffff',
                    border: '1px solid var(--border-subtle)',
                    borderRadius: 'var(--radius-sm)',
                    padding: '10px 12px',
                    fontSize: '12.5px',
                    color: 'var(--text-primary)',
                    outline: 'none'
                  }}
                />
              </div>
              )}

              {/* Error Message */}
              {errorMsg && (
                <div style={{
                  padding: '10px 12px',
                  borderRadius: 'var(--radius-sm)',
                  background: 'rgba(239, 68, 68, 0.1)',
                  border: '1px solid rgba(239, 68, 68, 0.25)',
                  color: '#dc2626',
                  fontSize: '12px',
                  fontWeight: '600'
                }}>
                  {errorMsg}
                </div>
              )}

              {/* Submit Button */}
              <button
                type="submit"
                disabled={isLoading}
                className="btn-primary"
                style={{
                  padding: '13px',
                  fontSize: '13.5px',
                  borderRadius: 'var(--radius-sm)',
                  marginTop: '4px',
                  opacity: isLoading ? 0.7 : 1,
                  cursor: isLoading ? 'not-allowed' : 'pointer'
                }}
              >
                <Send size={16} />
                <span>{isLoading ? 'Dando de alta y asignando tarifa...' : 'Dar de Alta y Enviar Invitación'}</span>
              </button>
            </form>
          ) : (
            /* Confirmation Screen */
            <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div style={{
                background: 'rgba(16, 185, 129, 0.1)',
                border: '1px solid rgba(16, 185, 129, 0.3)',
                borderRadius: 'var(--radius-md)',
                padding: '14px',
                display: 'flex',
                alignItems: 'center',
                gap: '12px'
              }}>
                <div style={{
                  width: '32px',
                  height: '32px',
                  borderRadius: '50%',
                  background: '#10b981',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#ffffff',
                  flexShrink: 0
                }}>
                  <Check size={18} color="#ffffff" />
                </div>
                <div>
                  <strong style={{ fontSize: '13.5px', color: 'var(--text-primary)', display: 'block' }}>
                    ¡Cliente dado de alta con éxito!
                  </strong>
                  <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
                    Se ha generado el acceso y la tarifa para <strong>{createdAthlete.name}</strong>.
                  </span>
                </div>
              </div>

              {/* Information Card */}
              <div style={{
                background: 'var(--bg-secondary)',
                borderRadius: 'var(--radius-md)',
                border: '1px solid var(--border-subtle)',
                padding: '14px 16px',
                display: 'flex',
                flexDirection: 'column',
                gap: '8px'
              }}>
                <span style={{ fontSize: '11px', fontWeight: '800', color: 'var(--brand-purple)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  Detalles del alta:
                </span>
                <div style={{ fontSize: '12.5px', color: 'var(--text-primary)', display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: 'var(--text-muted)' }}>Correo invitado:</span>
                  <strong>{createdAthlete.email}</strong>
                </div>
                <div style={{ fontSize: '12.5px', color: 'var(--text-primary)', display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: 'var(--text-muted)' }}>Entorno asignado:</span>
                  <strong style={{ color: 'var(--brand-purple)' }}>
                    {createdAthlete.accessZones?.includes('competitors') ? '⚡ Competidores (Onboarding pendiente)' : createdAthlete.membership || 'Gimnasio'}
                  </strong>
                </div>
                {createdAthlete.accessLink && (
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', background: '#ffffff', padding: '8px 10px', borderRadius: '8px', border: '1px solid var(--border-subtle)' }}>
                    <span style={{ fontSize: '11px', color: 'var(--text-secondary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {createdAthlete.accessLink}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(createdAthlete.accessLink);
                        setCopiedAccessLink(true);
                        setTimeout(() => setCopiedAccessLink(false), 2000);
                      }}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                        fontSize: '11px',
                        fontWeight: '800',
                        color: '#7028D8',
                        flexShrink: 0
                      }}
                    >
                      <Copy size={12} />
                      <span>{copiedAccessLink ? '¡Copiado!' : 'Copiar enlace'}</span>
                    </button>
                  </div>
                )}
                <p style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '6px', lineHeight: '1.4' }}>
                  🔒 <em>
                    {createdAthlete.accessZones?.includes('competitors')
                      ? 'Se ha enviado un correo automático con el enlace de acceso/descarga. Al entrar completará su onboarding obligatorio antes de usar la app.'
                      : 'El cliente ha recibido un correo electrónico para crear su contraseña y comenzar a utilizar la aplicación.'}
                  </em>
                </p>
              </div>

              <button
                type="button"
                onClick={handleResetAndClose}
                className="btn-primary"
                style={{
                  width: '100%',
                  padding: '12px',
                  fontSize: '13px',
                  borderRadius: 'var(--radius-sm)'
                }}
              >
                Listo / Finalizar
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
}
