import { describe, expect, it, vi } from 'vitest';
import { armedConfirm, frameDate } from './lab.ts';

describe('frameDate', () => {
  it('uses the In Detail date style on every page', () => {
    expect(frameDate(new Date(2026, 11, 14))).toBe('14 December');
  });
  it('adds the weekday for the hub', () => {
    expect(frameDate(new Date(2026, 11, 14), true)).toBe('Monday 14 December');
  });
});

describe('armedConfirm', () => {
  it('needs a second press to confirm', () => {
    const seen: boolean[] = [];
    const gate = armedConfirm(a => seen.push(a));
    expect(gate.press()).toBe(false);
    expect(gate.armed).toBe(true);
    expect(gate.press()).toBe(true);
    expect(gate.armed).toBe(false);
    expect(seen).toEqual([true, false]);
  });
  it('disarms after the wait or on other input', () => {
    vi.useFakeTimers();
    try {
      const gate = armedConfirm(() => {}, 3000);
      gate.press();
      vi.advanceTimersByTime(3001);
      expect(gate.armed).toBe(false);
      expect(gate.press()).toBe(false);
      gate.disarm();
      expect(gate.press()).toBe(false);
    } finally { vi.useRealTimers(); }
  });
});
