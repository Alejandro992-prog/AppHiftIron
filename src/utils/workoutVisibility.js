export const WORKOUT_VISIBILITIES = Object.freeze(['competidor', 'gimnasio', 'ambos']);

export const VISIBILITY_LABELS = Object.freeze({
  competidor: 'Competidor',
  gimnasio: 'Gimnasio',
  ambos: 'Ambos'
});

export const WORKOUT_VISIBILITY_OPTIONS = Object.freeze([
  { id: 'competidor', label: 'Competidor', description: 'Solo usuarios competidor' },
  { id: 'gimnasio', label: 'Gimnasio', description: 'Solo usuarios gimnasio' },
  { id: 'ambos', label: 'Ambos', description: 'Visible para competidor y gimnasio' }
]);

export function isValidWorkoutVisibility(value) {
  return typeof value === 'string' && WORKOUT_VISIBILITIES.includes(value);
}

/**
 * Resuelve la visibilidad de un entrenamiento de forma fail-closed.
 * Para registros heredados en memoria sin `visibility`, mapea `zone` conocida.
 */
export function resolveWorkoutVisibility(workout) {
  if (!workout || typeof workout !== 'object') return null;
  if (isValidWorkoutVisibility(workout.visibility)) {
    return workout.visibility;
  }
  if (workout.zone === 'competitors') return 'competidor';
  if (workout.zone === 'traditional') return 'gimnasio';
  return null;
}

/**
 * Resuelve el perfil exclusivo del usuario (`'admin' | 'competidor' | 'gimnasio' | null`).
 * Respeta `isPreviewMode` (en previsualización nunca devuelve `'admin'`) y aplica
 * la misma regla exclusiva que PostgreSQL cuando existen ambas zonas en `accessZones`.
 */
export function resolveUserProfileType(user) {
  if (!user || typeof user !== 'object') return null;
  if (user.role === 'admin' && !user.isPreviewMode) {
    return 'admin';
  }
  const zones = Array.isArray(user.accessZones) ? user.accessZones : [];
  if (zones.includes('competitors')) return 'competidor';
  if (zones.includes('traditional')) return 'gimnasio';
  return null;
}

export function getAllowedVisibilitiesForProfile(profileType) {
  if (profileType === 'admin') return ['competidor', 'gimnasio', 'ambos'];
  if (profileType === 'competidor') return ['competidor', 'ambos'];
  if (profileType === 'gimnasio') return ['gimnasio', 'ambos'];
  return [];
}

export function canProfileViewWorkout(profileType, workout) {
  const visibility = resolveWorkoutVisibility(workout);
  if (!visibility) return false;
  return getAllowedVisibilitiesForProfile(profileType).includes(visibility);
}

export function filterWorkoutsByProfile(workoutsList, profileType) {
  if (!Array.isArray(workoutsList)) return [];
  const allowed = getAllowedVisibilitiesForProfile(profileType);
  if (allowed.length === 0) return [];
  return workoutsList.filter((w) => {
    const vis = resolveWorkoutVisibility(w);
    return Boolean(vis && allowed.includes(vis));
  });
}

/**
 * Filtra rutinas asignables a un grupo de atletas según la compatibilidad estricta
 * con todos los perfiles no-admin presentes en el grupo.
 */
export function filterWorkoutsForGroupAthletes(workoutsList, groupAthletes = []) {
  if (!Array.isArray(workoutsList)) return [];
  if (!Array.isArray(groupAthletes) || groupAthletes.length === 0) {
    return workoutsList;
  }

  const profiles = Array.from(
    new Set(
      groupAthletes
        .map((athlete) => resolveUserProfileType(athlete))
        .filter((p) => p === 'competidor' || p === 'gimnasio')
    )
  );

  if (profiles.length === 0) {
    return workoutsList;
  }

  return workoutsList.filter((w) =>
    profiles.every((profile) => canProfileViewWorkout(profile, w))
  );
}

export function isWorkoutVisibleInZone(workout, zone) {
  const vis = resolveWorkoutVisibility(workout);
  if (!vis) return false;
  if (zone === 'competitors') return vis === 'competidor' || vis === 'ambos';
  if (zone === 'traditional') return vis === 'gimnasio' || vis === 'ambos';
  return false;
}

export function deriveZoneFromVisibility(visibility, fallbackZone = 'traditional') {
  if (visibility === 'competidor') return 'competitors';
  if (visibility === 'gimnasio') return 'traditional';
  if (visibility === 'ambos') {
    return ['competitors', 'traditional'].includes(fallbackZone) ? fallbackZone : 'traditional';
  }
  return null;
}
