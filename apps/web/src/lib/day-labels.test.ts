import { describe, expect, it } from 'vitest';
import { formatDayLabel, relativeDay } from './day-labels';

describe('day labels', () => {
  const now = new Date('2026-12-02T12:00:00Z');

  it('names today, yesterday and tomorrow in the user’s timezone', () => {
    expect(relativeDay('2026-12-02', 'UTC', now)).toBe('Today');
    expect(relativeDay('2026-12-01', 'UTC', now)).toBe('Yesterday');
    expect(relativeDay('2026-12-03', 'UTC', now)).toBe('Tomorrow');
    expect(relativeDay('2026-12-03', 'Pacific/Kiritimati', now)).toBe('Today');
    expect(relativeDay('2026-11-20', 'UTC', now)).toBeNull();
  });

  it('adds the year only for other years', () => {
    expect(formatDayLabel('2026-12-02', '2026-12-02')).toBe('Wednesday, December 2');
    expect(formatDayLabel('2025-12-02', '2026-12-02')).toBe('Tuesday, December 2, 2025');
  });
});
