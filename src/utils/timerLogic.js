/**
 * Motor puro y acotado para cronómetros ON / OFF (Trabajo / Descanso)
 * Garantiza invariantes numéricas y evita bloqueos del hilo UI tras segundo plano.
 */

export function clampInt(value, min, max, fallback) {
  if (value === null || value === undefined || value === '') return fallback;
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  const rounded = Math.round(num);
  return Math.max(min, Math.min(max, rounded));
}

export function formatShortDuration(totalSec) {
  const safe = clampInt(totalSec, 0, 3600, 0);
  if (safe < 60) return `${safe}s`;
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return s === 0 ? `${m}m` : `${m}:${String(s).padStart(2, '0')}`;
}

export function computeOnOffTotalSeconds(workSeconds, restSeconds, totalRounds) {
  const w = clampInt(workSeconds, 5, 3600, 40);
  const rst = clampInt(restSeconds, 0, 3600, 20);
  const r = clampInt(totalRounds, 1, 99, 6);
  return r * w + Math.max(0, r - 1) * rst;
}

export function formatOnOffSummary(workSeconds, restSeconds, totalRounds) {
  const w = clampInt(workSeconds, 5, 3600, 40);
  const rst = clampInt(restSeconds, 0, 3600, 20);
  const r = clampInt(totalRounds, 1, 99, 6);
  return `ON/OFF • ${r}×(${formatShortDuration(w)} ON / ${formatShortDuration(rst)} OFF)`;
}

/**
 * Avanza un cronómetro ON/OFF de forma determinista y acotada.
 * @param {object} state
 * @param {number} elapsedSeconds
 * @returns {object} nuevo estado + `event` ('none'|'to_off'|'to_on'|'finished') + `countdownTick` (1|2|3|null)
 */
export function advanceOnOffTimer(state, elapsedSeconds = 1) {
  const workSeconds = clampInt(state?.workSeconds, 5, 3600, 40);
  const restSeconds = clampInt(state?.restSeconds, 0, 3600, 20);
  const totalRounds = clampInt(state?.totalRounds, 1, 99, 6);
  let round = clampInt(state?.round, 1, totalRounds, 1);
  let phase = state?.phase === 'off' && restSeconds > 0 ? 'off' : 'on';
  const maxPhaseSec = phase === 'on' ? workSeconds : restSeconds;
  let remaining = clampInt(state?.remaining, 0, maxPhaseSec, maxPhaseSec);
  let completedRounds = clampInt(state?.completedRounds, 0, totalRounds, 0);
  let finished = Boolean(state?.finished);

  let dt = clampInt(elapsedSeconds, 0, 86400, 0);
  if (finished || dt === 0) {
    return {
      phase,
      remaining,
      round,
      totalRounds,
      workSeconds,
      restSeconds,
      completedRounds,
      finished,
      event: 'none',
      countdownTick: null
    };
  }

  let event = 'none';
  let steps = 0;
  const maxTransitions = totalRounds * 2 + 2;

  while (dt > 0 && !finished && steps < maxTransitions) {
    steps += 1;

    if (dt < remaining) {
      remaining -= dt;
      dt = 0;
      break;
    }

    dt -= remaining;

    if (phase === 'on') {
      if (round >= totalRounds) {
        finished = true;
        remaining = 0;
        completedRounds = totalRounds;
        event = 'finished';
        dt = 0;
        break;
      }

      if (restSeconds === 0) {
        completedRounds = round;
        round += 1;
        phase = 'on';
        remaining = workSeconds;
        event = 'to_on';
      } else {
        phase = 'off';
        remaining = restSeconds;
        event = 'to_off';
      }
    } else {
      completedRounds = round;
      round += 1;
      phase = 'on';
      remaining = workSeconds;
      event = 'to_on';
    }
  }

  const countdownTick =
    !finished && event === 'none' && remaining >= 1 && remaining <= 3
      ? remaining
      : null;

  return {
    phase,
    remaining,
    round,
    totalRounds,
    workSeconds,
    restSeconds,
    completedRounds,
    finished,
    event,
    countdownTick
  };
}
