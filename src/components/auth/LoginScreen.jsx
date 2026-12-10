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
  Sparkles,
  UserPlus,
  Phone,
  Dumbbell,
  Flame
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import BrandLogo from '../common/BrandLogo';
import InstallAppCard from '../common/InstallAppCard';
import confetti from 'canvas-confetti';

export default function LoginScreen({ initialView = 'login' }) {
  const { 
    loginWithCredentials, 
    registerGymTrial,
    requestPasswordReset, 
    updateUserPassword, 
    setIsRecoveryMode 
  } = useAuth();

  // 'login' | 'register_gym' | 'forgot_password' | 'reset_password'
  const [view, setView] = useState(initialView);

  // Estados de Registro Gimnasio (Trial 15 días)
  const [gymName, setGymName] = useState('');
  const [gymEmail, setGymEmail] = useState('');
  const [gymPhone, setGymPhone] = useState('');
  const [gymPassword, setGymPassword] = useState('');
  const [gymExperience, setGymExperience] = useState('Principiante (< 1 año)');
  const [gymAcceptTerms, setGymAcceptTerms] = useState(false);
  const [gymHealthConsent, setGymHealthConsent] = useState(false);
  const [gymEmailConfirmPending, setGymEmailConfirmPending] = useState(false);

  // Estados de Login
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Estados de "Olvidé mi contraseña"
  const [resetEmail, setResetEmail] = useState('');
  const [resetEmailSent, setResetEmailSent] = useState(false);

  // Estados de "Nueva Contraseña" (enlace de recuperación)
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [passwordResetCompleted, setPasswordResetCompleted] = useState(false);

  // Feedback UI
  const [errorMsg, setErrorMsg] = useState(null);
  const [isLoading, setIsLoading] = useState(false);

  // 1. Submit de Inicio de Sesión
  const handleLoginSubmit = async (e) => {
    e.preventDefault();
    if (!identifier.trim() || !password.trim()) {
      setErrorMsg('Por favor completa todos los campos.');
      return;
    }

    setIsLoading(true);
    setErrorMsg(null);
    try {
      const result = await loginWithCredentials(identifier, password);
      if (!result.success) {
        setErrorMsg(result.error);
      }
    } catch {
      setErrorMsg('Error al conectar con el servidor.');
    } finally {
      setIsLoading(false);
    }
  };

  // 2. Submit de Solicitud de Recuperación por Correo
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

  // 3. Submit de Nueva Contraseña (tras pulsar el enlace del email)
  const handleResetSubmit = async (e) => {
    e.preventDefault();
    if (newPassword.length < 6) {
      setErrorMsg('La nueva contraseña debe tener al menos 6 caracteres.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMsg('Las contraseñas no coinciden. Verifícalas.');
      return;
    }

    setIsLoading(true);
    setErrorMsg(null);
    try {
      const result = await updateUserPassword(newPassword);
      if (result.success) {
        setPasswordResetCompleted(true);
        try {
          confetti({
            particleCount: 90,
            spread: 70,
            origin: { y: 0.6 }
          });
        } catch {}
        // Limpiar hash de recuperación de la URL
        try {
          window.history.replaceState({}, '', window.location.pathname);
        } catch {}
      } else {
        setErrorMsg(result.error || 'No se pudo actualizar la contraseña.');
      }
    } catch {
      setErrorMsg('Error al conectar con el servidor para actualizar la contraseña.');
    } finally {
      setIsLoading(false);
    }
  };

  // 4. Registro público en Gimnasio (Trial automático de 15 días)
  const handleGymRegisterSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg(null);
    setIsLoading(true);
    try {
      const res = await registerGymTrial({
        name: gymName,
        email: gymEmail,
        phone: gymPhone,
        password: gymPassword,
        experience: gymExperience,
        focus: 'Hipertrofia & Fuerza',
        acceptTerms: gymAcceptTerms,
        healthReadinessConsent: gymHealthConsent
      });
      if (res.success) {
        try {
          confetti({ particleCount: 80, spread: 65, origin: { y: 0.6 } });
        } catch {}
        if (res.requiresEmailConfirmation) {
          setGymEmailConfirmPending(true);
        }
      } else {
        setErrorMsg(res.error || 'No se pudo crear tu cuenta de Gimnasio.');
      }
    } catch {
      setErrorMsg('Error al conectar con el servicio de registro.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="app-viewport-wrapper">
      <div className="mobile-app-container" style={{
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'center',
        alignItems: 'center',
        padding: '24px 20px',
        minHeight: '100dvh'
      }}>
        <div style={{
          width: '100%',
          maxWidth: '380px',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: '22px'
        }}>
          {/* Logo & Header */}
          <div style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            textAlign: 'center',
            gap: '10px'
          }}>
            <BrandLogo size="lg" layout="vertical" />
            <div style={{ marginTop: '4px' }}>
              <h1 style={{ fontSize: '18px', fontWeight: '900', color: 'var(--text-primary)', letterSpacing: '-0.01em' }}>
                {view === 'login' && 'Acceso a la App'}
                {view === 'register_gym' && 'Alta Gimnasio · 15 Días Gratis'}
                {view === 'forgot_password' && 'Recuperar Contraseña'}
                {view === 'reset_password' && 'Crea tu Nueva Contraseña'}
              </h1>
              <p style={{ fontSize: '12.5px', color: 'var(--text-secondary)', marginTop: '4px', lineHeight: 1.45 }}>
                {view === 'login' && 'Introduce tus credenciales para entrar a tu entorno (Competidores o Gimnasio).'}
                {view === 'register_gym' && 'Regístrate en Gimnasio con 15 días de prueba gratuita antes de activar tu cuota.'}
                {view === 'forgot_password' && 'Te enviaremos un enlace oficial a tu correo para restablecer tu clave.'}
                {view === 'reset_password' && 'Establece una contraseña segura para tu cuenta de atleta o coach.'}
              </p>
            </div>
          </div>

          {(view === 'login' || view === 'register_gym') && (
            <div style={{
              width: '100%',
              display: 'grid',
              gridTemplateColumns: '1fr 1fr',
              gap: '4px',
              background: '#f1f5f9',
              padding: '4px',
              borderRadius: '14px',
              border: '1px solid var(--border-subtle)'
            }}>
              <button
                type="button"
                onClick={() => {
                  setErrorMsg(null);
                  setGymEmailConfirmPending(false);
                  setView('login');
                }}
                style={{
                  padding: '9px 8px',
                  borderRadius: '10px',
                  fontSize: '12px',
                  fontWeight: '800',
                  background: view === 'login' ? '#ffffff' : 'transparent',
                  color: view === 'login' ? '#7028D8' : 'var(--text-secondary)',
                  boxShadow: view === 'login' ? '0 2px 8px rgba(15,23,42,0.06)' : 'none',
                  cursor: 'pointer'
                }}
              >
                Iniciar Sesión
              </button>
              <button
                type="button"
                onClick={() => {
                  setErrorMsg(null);
                  setGymEmailConfirmPending(false);
                  setView('register_gym');
                }}
                style={{
                  padding: '9px 8px',
                  borderRadius: '10px',
                  fontSize: '12px',
                  fontWeight: '800',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '5px',
                  background: view === 'register_gym' ? '#7028D8' : 'transparent',
                  color: view === 'register_gym' ? '#ffffff' : 'var(--text-secondary)',
                  boxShadow: view === 'register_gym' ? '0 4px 12px rgba(112,40,216,0.24)' : 'none',
                  cursor: 'pointer'
                }}
              >
                <Dumbbell size={13} />
                <span>Gimnasio · 15d Gratis</span>
              </button>
            </div>
          )}

          {/* =====================================================================
              VISTA 1: FORMULARIO DE LOGIN ESTÁNDAR
             ===================================================================== */}
          {view === 'login' && (
            <form 
              onSubmit={handleLoginSubmit}
              className="animate-fade-in"
              style={{
                width: '100%',
                background: '#ffffff',
                border: '1px solid var(--border-subtle)',
                borderRadius: '20px',
                padding: '24px 20px',
                display: 'flex',
                flexDirection: 'column',
                gap: '16px',
                boxShadow: 'var(--shadow-md)'
              }}
            >
              {/* Error Message */}
              {errorMsg && (
                <div style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  padding: '10px 12px',
                  borderRadius: 'var(--radius-sm)',
                  background: 'rgba(239, 68, 68, 0.1)',
                  border: '1px solid rgba(239, 68, 68, 0.25)',
                  color: '#dc2626',
                  fontSize: '12px',
                  fontWeight: '600'
                }}>
                  <AlertCircle size={15} style={{ flexShrink: 0 }} />
                  <span>{errorMsg}</span>
                </div>
              )}

              {/* Email */}
              <div>
                <label style={{ fontSize: '11px', fontWeight: '800', color: 'var(--text-secondary)', display: 'block', marginBottom: '6px' }}>
                  CORREO ELECTRÓNICO
                </label>
                <div style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '10px',
                  background: '#ffffff',
                  borderRadius: 'var(--radius-sm)',
                  padding: '11px 14px',
                  border: '1.5px solid var(--border-subtle)'
                }}>
                  <Mail size={16} color="var(--brand-purple)" />
                  <input
                    type="email"
                    placeholder="ej: atleta@ejemplo.com"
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
                      color: 'var(--text-primary)',
                      caretColor: 'var(--brand-purple)'
                    }}
                  />
                </div>
              </div>

              {/* Password */}
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                  <label style={{ fontSize: '11px', fontWeight: '800', color: 'var(--text-secondary)' }}>
                    CONTRASEÑA
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setErrorMsg(null);
                      setResetEmail(identifier || '');
                      setView('forgot_password');
                    }}
                    style={{
                      fontSize: '11px',
                      fontWeight: '700',
                      color: 'var(--brand-purple)',
                      background: 'none',
                      border: 'none',
                      cursor: 'pointer',
                      padding: 0
                    }}
                  >
                    ¿Olvidaste tu contraseña?
                  </button>
                </div>
                <div style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '10px',
                  background: '#ffffff',
                  borderRadius: 'var(--radius-sm)',
                  padding: '11px 14px',
                  border: '1.5px solid var(--border-subtle)'
                }}>
                  <Lock size={16} color="var(--brand-purple)" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    placeholder="Tu contraseña"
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
                      color: 'var(--text-primary)',
                      caretColor: 'var(--brand-purple)'
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    style={{
                      background: 'none',
                      border: 'none',
                      color: 'var(--text-muted)',
                      cursor: 'pointer',
                      padding: 0,
                      display: 'flex',
                      alignItems: 'center'
                    }}
                    title={showPassword ? 'Ocultar contraseña' : 'Ver contraseña'}
                  >
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              {/* Submit Button */}
              <button
                type="submit"
                disabled={isLoading}
                className="btn-primary"
                style={{
                  width: '100%',
                  padding: '13px',
                  fontSize: '13.5px',
                  borderRadius: 'var(--radius-sm)',
                  marginTop: '4px',
                  opacity: isLoading ? 0.7 : 1,
                  cursor: isLoading ? 'not-allowed' : 'pointer'
                }}
              >
                <span>{isLoading ? 'Verificando credenciales...' : 'Iniciar Sesión'}</span>
                <ArrowRight size={16} />
              </button>

              <div style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                padding: '9px 12px',
                borderRadius: '10px',
                background: '#f5f3ff',
                border: '1px solid #ddd6fe',
                fontSize: '11px',
                color: '#4c1d95',
                lineHeight: 1.35
              }}>
                <Flame size={15} color="#7028D8" style={{ flexShrink: 0 }} />
                <span>
                  <strong>Competidores:</strong> El acceso inicial se activa mediante el enlace enviado a tu correo por el administrador.
                </span>
              </div>
            </form>
          )}

          {/* =====================================================================
              VISTA 1B: REGISTRO PÚBLICO GIMNASIO (15 DÍAS DE PRUEBA)
             ===================================================================== */}
          {view === 'register_gym' && (
            <div
              className="animate-fade-in"
              style={{
                width: '100%',
                background: '#ffffff',
                border: '1px solid var(--border-subtle)',
                borderRadius: '20px',
                padding: '22px 18px',
                boxShadow: 'var(--shadow-md)'
              }}
            >
              {gymEmailConfirmPending ? (
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', gap: '12px' }}>
                  <div style={{
                    width: '48px',
                    height: '48px',
                    borderRadius: '50%',
                    background: '#f3eeff',
                    color: '#7028D8',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center'
                  }}>
                    <CheckCircle2 size={24} />
                  </div>
                  <h3 style={{ fontSize: '15.5px', fontWeight: '900', color: '#09090b', margin: 0 }}>
                    ¡Cuenta de Gimnasio creada!
                  </h3>
                  <p style={{ fontSize: '12.5px', color: 'var(--text-secondary)', margin: 0, lineHeight: 1.45 }}>
                    Confirma el correo que enviamos a <strong>{gymEmail}</strong> para activar tus <strong>15 días de prueba gratuita</strong>.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setGymEmailConfirmPending(false);
                      setView('login');
                    }}
                    className="btn-primary"
                    style={{ width: '100%', padding: '11px', fontSize: '13px' }}
                  >
                    Ir a Iniciar Sesión
                  </button>
                </div>
              ) : (
                <form onSubmit={handleGymRegisterSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  {errorMsg && (
                    <div style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                      padding: '10px 12px',
                      borderRadius: 'var(--radius-sm)',
                      background: 'rgba(239, 68, 68, 0.1)',
                      border: '1px solid rgba(239, 68, 68, 0.25)',
                      color: '#dc2626',
                      fontSize: '12px',
                      fontWeight: '600'
                    }}>
                      <AlertCircle size={15} style={{ flexShrink: 0 }} />
                      <span>{errorMsg}</span>
                    </div>
                  )}

                  <div>
                    <label style={{ fontSize: '11px', fontWeight: '800', color: 'var(--text-secondary)', display: 'block', marginBottom: '5px' }}>
                      NOMBRE Y APELLIDOS *
                    </label>
                    <input
                      type="text"
                      value={gymName}
                      onChange={(e) => setGymName(e.target.value)}
                      placeholder="Ej: Marcos Ruiz"
                      required
                      minLength={2}
                      style={{
                        width: '100%',
                        padding: '10px 12px',
                        borderRadius: 'var(--radius-sm)',
                        border: '1.5px solid var(--border-subtle)',
                        fontSize: '13.5px'
                      }}
                    />
                  </div>

                  <div>
                    <label style={{ fontSize: '11px', fontWeight: '800', color: 'var(--text-secondary)', display: 'block', marginBottom: '5px' }}>
                      CORREO ELECTRÓNICO *
                    </label>
                    <div style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                      padding: '10px 12px',
                      borderRadius: 'var(--radius-sm)',
                      border: '1.5px solid var(--border-subtle)'
                    }}>
                      <Mail size={15} color="#7028D8" />
                      <input
                        type="email"
                        value={gymEmail}
                        onChange={(e) => setGymEmail(e.target.value)}
                        placeholder="tu@correo.com"
                        required
                        style={{ border: 'none', outline: 'none', width: '100%', fontSize: '13.5px' }}
                      />
                    </div>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                    <div>
                      <label style={{ fontSize: '11px', fontWeight: '800', color: 'var(--text-secondary)', display: 'block', marginBottom: '5px' }}>
                        TELÉFONO *
                      </label>
                      <div style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '6px',
                        padding: '9px 10px',
                        borderRadius: 'var(--radius-sm)',
                        border: '1.5px solid var(--border-subtle)'
                      }}>
                        <Phone size={14} color="#7028D8" />
                        <input
                          type="tel"
                          value={gymPhone}
                          onChange={(e) => setGymPhone(e.target.value)}
                          placeholder="600 000 000"
                          required
                          minLength={6}
                          style={{ border: 'none', outline: 'none', width: '100%', fontSize: '13px' }}
                        />
                      </div>
                    </div>

                    <div>
                      <label style={{ fontSize: '11px', fontWeight: '800', color: 'var(--text-secondary)', display: 'block', marginBottom: '5px' }}>
                        NIVEL GIMNASIO
                      </label>
                      <select
                        value={gymExperience}
                        onChange={(e) => setGymExperience(e.target.value)}
                        style={{
                          width: '100%',
                          padding: '9px 8px',
                          borderRadius: 'var(--radius-sm)',
                          border: '1.5px solid var(--border-subtle)',
                          fontSize: '12.5px'
                        }}
                      >
                        <option value="Principiante (< 1 año)">Principiante</option>
                        <option value="Intermedio (1-3 años)">Intermedio</option>
                        <option value="Avanzado (> 3 años)">Avanzado</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label style={{ fontSize: '11px', fontWeight: '800', color: 'var(--text-secondary)', display: 'block', marginBottom: '5px' }}>
                      CONTRASEÑA (MÍN. 8 CARACTERES) *
                    </label>
                    <div style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                      padding: '10px 12px',
                      borderRadius: 'var(--radius-sm)',
                      border: '1.5px solid var(--border-subtle)'
                    }}>
                      <Lock size={15} color="#7028D8" />
                      <input
                        type={showPassword ? 'text' : 'password'}
                        value={gymPassword}
                        onChange={(e) => setGymPassword(e.target.value)}
                        placeholder="Mínimo 8 caracteres"
                        required
                        minLength={8}
                        maxLength={128}
                        style={{ border: 'none', outline: 'none', width: '100%', fontSize: '13.5px' }}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(v => !v)}
                        style={{ color: 'var(--text-muted)', display: 'flex' }}
                      >
                        {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                      </button>
                    </div>
                  </div>

                  <label style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', fontSize: '11px', color: 'var(--text-secondary)', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={gymAcceptTerms}
                      onChange={(e) => setGymAcceptTerms(e.target.checked)}
                      style={{ marginTop: '2px', accentColor: '#7028D8' }}
                    />
                    <span>Acepto la política de privacidad y el inicio de la prueba gratuita de 15 días en Gimnasio. *</span>
                  </label>

                  <label style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', fontSize: '10.5px', color: 'var(--text-muted)', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={gymHealthConsent}
                      onChange={(e) => setGymHealthConsent(e.target.checked)}
                      style={{ marginTop: '2px', accentColor: '#7028D8' }}
                    />
                    <span>Consiento guardar mis registros opcionales de bienestar/molestias (Art. 9 RGPD).</span>
                  </label>

                  <button
                    type="submit"
                    disabled={isLoading}
                    className="btn-primary"
                    style={{
                      width: '100%',
                      padding: '13px',
                      fontSize: '13.5px',
                      borderRadius: 'var(--radius-sm)',
                      opacity: isLoading ? 0.7 : 1
                    }}
                  >
                    <UserPlus size={16} />
                    <span>{isLoading ? 'Creando prueba de 15 días...' : 'Empezar Prueba Gratis 15 Días'}</span>
                  </button>
                </form>
              )}
            </div>
          )}

          {/* =====================================================================
              VISTA 2: FORMULARIO "¿OLVIDASTE TU CONTRASEÑA?"
             ===================================================================== */}
          {view === 'forgot_password' && (
            <div 
              className="animate-fade-in"
              style={{
                width: '100%',
                background: 'var(--bg-secondary)',
                border: '1px solid var(--border-subtle)',
                borderRadius: 'var(--radius-lg)',
                padding: '22px 18px',
                display: 'flex',
                flexDirection: 'column',
                gap: '14px',
                boxShadow: 'var(--shadow-md)'
              }}
            >
              {resetEmailSent ? (
                /* Estado enviado con éxito */
                <div style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  textAlign: 'center',
                  gap: '12px',
                  padding: '8px 0'
                }}>
                  <div style={{
                    width: '48px',
                    height: '48px',
                    borderRadius: '50%',
                    background: 'rgba(16, 185, 129, 0.15)',
                    border: '1px solid rgba(16, 185, 129, 0.4)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: 'var(--color-success)'
                  }}>
                    <CheckCircle2 size={24} />
                  </div>
                  <div>
                    <h3 style={{ fontSize: '15px', fontWeight: '800', color: 'var(--text-primary)' }}>
                      ¡Correo de recuperación enviado!
                    </h3>
                    <p style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '6px', lineHeight: 1.45 }}>
                      Hemos enviado un enlace a <strong style={{ color: 'var(--text-primary)' }}>{resetEmail}</strong>. 
                      Pulsa en el enlace que has recibido para crear tu nueva contraseña.
                    </p>
                    <p style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '8px' }}>
                      (Si no lo ves en unos instantes, revisa tu carpeta de Spam o Correo no deseado).
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setResetEmailSent(false);
                      setErrorMsg(null);
                      setView('login');
                    }}
                    className="btn-secondary"
                    style={{
                      width: '100%',
                      marginTop: '6px',
                      padding: '11px',
                      fontSize: '13px'
                    }}
                  >
                    <ArrowLeft size={15} />
                    <span>Volver al inicio de sesión</span>
                  </button>
                </div>
              ) : (
                /* Formulario para ingresar email */
                <form onSubmit={handleForgotSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                  {errorMsg && (
                    <div style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                      padding: '10px 12px',
                      borderRadius: 'var(--radius-sm)',
                      background: 'var(--color-danger-bg)',
                      border: '1px solid rgba(239, 68, 68, 0.3)',
                      color: 'var(--color-danger)',
                      fontSize: '12px',
                      fontWeight: '600'
                    }}>
                      <AlertCircle size={15} style={{ flexShrink: 0 }} />
                      <span>{errorMsg}</span>
                    </div>
                  )}

                  <div>
                    <label style={{ fontSize: '11px', fontWeight: '800', color: 'var(--text-secondary)', display: 'block', marginBottom: '6px' }}>
                      TU CORREO ELECTRÓNICO
                    </label>
                    <div style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '10px',
                      background: '#ffffff',
                      borderRadius: 'var(--radius-sm)',
                      padding: '11px 14px',
                      border: '1.5px solid var(--border-subtle)'
                    }}>
                      <Mail size={16} color="var(--brand-purple)" />
                      <input
                        type="email"
                        placeholder="atleta@ejemplo.com"
                        value={resetEmail}
                        onChange={(e) => setResetEmail(e.target.value)}
                        autoComplete="email"
                        required
                        autoFocus
                        style={{
                          background: 'transparent',
                          border: 'none',
                          outline: 'none',
                          width: '100%',
                          fontSize: '14px',
                          color: 'var(--text-primary)',
                          caretColor: 'var(--brand-purple)'
                        }}
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={isLoading}
                    className="btn-primary"
                    style={{
                      width: '100%',
                      padding: '13px',
                      fontSize: '13.5px',
                      borderRadius: 'var(--radius-sm)',
                      marginTop: '4px',
                      opacity: isLoading ? 0.7 : 1,
                      cursor: isLoading ? 'not-allowed' : 'pointer'
                    }}
                  >
                    <span>{isLoading ? 'Enviando enlace...' : 'Enviar Enlace de Recuperación'}</span>
                    <Send size={15} />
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
                      fontSize: '12px',
                      fontWeight: '700',
                      color: 'var(--text-secondary)',
                      background: 'none',
                      border: 'none',
                      cursor: 'pointer',
                      padding: '6px'
                    }}
                  >
                    <ArrowLeft size={14} />
                    <span>Volver a Iniciar Sesión</span>
                  </button>
                </form>
              )}
            </div>
          )}

          {/* =====================================================================
              VISTA 3: CREAR NUEVA CONTRASEÑA (Vía Enlace de Supabase)
             ===================================================================== */}
          {view === 'reset_password' && (
            <div 
              className="animate-fade-in"
              style={{
                width: '100%',
                background: '#ffffff',
                border: '1px solid var(--border-subtle)',
                borderRadius: '20px',
                padding: '24px 20px',
                display: 'flex',
                flexDirection: 'column',
                gap: '16px',
                boxShadow: 'var(--shadow-md)'
              }}
            >
              {passwordResetCompleted ? (
                /* Éxito: contraseña actualizada */
                <div style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  textAlign: 'center',
                  gap: '14px',
                  padding: '10px 0'
                }}>
                  <div style={{
                    width: '52px',
                    height: '52px',
                    borderRadius: '50%',
                    background: 'rgba(16, 185, 129, 0.15)',
                    border: '1px solid rgba(16, 185, 129, 0.4)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: 'var(--color-success)'
                  }}>
                    <CheckCircle2 size={28} />
                  </div>
                  <div>
                    <h3 style={{ fontSize: '16px', fontWeight: '800', color: 'var(--text-primary)' }}>
                      ¡Contraseña actualizada con éxito!
                    </h3>
                    <p style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '6px', lineHeight: 1.45 }}>
                      Tu nueva clave ya está activa y protegida con cifrado en Supabase.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setIsRecoveryMode(false);
                      setView('login');
                      window.location.reload();
                    }}
                    className="btn-primary"
                    style={{
                      width: '100%',
                      padding: '12px',
                      fontSize: '13.5px',
                      marginTop: '4px'
                    }}
                  >
                    <span>Entrar a la Aplicación</span>
                    <Sparkles size={16} />
                  </button>
                </div>
              ) : (
                /* Formulario de nueva contraseña */
                <form onSubmit={handleResetSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                  {errorMsg && (
                    <div style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                      padding: '10px 12px',
                      borderRadius: 'var(--radius-sm)',
                      background: 'rgba(239, 68, 68, 0.1)',
                      border: '1px solid rgba(239, 68, 68, 0.25)',
                      color: '#dc2626',
                      fontSize: '12px',
                      fontWeight: '600'
                    }}>
                      <AlertCircle size={15} style={{ flexShrink: 0 }} />
                      <span>{errorMsg}</span>
                    </div>
                  )}

                  {/* Input Nueva Contraseña */}
                  <div>
                    <label style={{ fontSize: '11px', fontWeight: '800', color: 'var(--text-secondary)', display: 'block', marginBottom: '6px' }}>
                      NUEVA CONTRASEÑA
                    </label>
                    <div style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '10px',
                      background: '#ffffff',
                      borderRadius: 'var(--radius-sm)',
                      padding: '11px 14px',
                      border: '1.5px solid var(--border-subtle)'
                    }}>
                      <KeyRound size={16} color="var(--brand-purple)" />
                      <input
                        type={showNewPassword ? 'text' : 'password'}
                        placeholder="Mínimo 6 caracteres"
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        autoComplete="new-password"
                        required
                        minLength={6}
                        autoFocus
                        style={{
                          background: 'transparent',
                          border: 'none',
                          outline: 'none',
                          width: '100%',
                          fontSize: '14px',
                          color: 'var(--text-primary)',
                          caretColor: 'var(--brand-purple)'
                        }}
                      />
                      <button
                        type="button"
                        onClick={() => setShowNewPassword(!showNewPassword)}
                        style={{
                          background: 'none',
                          border: 'none',
                          color: 'var(--text-muted)',
                          cursor: 'pointer',
                          padding: 0,
                          display: 'flex',
                          alignItems: 'center'
                        }}
                      >
                        {showNewPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                      </button>
                    </div>
                  </div>

                  {/* Input Confirmar Contraseña */}
                  <div>
                    <label style={{ fontSize: '11px', fontWeight: '800', color: 'var(--text-secondary)', display: 'block', marginBottom: '6px' }}>
                      CONFIRMAR NUEVA CONTRASEÑA
                    </label>
                    <div style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '10px',
                      background: '#ffffff',
                      borderRadius: 'var(--radius-sm)',
                      padding: '11px 14px',
                      border: '1.5px solid var(--border-subtle)'
                    }}>
                      <Lock size={16} color="var(--brand-purple)" />
                      <input
                        type={showNewPassword ? 'text' : 'password'}
                        placeholder="Repite la contraseña"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        autoComplete="new-password"
                        required
                        minLength={6}
                        style={{
                          background: 'transparent',
                          border: 'none',
                          outline: 'none',
                          width: '100%',
                          fontSize: '14px',
                          color: 'var(--text-primary)',
                          caretColor: 'var(--brand-purple)'
                        }}
                      />
                    </div>
                  </div>

                  {/* Indicadores en tiempo real */}
                  <div style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '4px',
                    fontSize: '11px',
                    padding: '2px 4px'
                  }}>
                    <div style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px',
                      color: newPassword.length >= 6 ? 'var(--color-success)' : 'var(--text-muted)'
                    }}>
                      <div style={{
                        width: '6px',
                        height: '6px',
                        borderRadius: '50%',
                        background: newPassword.length >= 6 ? 'var(--color-success)' : 'var(--text-muted)'
                      }} />
                      <span>Al menos 6 caracteres</span>
                    </div>
                    <div style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px',
                      color: (newPassword && newPassword === confirmPassword) ? 'var(--color-success)' : 'var(--text-muted)'
                    }}>
                      <div style={{
                        width: '6px',
                        height: '6px',
                        borderRadius: '50%',
                        background: (newPassword && newPassword === confirmPassword) ? 'var(--color-success)' : 'var(--text-muted)'
                      }} />
                      <span>Las contraseñas coinciden</span>
                    </div>
                  </div>

                  {/* Submit Button */}
                  <button
                    type="submit"
                    disabled={isLoading || newPassword.length < 6 || newPassword !== confirmPassword}
                    className="btn-primary"
                    style={{
                      width: '100%',
                      padding: '13px',
                      fontSize: '13.5px',
                      borderRadius: 'var(--radius-sm)',
                      marginTop: '4px',
                      opacity: (isLoading || newPassword.length < 6 || newPassword !== confirmPassword) ? 0.6 : 1,
                      cursor: (isLoading || newPassword.length < 6 || newPassword !== confirmPassword) ? 'not-allowed' : 'pointer'
                    }}
                  >
                    <span>{isLoading ? 'Guardando...' : 'Actualizar y Guardar Contraseña'}</span>
                    <ArrowRight size={16} />
                  </button>
                </form>
              )}
            </div>
          )}

          {/* Security & RGPD Footer */}
          <div style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '6px',
            color: 'var(--text-muted)',
            fontSize: '11px',
            textAlign: 'center',
            padding: '4px'
          }}>
            <ShieldCheck size={14} color="var(--brand-lilac-light)" />
            <span>Autenticación oficial con cifrado Bcrypt y tokens JWT</span>
          </div>

          <InstallAppCard context="login" />
        </div>
      </div>
    </div>
  );
}
