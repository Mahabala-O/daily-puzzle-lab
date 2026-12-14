import { describe, expect, it } from 'vitest';
import { frameDate } from './lab.ts';

describe('frameDate', () => {
  it('uses the In Detail date style on every page', () => {
    expect(frameDate(new Date(2026, 11, 14))).toBe('14 December');
  });
  it('adds the weekday for the hub', () => {
    expect(frameDate(new Date(2026, 11, 14), true)).toBe('Monday 14 December');
  });
});
