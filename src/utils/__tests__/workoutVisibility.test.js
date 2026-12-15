import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it, expect } from 'vitest';
import { validateWorkoutPayload } from '../validators';
import {
  resolveUserProfileType,
  resolveWorkoutVisibility,
  canProfileViewWorkout,
  filterWorkoutsByProfile,
  filterWorkoutsForGroupAthletes,
  isWorkoutVisibleInZone,
  deriveZoneFromVisibility
} from '../workoutVisibility';

const SAMPLE_WORKOUTS = [
  { id: 'w-comp', title: 'Snatch & Metcon', visibility: 'competidor', zone: 'competitors' },
  { id: 'w-gym', title: 'Hipertrofia Pecho', visibility: 'gimnasio', zone: 'traditional' },
  { id: 'w-both', title: 'Core & Movilidad', visibility: 'ambos', zone: 'traditional' }
];

describe('Visibilidad estricta de entrenamientos (competidor | gimnasio | ambos)', () => {
  it('exige visibility obligatorio y coherente con zone en validateWorkoutPayload', () => {
    const comp = validateWorkoutPayload({
      id: 'wod-comp-1',
      visibility: 'competidor',
      title: 'WOD Competidor'
    });
    expect(comp.visibility).toBe('competidor');
    expect(comp.zone).toBe('competitors');

    const gym = validateWorkoutPayload({
      id: 'wod-gym-1',
      visibility: 'gimnasio',
      title: 'Rutina Gimnasio'
    });
    expect(gym.visibility).toBe('gimnasio');
    expect(gym.zone).toBe('traditional');

    const both = validateWorkoutPayload({
      id: 'wod-both-1',
      visibility: 'ambos',
      zone: 'competitors',
      title: 'Movilidad Compartida'
    });
    expect(both.visibility).toBe('ambos');
    expect(both.zone).toBe('competitors');

    // Rechaza ausencia o valor inválido de visibility (sin fallback silencioso)
    expect(() =>
      validateWorkoutPayload({
        id: 'wod-missing-vis',
        zone: 'traditional',
        title: 'Sin Visibilidad'
      })
    ).toThrow();

    expect(() =>
      validateWorkoutPayload({
        id: 'wod-bad-vis',
        visibility: 'todos',
        title: 'Visibilidad Inválida'
      })
    ).toThrow();

    // Rechaza contradicción explícita entre visibility y zone
    expect(() =>
      validateWorkoutPayload({
        id: 'wod-mismatch-1',
        visibility: 'competidor',
        zone: 'traditional',
        title: 'Contradicción Competidor'
      })
    ).toThrow();

    expect(() =>
      validateWorkoutPayload({
        id: 'wod-mismatch-2',
        visibility: 'gimnasio',
        zone: 'competitors',
        title: 'Contradicción Gimnasio'
      })
    ).toThrow();
  });

  it('aplica visibilidad estricta por perfil y resuelve perfiles duales de forma exclusiva', () => {
    const compUser = { id: 'u1', role: 'athlete', accessZones: ['competitors'] };
    const dualZonesUser = { id: 'u2', role: 'athlete', accessZones: ['competitors', 'traditional'] };
    const gymUser = { id: 'u3', role: 'athlete', accessZones: ['traditional'] };
    const adminUser = { id: 'a1', role: 'admin', accessZones: ['competitors', 'traditional'] };
    const previewCompUser = { id: 'u1', role: 'admin', isPreviewMode: true, accessZones: ['competitors'] };
    const previewGymUser = { id: 'u3', role: 'admin', isPreviewMode: true, accessZones: ['traditional'] };

    expect(resolveUserProfileType(compUser)).toBe('competidor');
    expect(resolveUserProfileType(dualZonesUser)).toBe('competidor');
    expect(resolveUserProfileType(gymUser)).toBe('gimnasio');
    expect(resolveUserProfileType(adminUser)).toBe('admin');
    expect(resolveUserProfileType(previewCompUser)).toBe('competidor');
    expect(resolveUserProfileType(previewGymUser)).toBe('gimnasio');
    expect(resolveUserProfileType(null)).toBeNull();

    // Competidor: solo ve competidor + ambos (bloquea gimnasio)
    const compVisible = filterWorkoutsByProfile(SAMPLE_WORKOUTS, 'competidor').map(w => w.id);
    expect(compVisible).toEqual(['w-comp', 'w-both']);
    expect(canProfileViewWorkout('competidor', SAMPLE_WORKOUTS[1])).toBe(false);

    // Gimnasio: solo ve gimnasio + ambos (bloquea competidor)
    const gymVisible = filterWorkoutsByProfile(SAMPLE_WORKOUTS, 'gimnasio').map(w => w.id);
    expect(gymVisible).toEqual(['w-gym', 'w-both']);
    expect(canProfileViewWorkout('gimnasio', SAMPLE_WORKOUTS[0])).toBe(false);

    // Admin ve los 3; perfil nulo/anónimo no ve ninguno
    expect(filterWorkoutsByProfile(SAMPLE_WORKOUTS, 'admin')).toHaveLength(3);
    expect(filterWorkoutsByProfile(SAMPLE_WORKOUTS, null)).toEqual([]);
  });

  it('restringe asignaciones de grupos heterogéneos únicamente a entrenamientos "ambos"', () => {
    const onlyCompGroup = [{ id: '1', role: 'athlete', accessZones: ['competitors'] }];
    const onlyGymGroup = [{ id: '2', role: 'athlete', accessZones: ['traditional'] }];
    const mixedGroup = [
      { id: '1', role: 'athlete', accessZones: ['competitors'] },
      { id: '2', role: 'athlete', accessZones: ['traditional'] }
    ];

    expect(filterWorkoutsForGroupAthletes(SAMPLE_WORKOUTS, onlyCompGroup).map(w => w.id)).toEqual([
      'w-comp',
      'w-both'
    ]);
    expect(filterWorkoutsForGroupAthletes(SAMPLE_WORKOUTS, onlyGymGroup).map(w => w.id)).toEqual([
      'w-gym',
      'w-both'
    ]);
    expect(filterWorkoutsForGroupAthletes(SAMPLE_WORKOUTS, mixedGroup).map(w => w.id)).toEqual([
      'w-both'
    ]);
  });

  it('resuelve zonas y visibilidad de forma coherente y fail-closed', () => {
    expect(isWorkoutVisibleInZone(SAMPLE_WORKOUTS[0], 'competitors')).toBe(true);
    expect(isWorkoutVisibleInZone(SAMPLE_WORKOUTS[0], 'traditional')).toBe(false);
    expect(isWorkoutVisibleInZone(SAMPLE_WORKOUTS[1], 'traditional')).toBe(true);
    expect(isWorkoutVisibleInZone(SAMPLE_WORKOUTS[1], 'competitors')).toBe(false);
    expect(isWorkoutVisibleInZone(SAMPLE_WORKOUTS[2], 'competitors')).toBe(true);
    expect(isWorkoutVisibleInZone(SAMPLE_WORKOUTS[2], 'traditional')).toBe(true);

    expect(deriveZoneFromVisibility('competidor')).toBe('competitors');
    expect(deriveZoneFromVisibility('gimnasio')).toBe('traditional');
    expect(deriveZoneFromVisibility('ambos', 'competitors')).toBe('competitors');
    expect(deriveZoneFromVisibility('invalido')).toBeNull();
    expect(resolveWorkoutVisibility({ zone: 'other' })).toBeNull();
  });

  it('incluye migración SQL y esquema con RLS, restricciones y triggers de visibilidad', () => {
    const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
    const migrationSql = fs.readFileSync(
      path.resolve(repoRoot, 'supabase/migrations/20261213_workout_visibility.sql'),
      'utf8'
    );
    const schemaSql = fs.readFileSync(
      path.resolve(repoRoot, 'supabase_schema.sql'),
      'utf8'
    );

    [migrationSql, schemaSql].forEach(sql => {
      expect(sql).toContain('resolve_user_workout_profile');
      expect(sql).toContain('can_view_workout_visibility');
      expect(sql).toContain('workouts_visibility_zone_chk');
      expect(sql).toContain('tr_validate_box_schedule_visibility');
      expect(sql).toContain('tr_validate_weekly_plan_visibility');
    });
  });
});
