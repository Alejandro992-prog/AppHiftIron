import React, { useState } from 'react';
import { 
  X, 
  ShieldCheck, 
  Download, 
  Trash2, 
  Lock, 
  Check, 
  Activity, 
  Users,
  KeyRound,
  CheckCircle2,
  AlertCircle,
  Eye,
  EyeOff
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

export default function PrivacyAndDataModal({ isOpen, onClose }) {
  const { 
    currentUser, 
    getUserConsents, 
    updateConsent, 
    exportUserData, 
    deleteUserAccount,
    updateUserPassword 
  } = useAuth();

  const [activeTab, setActiveTab] = useState('consents'); // 'consents' | 'rights' | 'security' | 'policy'
  const [exportSuccess, setExportSuccess] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [deleteText, setDeleteText] = useState('');
  const [deleteError, setDeleteError] = useState(null);

  // Estados de cambio de contraseña
  const [changePassword, setChangePassword] = useState('');
  const [confirmChangePassword, setConfirmChangePassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [passwordMsg, setPasswordMsg] = useState(null);
  const [isUpdatingPassword, setIsUpdatingPassword] = useState(false);

  if (!isOpen || !currentUser) return null;

  const consents = getUserConsents(currentUser.id);

  const handleExport = () => {
    const ok = exportUserData(currentUser.id);
    if (ok) {
      setExportSuccess(true);
      setTimeout(() => setExportSuccess(false), 4000);
    }
  };

  const handleDeleteAccount = async () => {
    if (currentUser?.isPreviewMode) {
      setDeleteError('No puedes eliminar la cuenta de un alumno mientras estás en modo vista previa.');
      return;
    }
    if (deleteText.trim().toUpperCase() !== 'ELIMINAR') {
      setDeleteError('Por favor, escribe exactamente "ELIMINAR" para confirmar la supresión definitiva.');
      return;
    }
    setDeleteError(null);
    await deleteUserAccount(currentUser.id);
    onClose();
  };

  const handlePasswordChangeSubmit = async (e) => {
    e.preventDefault();
    if (changePassword.length < 6) {
      setPasswordMsg({ type: 'error', text: 'La contraseña debe contener al menos 6 caracteres.' });
      return;
    }
    if (changePassword !== confirmChangePassword) {
      setPasswordMsg({ type: 'error', text: 'Las contraseñas no coinciden.' });
      return;
    }

    setIsUpdatingPassword(true);
    setPasswordMsg(null);
    try {
      const res = await updateUserPassword(changePassword);
      if (res.success) {
        setPasswordMsg({ type: 'success', text: '¡Contraseña actualizada con éxito!' });
        setChangePassword('');
        setConfirmChangePassword('');
      } else {
        setPasswordMsg({ type: 'error', text: res.error || 'No se pudo actualizar la contraseña.' });
      }
    } catch {
      setPasswordMsg({ type: 'error', text: 'Error al conectar con el servidor.' });
    } finally {
      setIsUpdatingPassword(false);
    }
  };

  return (
    <div 
      className="modal-overlay animate-fade-in"
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(5, 5, 10, 0.90)',
        backdropFilter: 'blur(10px)',
        WebkitBackdropFilter: 'blur(10px)',
        zIndex: 120,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px'
      }}
    >
      <div 
        className="modal-content animate-scale-up"
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: '520px',
          maxHeight: '92vh',
          background: 'radial-gradient(circle at 50% 0%, #1e1333 0%, #0d0d14 100%)',
          borderRadius: '24px',
          border: '1.5px solid rgba(168, 85, 247, 0.4)',
          overflowY: 'auto',
          padding: '22px 20px',
          display: 'flex',
          flexDirection: 'column',
          gap: '16px',
          boxShadow: '0 25px 50px rgba(0, 0, 0, 0.9)'
        }}
      >
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div style={{
              width: '40px',
              height: '40px',
              borderRadius: '12px',
              background: 'linear-gradient(135deg, rgba(168, 85, 247, 0.3) 0%, rgba(255, 45, 120, 0.3) 100%)',
              border: '1px solid rgba(168, 85, 247, 0.4)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--brand-lilac-light)'
            }}>
              <ShieldCheck size={22} />
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <span style={{
                  fontSize: '9.5px',
                  fontWeight: '800',
                  color: '#22c55e',
                  background: 'rgba(34, 197, 94, 0.15)',
                  padding: '2px 7px',
                  borderRadius: 'var(--radius-full)',
                  letterSpacing: '0.5px'
                }}>
                  RGPD & LOPDGDD ESPAÑA
                </span>
              </div>
              <h2 style={{ fontSize: '16.5px', fontWeight: '900', color: '#ffffff', margin: '2px 0 0 0' }}>
                Privacidad y Tus Datos
              </h2>
            </div>
          </div>

          <button 
            onClick={onClose}
            style={{
              width: '32px',
              height: '32px',
              borderRadius: '50%',
              background: 'rgba(255, 255, 255, 0.08)',
              border: 'none',
              color: 'var(--text-muted)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer'
            }}
          >
            <X size={17} />
          </button>
        </div>

        {/* Tab Navigation */}
        <div style={{
          display: 'flex',
          gap: '6px',
          background: 'rgba(255, 255, 255, 0.04)',
          padding: '4px',
          borderRadius: 'var(--radius-md)',
          border: '1px solid var(--border-subtle)'
        }}>
          <button
            onClick={() => setActiveTab('consents')}
            style={{
              flex: 1,
              padding: '8px 10px',
              borderRadius: 'var(--radius-sm)',
              border: 'none',
              fontSize: '11.5px',
              fontWeight: activeTab === 'consents' ? '800' : '600',
              background: activeTab === 'consents' ? 'var(--brand-gradient)' : 'transparent',
              color: '#ffffff',
              cursor: 'pointer',
              transition: 'all 0.2s'
            }}
          >
            Consentimientos
          </button>
          <button
            onClick={() => setActiveTab('rights')}
            style={{
              flex: 1,
              padding: '8px 8px',
              borderRadius: 'var(--radius-sm)',
              border: 'none',
              fontSize: '11px',
              fontWeight: activeTab === 'rights' ? '800' : '600',
              background: activeTab === 'rights' ? 'var(--brand-gradient)' : 'transparent',
              color: '#ffffff',
              cursor: 'pointer',
              transition: 'all 0.2s',
              whiteSpace: 'nowrap'
            }}
          >
            Tus Derechos
          </button>
          <button
            onClick={() => setActiveTab('security')}
            style={{
              flex: 1,
              padding: '8px 8px',
              borderRadius: 'var(--radius-sm)',
              border: 'none',
              fontSize: '11px',
              fontWeight: activeTab === 'security' ? '800' : '600',
              background: activeTab === 'security' ? 'var(--brand-gradient)' : 'transparent',
              color: '#ffffff',
              cursor: 'pointer',
              transition: 'all 0.2s',
              whiteSpace: 'nowrap'
            }}
          >
            Seguridad & Clave
          </button>
          <button
            onClick={() => setActiveTab('policy')}
            style={{
              flex: 1,
              padding: '8px 8px',
              borderRadius: 'var(--radius-sm)',
              border: 'none',
              fontSize: '11px',
              fontWeight: activeTab === 'policy' ? '800' : '600',
              background: activeTab === 'policy' ? 'var(--brand-gradient)' : 'transparent',
              color: '#ffffff',
              cursor: 'pointer',
              transition: 'all 0.2s',
              whiteSpace: 'nowrap'
            }}
          >
            Aviso Legal
          </button>
        </div>

        {/* TAB 1: GESTIÓN DE CONSENTIMIENTOS */}
        {activeTab === 'consents' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <p style={{ fontSize: '12px', color: 'var(--text-secondary)', lineHeight: '1.45', margin: 0 }}>
              Controla qué datos permites tratar en la app. Puedes modificar o revocar cada consentimiento en cualquier momento.
            </p>

            {/* Consentimiento 1: Datos de Salud y Readiness */}
            <div style={{
              background: 'rgba(255, 255, 255, 0.03)',
              border: '1px solid var(--border-subtle)',
              borderRadius: 'var(--radius-md)',
              padding: '14px',
              display: 'flex',
              flexDirection: 'column',
              gap: '10px'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '9px' }}>
                  <Activity size={18} color="var(--brand-pink)" />
                  <div>
                    <span style={{ fontSize: '13px', fontWeight: '800', color: '#ffffff', display: 'block' }}>
                      Datos de Salud y Bienestar (Readiness)
                    </span>
                    <span style={{ fontSize: '10.5px', color: 'var(--brand-pink)' }}>
                      Categoría Especial (Art. 9 RGPD)
                    </span>
                  </div>
                </div>

                {/* Switch */}
                <input
                  type="checkbox"
                  checked={!!consents.health_readiness}
                  onChange={(e) => updateConsent('health_readiness', e.target.checked)}
                  style={{
                    width: '20px',
                    height: '20px',
                    accentColor: 'var(--brand-pink)',
                    cursor: 'pointer'
                  }}
                />
              </div>
              <p style={{ fontSize: '11.5px', color: 'var(--text-muted)', margin: 0, lineHeight: '1.4' }}>
                Permite registrar sueño, dolor muscular y fatiga para que tu Head Coach adapte tus cargas de entrenamiento y evite lesiones.
              </p>
            </div>

            {/* Consentimiento 2: Pizarra Pública y Leaderboard */}
            <div style={{
              background: 'rgba(255, 255, 255, 0.03)',
              border: '1px solid var(--border-subtle)',
              borderRadius: 'var(--radius-md)',
              padding: '14px',
              display: 'flex',
              flexDirection: 'column',
              gap: '10px'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '9px' }}>
                  <Users size={18} color="var(--brand-lilac-light)" />
                  <div>
                    <span style={{ fontSize: '13px', fontWeight: '800', color: '#ffffff', display: 'block' }}>
                      Visibilidad en Pizarra y Ranking del Box
                    </span>
                    <span style={{ fontSize: '10.5px', color: 'var(--text-muted)' }}>
                      Leaderboard Colectivo
                    </span>
                  </div>
                </div>

                <input
                  type="checkbox"
                  checked={Boolean(consents.leaderboard)}
                  onChange={(e) => updateConsent('leaderboard', e.target.checked)}
                  style={{
                    width: '20px',
                    height: '20px',
                    accentColor: 'var(--brand-lilac-light)',
                    cursor: 'pointer'
                  }}
                />
              </div>
              <p style={{ fontSize: '11.5px', color: 'var(--text-muted)', margin: 0, lineHeight: '1.4' }}>
                Si está desactivado, tus marcas en WODs solo serán visibles para ti y tus coaches, ocultándote de las pantallas compartidas del gimnasio.
              </p>
            </div>

            <div style={{
              fontSize: '11px',
              color: '#94a3b8',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              background: 'rgba(0, 0, 0, 0.3)',
              padding: '8px 12px',
              borderRadius: 'var(--radius-sm)'
            }}>
              <Lock size={13} color="#22c55e" />
              <span>Tus elecciones se registran con sello de tiempo para auditoría de cumplimiento.</span>
            </div>
          </div>
        )}

        {/* TAB 2: DERECHOS ARCO-POL (Portabilidad y Supresión) */}
        {activeTab === 'rights' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            {/* Portabilidad (Art. 20 RGPD) */}
            <div style={{
              background: 'rgba(56, 189, 248, 0.06)',
              border: '1px solid rgba(56, 189, 248, 0.25)',
              borderRadius: 'var(--radius-md)',
              padding: '14px',
              display: 'flex',
              flexDirection: 'column',
              gap: '10px'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Download size={18} color="#38bdf8" />
                <span style={{ fontSize: '13px', fontWeight: '800', color: '#ffffff' }}>
                  Derecho a la Portabilidad (Art. 20 RGPD)
                </span>
              </div>
              <p style={{ fontSize: '11.5px', color: 'var(--text-secondary)', margin: 0, lineHeight: '1.4' }}>
                Descarga un archivo estructurado en formato <strong>JSON</strong> con todo tu historial deportivo, marcas PR, registros de readiness y consentimientos.
              </p>

              <button
                onClick={handleExport}
                style={{
                  background: 'rgba(56, 189, 248, 0.15)',
                  border: '1px solid rgba(56, 189, 248, 0.4)',
                  color: '#38bdf8',
                  padding: '9px 12px',
                  borderRadius: 'var(--radius-sm)',
                  fontSize: '12px',
                  fontWeight: '800',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px',
                  cursor: 'pointer'
                }}
              >
                {exportSuccess ? <Check size={14} color="#22c55e" /> : <Download size={14} />}
                <span>{exportSuccess ? '¡Archivo Descargado!' : 'Exportar Todos Mis Datos (.JSON)'}</span>
              </button>
            </div>

            {/* Derecho al Olvido / Supresión (Art. 17 RGPD) */}
            <div style={{
              background: 'rgba(239, 68, 68, 0.06)',
              border: '1px solid rgba(239, 68, 68, 0.25)',
              borderRadius: 'var(--radius-md)',
              padding: '14px',
              display: 'flex',
              flexDirection: 'column',
              gap: '10px'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Trash2 size={18} color="#ef4444" />
                <span style={{ fontSize: '13px', fontWeight: '800', color: '#ffffff' }}>
                  Derecho de Supresión / "Al Olvido" (Art. 17 RGPD)
                </span>
              </div>
              <p style={{ fontSize: '11.5px', color: 'var(--text-secondary)', margin: 0, lineHeight: '1.4' }}>
                Solicita la eliminación y purga completa de tus datos personales, marcas y notas de bienestar en este Box.
              </p>

              {!deleteConfirmOpen ? (
                <button
                  onClick={() => setDeleteConfirmOpen(true)}
                  style={{
                    background: 'rgba(239, 68, 68, 0.12)',
                    border: '1px solid rgba(239, 68, 68, 0.35)',
                    color: '#ef4444',
                    padding: '9px 12px',
                    borderRadius: 'var(--radius-sm)',
                    fontSize: '12px',
                    fontWeight: '800',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '6px',
                    cursor: 'pointer'
                  }}
                >
                  <Trash2 size={14} />
                  <span>Solicitar Supresión Definitiva</span>
                </button>
              ) : (
                <div style={{
                  background: 'rgba(0, 0, 0, 0.4)',
                  padding: '10px',
                  borderRadius: 'var(--radius-xs)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '8px'
                }}>
                  <span style={{ fontSize: '11px', color: '#fca5a5' }}>
                    ⚠️ Esta acción purgará tu perfil deportivo y no podrá deshacerse. Escribe <strong>ELIMINAR</strong> para confirmar:
                  </span>
                  <input
                    type="text"
                    value={deleteText}
                    onChange={(e) => setDeleteText(e.target.value)}
                    placeholder="Escribe ELIMINAR"
                    style={{
                      background: 'var(--bg-secondary)',
                      border: '1px solid rgba(239, 68, 68, 0.4)',
                      borderRadius: 'var(--radius-xs)',
                      padding: '7px 10px',
                      fontSize: '12px',
                      color: '#ffffff',
                      outline: 'none'
                    }}
                  />
                  {deleteError && (
                    <span style={{ fontSize: '11px', color: '#ef4444', fontWeight: '700' }}>
                      {deleteError}
                    </span>
                  )}
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <button
                      onClick={handleDeleteAccount}
                      disabled={currentUser?.isPreviewMode}
                      style={{
                        flex: 1,
                        background: currentUser?.isPreviewMode ? '#6b7280' : '#ef4444',
                        border: 'none',
                        color: '#ffffff',
                        padding: '8px',
                        borderRadius: 'var(--radius-xs)',
                        fontSize: '12px',
                        fontWeight: '800',
                        cursor: currentUser?.isPreviewMode ? 'not-allowed' : 'pointer'
                      }}
                    >
                      Confirmar Borrado
                    </button>
                    <button
                      onClick={() => {
                        setDeleteConfirmOpen(false);
                        setDeleteText('');
                        setDeleteError(null);
                      }}
                      style={{
                        padding: '8px 12px',
                        background: 'rgba(255, 255, 255, 0.08)',
                        border: 'none',
                        color: 'var(--text-muted)',
                        borderRadius: 'var(--radius-xs)',
                        fontSize: '12px',
                        cursor: 'pointer'
                      }}
                    >
                      Cancelar
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 3: SEGURIDAD Y CAMBIO VOLUNTARIO DE CONTRASEÑA */}
        {activeTab === 'security' && (
          <form 
            onSubmit={handlePasswordChangeSubmit}
            className="animate-fade-in"
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: '14px',
              background: 'rgba(255, 255, 255, 0.03)',
              padding: '16px',
              borderRadius: 'var(--radius-md)',
              border: '1px solid var(--border-subtle)'
            }}
          >
            <div>
              <h3 style={{ fontSize: '14px', fontWeight: '800', color: '#ffffff', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <KeyRound size={17} color="var(--brand-pink)" />
                <span>Actualizar Contraseña de Acceso</span>
              </h3>
              <p style={{ fontSize: '11.5px', color: 'var(--text-secondary)', marginTop: '4px' }}>
                Tu contraseña se almacena con cifrado Bcrypt unidireccional en el servidor de Supabase Auth.
              </p>
            </div>

            {passwordMsg && (
              <div style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                padding: '10px 12px',
                borderRadius: 'var(--radius-sm)',
                background: passwordMsg.type === 'success' ? 'rgba(16, 185, 129, 0.15)' : 'var(--color-danger-bg)',
                border: passwordMsg.type === 'success' ? '1px solid rgba(16, 185, 129, 0.4)' : '1px solid rgba(239, 68, 68, 0.3)',
                color: passwordMsg.type === 'success' ? 'var(--color-success)' : 'var(--color-danger)',
                fontSize: '12px',
                fontWeight: '600'
              }}>
                {passwordMsg.type === 'success' ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
                <span>{passwordMsg.text}</span>
              </div>
            )}

            <div>
              <label style={{ fontSize: '11px', fontWeight: '700', color: 'var(--text-secondary)', display: 'block', marginBottom: '5px' }}>
                NUEVA CONTRASEÑA (mínimo 6 caracteres)
              </label>
              <div style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                background: 'var(--bg-secondary)',
                borderRadius: 'var(--radius-sm)',
                padding: '10px 12px',
                border: '1px solid var(--border-subtle)'
              }}>
                <Lock size={15} color="var(--brand-lilac-light)" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  placeholder="Escribe tu nueva contraseña"
                  value={changePassword}
                  onChange={(e) => setChangePassword(e.target.value)}
                  minLength={6}
                  required
                  style={{
                    background: 'none',
                    border: 'none',
                    outline: 'none',
                    width: '100%',
                    fontSize: '13px',
                    color: 'var(--text-primary)'
                  }}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: 0 }}
                >
                  {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </div>

            <div>
              <label style={{ fontSize: '11px', fontWeight: '700', color: 'var(--text-secondary)', display: 'block', marginBottom: '5px' }}>
                CONFIRMAR NUEVA CONTRASEÑA
              </label>
              <div style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                background: 'var(--bg-secondary)',
                borderRadius: 'var(--radius-sm)',
                padding: '10px 12px',
                border: '1px solid var(--border-subtle)'
              }}>
                <Lock size={15} color="var(--brand-lilac-light)" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  placeholder="Repite tu nueva contraseña"
                  value={confirmChangePassword}
                  onChange={(e) => setConfirmChangePassword(e.target.value)}
                  minLength={6}
                  required
                  style={{
                    background: 'none',
                    border: 'none',
                    outline: 'none',
                    width: '100%',
                    fontSize: '13px',
                    color: 'var(--text-primary)'
                  }}
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={isUpdatingPassword || changePassword.length < 6 || changePassword !== confirmChangePassword}
              className="btn-primary"
              style={{
                padding: '11px',
                fontSize: '13px',
                borderRadius: 'var(--radius-sm)',
                marginTop: '4px',
                opacity: (isUpdatingPassword || changePassword.length < 6 || changePassword !== confirmChangePassword) ? 0.6 : 1,
                cursor: (isUpdatingPassword || changePassword.length < 6 || changePassword !== confirmChangePassword) ? 'not-allowed' : 'pointer'
              }}
            >
              <span>{isUpdatingPassword ? 'Actualizando...' : 'Guardar Nueva Contraseña'}</span>
            </button>
          </form>
        )}

        {/* TAB 4: POLÍTICA INFORMATIVA DETALLADA (2ª Capa RGPD / AEPD) */}
        {activeTab === 'policy' && (
          <div style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '12px',
            fontSize: '11.5px',
            color: '#cbd5e1',
            lineHeight: '1.5',
            maxHeight: '340px',
            overflowY: 'auto',
            paddingRight: '6px'
          }}>
            <div style={{ background: 'rgba(255, 255, 255, 0.03)', padding: '10px 12px', borderRadius: 'var(--radius-sm)' }}>
              <strong style={{ color: '#ffffff', display: 'block', marginBottom: '4px' }}>
                1. Responsable del Tratamiento
              </strong>
              Hift Iron Box S.L. con NIF B-XXXXXXXX y domicilio en España. Correo de contacto del Delegado de Protección de Datos (DPO): <code>privacidad@hiftbox.com</code>.
            </div>

            <div style={{ background: 'rgba(255, 255, 255, 0.03)', padding: '10px 12px', borderRadius: 'var(--radius-sm)' }}>
              <strong style={{ color: '#ffffff', display: 'block', marginBottom: '4px' }}>
                2. Finalidad y Bases Jurídicas
              </strong>
              • <strong>Gestión deportiva y de membresías:</strong> Ejecución de contrato deportivo (Art. 6.1.b RGPD).<br/>
              • <strong>Adaptación de cargas y prevención de lesiones (Readiness):</strong> Consentimiento explícito de datos de salud (Art. 9.2.a RGPD).<br/>
              • <strong>Pizarra pública en el Box:</strong> Consentimiento libremente otorgado y revocable en cualquier momento.
            </div>

            <div style={{ background: 'rgba(255, 255, 255, 0.03)', padding: '10px 12px', borderRadius: 'var(--radius-sm)' }}>
              <strong style={{ color: '#ffffff', display: 'block', marginBottom: '4px' }}>
                3. Plazos de Conservación
              </strong>
              Tus datos deportivos y de bienestar se conservarán mientras mantengas activa tu cuenta o hasta que revoques tu consentimiento. Los datos fiscales asociados a cuotas se conservarán 4-5 años por cumplimiento tributario español (Ley General Tributaria).
            </div>

            <div style={{ background: 'rgba(255, 255, 255, 0.03)', padding: '10px 12px', borderRadius: 'var(--radius-sm)' }}>
              <strong style={{ color: '#ffffff', display: 'block', marginBottom: '4px' }}>
                4. Autoridad de Control
              </strong>
              Tienes derecho a presentar una reclamación ante la <strong>Agencia Española de Protección de Datos (AEPD)</strong> a través de su sede electrónica en <a href="https://www.aepd.es" target="_blank" rel="noreferrer" style={{ color: 'var(--brand-lilac-light)' }}>www.aepd.es</a>.
            </div>
          </div>
        )}

        {/* Footer */}
        <div style={{
          borderTop: '1px solid var(--border-subtle)',
          paddingTop: '12px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between'
        }}>
          <span style={{ fontSize: '10px', color: 'var(--text-muted)' }}>
            Usuario ID: {currentUser.id.substring(0, 14)}...
          </span>
          <button
            onClick={onClose}
            className="btn-primary"
            style={{
              padding: '8px 18px',
              fontSize: '12px',
              borderRadius: 'var(--radius-sm)'
            }}
          >
            Entendido
          </button>
        </div>
      </div>
    </div>
  );
}
