import React, { useState } from 'react';
import { UserCheck, Phone, Target, Lock, ShieldCheck, AlertCircle, LogOut, Eye, EyeOff, Check } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import BrandLogo from '../common/BrandLogo';
import InstallAppCard from '../common/InstallAppCard';

export default function CompetitorOnboardingGate() {
  const { currentUser, isInviteFlow, completeCompetitorOnboarding, logout } = useAuth();

  const initialName =
    currentUser?.name && !currentUser.name.includes('@') && currentUser.name !== currentUser.email?.split('@')[0]
      ? currentUser.name
      : '';

  const [name, setName] = useState(initialName);
  const [phone, setPhone] = useState(currentUser?.phone || '');
  const [experience, setExperience] = useState(currentUser?.experience || 'Intermedio (1-3 años)');
  const [focus, setFocus] = useState(currentUser?.focus || 'Halterofilia & WODs');
  const [injuries, setInjuries] = useState(currentUser?.injuries || 'Ninguna');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [healthReadinessConsent, setHealthReadinessConsent] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState(null);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg(null);

    if (password || isInviteFlow) {
      if (password.length < 8) {
        setErrorMsg('Crea una contraseña de acceso de al menos 8 caracteres.');
        return;
      }
      if (password !== confirmPassword) {
        setErrorMsg('Las contraseñas no coinciden.');
        return;
      }
    }

    setIsSubmitting(true);
    try {
      const res = await completeCompetitorOnboarding({
        name,
        phone,
        experience,
        focus,
        injuries,
        password: password || undefined,
        acceptTerms,
        healthReadinessConsent
      });
      if (!res.success) {
        setErrorMsg(res.error || 'Revisa tus datos antes de continuar.');
      }
    } catch (err) {
      setErrorMsg(err?.message || 'Error al guardar tu perfil inicial.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="app-viewport-wrapper">
      <div
        className="mobile-app-container"
        style={{
          background: '#ffffff',
          minHeight: '100dvh',
          padding: '24px 18px 32px 18px',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          gap: '18px'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <BrandLogo size="sm" showTagline={false} />
          <button
            type="button"
            onClick={logout}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '7px 12px',
              borderRadius: '999px',
              border: '1px solid #e2e8f0',
              background: '#f8fafc',
              color: '#09090b',
              fontSize: '12px',
              fontWeight: '700'
            }}
          >
            <LogOut size={14} />
            <span>Salir</span>
          </button>
        </div>

        <div
          style={{
            background: '#ffffff',
            border: '1.5px solid #e2e8f0',
            borderRadius: '22px',
            padding: '22px 18px',
            boxShadow: '0 10px 30px rgba(15, 23, 42, 0.06)',
            display: 'flex',
            flexDirection: 'column',
            gap: '14px'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div
              style={{
                width: '40px',
                height: '40px',
                borderRadius: '12px',
                background: '#7028D8',
                color: '#ffffff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0
              }}
            >
              <UserCheck size={20} />
            </div>
            <div>
              <span
                style={{
                  fontSize: '10.5px',
                  fontWeight: '900',
                  color: '#7028D8',
                  letterSpacing: '0.06em',
                  textTransform: 'uppercase'
                }}
              >
                ACTIVACIÓN OBLIGATORIA · COMPETIDORES
              </span>
              <h1 style={{ fontSize: '18px', fontWeight: '900', color: '#09090b', margin: '2px 0 0 0' }}>
                Completa tus datos para entrar
              </h1>
            </div>
          </div>

          <p style={{ fontSize: '12.5px', color: '#475569', margin: 0, lineHeight: 1.45 }}>
            Tu Head Coach te ha dado de alta con <strong style={{ color: '#09090b' }}>{currentUser?.email}</strong>.
            Completa tu ficha personal y define tu contraseña de acceso antes de desbloquear el entorno de Competidores.
          </p>

          {errorMsg && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                padding: '10px 12px',
                borderRadius: '10px',
                background: 'rgba(239, 68, 68, 0.08)',
                border: '1px solid rgba(239, 68, 68, 0.28)',
                color: '#dc2626',
                fontSize: '12px',
                fontWeight: '700'
              }}
            >
              <AlertCircle size={15} style={{ flexShrink: 0 }} />
              <span>{errorMsg}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div>
              <label style={{ fontSize: '11px', fontWeight: '800', color: '#09090b', display: 'block', marginBottom: '5px' }}>
                NOMBRE Y APELLIDOS *
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ej: Laura García Martín"
                required
                minLength={2}
                maxLength={100}
                style={{
                  width: '100%',
                  padding: '10px 12px',
                  borderRadius: '10px',
                  border: '1.5px solid #cbd5e1',
                  background: '#ffffff',
                  color: '#09090b',
                  fontSize: '13.5px',
                  outline: 'none'
                }}
              />
            </div>

            <div>
              <label style={{ fontSize: '11px', fontWeight: '800', color: '#09090b', display: 'block', marginBottom: '5px' }}>
                TELÉFONO DE CONTACTO *
              </label>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  padding: '10px 12px',
                  borderRadius: '10px',
                  border: '1.5px solid #cbd5e1',
                  background: '#ffffff'
                }}
              >
                <Phone size={15} color="#7028D8" />
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+34 600 000 000"
                  required
                  minLength={6}
                  maxLength={30}
                  style={{
                    width: '100%',
                    border: 'none',
                    outline: 'none',
                    background: 'transparent',
                    color: '#09090b',
                    fontSize: '13.5px'
                  }}
                />
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
              <div>
                <label style={{ fontSize: '11px', fontWeight: '800', color: '#09090b', display: 'block', marginBottom: '5px' }}>
                  NIVEL *
                </label>
                <select
                  value={experience}
                  onChange={(e) => setExperience(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '10px 10px',
                    borderRadius: '10px',
                    border: '1.5px solid #cbd5e1',
                    background: '#ffffff',
                    color: '#09090b',
                    fontSize: '12.5px',
                    outline: 'none'
                  }}
                >
                  <option value="Intermedio (1-3 años)">Intermedio</option>
                  <option value="Avanzado (> 3 años)">Avanzado</option>
                  <option value="Competidor Rx">Competidor Rx / Elite</option>
                </select>
              </div>

              <div>
                <label style={{ fontSize: '11px', fontWeight: '800', color: '#09090b', display: 'block', marginBottom: '5px' }}>
                  OBJETIVO *
                </label>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '10px 10px',
                    borderRadius: '10px',
                    border: '1.5px solid #cbd5e1',
                    background: '#ffffff'
                  }}
                >
                  <Target size={14} color="#7028D8" />
                  <input
                    type="text"
                    value={focus}
                    onChange={(e) => setFocus(e.target.value)}
                    required
                    maxLength={100}
                    style={{
                      width: '100%',
                      border: 'none',
                      outline: 'none',
                      background: 'transparent',
                      color: '#09090b',
                      fontSize: '12.5px'
                    }}
                  />
                </div>
              </div>
            </div>

            <div>
              <label style={{ fontSize: '11px', fontWeight: '800', color: '#09090b', display: 'block', marginBottom: '5px' }}>
                LESIONES O MOLESTIAS (OPCIONAL · RGPD ART. 9)
              </label>
              <input
                type="text"
                value={injuries}
                onChange={(e) => setInjuries(e.target.value)}
                placeholder="Ninguna o describe brevemente..."
                maxLength={200}
                style={{
                  width: '100%',
                  padding: '10px 12px',
                  borderRadius: '10px',
                  border: '1.5px solid #cbd5e1',
                  background: '#ffffff',
                  color: '#09090b',
                  fontSize: '13px',
                  outline: 'none'
                }}
              />
            </div>

            <div>
              <label style={{ fontSize: '11px', fontWeight: '800', color: '#09090b', display: 'block', marginBottom: '5px' }}>
                CONTRASEÑA PARA LA APP {isInviteFlow ? '*' : '(OPCIONAL SI YA TIENES CLAVE)'}
              </label>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  padding: '10px 12px',
                  borderRadius: '10px',
                  border: '1.5px solid #cbd5e1',
                  background: '#ffffff',
                  marginBottom: '8px'
                }}
              >
                <Lock size={15} color="#7028D8" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Mínimo 8 caracteres"
                  required={isInviteFlow}
                  minLength={8}
                  maxLength={128}
                  style={{
                    width: '100%',
                    border: 'none',
                    outline: 'none',
                    background: 'transparent',
                    color: '#09090b',
                    fontSize: '13.5px'
                  }}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(v => !v)}
                  style={{ color: '#64748b', display: 'flex' }}
                >
                  {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
              {(isInviteFlow || password.length > 0) && (
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Repite tu contraseña"
                  required={isInviteFlow || password.length > 0}
                  minLength={8}
                  maxLength={128}
                  style={{
                    width: '100%',
                    padding: '10px 12px',
                    borderRadius: '10px',
                    border: '1.5px solid #cbd5e1',
                    background: '#ffffff',
                    color: '#09090b',
                    fontSize: '13.5px',
                    outline: 'none'
                  }}
                />
              )}
            </div>

            <div
              style={{
                background: '#f8fafc',
                border: '1px solid #e2e8f0',
                borderRadius: '12px',
                padding: '10px 12px',
                display: 'flex',
                flexDirection: 'column',
                gap: '8px'
              }}
            >
              <label style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', fontSize: '11.5px', color: '#09090b', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={acceptTerms}
                  onChange={(e) => setAcceptTerms(e.target.checked)}
                  style={{ marginTop: '2px', accentColor: '#7028D8' }}
                />
                <span>
                  Acepto los <strong>términos del servicio</strong> y el tratamiento de mis datos personales por Hift Iron Box. *
                </span>
              </label>

              <label style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', fontSize: '11px', color: '#475569', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={healthReadinessConsent}
                  onChange={(e) => setHealthReadinessConsent(e.target.checked)}
                  style={{ marginTop: '2px', accentColor: '#7028D8' }}
                />
                <span>
                  Consiento el registro de fatiga, sueño y molestias articulares (Art. 9 RGPD) para adaptar cargas.
                </span>
              </label>
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              style={{
                width: '100%',
                padding: '13px',
                borderRadius: '12px',
                background: '#7028D8',
                color: '#ffffff',
                fontSize: '13.5px',
                fontWeight: '900',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '8px',
                opacity: isSubmitting ? 0.7 : 1,
                cursor: isSubmitting ? 'not-allowed' : 'pointer',
                boxShadow: '0 6px 18px rgba(112, 40, 216, 0.28)'
              }}
            >
              <Check size={17} />
              <span>{isSubmitting ? 'Activando acceso...' : 'Guardar y Desbloquear Competidores'}</span>
            </button>
          </form>

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', fontSize: '11px', color: '#64748b' }}>
            <ShieldCheck size={13} color="#7028D8" />
            <span>Acceso cifrado exclusivo para entorno Competidores</span>
          </div>
        </div>

        <InstallAppCard context="onboarding" />
      </div>
    </div>
  );
}
