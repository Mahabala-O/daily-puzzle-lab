import { describe, expect, it } from 'vitest';
import { ROUNDS } from './rounds.ts';
import { buildSchedule, LEGACY_DAYS, pastRounds, roundForDay } from './schedule.ts';

describe('daily schedule', () => {
  it('keeps the rounds that were played before the schedule existed', () => {
    expect(Array.from({ length: LEGACY_DAYS }, (_, i) => roundForDay(i + 1))).toEqual([0, 1, 2, 3, 4, 5]);
  });

  it('plays every round once before any repeats', () => {
    const firstPass = Array.from({ length: ROUNDS.length }, (_, i) => roundForDay(i + 1));
    expect(new Set(firstPass).size).toBe(ROUNDS.length);
  });

  it('never repeats a round within half a bank of days', () => {
    const s = buildSchedule(ROUNDS, 1000);
    const gap = Math.floor(ROUNDS.length / 2);
    for (let d = 0; d < s.length; d++) {
      const recent = s.slice(Math.max(0, d - gap), d);
      expect(recent, `day ${d + 1}`).not.toContain(s[d]);
    }
  });

  it('does not fall into a fixed loop', () => {
    const s = buildSchedule(ROUNDS, 300);
    const n = ROUNDS.length;
    expect(s.slice(100, 100 + n)).not.toEqual(s.slice(100 + n, 100 + 2 * n));
  });

  it('uses every round about equally over a long run', () => {
    const s = buildSchedule(ROUNDS, ROUNDS.length * 50);
    const counts = ROUNDS.map((_, i) => s.filter((x) => x === i).length);
    expect(Math.min(...counts)).toBeGreaterThan(35);
    expect(Math.max(...counts)).toBeLessThan(65);
  });

  it('adding a round later does not change past days', () => {
    const bank = ROUNDS.map((r) => ({ since: r.since }));
    const before = buildSchedule(bank, 200);
    const after = buildSchedule([...bank, { since: 120 }, { since: 120 }], 200);
    expect(after.slice(0, 119)).toEqual(before.slice(0, 119));
    expect(after.slice(119, 121).sort()).toEqual([bank.length, bank.length + 1]);
  });

  it('only offers rounds already played as practice', () => {
    const today = 40;
    const past = pastRounds(today);
    expect(past).not.toContain(roundForDay(today));
    for (const i of past) expect(Array.from({ length: today - 1 }, (_, d) => roundForDay(d + 1))).toContain(i);
  });
});
