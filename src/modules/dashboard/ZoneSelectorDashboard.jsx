import React from 'react';
import { 
  Flame, 
  Dumbbell, 
  ArrowRight, 
  Sparkles,
  Percent,
  Camera,
  Tag
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useWorkouts } from '../../context/WorkoutContext';
import ReadinessBanner from '../../components/readiness/ReadinessBanner';
import RenewalNoticeBanner from '../../components/athlete/RenewalNoticeBanner';

export default function ZoneSelectorDashboard() {
  const { currentUser, canAccessZone, currentSubscription } = useAuth();
  const { 
    setActiveZone, 
    openPercentageCalc, 
    openStoryModal, 
    openReadinessModal 
  } = useWorkouts();

  const hasCompetitorsAccess = canAccessZone('competitors');

  return (
    <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '16px', padding: '6px 0' }}>
      {/* Friendly Greeting Header */}
      <div style={{
        textAlign: 'center',
        padding: '6px 0 2px 0'
      }}>
        <div style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '6px',
          background: 'var(--brand-purple-tint)',
          padding: '4px 12px',
          borderRadius: 'var(--radius-full)',
          marginBottom: '6px',
          border: '1px solid var(--brand-purple-border)'
        }}>
          <Sparkles size={13} color="var(--brand-purple)" />
          <span style={{ fontSize: '11px', fontWeight: '700', color: 'var(--brand-purple)' }}>
            ¡Hola, {currentUser?.name?.split(' ')[0]}!
          </span>
        </div>

        <h1 style={{ fontSize: '22px', fontWeight: '900', color: 'var(--text-primary)', letterSpacing: '-0.02em', margin: 0 }}>
          ¿Qué vas a entrenar hoy?
        </h1>
        <p style={{ fontSize: '12.5px', color: 'var(--text-secondary)', marginTop: '4px' }}>
          Elige tu modalidad para acceder a tu sesión, calendario y rutinas:
        </p>
      </div>

      {/* Tarifa & Sesiones Restantes (si aplica) */}
      {(currentSubscription || currentUser?.membership) && (
        <div style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '10px 14px',
          borderRadius: 'var(--radius-md)',
          background: '#ffffff',
          border: '1px solid var(--border-subtle)',
          boxShadow: 'var(--shadow-sm)',
          fontSize: '11.5px'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <div style={{
              width: '26px',
              height: '26px',
              borderRadius: '6px',
              background: 'var(--brand-purple-tint)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--brand-purple)'
            }}>
              <Tag size={13} />
            </div>
            <div>
              <span style={{ fontWeight: '800', color: 'var(--text-primary)', fontSize: '12px', display: 'block' }}>
                {currentSubscription?.plan?.name || currentUser?.membership}
              </span>
              <span style={{ fontSize: '10.5px', color: 'var(--text-muted)' }}>
                Membresía activa
              </span>
            </div>
          </div>

          {currentSubscription?.plan?.billing_type === 'sessions' ? (
            <span style={{
              fontWeight: '800',
              color: (currentSubscription.remaining_sessions || 0) > 0 ? '#059669' : '#dc2626',
              background: (currentSubscription.remaining_sessions || 0) > 0 ? 'rgba(16, 185, 129, 0.12)' : 'rgba(239, 68, 68, 0.12)',
              border: '1px solid ' + ((currentSubscription.remaining_sessions || 0) > 0 ? 'rgba(16, 185, 129, 0.25)' : 'rgba(239, 68, 68, 0.25)'),
              padding: '3px 10px',
              borderRadius: 'var(--radius-full)',
              fontSize: '11px'
            }}>
              {currentSubscription.remaining_sessions ?? 0} sesiones restantes
            </span>
          ) : (
            <span style={{
              fontWeight: '800',
              color: 'var(--brand-purple)',
              background: 'var(--brand-purple-tint)',
              border: '1px solid var(--brand-purple-border)',
              padding: '3px 10px',
              borderRadius: 'var(--radius-full)',
              fontSize: '11px'
            }}>
              Acceso Ilimitado
            </span>
          )}
        </div>
      )}

      {/* Aviso Previo y Discreto de Renovación Automática */}
      <RenewalNoticeBanner />


      {/* Daily Readiness Check-in Banner */}
      <ReadinessBanner onOpenCheckin={openReadinessModal} />

      {/* Quick Athlete Tools: % Calculator, Story Generator */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: '1fr 1fr',
        gap: '8px'
      }}>
        <button
          onClick={() => openPercentageCalc()}
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '8px',
            padding: '11px 12px',
            borderRadius: 'var(--radius-md)',
            background: '#ffffff',
            border: '1px solid var(--border-subtle)',
            color: 'var(--text-primary)',
            fontSize: '11.5px',
            fontWeight: '800',
            cursor: 'pointer',
            boxShadow: 'var(--shadow-sm)',
            transition: 'all 0.15s ease'
          }}
        >
          <div style={{
            width: '26px',
            height: '26px',
            borderRadius: '8px',
            background: 'var(--brand-purple-tint)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: 'var(--brand-purple)'
          }}>
            <Percent size={14} />
          </div>
          <span>Calculadora % & Barra</span>
        </button>

        <button
          onClick={() => openStoryModal({ title: 'Entrenamiento Diario', type: 'IRON PROGRAM' })}
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '8px',
            padding: '11px 12px',
            borderRadius: 'var(--radius-md)',
            background: '#ffffff',
            border: '1px solid var(--border-subtle)',
            color: 'var(--text-primary)',
            fontSize: '11.5px',
            fontWeight: '800',
            cursor: 'pointer',
            boxShadow: 'var(--shadow-sm)',
            transition: 'all 0.15s ease'
          }}
        >
          <div style={{
            width: '26px',
            height: '26px',
            borderRadius: '8px',
            background: 'rgba(124, 58, 237, 0.1)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#7c3aed'
          }}>
            <Camera size={14} />
          </div>
          <span>Crear Story Instagram</span>
        </button>
      </div>

      {/* 2 Main Big Buttons / Selection Cards */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
        {/* OPTION 1: COMPETIDOR (Estilo Tarjeta Oficial Iron Program) */}
        <div 
          onClick={() => setActiveZone('competitors')}
          style={{
            background: '#ffffff',
            border: hasCompetitorsAccess 
              ? '2px solid var(--brand-purple)' 
              : '1px solid var(--border-subtle)',
            borderRadius: '20px',
            padding: '22px 20px',
            cursor: 'pointer',
            transition: 'all 0.2s cubic-bezier(0.4, 0, 0.2, 1)',
            position: 'relative',
            overflow: 'hidden',
            boxShadow: hasCompetitorsAccess 
              ? '0 10px 24px -6px rgba(88, 50, 230, 0.18), 0 2px 6px rgba(88, 50, 230, 0.08)' 
              : 'var(--shadow-sm)'
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.transform = 'translateY(-2px)';
            e.currentTarget.style.borderColor = 'var(--brand-purple)';
            e.currentTarget.style.boxShadow = '0 14px 28px -6px rgba(88, 50, 230, 0.22)';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.transform = 'translateY(0)';
            e.currentTarget.style.borderColor = hasCompetitorsAccess ? 'var(--brand-purple)' : 'var(--border-subtle)';
            e.currentTarget.style.boxShadow = hasCompetitorsAccess ? '0 10px 24px -6px rgba(88, 50, 230, 0.18)' : 'var(--shadow-sm)';
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
              <div style={{
                width: '52px',
                height: '52px',
                borderRadius: '16px',
                background: 'var(--brand-gradient)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#ffffff',
                boxShadow: '0 6px 18px rgba(88, 50, 230, 0.3)'
              }}>
                <Flame size={26} color="#ffffff" />
              </div>

              <div>
                <span style={{ fontSize: '10.5px', fontWeight: '800', color: 'var(--brand-purple)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                  CrossFit & Alto Rendimiento
                </span>
                <h2 style={{ fontSize: '20px', fontWeight: '900', color: 'var(--text-primary)', margin: '2px 0 0 0', letterSpacing: '-0.02em' }}>
                  COMPETIDOR
                </h2>
                <p style={{ fontSize: '12px', color: 'var(--text-secondary)', margin: '4px 0 0 0' }}>
                  Halterofilia, Gimnásticos y WODs programados
                </p>
              </div>
            </div>

            <div style={{
              width: '36px',
              height: '36px',
              borderRadius: '50%',
              background: 'var(--brand-purple-tint)',
              border: '1px solid var(--brand-purple-border)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--brand-purple)'
            }}>
              <ArrowRight size={18} />
            </div>
          </div>
        </div>

        {/* OPTION 2: GIMNASIO */}
        <div 
          onClick={() => setActiveZone('traditional')}
          style={{
            background: '#ffffff',
            border: '1.5px solid var(--border-subtle)',
            borderRadius: '20px',
            padding: '22px 20px',
            cursor: 'pointer',
            transition: 'all 0.2s cubic-bezier(0.4, 0, 0.2, 1)',
            position: 'relative',
            overflow: 'hidden',
            boxShadow: 'var(--shadow-sm)'
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.transform = 'translateY(-2px)';
            e.currentTarget.style.borderColor = '#7c3aed';
            e.currentTarget.style.boxShadow = '0 14px 28px -6px rgba(124, 58, 237, 0.16)';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.transform = 'translateY(0)';
            e.currentTarget.style.borderColor = 'var(--border-subtle)';
            e.currentTarget.style.boxShadow = 'var(--shadow-sm)';
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
              <div style={{
                width: '52px',
                height: '52px',
                borderRadius: '16px',
                background: 'linear-gradient(135deg, #7c3aed 0%, #4f46e5 100%)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#ffffff',
                boxShadow: '0 6px 18px rgba(124, 58, 237, 0.25)'
              }}>
                <Dumbbell size={26} color="#ffffff" />
              </div>

              <div>
                <span style={{ fontSize: '10.5px', fontWeight: '800', color: '#7c3aed', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                  Fitness, Fuerza & Salud
                </span>
                <h2 style={{ fontSize: '20px', fontWeight: '900', color: 'var(--text-primary)', margin: '2px 0 0 0', letterSpacing: '-0.02em' }}>
                  GIMNASIO
                </h2>
                <p style={{ fontSize: '12px', color: 'var(--text-secondary)', margin: '4px 0 0 0' }}>
                  Catálogo por músculos y plan personalizado
                </p>
              </div>
            </div>

            <div style={{
              width: '36px',
              height: '36px',
              borderRadius: '50%',
              background: 'rgba(124, 58, 237, 0.08)',
              border: '1px solid rgba(124, 58, 237, 0.2)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#7c3aed'
            }}>
              <ArrowRight size={18} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
