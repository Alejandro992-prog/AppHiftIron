import React, { useState, useEffect } from 'react';
import { 
  X, 
  Calendar, 
  Users, 
  Check, 
  Tag, 
  Mail, 
  Phone, 
  Target, 
  Clock, 
  AlertCircle, 
  Sparkles,
  ChevronRight,
  ShieldCheck,
  Flame,
  Dumbbell
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { groupService } from '../../services/groupService';

export default function AthleteProfileModal({ athlete, isOpen, onClose, onOpenAssignTariff }) {
  const { updateAthleteRenewalDate, updateAthleteGroup } = useAuth();

  const [renewalDate, setRenewalDate] = useState('');
  const [selectedGroupId, setSelectedGroupId] = useState('');
  const [availableGroups, setAvailableGroups] = useState([]);
  const [isSavingDate, setIsSavingDate] = useState(false);
  const [dateSavedSuccess, setDateSavedSuccess] = useState(false);
  const [isSavingGroup, setIsSavingGroup] = useState(false);
  const [groupSavedSuccess, setGroupSavedSuccess] = useState(false);

  useEffect(() => {
    if (isOpen && athlete) {
      setRenewalDate(athlete.subscriptionRenewalDate || '');
      setSelectedGroupId(athlete.groupId || '');
      setDateSavedSuccess(false);
      setGroupSavedSuccess(false);

      groupService.getGroups().then(groups => {
        setAvailableGroups(groups || []);
      });
    }
  }, [isOpen, athlete]);

  if (!isOpen || !athlete) return null;

  const isCompetitor = athlete.membership?.toLowerCase().includes('competitor') || athlete.membership?.toLowerCase().includes('crossfit');

  // Calcular días restantes o si está vencido
  const calculateDaysRemaining = () => {
    if (!renewalDate) return null;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const target = new Date(renewalDate);
    target.setHours(0, 0, 0, 0);
    const diffTime = target - today;
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    return diffDays;
  };

  const daysRemaining = calculateDaysRemaining();

  const handleSaveRenewalDate = async () => {
    if (!athlete.id) return;
    setIsSavingDate(true);
    setDateSavedSuccess(false);
    try {
      await updateAthleteRenewalDate(athlete.id, renewalDate || null);
      setDateSavedSuccess(true);
      setTimeout(() => setDateSavedSuccess(false), 3000);
    } catch (err) {
      console.error('Error guardando fecha de renovación:', err);
      alert('Error al guardar la fecha de renovación');
    } finally {
      setIsSavingDate(false);
    }
  };

  const handleGroupChange = async (newGroupId) => {
    setSelectedGroupId(newGroupId);
    setIsSavingGroup(true);
    setGroupSavedSuccess(false);
    try {
      await updateAthleteGroup(athlete.id, newGroupId || null);
      setGroupSavedSuccess(true);
      setTimeout(() => setGroupSavedSuccess(false), 2500);
    } catch (err) {
      console.error('Error actualizando grupo de alumno:', err);
      alert('Error al actualizar el grupo.');
    } finally {
      setIsSavingGroup(false);
    }
  };

  const currentGroup = availableGroups.find(g => g.id === (athlete.groupId || selectedGroupId));

  return (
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
        background: 'rgba(15, 23, 42, 0.7)',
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
          maxWidth: '520px',
          maxHeight: '92vh',
          maxHeight: '92dvh',
          background: '#ffffff',
          border: '1px solid var(--border-subtle)',
          borderRadius: '24px',
          boxShadow: '0 25px 60px -15px rgba(15, 23, 42, 0.4)',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          margin: 'auto'
        }}
      >
        {/* Header con Banner de Identidad */}
        <div style={{
          background: isCompetitor 
            ? 'linear-gradient(135deg, rgba(255, 45, 120, 0.15) 0%, rgba(168, 85, 247, 0.12) 100%)'
            : 'linear-gradient(135deg, rgba(168, 85, 247, 0.15) 0%, rgba(59, 130, 246, 0.12) 100%)',
          borderBottom: '1px solid var(--border-subtle)',
          padding: '20px 22px 18px 22px',
          display: 'flex',
          alignItems: 'flex-start',
          justifyContent: 'space-between',
          gap: '12px'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
            <div style={{
              width: '52px',
              height: '52px',
              borderRadius: '16px',
              background: isCompetitor ? 'var(--brand-gradient)' : 'linear-gradient(135deg, #a855f7 0%, #3b82f6 100%)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#ffffff',
              fontSize: '18px',
              fontWeight: '900',
              boxShadow: '0 8px 20px rgba(0, 0, 0, 0.15)',
              flexShrink: 0
            }}>
              {athlete.avatar || 'AL'}
            </div>

            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <h3 style={{ fontSize: '18px', fontWeight: '900', color: 'var(--text-primary)', margin: 0, lineHeight: 1.2 }}>
                  {athlete.name}
                </h3>
                <span style={{
                  fontSize: '10px',
                  fontWeight: '800',
                  color: isCompetitor ? 'var(--brand-pink)' : 'var(--brand-lilac-light)',
                  background: isCompetitor ? 'rgba(255, 45, 120, 0.12)' : 'rgba(168, 85, 247, 0.12)',
                  padding: '2px 8px',
                  borderRadius: 'var(--radius-full)'
                }}>
                  {isCompetitor ? 'Competidor Rx' : 'Gimnasio Fitness'}
                </span>
              </div>
              <span style={{ fontSize: '12px', color: 'var(--text-muted)', display: 'block', marginTop: '2px' }}>
                {athlete.email}
              </span>
            </div>
          </div>

          <button
            onClick={onClose}
            aria-label="Cerrar ficha de alumno"
            style={{
              background: '#ffffff',
              border: '1px solid var(--border-subtle)',
              borderRadius: '50%',
              width: '32px',
              height: '32px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--text-muted)',
              cursor: 'pointer',
              flexShrink: 0
            }}
          >
            <X size={17} />
          </button>
        </div>

        {/* Body Scrolleable */}
        <div style={{
          flex: 1,
          minHeight: 0,
          overflowY: 'auto',
          WebkitOverflowScrolling: 'touch',
          padding: '20px 22px',
          display: 'flex',
          flexDirection: 'column',
          gap: '18px'
        }}>

          {/* 1. MÓDULO DESTACADO: FECHA DE COBRO Y RENOVACIÓN DE CUOTA (Requerimiento 1) */}
          <div style={{
            background: 'linear-gradient(135deg, rgba(245, 158, 11, 0.08) 0%, rgba(255, 255, 255, 1) 100%)',
            border: '1.5px solid rgba(245, 158, 11, 0.35)',
            borderRadius: '16px',
            padding: '16px',
            display: 'flex',
            flexDirection: 'column',
            gap: '12px'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <div style={{
                  width: '30px',
                  height: '30px',
                  borderRadius: '8px',
                  background: 'rgba(245, 158, 11, 0.15)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#d97706'
                }}>
                  <Calendar size={16} />
                </div>
                <div>
                  <h4 style={{ fontSize: '13px', fontWeight: '800', color: 'var(--text-primary)', margin: 0 }}>
                    Fecha de Cobro / Renovación de Cuota
                  </h4>
                  <span style={{ fontSize: '10.5px', color: 'var(--text-muted)' }}>
                    Control del ciclo de facturación de la suscripción
                  </span>
                </div>
              </div>

              {daysRemaining !== null && (
                <span style={{
                  fontSize: '11px',
                  fontWeight: '800',
                  padding: '3px 9px',
                  borderRadius: 'var(--radius-full)',
                  background: daysRemaining < 0 
                    ? 'rgba(239, 68, 68, 0.15)' 
                    : daysRemaining <= 5 
                    ? 'rgba(245, 158, 11, 0.18)' 
                    : 'rgba(34, 197, 94, 0.15)',
                  color: daysRemaining < 0 
                    ? '#ef4444' 
                    : daysRemaining <= 5 
                    ? '#d97706' 
                    : '#16a34a'
                }}>
                  {daysRemaining < 0 
                    ? `Vencido hace ${Math.abs(daysRemaining)} d` 
                    : daysRemaining === 0 
                    ? 'Cobro Hoy' 
                    : `Renueva en ${daysRemaining} días`}
                </span>
              )}
            </div>

            {/* Selector de fecha y botón de guardado rápido */}
            <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
              <input
                type="date"
                value={renewalDate}
                onChange={(e) => {
                  setRenewalDate(e.target.value);
                  setDateSavedSuccess(false);
                }}
                style={{
                  flex: 1,
                  background: '#ffffff',
                  border: '1.5px solid var(--border-subtle)',
                  borderRadius: 'var(--radius-sm)',
                  padding: '10px 12px',
                  fontSize: '13.5px',
                  fontWeight: '700',
                  color: 'var(--text-primary)',
                  outline: 'none',
                  cursor: 'pointer'
                }}
              />

              <button
                type="button"
                onClick={handleSaveRenewalDate}
                disabled={isSavingDate}
                style={{
                  background: dateSavedSuccess ? '#22c55e' : 'var(--brand-purple)',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: 'var(--radius-sm)',
                  padding: '10px 16px',
                  fontSize: '12px',
                  fontWeight: '800',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  transition: 'all 0.2s ease',
                  flexShrink: 0
                }}
              >
                {dateSavedSuccess ? (
                  <>
                    <Check size={14} />
                    <span>¡Guardado!</span>
                  </>
                ) : (
                  <>
                    <Sparkles size={14} />
                    <span>{isSavingDate ? 'Guardando...' : 'Guardar Fecha'}</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* 2. MÓDULO DESTACADO: GRUPO ASIGNADO (Requerimiento 3) */}
          <div style={{
            background: 'linear-gradient(135deg, rgba(168, 85, 247, 0.06) 0%, rgba(255, 255, 255, 1) 100%)',
            border: '1.5px solid rgba(168, 85, 247, 0.3)',
            borderRadius: '16px',
            padding: '16px',
            display: 'flex',
            flexDirection: 'column',
            gap: '12px'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <div style={{
                  width: '30px',
                  height: '30px',
                  borderRadius: '8px',
                  background: 'rgba(168, 85, 247, 0.15)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: 'var(--brand-purple)'
                }}>
                  <Users size={16} />
                </div>
                <div>
                  <h4 style={{ fontSize: '13px', fontWeight: '800', color: 'var(--text-primary)', margin: 0 }}>
                    Grupo de Alumnos Asignado
                  </h4>
                  <span style={{ fontSize: '10.5px', color: 'var(--text-muted)' }}>
                    Organización por turnos, niveles o grupos de entrenamiento
                  </span>
                </div>
              </div>

              {groupSavedSuccess && (
                <span style={{
                  fontSize: '10.5px',
                  fontWeight: '800',
                  color: '#22c55e',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '3px'
                }}>
                  <Check size={12} />
                  <span>Grupo actualizado</span>
                </span>
              )}
            </div>

            <select
              value={selectedGroupId}
              onChange={(e) => handleGroupChange(e.target.value)}
              disabled={isSavingGroup}
              style={{
                width: '100%',
                padding: '10px 12px',
                borderRadius: 'var(--radius-sm)',
                background: '#ffffff',
                border: '1.5px solid var(--border-subtle)',
                fontSize: '13px',
                fontWeight: '700',
                color: 'var(--text-primary)',
                cursor: 'pointer',
                outline: 'none'
              }}
            >
              <option value="">Sin grupo asignado (Atleta individual)</option>
              {availableGroups.map(grp => (
                <option key={grp.id} value={grp.id}>
                  {grp.name}
                </option>
              ))}
            </select>

            {currentGroup && (
              <div style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                padding: '8px 10px',
                background: 'rgba(168, 85, 247, 0.08)',
                borderRadius: '8px',
                fontSize: '11px'
              }}>
                <div style={{
                  width: '10px',
                  height: '10px',
                  borderRadius: '50%',
                  background: currentGroup.color || '#ff2d78',
                  flexShrink: 0
                }} />
                <span style={{ color: 'var(--text-secondary)' }}>
                  {currentGroup.description || 'Perteneciente al grupo oficial de entrenamiento.'}
                </span>
              </div>
            )}
          </div>

          {/* 3. TARIFA Y MEMBRESÍA ACTUAL */}
          <div style={{
            background: 'var(--bg-secondary)',
            border: '1px solid var(--border-subtle)',
            borderRadius: '16px',
            padding: '14px 16px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <div style={{
                width: '32px',
                height: '32px',
                borderRadius: '8px',
                background: 'rgba(255, 45, 120, 0.1)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: 'var(--brand-pink)'
              }}>
                <Tag size={16} />
              </div>
              <div>
                <span style={{ fontSize: '10px', fontWeight: '800', color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                  Tarifa / Cuota del Box
                </span>
                <h4 style={{ fontSize: '13.5px', fontWeight: '800', color: 'var(--text-primary)', margin: 0 }}>
                  {athlete.membership || 'Sin tarifa asignada'}
                </h4>
              </div>
            </div>

            {onOpenAssignTariff && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenAssignTariff(athlete);
                }}
                style={{
                  padding: '6px 12px',
                  borderRadius: 'var(--radius-full)',
                  background: 'rgba(245, 158, 11, 0.15)',
                  border: '1px solid rgba(245, 158, 11, 0.35)',
                  color: '#d97706',
                  fontSize: '11px',
                  fontWeight: '800',
                  cursor: 'pointer'
                }}
              >
                Cambiar Tarifa
              </button>
            )}
          </div>

          {/* 4. DATOS ADICIONALES DEL ALUMNO */}
          <div style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: '10px',
            fontSize: '11.5px'
          }}>
            <div style={{
              background: 'var(--bg-secondary)',
              border: '1px solid var(--border-subtle)',
              borderRadius: '12px',
              padding: '10px 12px'
            }}>
              <span style={{ fontSize: '10px', fontWeight: '800', color: 'var(--text-muted)', display: 'block' }}>
                TELÉFONO DE CONTACTO
              </span>
              <strong style={{ color: 'var(--text-primary)', fontSize: '12px' }}>
                {athlete.phone || 'No registrado'}
              </strong>
            </div>

            <div style={{
              background: 'var(--bg-secondary)',
              border: '1px solid var(--border-subtle)',
              borderRadius: '12px',
              padding: '10px 12px'
            }}>
              <span style={{ fontSize: '10px', fontWeight: '800', color: 'var(--text-muted)', display: 'block' }}>
                ENFOQUE U OBJETIVO
              </span>
              <strong style={{ color: 'var(--text-primary)', fontSize: '12px' }}>
                {athlete.focus || 'Entrenamiento General'}
              </strong>
            </div>

            <div style={{
              background: 'var(--bg-secondary)',
              border: '1px solid var(--border-subtle)',
              borderRadius: '12px',
              padding: '10px 12px',
              gridColumn: '1 / -1'
            }}>
              <span style={{ fontSize: '10px', fontWeight: '800', color: 'var(--text-muted)', display: 'block' }}>
                MOLESTIAS O LESIONES PREVIAS
              </span>
              <strong style={{ color: 'var(--text-primary)', fontSize: '12px' }}>
                {athlete.injuries || 'Ninguna registrada'}
              </strong>
            </div>
          </div>

        </div>

        {/* Footer */}
        <div style={{
          padding: '14px 22px',
          borderTop: '1px solid var(--border-subtle)',
          display: 'flex',
          justifyContent: 'flex-end',
          background: 'var(--bg-secondary)'
        }}>
          <button
            type="button"
            onClick={onClose}
            className="btn-primary"
            style={{
              padding: '8px 20px',
              borderRadius: 'var(--radius-full)',
              fontSize: '12px'
            }}
          >
            Listo
          </button>
        </div>
      </div>
    </div>
  );
}
