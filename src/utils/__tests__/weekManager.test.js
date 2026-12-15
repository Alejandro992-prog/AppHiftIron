import { describe, it, expect } from 'vitest';
import {
  parseLocalDateString,
  normalizeWeekKey,
  shiftWeekKey,
  getWeekDays,
  formatWeekRange,
  getWeekKey
} from '../weekManager';

describe('weekManager defensive date validation', () => {
  it('parses valid YYYY-MM-DD dates in local time and rejects invalid/out-of-range dates', () => {
    const valid = parseLocalDateString('2026-12-14');
    expect(valid).toBeInstanceOf(Date);
    expect(valid.getFullYear()).toBe(2026);
    expect(valid.getMonth()).toBe(11);
    expect(valid.getDate()).toBe(14);

    // Non-existent calendar dates
    expect(parseLocalDateString('2026-02-31')).toBeNull();
    expect(parseLocalDateString('2025-02-29')).toBeNull();

    // Out of range years
    expect(parseLocalDateString('1899-01-01')).toBeNull();
    expect(parseLocalDateString('2200-01-01')).toBeNull();

    // Corrupted inputs
    expect(parseLocalDateString(null)).toBeNull();
    expect(parseLocalDateString(undefined)).toBeNull();
    expect(parseLocalDateString('')).toBeNull();
    expect(parseLocalDateString('abc')).toBeNull();
    expect(parseLocalDateString('2026/12/14')).toBeNull();
  });

  it('normalizes valid and corrupted weekKeys without throwing', () => {
    const currentMonday = getWeekKey(new Date());

    expect(normalizeWeekKey('2026-12-16')).toBe('2026-12-14');
    expect(normalizeWeekKey(null)).toBe(currentMonday);
    expect(normalizeWeekKey(undefined)).toBe(currentMonday);
    expect(normalizeWeekKey('invalid-week')).toBe(currentMonday);
    expect(normalizeWeekKey('2026-02-31')).toBe(currentMonday);
  });

  it('handles shiftWeekKey, getWeekDays and formatWeekRange safely on valid and invalid inputs', () => {
    expect(shiftWeekKey('2026-12-14', 1)).toBe('2026-12-21');
    expect(shiftWeekKey('2026-12-14', -1)).toBe('2026-12-07');
    expect(() => shiftWeekKey('bad-key', 1)).not.toThrow();

    const days = getWeekDays('2026-12-14');
    expect(days).toHaveLength(7);
    expect(days[0].id).toBe('mon');
    expect(days[6].id).toBe('sun');

    const fallbackDays = getWeekDays('not-a-date');
    expect(fallbackDays).toHaveLength(7);

    expect(formatWeekRange('2026-12-14')).toBe('14 Dic - 20 Dic 2026');
    expect(() => formatWeekRange(undefined)).not.toThrow();
  });
});
