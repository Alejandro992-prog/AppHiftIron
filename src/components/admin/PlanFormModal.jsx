import React, { useState } from 'react';
import { X, Save, AlertCircle, Dumbbell, Clock, Sparkles } from 'lucide-react';
import { membershipService } from '../../services/membershipService';

const AVAILABLE_ZONES = [
  { id: 'traditional', label: '🏋️ Traditional Gym', desc: 'Zona de fitness, musculación y máquinas guiadas' },
  { id: 'competitors', label: '🔥 Competitors Hub', desc: 'Programación de CrossFit avanzado, WODs, halterofilia y gimnásticos' },
  { id: 'open_box', label: '⚡ Open Box', desc: 'Acceso a pista libre para entrenar por cuenta propia' }
];

export default function PlanFormModal({ planToEdit, isOpen, onClose, onSuccess }) {
  const [name, setName] = useState(planToEdit?.name || '');
  const [description, setDescription] = useState(planToEdit?.description || '');
  const [billingType, setBillingType] = useState(planToEdit?.billing_type || 'time_based');
  const [price, setPrice] = useState(planToEdit ? planToEdit.price_cents / 100 : 65);
  const [durationDays, setDurationDays] = useState(planToEdit?.duration_days || 30);
  const [sessionLimit, setSessionLimit] = useState(planToEdit?.session_limit || 12);
  const [selectedZones, setSelectedZones] = useState(
    planToEdit?.access_zones || ['traditional']
  );
  const [isActive, setIsActive] = useState(planToEdit ? planToEdit.is_active : true);

  const [saving, setSaving] = useState(false);
  const [validationError, setValidationError] = useState(null);

  if (!isOpen) return null;

  const handleZoneToggle = (zoneId) => {
    if (selectedZones.includes(zoneId)) {
      if (selectedZones.length === 1) {
        setValidationError('La tarifa debe dar acceso como mínimo a una zona.');
        return;
      }
      setSelectedZones(selectedZones.filter(z => z !== zoneId));
    } else {
      setSelectedZones([...selectedZones, zoneId]);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setValidationError(null);

    if (!name.trim()) {
      setValidationError('Introduce un nombre para la tarifa.');
      return;
    }
    if (price < 0 || isNaN(price)) {
      setValidationError('El precio debe ser un número válido igual o mayor a 0.');
      return;
    }
    if (billingType === 'sessions' && (!sessionLimit || sessionLimit <= 0)) {
      setValidationError('Debes especificar un número válido de sesiones mensuales.');
      return;
    }

    try {
      setSaving(true);
      if (planToEdit) {
        await membershipService.updatePlan(planToEdit.id, {
          name,
          description,
          billing_type: billingType,
          price,
          duration_days: durationDays,
          session_limit: billingType === 'sessions' ? sessionLimit : null,
          access_zones: selectedZones,
          is_active: isActive
        });
      } else {
        await membershipService.createPlan({
          name,
          description,
          billing_type: billingType,
          price,
          duration_days: durationDays,
          session_limit: billingType === 'sessions' ? sessionLimit : null,
          access_zones: selectedZones,
          is_active: isActive
        });
      }
      onSuccess();
    } catch (err) {
      setValidationError(err.message || 'Error al guardar la tarifa');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="modal-overlay-accessible"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="animate-fade-in modal-card-accessible"
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: '540px',
          backgroundColor: '#ffffff',
          border: '1px solid var(--border-subtle)',
          borderRadius: '20px',
          boxShadow: 'var(--shadow-lg)',
          display: 'flex',
          flexDirection: 'column'
        }}
      >
        {/* Header Modal */}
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
              <Sparkles size={16} />
            </div>
            <div>
              <h2 style={{ fontSize: '15px', fontWeight: '800', color: 'var(--text-primary)', margin: 0 }}>
                {planToEdit ? 'Editar Tarifa' : 'Nueva Tarifa de Box'}
              </h2>
              <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                Personaliza cuotas, sesiones y permisos de zona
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
              padding: '6px',
              borderRadius: 'var(--radius-sm)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}
          >
            <X size={18} />
          </button>
        </div>

        {/* Formulario */}
        <form onSubmit={handleSubmit} style={{ padding: '20px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {validationError && (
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
              <span>{validationError}</span>
            </div>
          )}

          {/* Nombre de la Tarifa */}
          <div>
            <label style={{ display: 'block', fontSize: '11px', fontWeight: '800', color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '6px' }}>
              Nombre de la Tarifa *
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ej. Mensual Competitors 3 Días o Ilimitada"
              style={{
                width: '100%',
                padding: '10px 14px',
                background: 'var(--bg-surface)',
                border: '1px solid var(--border-subtle)',
                borderRadius: 'var(--radius-md)',
                color: 'var(--text-primary)',
                fontSize: '13px',
                outline: 'none'
              }}
            />
          </div>

          {/* Descripción */}
          <div>
            <label style={{ display: 'block', fontSize: '11px', fontWeight: '800', color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '6px' }}>
              Descripción / Observaciones
            </label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Ej. Incluye acceso a WODs y Open Box para atletas federados"
              style={{
                width: '100%',
                padding: '10px 14px',
                background: 'var(--bg-surface)',
                border: '1px solid var(--border-subtle)',
                borderRadius: 'var(--radius-md)',
                color: 'var(--text-primary)',
                fontSize: '13px',
                outline: 'none'
              }}
            />
          </div>

          {/* Modalidad de Facturación */}
          <div>
            <label style={{ display: 'block', fontSize: '11px', fontWeight: '800', color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '6px' }}>
              Modalidad de Consumo *
            </label>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                gap: '8px',
                background: 'var(--bg-surface)',
                padding: '4px',
                borderRadius: 'var(--radius-md)',
                border: '1px solid var(--border-subtle)'
              }}
            >
              <button
                type="button"
                onClick={() => setBillingType('time_based')}
                style={{
                  padding: '9px 12px',
                  borderRadius: 'var(--radius-sm)',
                  border: 'none',
                  background: billingType === 'time_based' ? '#f59e0b' : 'transparent',
                  color: billingType === 'time_based' ? '#000000' : 'var(--text-secondary)',
                  fontSize: '12px',
                  fontWeight: '800',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px',
                  transition: 'all 0.15s ease'
                }}
              >
                <Clock size={14} />
                <span>Tiempo Libre (Ilimitado)</span>
              </button>

              <button
                type="button"
                onClick={() => setBillingType('sessions')}
                style={{
                  padding: '9px 12px',
                  borderRadius: 'var(--radius-sm)',
                  border: 'none',
                  background: billingType === 'sessions' ? '#f59e0b' : 'transparent',
                  color: billingType === 'sessions' ? '#000000' : 'var(--text-secondary)',
                  fontSize: '12px',
                  fontWeight: '800',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px',
                  transition: 'all 0.15s ease'
                }}
              >
                <Dumbbell size={14} />
                <span>Bono por Sesiones</span>
              </button>
            </div>
          </div>

          {/* Precio y Parámetro Numérico Condicional */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
            <div>
              <label style={{ display: 'block', fontSize: '11px', fontWeight: '800', color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '6px' }}>
                Precio (€ EUR) *
              </label>
              <input
                type="number"
                min="0"
                step="0.5"
                required
                value={price}
                onChange={(e) => setPrice(parseFloat(e.target.value) || 0)}
                style={{
                  width: '100%',
                  padding: '10px 14px',
                  background: 'var(--bg-surface)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: 'var(--radius-md)',
                  color: 'var(--text-primary)',
                  fontSize: '13px',
                  outline: 'none'
                }}
              />
            </div>

            {billingType === 'sessions' ? (
              <div>
                <label style={{ display: 'block', fontSize: '11px', fontWeight: '800', color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '6px' }}>
                  Sesiones / Mes *
                </label>
                <input
                  type="number"
                  min="1"
                  max="100"
                  required
                  value={sessionLimit}
                  onChange={(e) => setSessionLimit(parseInt(e.target.value, 10) || 1)}
                  style={{
                    width: '100%',
                    padding: '10px 14px',
                    background: 'var(--bg-surface)',
                    border: '1px solid var(--border-subtle)',
                    borderRadius: 'var(--radius-md)',
                    color: 'var(--text-primary)',
                    fontSize: '13px',
                    outline: 'none'
                  }}
                />
              </div>
            ) : (
              <div>
                <label style={{ display: 'block', fontSize: '11px', fontWeight: '800', color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '6px' }}>
                  Duración (Días)
                </label>
                <input
                  type="number"
                  min="1"
                  value={durationDays}
                  onChange={(e) => setDurationDays(parseInt(e.target.value, 10) || 30)}
                  style={{
                    width: '100%',
                    padding: '10px 14px',
                    background: 'var(--bg-surface)',
                    border: '1px solid var(--border-subtle)',
                    borderRadius: 'var(--radius-md)',
                    color: 'var(--text-primary)',
                    fontSize: '13px',
                    outline: 'none'
                  }}
                />
              </div>
            )}
          </div>

          {/* Checkboxes de Zonas Permitidas */}
          <div>
            <label style={{ display: 'block', fontSize: '11px', fontWeight: '800', color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '8px' }}>
              Zonas de Acceso Habilitadas *
            </label>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {AVAILABLE_ZONES.map((zone) => {
                const checked = selectedZones.includes(zone.id);
                return (
                  <div
                    key={zone.id}
                    onClick={() => handleZoneToggle(zone.id)}
                    style={{
                      display: 'flex',
                      alignItems: 'flex-start',
                      gap: '10px',
                      padding: '10px 12px',
                      borderRadius: 'var(--radius-md)',
                      border: checked ? '1.5px solid rgba(245, 158, 11, 0.6)' : '1px solid var(--border-subtle)',
                      background: checked ? 'rgba(245, 158, 11, 0.08)' : 'var(--bg-surface)',
                      cursor: 'pointer',
                      userSelect: 'none',
                      transition: 'all 0.15s ease'
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      readOnly
                      style={{ marginTop: '3px', accentColor: '#f59e0b', cursor: 'pointer' }}
                    />
                    <div>
                      <span style={{ fontSize: '12.5px', fontWeight: '700', color: 'var(--text-primary)', display: 'block' }}>
                        {zone.label}
                      </span>
                      <span style={{ fontSize: '11px', color: 'var(--text-secondary)', display: 'block', marginTop: '2px' }}>
                        {zone.desc}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Switch de Publicación Inmediata */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '10px 12px',
              borderRadius: 'var(--radius-md)',
              background: 'var(--bg-surface)',
              border: '1px solid var(--border-subtle)'
            }}
          >
            <div>
              <span style={{ fontSize: '12px', fontWeight: '700', color: 'var(--text-primary)', display: 'block' }}>
                Tarifa Activa y Visible
              </span>
              <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                Disponible para asignación y nuevas altas
              </span>
            </div>
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              style={{ width: '18px', height: '18px', accentColor: '#f59e0b', cursor: 'pointer' }}
            />
          </div>

          {/* Botones de Pie */}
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
              disabled={saving}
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
              disabled={saving}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '9px 20px',
                borderRadius: 'var(--radius-md)',
                background: '#f59e0b',
                border: 'none',
                color: '#000000',
                fontSize: '12px',
                fontWeight: '800',
                cursor: 'pointer',
                boxShadow: '0 4px 14px rgba(245, 158, 11, 0.3)',
                opacity: saving ? 0.6 : 1
              }}
            >
              <Save size={14} />
              <span>{saving ? 'Guardando...' : planToEdit ? 'Actualizar Tarifa' : 'Crear Tarifa'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
