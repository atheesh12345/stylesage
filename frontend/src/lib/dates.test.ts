import { describe, expect, it } from 'vitest';
import { addDays, daysAgo, startOfWeek } from './dates';

describe('dates', () => {
  it('does calendar arithmetic across month ends', () => {
    expect(addDays('2026-11-30', 1)).toBe('2026-12-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });
  it('finds the Monday of the week', () => {
    expect(startOfWeek('2026-12-07')).toBe('2026-12-07'); // a Monday
    expect(startOfWeek('2026-12-13')).toBe('2026-12-07'); // Sunday
  });
  it('counts days ago', () => {
    expect(daysAgo('2026-12-01', '2026-12-07')).toBe(6);
  });
});
