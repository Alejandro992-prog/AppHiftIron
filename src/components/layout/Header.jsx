import React, { useState } from 'react';
import BrandLogo from '../common/BrandLogo';
import { useAuth } from '../../context/AuthContext';
import { useWorkouts } from '../../context/WorkoutContext';
import { LogOut, Shield, Database } from 'lucide-react';
import SupabaseSyncModal from '../admin/SupabaseSyncModal';

export default function Header({ onOpenPrivacy }) {
  const { currentUser, isAdmin, isImpersonatingAthlete, userEnvironment, logout } = useAuth();
  const { customLogoUrl, activeZone, setActiveZone, setActiveWorkoutDetail, isSupabaseConfigured } = useWorkouts();
  const [isSupabaseModalOpen, setIsSupabaseModalOpen] = useState(false);
  const canSwitchZones = isAdmin && !isImpersonatingAthlete;

  const handleReturnToHub = () => {
    setActiveWorkoutDetail(null);
    if (canSwitchZones) {
      setActiveZone('dashboard');
    } else if (userEnvironment === 'competitors' || userEnvironment === 'traditional') {
      setActiveZone(userEnvironment);
    }
  };

  return (
    <header style={{
      height: '60px',
      padding: '0 16px',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      background: 'rgba(255, 255, 255, 0.96)',
      backdropFilter: 'blur(12px)',
      WebkitBackdropFilter: 'blur(12px)',
      borderBottom: '1px solid var(--border-subtle)',
      position: 'sticky',
      top: 0,
      zIndex: 40
    }}>
      {/* Brand Logo & Name */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
        <div onClick={handleReturnToHub} style={{ cursor: 'pointer' }}>
          <BrandLogo size="sm" customLogoUrl={customLogoUrl} showTagline={false} />
        </div>

        {activeZone !== 'dashboard' && (
          <button
            type="button"
            onClick={canSwitchZones ? handleReturnToHub : undefined}
            style={{
              fontSize: '10px',
              fontWeight: '800',
              padding: '2px 8px',
              borderRadius: 'var(--radius-full)',
              background: '#f3eeff',
              border: '1px solid #ddd6fe',
              color: '#7028D8',
              cursor: canSwitchZones ? 'pointer' : 'default'
            }}
          >
            {activeZone === 'competitors' ? '⚡ Competidores' : '🏋️ Gimnasio'}
          </button>
        )}
      </div>

      {/* User Avatar & Logout */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
        <div 
          onClick={onOpenPrivacy}
          title="Ver perfil y gestión de privacidad RGPD"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            padding: '4px 8px 4px 4px',
            borderRadius: 'var(--radius-full)',
            background: 'var(--bg-secondary)',
            border: '1px solid var(--border-subtle)',
            cursor: 'pointer'
          }}
        >
          <div style={{
            width: '26px',
            height: '26px',
            borderRadius: '50%',
            background: isAdmin ? 'var(--brand-gradient)' : 'linear-gradient(135deg, #5832e6, #7c3aed)',
            color: '#ffffff',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: '11px',
            fontWeight: '900'
          }}>
            {isAdmin ? <Shield size={13} color="#ffffff" /> : (currentUser?.avatar || 'A')}
          </div>

          <span style={{ fontSize: '11.5px', fontWeight: '700', color: 'var(--text-primary)', maxWidth: '80px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {currentUser?.name?.split(' ')[0]}
          </span>
        </div>

        {/* Supabase Cloud Indicator (Solo visible para Head Coach / Admin) */}
        {isAdmin && (
          <button
            onClick={() => setIsSupabaseModalOpen(true)}
            title={isSupabaseConfigured ? "Supabase Conectado (Nube)" : "Configurar Supabase (Modo local)"}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
              padding: '4px 8px',
              borderRadius: 'var(--radius-full)',
              background: isSupabaseConfigured ? 'rgba(62, 207, 142, 0.15)' : 'rgba(249, 115, 22, 0.12)',
              border: isSupabaseConfigured ? '1px solid rgba(62, 207, 142, 0.35)' : '1px solid rgba(249, 115, 22, 0.3)',
              color: isSupabaseConfigured ? '#3ECF8E' : '#f97316',
              fontSize: '10px',
              fontWeight: '800',
              cursor: 'pointer'
            }}
          >
            <Database size={12} />
            <span>{isSupabaseConfigured ? 'Cloud' : 'Local'}</span>
          </button>
        )}

        {/* Logout Button */}
        <button
          onClick={logout}
          title="Cerrar sesión"
          style={{
            width: '32px',
            height: '32px',
            borderRadius: 'var(--radius-sm)',
            background: 'var(--bg-surface)',
            border: '1px solid var(--border-subtle)',
            color: 'var(--text-muted)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer'
          }}
        >
          <LogOut size={15} />
        </button>
      </div>

      <SupabaseSyncModal 
        isOpen={isSupabaseModalOpen} 
        onClose={() => setIsSupabaseModalOpen(false)} 
      />
    </header>
  );
}
