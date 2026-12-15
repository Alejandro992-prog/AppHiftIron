import { describe, it, expect, beforeEach, vi } from 'vitest';

vi.mock('../../lib/supabase', () => ({
  supabase: null,
  isSupabaseConfigured: false
}));

import {
  validateAthletePayload,
  validateWorkoutPayload,
  validateGroupPayload
} from '../validators';
import { groupService } from '../../services/groupService';
import { detectCoachWebPortal } from '../portalMode';

// Mock localStorage for node test runner
const localStorageMock = (() => {
  let store = {};
  return {
    getItem: (key) => store[key] || null,
    setItem: (key, value) => { store[key] = String(value); },
    removeItem: (key) => { delete store[key]; },
    clear: () => { store = {}; }
  };
})();

globalThis.localStorage = localStorageMock;

describe('Feature 1: Subscription Renewal Date & Group in Athletes', () => {
  it('validates athlete payload with subscription_renewal_date and group_id', () => {
    const validAthlete = {
      id: '123e4567-e89b-12d3-a456-426614174000',
      name: 'Carlos CrossFit',
      email: 'carlos@example.com',
      role: 'athlete',
      subscription_renewal_date: '2026-11-01',
      group_id: '123e4567-e89b-12d3-a456-426614174001'
    };

    const parsed = validateAthletePayload(validAthlete);
    expect(parsed.subscription_renewal_date).toBe('2026-11-01');
    expect(parsed.group_id).toBe('123e4567-e89b-12d3-a456-426614174001');
  });

  it('allows athlete payload without subscription renewal date (optional/nullable)', () => {
    const athleteNoRenewal = {
      id: '123e4567-e89b-12d3-a456-426614174000',
      name: 'Lucia Gómez',
      email: 'lucia@example.com',
      role: 'athlete'
    };

    const parsed = validateAthletePayload(athleteNoRenewal);
    expect(parsed.name).toBe('Lucia Gómez');
    expect(parsed.subscription_renewal_date == null).toBe(true);
  });
});

describe('Feature 2: Dual-View Workout Programming (Classic vs Structured)', () => {
  it('validates a classic workout with free-text content and timer settings', () => {
    const classicWorkout = {
      id: 'wod_test_classic_1',
      visibility: 'competidor',
      zone: 'competitors',
      title: 'WOD Murph Tribute',
      category: 'crossfit_competitor',
      type: 'CROSSFIT COMPETITORS',
      duration: '45 MIN',
      view_mode: 'classic',
      classic_content: '1 Mile Run\n100 Pull-ups\n200 Push-ups\n300 Air Squats\n1 Mile Run',
      timer_settings: {
        enabled: true,
        type: 'fortime',
        minutes: 45
      }
    };

    const parsed = validateWorkoutPayload(classicWorkout);
    expect(parsed.view_mode).toBe('classic');
    expect(parsed.classic_content).toContain('1 Mile Run');
    expect(parsed.timer_settings.type).toBe('fortime');
    expect(parsed.timer_settings.minutes).toBe(45);
  });

  it('validates a structured workout with sections and exercises', () => {
    const structuredWorkout = {
      id: 'wod_test_structured_1',
      visibility: 'gimnasio',
      zone: 'traditional',
      title: 'Back Squat & Metcon',
      category: 'gym',
      type: 'GIMNASIO / MUSCULACIÓN',
      duration: '60 MIN',
      view_mode: 'structured',
      sections: [
        {
          name: 'Fuerza',
          exercises: [{ name: 'Back Squat', sets: '5', reps: '5' }]
        }
      ]
    };

    const parsed = validateWorkoutPayload(structuredWorkout);
    expect(parsed.view_mode).toBe('structured');
    expect(parsed.sections).toHaveLength(1);
    expect(parsed.sections[0].exercises[0].name).toBe('Back Squat');
  });
});

describe('Feature 3: Group Management Module', () => {
  beforeEach(() => {
    localStorageMock.clear();
  });

  it('validates group payload', () => {
    const groupPayload = {
      name: 'Competidores Mañanas',
      description: 'Grupo élite de 07:00 a 08:30',
      color: '#ff2d78'
    };

    const parsed = validateGroupPayload(groupPayload);
    expect(parsed.name).toBe('Competidores Mañanas');
    expect(parsed.color).toBe('#ff2d78');
  });

  it('creates, retrieves and deletes groups using groupService', async () => {
    const newGroup = {
      name: 'RX Tardes',
      color: '#a855f7',
      description: 'Grupo avanzado'
    };

    const saved = await groupService.createGroup(newGroup);
    expect(saved.name).toBe('RX Tardes');
    expect(saved.id).toBeDefined();

    const allGroups = await groupService.getGroups();
    expect(allGroups.some(g => g.name === 'RX Tardes')).toBe(true);

    const deleted = await groupService.deleteGroup(saved.id);
    expect(deleted).toBe(true);

    const afterDelete = await groupService.getGroups();
    expect(afterDelete.some(g => g.id === saved.id)).toBe(false);
  });

  it('assigns and removes athletes from groups in groupService local fallback', async () => {
    const group = await groupService.createGroup({ name: 'CrossFit Morning', color: '#38bdf8' });
    const athlete = { id: '123e4567-e89b-12d3-a456-426614174099', name: 'Laura', email: 'laura@test.com' };
    localStorageMock.setItem('athletes', JSON.stringify([athlete]));

    await groupService.assignAthleteToGroup(athlete.id, group.id);
    const updatedAthletes = JSON.parse(localStorageMock.getItem('athletes') || '[]');
    expect(updatedAthletes.find(a => a.id === athlete.id)?.group_id).toBe(group.id);

    await groupService.removeAthleteFromGroup(athlete.id);
    const clearedAthletes = JSON.parse(localStorageMock.getItem('athletes') || '[]');
    expect(clearedAthletes.find(a => a.id === athlete.id)?.group_id).toBeNull();
  });
});

describe('Feature 4: Coach Web Portal Detection (Domain / Route / Native APK)', () => {
  it('activates Coach Web Portal on dedicated /coach route or coach.* subdomain', () => {
    expect(detectCoachWebPortal({ pathname: '/coach', innerWidth: 390, isNative: false })).toBe(true);
    expect(detectCoachWebPortal({ hostname: 'coach.hiftironbox.com', innerWidth: 390, isNative: false })).toBe(true);
    expect(
      detectCoachWebPortal({
        hostname: 'panel.miironbox.es',
        configuredCoachDomain: 'panel.miironbox.es',
        innerWidth: 500,
        isNative: false
      })
    ).toBe(true);
  });

  it('activates Coach Web Portal when accessed from a desktop PC browser on the web domain', () => {
    expect(detectCoachWebPortal({ pathname: '/', hostname: 'hiftironbox.com', innerWidth: 1440, isNative: false })).toBe(true);
  });

  it('always keeps Mobile App mode inside Capacitor native Android/iOS APK or ?mode=mobile', () => {
    expect(detectCoachWebPortal({ pathname: '/coach', innerWidth: 1440, isNative: true })).toBe(false);
    expect(detectCoachWebPortal({ pathname: '/', search: '?mode=mobile', innerWidth: 1440, isNative: false })).toBe(false);
  });
});
