import React from 'react';
import { Dumbbell, Timer, ShieldCheck, LayoutGrid, Flame } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useWorkouts } from '../../context/WorkoutContext';

export default function BottomNav({ activeTab, setActiveTab }) {
  const { isAdmin } = useAuth();
  const { activeZone, setActiveZone, setActiveWorkoutDetail } = useWorkouts();

  const handleTabClick = (tabId) => {
    if (tabId === 'hub') {
      setActiveWorkoutDetail(null);
      setActiveZone('dashboard');
      setActiveTab('hub');
    } else if (tabId === 'admin') {
      setActiveWorkoutDetail(null);
      setActiveTab('admin');
    } else {
      // Para 'timer' o 'workouts', delegar en setActiveTab sin forzar borrado del detalle
      setActiveTab(tabId);
    }
  };

  const isHubActive = activeTab === 'hub' && activeZone === 'dashboard';
  const isWorkoutsActive = activeTab === 'workouts' && activeZone !== 'dashboard';

  const tabs = isAdmin ? [
    { 
      id: 'admin', 
      label: 'Coach', 
      icon: ShieldCheck,
      isActive: activeTab === 'admin'
    },
    { 
      id: 'hub', 
      label: 'Inicio', 
      icon: LayoutGrid, 
      isActive: isHubActive || (activeTab === 'workouts' && activeZone === 'dashboard')
    },
    { 
      id: 'timer', 
      label: 'Timer', 
      icon: Timer,
      isActive: activeTab === 'timer'
    }
  ] : [
    { 
      id: 'hub', 
      label: 'Inicio', 
      icon: LayoutGrid, 
      isActive: isHubActive 
    },
    { 
      id: 'workouts', 
      label: activeZone === 'competitors' ? 'Competidores' : activeZone === 'traditional' ? 'Gimnasio' : 'Entrenar', 
      icon: activeZone === 'competitors' ? Flame : Dumbbell,
      isActive: isWorkoutsActive 
    },
    { 
      id: 'timer', 
      label: 'Timer', 
      icon: Timer,
      isActive: activeTab === 'timer'
    }
  ];

  return (
    <nav style={{
      position: 'fixed',
      bottom: 0,
      left: 0,
      right: 0,
      height: '62px',
      background: 'rgba(255, 255, 255, 0.96)',
      backdropFilter: 'blur(16px)',
      WebkitBackdropFilter: 'blur(16px)',
      borderTop: '1px solid var(--border-subtle)',
      boxShadow: '0 -4px 20px rgba(15, 23, 42, 0.04)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      gap: '12px',
      zIndex: 50,
      maxWidth: 'inherit',
      margin: '0 auto',
      paddingBottom: 'env(safe-area-inset-bottom, 0px)'
    }}>
      {tabs.map((tab) => {
        const Icon = tab.icon;
        const isActive = tab.isActive;

        return (
          <button
            key={tab.id}
            onClick={() => handleTabClick(tab.id)}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              padding: '7px 14px',
              borderRadius: 'var(--radius-full)',
              background: isActive 
                ? 'var(--brand-purple-tint)' 
                : 'transparent',
              border: isActive ? '1px solid var(--brand-purple-border)' : '1px solid transparent',
              color: isActive ? 'var(--brand-purple)' : 'var(--text-muted)',
              transition: 'all var(--transition-fast)',
              cursor: 'pointer'
            }}
          >
            <Icon 
              size={17} 
              color={isActive ? 'var(--brand-purple)' : 'currentColor'} 
              strokeWidth={isActive ? 2.4 : 1.8}
            />
            <span style={{
              fontSize: '11.5px',
              fontWeight: isActive ? '800' : '600',
              letterSpacing: '0.02em',
              color: isActive ? 'var(--brand-purple)' : 'var(--text-muted)',
              whiteSpace: 'nowrap'
            }}>
              {tab.label}
            </span>
          </button>
        );
      })}
    </nav>
  );
}
