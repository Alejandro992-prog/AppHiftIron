import React, { useState } from 'react';
import { 
  Dumbbell, 
  ArrowLeft, 
  Calendar as CalendarIcon, 
  Award, 
  Play, 
  TableProperties,
  Zap,
  Clock,
  UserCheck
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useWorkouts } from '../../context/WorkoutContext';
import BaseCalendar from '../../components/shared/BaseCalendar';
import MuscleGroupSelector from '../../components/gym/MuscleGroupSelector';
import RoutineCard from '../../components/athlete/RoutineCard';
import PerformanceModal from '../../components/shared/PerformanceModal';
import ProtectedZoneGate from '../../components/shared/ProtectedZoneGate';

export default function TraditionalGymView() {
  const { currentUser, isAdmin, isImpersonatingAthlete, canAccessZone } = useAuth();
  const canReturnToHub = isAdmin && !isImpersonatingAthlete;
  const { 
    setActiveZone, 
    selectedMuscleGroup, 
    setSelectedMuscleGroup,
    selectedWeek,
    setSelectedWeek,
    selectedDay, 
    setSelectedDay,
    traditionalWorkouts,
    setActiveWorkoutDetail,
    athletePlans,
    activeAthleteId
  } = useWorkouts();

  // The 3 required user tabs: 'daily_session' | 'calendar' | 'table_workouts'
  const [activeMenuTab, setActiveMenuTab] = useState('daily_session');
  const [isPerformanceModalOpen, setIsPerformanceModalOpen] = useState(false);
  const [selectedExerciseForModal, setSelectedExerciseForModal] = useState('');

  // Check access to traditional zone
  const hasAccess = canAccessZone ? canAccessZone('traditional') : true;
  if (!hasAccess) {
    return <ProtectedZoneGate requiredZone="traditional" onReturnToDashboard={() => setActiveZone('dashboard')} />;
  }

  // Map of days with assigned workouts in personal plan (soporta tanto mapa de días directo como por id de alumno)
  const currentPlan = (athletePlans && typeof athletePlans === 'object' && athletePlans[activeAthleteId])
    ? athletePlans[activeAthleteId]
    : (athletePlans || {});

  const workoutMapForCalendar = Object.keys(currentPlan).reduce((acc, day) => {
    const wId = currentPlan[day];
    if (wId) {
      acc[day] = traditionalWorkouts.find(w => w.id === wId) || null;
    }
    return acc;
  }, {});

  // Today's assigned workout
  const todayId = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'][new Date().getDay()] || 'mon';
  const todaysWorkoutId = currentPlan[todayId];
  const todaysWorkout = traditionalWorkouts.find(w => w.id === todaysWorkoutId) || traditionalWorkouts[0];
  const todaysSections = Array.isArray(todaysWorkout?.sections) ? todaysWorkout.sections : [];

  // Workout for selected day in calendar
  const selectedDayWorkoutId = currentPlan[selectedDay];
  const selectedDayWorkout = traditionalWorkouts.find(w => w.id === selectedDayWorkoutId) || null;

  // Filtered workouts for table catalog
  const catalogWorkouts = selectedMuscleGroup === 'all' 
    ? traditionalWorkouts 
    : traditionalWorkouts.filter(w => w.muscleGroup === selectedMuscleGroup);

  const handleOpenPerformanceModal = (exerciseName = '') => {
    setSelectedExerciseForModal(exerciseName);
    setIsPerformanceModalOpen(true);
  };

  return (
    <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
      {/* Top Header & Breadcrumb */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: canReturnToHub ? 'space-between' : 'flex-end',
        padding: '0 2px'
      }}>
        {canReturnToHub && (
          <button
            onClick={() => setActiveZone('dashboard')}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              background: 'var(--bg-secondary)',
              border: '1px solid var(--border-subtle)',
              borderRadius: 'var(--radius-full)',
              padding: '6px 12px',
              fontSize: '11.5px',
              fontWeight: '700',
              color: 'var(--text-secondary)',
              cursor: 'pointer'
            }}
          >
            <ArrowLeft size={13} />
            <span>Cambiar de Zona</span>
          </button>
        )}

        <span style={{
          fontSize: '11px',
          fontWeight: '800',
          color: 'var(--brand-lilac-light)',
          background: 'rgba(168, 85, 247, 0.12)',
          border: '1px solid rgba(168, 85, 247, 0.25)',
          padding: '3px 10px',
          borderRadius: 'var(--radius-full)',
          display: 'flex',
          alignItems: 'center',
          gap: '5px'
        }}>
          <Dumbbell size={12} color="var(--brand-lilac-light)" />
          <span>GIMNASIO FITNESS</span>
        </span>
      </div>

      {/* 3 Main Required Menu Tabs */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: '1fr 1fr 1fr',
        gap: '4px',
        background: 'var(--bg-secondary)',
        padding: '3px',
        borderRadius: 'var(--radius-full)',
        border: '1px solid var(--border-subtle)'
      }}>
        <button
          onClick={() => setActiveMenuTab('daily_session')}
          style={{
            padding: '9px 6px',
            borderRadius: 'var(--radius-full)',
            fontSize: '11px',
            fontWeight: '800',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '5px',
            background: activeMenuTab === 'daily_session' ? 'linear-gradient(135deg, #a855f7 0%, #ff2d78 100%)' : 'transparent',
            color: activeMenuTab === 'daily_session' ? '#ffffff' : 'var(--text-secondary)',
            border: 'none',
            cursor: 'pointer',
            transition: 'all var(--transition-fast)'
          }}
        >
          <Zap size={13} />
          <span>Sesión Diaria</span>
        </button>

        <button
          onClick={() => setActiveMenuTab('calendar')}
          style={{
            padding: '9px 6px',
            borderRadius: 'var(--radius-full)',
            fontSize: '11px',
            fontWeight: '800',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '5px',
            background: activeMenuTab === 'calendar' ? 'linear-gradient(135deg, #a855f7 0%, #ff2d78 100%)' : 'transparent',
            color: activeMenuTab === 'calendar' ? '#ffffff' : 'var(--text-secondary)',
            border: 'none',
            cursor: 'pointer',
            transition: 'all var(--transition-fast)'
          }}
        >
          <CalendarIcon size={13} />
          <span>Calendario</span>
        </button>

        <button
          onClick={() => setActiveMenuTab('table_workouts')}
          style={{
            padding: '9px 6px',
            borderRadius: 'var(--radius-full)',
            fontSize: '11px',
            fontWeight: '800',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '5px',
            background: activeMenuTab === 'table_workouts' ? 'linear-gradient(135deg, #a855f7 0%, #ff2d78 100%)' : 'transparent',
            color: activeMenuTab === 'table_workouts' ? '#ffffff' : 'var(--text-secondary)',
            border: 'none',
            cursor: 'pointer',
            transition: 'all var(--transition-fast)'
          }}
        >
          <TableProperties size={13} />
          <span>Tabla Entrenos</span>
        </button>
      </div>

      {/* 1. SESIÓN DIARIA */}
      {activeMenuTab === 'daily_session' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {todaysWorkout ? (
            <div style={{
              background: '#ffffff',
              border: '1.5px solid var(--border-subtle)',
              borderRadius: '20px',
              padding: '18px',
              display: 'flex',
              flexDirection: 'column',
              gap: '14px',
              boxShadow: 'var(--shadow-sm)'
            }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
                  <span style={{
                    fontSize: '10.5px',
                    fontWeight: '800',
                    color: '#7c3aed',
                    background: 'rgba(124, 58, 237, 0.08)',
                    border: '1px solid rgba(124, 58, 237, 0.2)',
                    padding: '2px 8px',
                    borderRadius: 'var(--radius-full)',
                    textTransform: 'uppercase'
                  }}>
                    {todaysWorkout.type}
                  </span>

                  <span style={{ fontSize: '11px', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <Clock size={12} />
                    {todaysWorkout.duration}
                  </span>
                </div>

                <h2 style={{ fontSize: '18px', fontWeight: '900', color: 'var(--text-primary)', lineHeight: 1.3, margin: 0 }}>
                  {todaysWorkout.title}
                </h2>
                <p style={{ fontSize: '12.5px', color: 'var(--text-secondary)', marginTop: '4px' }}>
                  {todaysWorkout.description}
                </p>
              </div>

              {/* Sections list */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <span style={{ fontSize: '11px', fontWeight: '800', color: 'var(--text-secondary)', textTransform: 'uppercase' }}>
                  Grupos de Ejercicios Hoy ({todaysSections.length})
                </span>

                {todaysSections.map((sec, idx) => (
                  <div
                    key={idx}
                    style={{
                      background: 'var(--bg-secondary)',
                      border: '1px solid var(--border-subtle)',
                      borderRadius: 'var(--radius-md)',
                      padding: '10px 12px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <span style={{
                        width: '20px',
                        height: '20px',
                        borderRadius: '50%',
                        background: '#7c3aed',
                        color: '#ffffff',
                        fontSize: '11px',
                        fontWeight: '900',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center'
                      }}>
                        {idx + 1}
                      </span>
                      <span style={{ fontSize: '12.5px', fontWeight: '700', color: 'var(--text-primary)' }}>
                        {sec.name}
                      </span>
                    </div>

                    <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                      {Array.isArray(sec?.exercises) ? sec.exercises.length : 0} ejercicios
                    </span>
                  </div>
                ))}
              </div>

              {/* Actions */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginTop: '4px' }}>
                <button
                  onClick={() => setActiveWorkoutDetail(todaysWorkout)}
                  className="btn-primary"
                  style={{
                    padding: '12px',
                    fontSize: '12.5px',
                    borderRadius: 'var(--radius-sm)'
                  }}
                >
                  <Play size={14} />
                  <span>Iniciar Rutina</span>
                </button>

                <button
                  onClick={() => handleOpenPerformanceModal(todaysWorkout.title)}
                  style={{
                    padding: '12px',
                    fontSize: '12.5px',
                    fontWeight: '800',
                    borderRadius: 'var(--radius-sm)',
                    background: 'var(--bg-secondary)',
                    border: '1px solid var(--border-subtle)',
                    color: 'var(--text-primary)',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '6px'
                  }}
                >
                  <Award size={14} color="#7c3aed" />
                  <span>Anotar Pesos</span>
                </button>
              </div>
            </div>
          ) : (
            <div style={{ padding: '30px', textAlign: 'center', color: 'var(--text-secondary)' }}>
              No hay rutina para hoy.
            </div>
          )}
        </div>
      )}

      {/* 2. CALENDARIO PROGRAMADO */}
      {activeMenuTab === 'calendar' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            padding: '0 4px',
            fontSize: '12px',
            color: 'var(--text-secondary)'
          }}>
            <UserCheck size={14} color="var(--brand-lilac-light)" />
            <span>Plan semanal individual fijado para <strong>{currentUser?.name}</strong>:</span>
          </div>

          <BaseCalendar 
            selectedDay={selectedDay}
            onSelectDay={setSelectedDay}
            selectedWeek={selectedWeek}
            onSelectWeek={setSelectedWeek}
            zone="traditional"
            workoutMap={workoutMapForCalendar}
            title="Días de tu Plan Asignado"
            showWeekNavigator={true}
          />

          {selectedDayWorkout ? (
            <RoutineCard 
              workout={selectedDayWorkout} 
              onSelect={(w) => setActiveWorkoutDetail(w)} 
            />
          ) : (
            <div style={{
              padding: '30px 16px',
              textAlign: 'center',
              background: 'var(--bg-secondary)',
              borderRadius: 'var(--radius-md)',
              border: '1px dashed var(--border-subtle)',
              color: 'var(--text-secondary)',
              fontSize: '13px'
            }}>
              Día de descanso programado por tu entrenador.
            </div>
          )}
        </div>
      )}

      {/* 3. TABLA DE ENTRENAMIENTOS (CATÁLOGO MUSCULAR) */}
      {activeMenuTab === 'table_workouts' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <MuscleGroupSelector 
            selectedGroup={selectedMuscleGroup} 
            onSelectGroup={setSelectedMuscleGroup} 
          />

          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {catalogWorkouts.map(workout => (
              <RoutineCard 
                key={workout.id} 
                workout={workout} 
                onSelect={(w) => setActiveWorkoutDetail(w)} 
              />
            ))}
          </div>
        </div>
      )}

      {/* Performance Modal */}
      <PerformanceModal
        isOpen={isPerformanceModalOpen}
        onClose={() => setIsPerformanceModalOpen(false)}
        initialExerciseName={selectedExerciseForModal}
        initialZone="traditional"
        workoutId={todaysWorkout?.id || ''}
      />
    </div>
  );
}
