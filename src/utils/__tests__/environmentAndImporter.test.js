import { describe, it, expect } from 'vitest';
import {
  validateGymRegistrationPayload,
  validateCompetitorOnboardingPayload,
  validateWorkoutPayload
} from '../validators';
import { computeGymTrialState } from '../../context/AuthContext';
import { detectCoachWebPortal } from '../portalMode';

describe('Aislamiento de entornos, onboarding Competidores, trial 15 días y Modo Ventana', () => {
  it('valida el registro de Gimnasio con contraseña >= 8 y consentimiento obligatorio', () => {
    const valid = validateGymRegistrationPayload({
      email: 'GymUser@Example.COM',
      password: 'PasswordSegura123',
      name: 'Carlos Gómez',
      phone: '612345678',
      acceptTerms: true,
      healthReadinessConsent: false
    });
    expect(valid.email).toBe('gymuser@example.com');
    expect(valid.acceptTerms).toBe(true);

    expect(() =>
      validateGymRegistrationPayload({
        email: 'bad@example.com',
        password: '123',
        name: 'Ana',
        phone: '612345678',
        acceptTerms: true
      })
    ).toThrow();

    expect(() =>
      validateGymRegistrationPayload({
        email: 'ana@example.com',
        password: 'Password123',
        name: 'Ana Ruiz',
        phone: '612345678',
        acceptTerms: false
      })
    ).toThrow();
  });

  it('exige datos personales y contraseña en onboarding de Competidores por invitación', () => {
    expect(() =>
      validateCompetitorOnboardingPayload(
        {
          name: 'Laura Pérez',
          phone: '600111222',
          experience: 'Competidor Rx',
          focus: 'WODs',
          acceptTerms: true
        },
        { requirePassword: true }
      )
    ).toThrow();

    const ok = validateCompetitorOnboardingPayload(
      {
        name: 'Laura Pérez',
        phone: '600111222',
        experience: 'Competidor Rx',
        focus: 'Halterofilia & WODs',
        password: 'MiClaveSegura2026',
        acceptTerms: true,
        healthReadinessConsent: true
      },
      { requirePassword: true }
    );
    expect(ok.name).toBe('Laura Pérez');
    expect(ok.healthReadinessConsent).toBe(true);
  });

  it('bloquea acceso en Gimnasio a partir del día 15 de prueba gratuita', () => {
    const start = Date.UTC(2026, 11, 1, 10, 0, 0);
    const end = start + 15 * 86400000;
    const trialUser = {
      id: 'u1',
      role: 'athlete',
      billingStatus: 'trial',
      trialStartedAt: new Date(start).toISOString(),
      trialEndsAt: new Date(end).toISOString()
    };

    const day5 = computeGymTrialState(trialUser, null, start + 5 * 86400000);
    expect(day5.isTrial).toBe(true);
    expect(day5.isExpired).toBe(false);
    expect(day5.daysRemaining).toBe(10);

    const day15 = computeGymTrialState(trialUser, null, end + 1000);
    expect(day15.isTrial).toBe(true);
    expect(day15.isExpired).toBe(true);
    expect(day15.daysRemaining).toBe(0);

    const paid = computeGymTrialState(
      trialUser,
      { status: 'active', plan: { price_cents: 4500 } },
      end + 100000
    );
    expect(paid.isExpired).toBe(false);

    // Fail-secure si billingStatus === 'trial' sin fechas verificables
    const unknownDatesTrial = computeGymTrialState({
      id: 'u2',
      role: 'athlete',
      billingStatus: 'trial'
    });
    expect(unknownDatesTrial.isTrial).toBe(true);
    expect(unknownDatesTrial.isExpired).toBe(true);
  });

  it('acepta 1..3 partes JPEG válidas en Modo Ventana y bloquea SVG/HTML', () => {
    const sampleJpeg = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD=';
    const validWorkout = validateWorkoutPayload({
      id: 'wod-window-1',
      zone: 'competitors',
      title: 'Sesión Modo Ventana 2 Partes',
      timerSettings: {
        enabled: true,
        layout: 'window_framed',
        importMode: 'window',
        coachName: 'Head Coach',
        windowParts: [
          { partIndex: 1, title: 'Parte 1', fileName: 'parte1.pdf', pages: [sampleJpeg] },
          { partIndex: 2, title: 'Parte 2', fileName: 'parte2.pdf', pages: [sampleJpeg] }
        ]
      },
      sections: [
        {
          name: 'Bloque D - Ejercicio 1',
          subtitle: 'Parte 1',
          groupTimer: { type: 'amrap', minutes: 12, seconds: 720, label: 'AMRAP 12 min' },
          exercises: [{ name: '10 Thrusters' }]
        }
      ]
    });
    expect(validWorkout.timer_settings.windowParts).toHaveLength(2);

    expect(() =>
      validateWorkoutPayload({
        id: 'wod-bad-svg',
        zone: 'competitors',
        title: 'Intento XSS SVG',
        timerSettings: {
          layout: 'window_framed',
          importMode: 'window',
          windowParts: [
            {
              partIndex: 1,
              title: 'Parte 1',
              fileName: 'evil.svg',
              pages: ['data:image/svg+xml;base64,PHN2Zy8+']
            }
          ]
        },
        sections: [{ name: 'Bloque A', exercises: [{ name: '10 Burpees' }] }]
      })
    ).toThrow();
  });

  it('enruta /competidores y /gimnasio al entorno de app aunque sea navegador de escritorio', () => {
    expect(
      detectCoachWebPortal({
        pathname: '/competidores',
        search: '',
        hostname: 'ironprogram-brown.vercel.app',
        innerWidth: 1440,
        isNative: false
      })
    ).toBe(false);

    expect(
      detectCoachWebPortal({
        pathname: '/gimnasio',
        search: '',
        hostname: 'ironprogram-brown.vercel.app',
        innerWidth: 1440,
        isNative: false
      })
    ).toBe(false);
  });
});
