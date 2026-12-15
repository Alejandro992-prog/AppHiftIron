import { describe, it, expect } from 'vitest';
import {
  clampInt,
  formatShortDuration,
  computeOnOffTotalSeconds,
  formatOnOffSummary,
  advanceOnOffTimer,
} from '../timerLogic.js';
import { validateWorkoutPayload } from '../validators.js';

describe('timerLogic - clampInt', () => {
  it('clamps out-of-range integers and rounds decimals', () => {
    expect(clampInt(45, 5, 3600, 40)).toBe(45);
    expect(clampInt(1, 5, 3600, 40)).toBe(5);
    expect(clampInt(9999, 5, 3600, 40)).toBe(3600);
    expect(clampInt(42.6, 5, 3600, 40)).toBe(43);
    expect(clampInt('30', 0, 3600, 20)).toBe(30);
  });

  it('returns fallback for NaN, Infinity, null, undefined, or empty string', () => {
    expect(clampInt(NaN, 5, 3600, 40)).toBe(40);
    expect(clampInt(Infinity, 5, 3600, 40)).toBe(40);
    expect(clampInt(-Infinity, 5, 3600, 40)).toBe(40);
    expect(clampInt(null, 5, 3600, 40)).toBe(40);
    expect(clampInt(undefined, 5, 3600, 40)).toBe(40);
    expect(clampInt('', 5, 3600, 40)).toBe(40);
  });
});

describe('timerLogic - formatting & totals', () => {
  it('formats short durations cleanly', () => {
    expect(formatShortDuration(40)).toBe('40s');
    expect(formatShortDuration(60)).toBe('1m');
    expect(formatShortDuration(90)).toBe('1:30');
    expect(formatShortDuration(0)).toBe('0s');
  });

  it('computes total ON/OFF duration without trailing rest after the final round', () => {
    // 6 rounds * 40s + 5 rests * 20s = 240 + 100 = 340s
    expect(computeOnOffTotalSeconds(40, 20, 6)).toBe(340);
    // 1 round * 90s + 0 rests = 90s
    expect(computeOnOffTotalSeconds(90, 30, 1)).toBe(90);
    // Zero rest allowed
    expect(computeOnOffTotalSeconds(45, 0, 4)).toBe(180);
  });

  it('builds consistent ON/OFF summary labels', () => {
    expect(formatOnOffSummary(40, 20, 6)).toBe('ON/OFF • 6×(40s ON / 20s OFF)');
    expect(formatOnOffSummary(90, 0, 5)).toBe('ON/OFF • 5×(1:30 ON / 0s OFF)');
  });
});

describe('timerLogic - advanceOnOffTimer', () => {
  const baseState = {
    phase: 'on',
    remaining: 40,
    round: 1,
    totalRounds: 3,
    workSeconds: 40,
    restSeconds: 20,
    completedRounds: 0,
    finished: false,
  };

  it('decrements normally and emits countdownTick on 3, 2, 1', () => {
    const step1 = advanceOnOffTimer(baseState, 1);
    expect(step1.phase).toBe('on');
    expect(step1.remaining).toBe(39);
    expect(step1.event).toBe('none');
    expect(step1.countdownTick).toBeNull();

    const nearEnd = advanceOnOffTimer({ ...baseState, remaining: 4 }, 1);
    expect(nearEnd.remaining).toBe(3);
    expect(nearEnd.countdownTick).toBe(3);

    const tick2 = advanceOnOffTimer({ ...baseState, remaining: 3 }, 1);
    expect(tick2.remaining).toBe(2);
    expect(tick2.countdownTick).toBe(2);

    const tick1 = advanceOnOffTimer({ ...baseState, remaining: 2 }, 1);
    expect(tick1.remaining).toBe(1);
    expect(tick1.countdownTick).toBe(1);
  });

  it('transitions from ON to OFF on non-final rounds', () => {
    const next = advanceOnOffTimer({ ...baseState, remaining: 1 }, 1);
    expect(next.phase).toBe('off');
    expect(next.remaining).toBe(20);
    expect(next.round).toBe(1);
    expect(next.event).toBe('to_off');
    expect(next.finished).toBe(false);
  });

  it('transitions from OFF to next ON round and increments completedRounds', () => {
    const next = advanceOnOffTimer(
      { ...baseState, phase: 'off', remaining: 1, round: 1, completedRounds: 0 },
      1
    );
    expect(next.phase).toBe('on');
    expect(next.remaining).toBe(40);
    expect(next.round).toBe(2);
    expect(next.completedRounds).toBe(1);
    expect(next.event).toBe('to_on');
    expect(next.finished).toBe(false);
  });

  it('jumps directly to next ON round when restSeconds is 0', () => {
    const next = advanceOnOffTimer(
      { ...baseState, restSeconds: 0, remaining: 1, round: 1, completedRounds: 0 },
      1
    );
    expect(next.phase).toBe('on');
    expect(next.remaining).toBe(40);
    expect(next.round).toBe(2);
    expect(next.completedRounds).toBe(1);
    expect(next.event).toBe('to_on');
  });

  it('finishes cleanly on the final ON round without running trailing OFF rest', () => {
    const next = advanceOnOffTimer(
      { ...baseState, phase: 'on', remaining: 1, round: 3, completedRounds: 2 },
      1
    );
    expect(next.finished).toBe(true);
    expect(next.remaining).toBe(0);
    expect(next.completedRounds).toBe(3);
    expect(next.event).toBe('finished');
  });

  it('handles huge background elapsedSeconds safely without hanging', () => {
    const next = advanceOnOffTimer(baseState, 50000);
    expect(next.finished).toBe(true);
    expect(next.remaining).toBe(0);
    expect(next.completedRounds).toBe(3);
    expect(next.event).toBe('finished');
  });
});

describe('validateWorkoutPayload - ON/OFF integration', () => {
  it('accepts and clamps onoff timers in both timerSettings and sections[].groupTimer', () => {
    const payload = validateWorkoutPayload({
      id: 'w-onoff-1',
      title: 'Intervalos ON/OFF',
      visibility: 'competidor',
      zone: 'competitors',
      viewMode: 'classic',
      timerSettings: {
        enabled: true,
        type: 'onoff',
        rounds: 120, // clamped to 99
        workSeconds: 45.4, // rounded to 45
        restSeconds: -10, // clamped to 0
      },
      sections: [
        {
          id: 'sec-1',
          name: 'Bloque A',
          type: 'Metcon',
          groupTimer: {
            enabled: true,
            type: 'onoff',
            rounds: 8,
            workSeconds: 40,
            restSeconds: 20,
            label: 'ON/OFF • 8×(40s ON / 20s OFF)',
          },
          exercises: [],
        },
      ],
    });

    expect(payload.timer_settings.type).toBe('onoff');
    expect(payload.timer_settings.rounds).toBe(99);
    expect(payload.timer_settings.workSeconds).toBe(45);
    expect(payload.timer_settings.restSeconds).toBe(0);

    expect(payload.sections[0].groupTimer.type).toBe('onoff');
    expect(payload.sections[0].groupTimer.rounds).toBe(8);
    expect(payload.sections[0].groupTimer.workSeconds).toBe(40);
    expect(payload.sections[0].groupTimer.restSeconds).toBe(20);
  });

  it('handles NaN/Infinity ON/OFF numbers gracefully via clampInt defaults', () => {
    const payload = validateWorkoutPayload({
      id: 'w-onoff-2',
      title: 'Test NaN',
      visibility: 'gimnasio',
      zone: 'traditional',
      viewMode: 'classic',
      timerSettings: {
        enabled: true,
        type: 'onoff',
        rounds: NaN,
        workSeconds: Infinity,
        restSeconds: 'invalid',
      },
      sections: [],
    });

    expect(payload.timer_settings.rounds).toBe(6);
    expect(payload.timer_settings.workSeconds).toBe(40);
    expect(payload.timer_settings.restSeconds).toBe(20);
  });
});
