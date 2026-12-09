import React from 'react';
import { Lock, CreditCard, CalendarOff, ShieldCheck, LogOut, Sparkles } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import BrandLogo from '../common/BrandLogo';

export default function GymPaymentPlaceholderGate({ onOpenPrivacy }) {
  const { currentUser, gymTrialState, logout } = useAuth();

  const expiredDateLabel = gymTrialState?.trialEndsAt
    ? new Date(gymTrialState.trialEndsAt).toLocaleDateString('es-ES', {
        day: '2-digit',
        month: 'long',
        year: 'numeric'
      })
    : 'hoy';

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
            <span>Cerrar sesión</span>
          </button>
        </div>

        <div
          style={{
            background: '#ffffff',
            border: '1.5px solid #ddd6fe',
            borderRadius: '22px',
            padding: '24px 20px',
            boxShadow: '0 12px 32px rgba(112, 40, 216, 0.1)',
            display: 'flex',
            flexDirection: 'column',
            gap: '16px',
            textAlign: 'center'
          }}
        >
          <div
            style={{
              width: '56px',
              height: '56px',
              borderRadius: '16px',
              background: '#f3eeff',
              border: '1.5px solid #ddd6fe',
              color: '#7028D8',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              margin: '0 auto'
            }}
          >
            <CalendarOff size={28} />
          </div>

          <div>
            <span
              style={{
                display: 'inline-block',
                fontSize: '10.5px',
                fontWeight: '900',
                letterSpacing: '0.08em',
                color: '#7028D8',
                background: '#f3eeff',
                padding: '4px 10px',
                borderRadius: '999px',
                textTransform: 'uppercase',
                marginBottom: '8px'
              }}
            >
              PRUEBA DE 15 DÍAS FINALIZADA · GIMNASIO
            </span>
            <h1 style={{ fontSize: '20px', fontWeight: '900', color: '#09090b', margin: 0, lineHeight: 1.2 }}>
              Activa tu suscripción de Gimnasio
            </h1>
            <p style={{ fontSize: '13px', color: '#475569', marginTop: '8px', lineHeight: 1.5 }}>
              Hola <strong style={{ color: '#09090b' }}>{currentUser?.name || currentUser?.email}</strong>, tu período
              gratuito de 15 días expiró el <strong>{expiredDateLabel}</strong>. Para recuperar el acceso completo a tus
              rutinas y calendario de Gimnasio es necesario completar el pago de tu membresía.
            </p>
          </div>

          {/* Placeholder Pasarela de Pago (pendiente de integrar Stripe / TPV) */}
          <div
            style={{
              background: '#f8f7fc',
              border: '1.5px dashed #c4b5fd',
              borderRadius: '16px',
              padding: '18px 16px',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px',
              textAlign: 'left'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <CreditCard size={18} color="#7028D8" />
                <span style={{ fontSize: '13.5px', fontWeight: '900', color: '#09090b' }}>
                  Pasarela de Pago
                </span>
              </div>
              <span
                style={{
                  fontSize: '10px',
                  fontWeight: '800',
                  color: '#7028D8',
                  background: '#ffffff',
                  border: '1px solid #ddd6fe',
                  padding: '3px 8px',
                  borderRadius: '999px'
                }}
              >
                Pendiente de integrar
              </span>
            </div>

            <p style={{ fontSize: '12px', color: '#475569', margin: 0, lineHeight: 1.45 }}>
              Próximamente podrás abonar tu cuota mensual directamente desde esta pantalla con tarjeta, Apple Pay o Google
              Pay. Mientras tanto, solicita la activación manual a tu entrenador o recepción del Box.
            </p>

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                background: '#ffffff',
                border: '1px solid #e2e8f0',
                borderRadius: '10px',
                padding: '10px 12px',
                fontSize: '12px'
              }}
            >
              <span style={{ fontWeight: '700', color: '#09090b' }}>Membresía Gimnasio Fitness</span>
              <span style={{ fontWeight: '900', color: '#7028D8' }}>Pago requerido</span>
            </div>

            <button
              type="button"
              disabled
              style={{
                width: '100%',
                padding: '12px',
                borderRadius: '12px',
                background: '#e9d5ff',
                color: '#5b21b6',
                fontSize: '13px',
                fontWeight: '800',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '8px',
                cursor: 'not-allowed'
              }}
            >
              <Lock size={15} />
              <span>Pasarela Stripe / TPV en integración</span>
            </button>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {onOpenPrivacy && (
              <button
                type="button"
                onClick={onOpenPrivacy}
                style={{
                  width: '100%',
                  padding: '10px',
                  borderRadius: '10px',
                  border: '1px solid #e2e8f0',
                  background: '#ffffff',
                  color: '#09090b',
                  fontSize: '12px',
                  fontWeight: '700',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px'
                }}
              >
                <ShieldCheck size={14} color="#7028D8" />
                <span>Gestionar mis datos y privacidad (RGPD)</span>
              </button>
            )}

            <button
              type="button"
              onClick={logout}
              style={{
                width: '100%',
                padding: '12px',
                borderRadius: '12px',
                background: '#09090b',
                color: '#ffffff',
                fontSize: '13px',
                fontWeight: '800',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '8px'
              }}
            >
              <Sparkles size={15} />
              <span>Cambiar de cuenta / Iniciar sesión</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
