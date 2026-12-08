import React, { useState } from 'react';
import {
  Mail,
  Lock,
  AlertCircle,
  ArrowRight,
  ShieldCheck,
  CheckCircle2,
  ArrowLeft,
  Eye,
  EyeOff,
  KeyRound,
  Send,
  Monitor,
  Calendar,
  Users,
  Activity,
  FileText
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import BrandLogo from '../common/BrandLogo';

export default function CoachWebLogin({ initialView = 'login' }) {
  const {
    loginWithCredentials,
    requestPasswordReset,
    updateUserPassword,
    setIsRecoveryMode,
    logout
  } = useAuth();

  const [view, setView] = useState(initialView);
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [resetEmail, setResetEmail] = useState('');
  const [resetEmailSent, setResetEmailSent] = useState(false);

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [passwordResetCompleted, setPasswordResetCompleted] = useState(false);

  const [errorMsg, setErrorMsg] = useState(null);
  const [isLoading, setIsLoading] = useState(false);

  const handleLoginSubmit = async (e) => {
    e.preventDefault();
    if (!identifier.trim() || !password.trim()) {
      setErrorMsg('Por favor introduce tu correo de entrenador y contraseña.');
      return;
    }

    setIsLoading(true);
    setErrorMsg(null);
    try {
      const result = await loginWithCredentials(identifier, password);
      if (!result.success) {
        setErrorMsg(result.error);
      } else if (result.user && result.user.role !== 'admin') {
        await logout();
        setErrorMsg(
          'Acceso denegado: Esta versión web es exclusiva para el Head Coach. Los atletas deben acceder desde la aplicación móvil.'
        );
      }
    } catch {
      setErrorMsg('Error al conectar con el servidor de autenticación.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleForgotSubmit = async (e) => {
    e.preventDefault();
    const cleanEmail = resetEmail.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setErrorMsg('Introduce una dirección de correo válida.');
      return;
    }

    setIsLoading(true);
    setErrorMsg(null);
    try {
      const result = await requestPasswordReset(cleanEmail);
      if (result.success) {
        setResetEmailSent(true);
        setErrorMsg(null);
      } else {
        setErrorMsg(result.error || 'No se pudo enviar el correo de recuperación.');
      }
    } catch {
      setErrorMsg('Error al conectar con el servicio de autenticación.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleResetSubmit = async (e) => {
    e.preventDefault();
    if (newPassword.length < 6) {
      setErrorMsg('La nueva contraseña debe tener al menos 6 caracteres.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMsg('Las contraseñas no coinciden.');
      return;
    }

    setIsLoading(true);
    setErrorMsg(null);
    try {
      const result = await updateUserPassword(newPassword);
      if (result.success) {
        setPasswordResetCompleted(true);
        try {
          window.history.replaceState({}, '', window.location.pathname);
        } catch {}
      } else {
        setErrorMsg(result.error || 'No se pudo actualizar la contraseña.');
      }
    } catch {
      setErrorMsg('Error al actualizar la contraseña.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="coach-web-login-layout">
      {/* Left Hero Column - Desktop Branding & Features */}
      <div className="coach-web-login-hero">
        <div className="coach-web-login-hero-inner">
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <BrandLogo size="md" layout="horizontal" />
            <span className="coach-web-badge-pill">
              <Monitor size={13} />
              <span>WORKSTATION WEB PC</span>
            </span>
          </div>

          <div style={{ marginTop: '36px' }}>
            <span style={{
              fontSize: '12px',
              fontWeight: '800',
              letterSpacing: '0.08em',
              textTransform: 'uppercase',
              color: '#a78bfa'
            }}>
              ACCESO EXCLUSIVO HEAD COACH
            </span>
            <h1 style={{
              fontSize: '36px',
              fontWeight: '900',
              color: '#ffffff',
              lineHeight: 1.15,
              marginTop: '10px',
              letterSpacing: '-0.02em'
            }}>
              Centro de Mando y Programación del Box en Escritorio
            </h1>
            <p style={{
              fontSize: '15px',
              color: '#cbd5e1',
              marginTop: '14px',
              lineHeight: 1.6,
              maxWidth: '520px'
            }}>
              Diseña macrociclos, importa documentos Word y PDF, supervisa el Radar Iron Program de recuperación diaria y gestiona las cuotas y grupos de tus atletas con la comodidad del ordenador.
            </p>
          </div>

          {/* Feature Grid */}
          <div className="coach-web-login-features">
            <div className="coach-web-login-feature-card">
              <div className="coach-web-login-feature-icon" style={{ background: 'rgba(139, 92, 246, 0.2)', color: '#c4b5fd' }}>
                <Calendar size={20} />
              </div>
              <div>
                <h4>Planificador Semanal</h4>
                <p>Vista panorámica de 7 días para asignar WODs, copiar semanas y programar por alumno.</p>
              </div>
            </div>

            <div className="coach-web-login-feature-card">
              <div className="coach-web-login-feature-icon" style={{ background: 'rgba(56, 189, 248, 0.2)', color: '#7dd3fc' }}>
                <Activity size={20} />
              </div>
              <div>
                <h4>Radar Iron Program</h4>
                <p>Control en tiempo real de fatiga, sueño, PRS y alertas de molestia articular.</p>
              </div>
            </div>

            <div className="coach-web-login-feature-card">
              <div className="coach-web-login-feature-icon" style={{ background: 'rgba(34, 197, 94, 0.2)', color: '#86efac' }}>
                <FileText size={20} />
              </div>
              <div>
                <h4>Importador Word & PDF</h4>
                <p>Arrastra archivos directamente desde las carpetas de tu PC y publícalos en segundos.</p>
              </div>
            </div>

            <div className="coach-web-login-feature-card">
              <div className="coach-web-login-feature-icon" style={{ background: 'rgba(245, 158, 11, 0.2)', color: '#fcd34d' }}>
                <Users size={20} />
              </div>
              <div>
                <h4>Alumnos, Grupos y Tarifas</h4>
                <p>Tabla completa de atletas, fechas de renovación, grupos horarios e invitaciones.</p>
              </div>
            </div>
          </div>

          <div style={{
            marginTop: 'auto',
            paddingTop: '32px',
            display: 'flex',
            alignItems: 'center',
            gap: '16px',
            fontSize: '12px',
            color: '#94a3b8'
          }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <ShieldCheck size={15} color="#10b981" />
              Autenticación Criptográfica Supabase JWT
            </span>
            <span>•</span>
            <span>Cumplimiento RGPD Art. 9</span>
          </div>
        </div>
      </div>

      {/* Right Form Column */}
      <div className="coach-web-login-form-pane">
        <div className="coach-web-login-card">
          <div style={{ marginBottom: '24px' }}>
            <div style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '4px 10px',
              borderRadius: 'var(--radius-full)',
              background: 'var(--brand-purple-tint)',
              color: 'var(--brand-purple)',
              border: '1px solid var(--brand-purple-border)',
              fontSize: '11px',
              fontWeight: '800',
              marginBottom: '12px'
            }}>
              <ShieldCheck size={13} />
              <span>PORTAL EXCLUSIVO ENTRENADORES</span>
            </div>

            <h2 style={{ fontSize: '24px', fontWeight: '900', color: 'var(--text-primary)', margin: 0 }}>
              {view === 'login' && 'Iniciar Sesión — Head Coach'}
              {view === 'forgot_password' && 'Recuperar Acceso de Coach'}
              {view === 'reset_password' && 'Establecer Nueva Contraseña'}
            </h2>
            <p style={{ fontSize: '13.5px', color: 'var(--text-secondary)', marginTop: '6px' }}>
              {view === 'login' && 'Introduce tus credenciales de administrador para abrir el panel de escritorio.'}
              {view === 'forgot_password' && 'Te enviaremos un enlace seguro a tu correo para restablecer tu contraseña.'}
              {view === 'reset_password' && 'Define tu nueva clave de acceso para el panel del Box.'}
            </p>
          </div>

          {view === 'login' && (
            <form onSubmit={handleLoginSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
              {errorMsg && (
                <div style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: '10px',
                  padding: '12px 14px',
                  borderRadius: 'var(--radius-sm)',
                  background: 'rgba(239, 68, 68, 0.08)',
                  border: '1px solid rgba(239, 68, 68, 0.3)',
                  color: '#dc2626',
                  fontSize: '12.5px',
                  fontWeight: '600',
                  lineHeight: 1.4
                }}>
                  <AlertCircle size={16} style={{ flexShrink: 0, marginTop: '1px' }} />
                  <span>{errorMsg}</span>
                </div>
              )}

              <div>
                <label style={{ fontSize: '11.5px', fontWeight: '800', color: 'var(--text-secondary)', display: 'block', marginBottom: '6px' }}>
                  CORREO ELECTRÓNICO DEL COACH
                </label>
                <div style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '10px',
                  background: 'var(--bg-secondary)',
                  borderRadius: 'var(--radius-sm)',
                  padding: '12px 14px',
                  border: '1.5px solid var(--border-subtle)'
                }}>
                  <Mail size={17} color="var(--brand-purple)" />
                  <input
                    type="email"
                    placeholder="coach@tuironbox.com"
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    autoComplete="email"
                    required
                    style={{
                      background: 'transparent',
                      border: 'none',
                      outline: 'none',
                      width: '100%',
                      fontSize: '14px',
                      color: 'var(--text-primary)'
                    }}
                  />
                </div>
              </div>

              <div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px' }}>
                  <label style={{ fontSize: '11.5px', fontWeight: '800', color: 'var(--text-secondary)' }}>
                    CONTRASEÑA
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setErrorMsg(null);
                      setResetEmail(identifier);
                      setView('forgot_password');
                    }}
                    style={{
                      fontSize: '12px',
                      fontWeight: '700',
                      color: 'var(--brand-purple)',
                      background: 'none',
                      border: 'none',
                      cursor: 'pointer'
                    }}
                  >
                    ¿Olvidaste tu contraseña?
                  </button>
                </div>

                <div style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '10px',
                  background: 'var(--bg-secondary)',
                  borderRadius: 'var(--radius-sm)',
                  padding: '12px 14px',
                  border: '1.5px solid var(--border-subtle)'
                }}>
                  <Lock size={17} color="var(--brand-purple)" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    placeholder="••••••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete="current-password"
                    required
                    style={{
                      background: 'transparent',
                      border: 'none',
                      outline: 'none',
                      width: '100%',
                      fontSize: '14px',
                      color: 'var(--text-primary)'
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    style={{ color: 'var(--text-muted)', display: 'flex', alignItems: 'center' }}
                  >
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className="btn-primary"
                style={{
                  width: '100%',
                  padding: '14px',
                  fontSize: '14px',
                  fontWeight: '800',
                  borderRadius: 'var(--radius-sm)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '8px',
                  marginTop: '4px'
                }}
              >
                <span>{isLoading ? 'Verificando credenciales de Coach...' : 'Entrar al Panel Web de Escritorio'}</span>
                {!isLoading && <ArrowRight size={17} />}
              </button>
            </form>
          )}

          {view === 'forgot_password' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              {resetEmailSent ? (
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', gap: '12px', padding: '12px 0' }}>
                  <CheckCircle2 size={40} color="#10b981" />
                  <h3 style={{ fontSize: '17px', fontWeight: '800' }}>Enlace enviado</h3>
                  <p style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>
                    Revisa la bandeja de entrada de <strong>{resetEmail}</strong> para restablecer tu contraseña.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setResetEmailSent(false);
                      setView('login');
                    }}
                    className="btn-secondary"
                    style={{ width: '100%', marginTop: '8px' }}
                  >
                    Volver al Inicio de Sesión
                  </button>
                </div>
              ) : (
                <form onSubmit={handleForgotSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                  {errorMsg && (
                    <div style={{
                      padding: '10px 12px',
                      borderRadius: 'var(--radius-sm)',
                      background: 'rgba(239, 68, 68, 0.1)',
                      color: '#dc2626',
                      fontSize: '12px',
                      fontWeight: '600'
                    }}>
                      {errorMsg}
                    </div>
                  )}

                  <div>
                    <label style={{ fontSize: '11.5px', fontWeight: '800', color: 'var(--text-secondary)', display: 'block', marginBottom: '6px' }}>
                      CORREO REGISTRADO
                    </label>
                    <div style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '10px',
                      background: 'var(--bg-secondary)',
                      borderRadius: 'var(--radius-sm)',
                      padding: '12px 14px',
                      border: '1.5px solid var(--border-subtle)'
                    }}>
                      <Mail size={17} color="var(--brand-purple)" />
                      <input
                        type="email"
                        placeholder="coach@tuironbox.com"
                        value={resetEmail}
                        onChange={(e) => setResetEmail(e.target.value)}
                        required
                        style={{
                          background: 'transparent',
                          border: 'none',
                          outline: 'none',
                          width: '100%',
                          fontSize: '14px',
                          color: 'var(--text-primary)'
                        }}
                      />
                    </div>
                  </div>

                  <button type="submit" disabled={isLoading} className="btn-primary" style={{ width: '100%', padding: '13px' }}>
                    <Send size={15} />
                    <span>{isLoading ? 'Enviando...' : 'Enviar enlace de recuperación'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setErrorMsg(null);
                      setView('login');
                    }}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '6px',
                      fontSize: '13px',
                      fontWeight: '700',
                      color: 'var(--text-secondary)',
                      padding: '8px'
                    }}
                  >
                    <ArrowLeft size={15} />
                    <span>Volver al login</span>
                  </button>
                </form>
              )}
            </div>
          )}

          {view === 'reset_password' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              {passwordResetCompleted ? (
                <div style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', gap: '12px', alignItems: 'center' }}>
                  <CheckCircle2 size={42} color="#10b981" />
                  <h3 style={{ fontSize: '17px', fontWeight: '800' }}>¡Contraseña actualizada!</h3>
                  <button
                    type="button"
                    onClick={() => {
                      if (setIsRecoveryMode) setIsRecoveryMode(false);
                      setView('login');
                    }}
                    className="btn-primary"
                    style={{ width: '100%' }}
                  >
                    Continuar al Panel Web
                  </button>
                </div>
              ) : (
                <form onSubmit={handleResetSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                  {errorMsg && (
                    <div style={{ padding: '10px 12px', borderRadius: 'var(--radius-sm)', background: 'rgba(239, 68, 68, 0.1)', color: '#dc2626', fontSize: '12px' }}>
                      {errorMsg}
                    </div>
                  )}
                  <div>
                    <label style={{ fontSize: '11.5px', fontWeight: '800', color: 'var(--text-secondary)', display: 'block', marginBottom: '6px' }}>
                      NUEVA CONTRASEÑA
                    </label>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', background: 'var(--bg-secondary)', borderRadius: 'var(--radius-sm)', padding: '12px 14px', border: '1.5px solid var(--border-subtle)' }}>
                      <KeyRound size={16} color="var(--brand-purple)" />
                      <input
                        type={showNewPassword ? 'text' : 'password'}
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="Mínimo 6 caracteres"
                        required
                        style={{ background: 'transparent', border: 'none', outline: 'none', width: '100%', fontSize: '14px' }}
                      />
                      <button type="button" onClick={() => setShowNewPassword(!showNewPassword)}>
                        {showNewPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                      </button>
                    </div>
                  </div>
                  <div>
                    <label style={{ fontSize: '11.5px', fontWeight: '800', color: 'var(--text-secondary)', display: 'block', marginBottom: '6px' }}>
                      CONFIRMAR CONTRASEÑA
                    </label>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', background: 'var(--bg-secondary)', borderRadius: 'var(--radius-sm)', padding: '12px 14px', border: '1.5px solid var(--border-subtle)' }}>
                      <Lock size={16} color="var(--brand-purple)" />
                      <input
                        type={showNewPassword ? 'text' : 'password'}
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Repite la contraseña"
                        required
                        style={{ background: 'transparent', border: 'none', outline: 'none', width: '100%', fontSize: '14px' }}
                      />
                    </div>
                  </div>
                  <button type="submit" disabled={isLoading} className="btn-primary" style={{ width: '100%', padding: '13px' }}>
                    {isLoading ? 'Guardando...' : 'Guardar Contraseña'}
                  </button>
                </form>
              )}
            </div>
          )}

          <div style={{
            marginTop: '24px',
            paddingTop: '16px',
            borderTop: '1px solid var(--border-subtle)',
            fontSize: '12px',
            color: 'var(--text-muted)',
            textAlign: 'center'
          }}>
            🔒 Acceso restringido a cuentas con rol <strong>Head Coach / Admin</strong>.
          </div>
        </div>
      </div>
    </div>
  );
}

