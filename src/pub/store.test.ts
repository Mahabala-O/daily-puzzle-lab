import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearRun, dailyProgress, dayNumber, dayState, emptyStats, loadDay, loadRun, loadStats, mergeStats, recordFinish, recordRun, saveDay, saveRun, validDay, validRun, validStats } from './store.ts';
import type { Answer, EndlessRun, Pairing, Round } from './types.ts';

const memory = new Map<string, string>();
beforeEach(() => {
  memory.clear();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => memory.get(k) ?? null,
    setItem: (k: string, v: string) => { memory.set(k, v); },
    removeItem: (k: string) => { memory.delete(k); },
  });
});
afterEach(() => vi.unstubAllGlobals());

const pairs: Pairing[] = Array.from({ length: 10 }, (_, i) => ({ a: `a${i}`, b: `b${i}`, stat: 'power' }));
const rounds: Round[] = pairs.map((p) => ({ type: 'hl', ...p }));
const fresh: Round[] = Array.from({ length: 10 }, (_, i) => ({ type: 'hl', a: `x${i}`, b: `y${i}`, stat: 'torque' }));
const right = (n: number): Answer[] => Array.from({ length: 10 }, (_, i) => ({ pick: 0, correct: i < n }));

describe('day number', () => {
  it('makes 14 December 2026 #1, by local date', () => {
    expect(dayNumber(new Date(2026, 11, 14, 0, 1))).toBe(1);
    expect(dayNumber(new Date(2026, 11, 14, 23, 59))).toBe(1);
    expect(dayNumber(new Date(2026, 11, 15, 0, 0))).toBe(2);
    expect(dayNumber(new Date(2027, 0, 1))).toBe(19);
    expect(dayNumber(new Date(2026, 0, 1))).toBe(1);
  });
});

describe('daily saves', () => {
  it('keeps the saved deal over a fresh one', () => {
    saveDay(4, { rounds, answers: right(2).slice(0, 3) });
    const p = loadDay(4, fresh);
    expect(p.rounds).toEqual(rounds);
    expect(p.answers).toHaveLength(3);
    expect(dayState(4)).toBe('playing');
    expect(dayState(5)).toBe('new');
    saveDay(4, { rounds, answers: right(7) });
    expect(dayState(4)).toBe('done');
    expect(dailyProgress(4)?.answers).toHaveLength(10);
  });
  it('starts afresh when a saved round can no longer be shown, and says so to every reader', () => {
    saveDay(4, { rounds, answers: right(3).slice(0, 3) });
    expect(dayState(4)).toBe('playing');
    // e.g. a data update removed a car, or took the saved stat off one of the two cars.
    expect(loadDay(4, fresh, (r) => r.type !== 'hl' || r.a !== 'a3').rounds).toEqual(fresh);
    // The stale save is replaced, so the hub chip and today's handoff agree with the game.
    expect(dailyProgress(4)).toEqual({ rounds: fresh, answers: [] });
    expect(dayState(4)).toBe('new');
  });
  it('gets the whole round to check, not just the ids', () => {
    saveDay(4, { rounds, answers: [] });
    const seen: unknown[] = [];
    loadDay(4, fresh, (r) => { seen.push(r); return true; });
    expect(seen[0]).toEqual(rounds[0]);
  });
  it('remembers a reveal that is still showing', () => {
    saveDay(4, { rounds, answers: right(2).slice(0, 2), seen: 1 });
    expect(loadDay(4, fresh).seen).toBe(1);
    saveDay(4, { rounds, answers: right(2).slice(0, 2) });
    expect(loadDay(4, fresh).seen).toBeUndefined();
    saveDay(4, { rounds, answers: right(2).slice(0, 2), seen: 2 });
    expect(loadDay(4, fresh).seen).toBeUndefined();
    for (const seen of [0, 3, -1, 1.5, '1']) expect(validDay({ rounds, answers: right(2).slice(0, 2), seen }), String(seen)).toBe(false);
    expect(validDay({ rounds, answers: [], seen: 0 })).toBe(true);
  });
  it('rejects junk', () => {
    const junk: unknown[] = [
      null, 3, 'x', [], {}, { rounds, answers: 'no' },
      { rounds: rounds.slice(0, 9), answers: [] },
      { rounds: [...rounds.slice(0, 9), { a: 'q', b: 'q', stat: 'power' }], answers: [] },
      { rounds: [...rounds.slice(0, 9), { a: 'q', b: 'r', stat: 'priceNew' }], answers: [] },
      { rounds: [...rounds.slice(0, 9), { a: 'q', b: 7, stat: 'power' }], answers: [] },
      { rounds, answers: [{ pick: 2, correct: true }] },
      { rounds, answers: [{ pick: 0, correct: 'yes' }] },
      { rounds, answers: right(10).concat(right(1)) },
    ];
    for (const j of junk) {
      expect(validDay(j), JSON.stringify(j)).toBe(false);
      memory.set('pub-argument:v1:day-9', JSON.stringify(j));
      memory.set('pub-argument:v1:day-9', JSON.stringify(j));
      expect(dailyProgress(9)).toBeNull();
      expect(loadDay(9, fresh)).toEqual({ rounds: fresh, answers: [] });
      expect(dayState(9)).toBe('new');
    }
    memory.set('pub-argument:v1:day-9', '{not json');
    expect(loadDay(9, fresh).rounds).toEqual(fresh);
  });
  it('survives blocked storage', () => {
    vi.stubGlobal('localStorage', { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); }, removeItem: () => { throw new Error('blocked'); } });
    expect(loadDay(1, fresh).rounds).toEqual(fresh);
    expect(saveDay(1, { rounds, answers: [] })).toBe(false);
    expect(loadStats().played).toBe(0);
    expect(() => clearRun()).not.toThrow();
  });
  it('only writes under its own prefix', () => {
    saveDay(1, { rounds, answers: [] });
    recordRun(3);
    saveRun({ seed: 1, step: 0, streak: 0, round: pairs[0], recent: [], over: false });
    for (const k of memory.keys()) expect(k.startsWith('pub-argument:v1:')).toBe(true);
  });
});

describe('endless saves', () => {
  const run: EndlessRun = { seed: 12345, step: 3, streak: 3, round: pairs[0], recent: ['a0', 'b0', 'c'], over: false, last: { pick: 1, correct: true } };
  it('round-trips and clears', () => {
    saveRun(run);
    expect(loadRun()).toEqual(run);
    saveRun({ ...run, champion: run.round.a });
    expect(loadRun()?.champion).toBe(run.round.a);
    clearRun();
    expect(loadRun()).toBeNull();
  });
  it('rejects junk', () => {
    const junk: unknown[] = [
      null, {}, { ...run, seed: -1 }, { ...run, seed: 2 ** 33 }, { ...run, step: 1.5 }, { ...run, streak: 9 },
      { ...run, round: { a: 'a', b: 'a', stat: 'power' } }, { ...run, recent: [1] }, { ...run, over: 'no' },
      { ...run, over: true, last: undefined }, { ...run, last: { pick: 3, correct: true } },
      { ...run, champion: 'nobody' }, { ...run, champion: 7 },
    ];
    for (const j of junk) {
      expect(validRun(j), JSON.stringify(j)).toBe(false);
      memory.set('pub-argument:v1:endless', JSON.stringify(j));
      expect(loadRun()).toBeNull();
    }
    saveRun(run);
    expect(loadRun((r) => r.b !== 'b0')).toBeNull();
    // The reveal of a round just won survives a reload, but only on a live run.
    const prev = { a: 'p', b: 'q', stat: 'torque' as const };
    expect(validRun({ ...run, prev })).toBe(true);
    expect(validRun({ ...run, prev: { a: 'p', b: 'p', stat: 'torque' } })).toBe(false);
    expect(validRun({ ...run, prev, over: true })).toBe(false);
    expect(validRun({ ...run, prev }, (r) => r.a !== 'p')).toBe(false);
  });
});

describe('restoring stats from a backup', () => {
  const st = (o: Partial<ReturnType<typeof emptyStats>>) => JSON.stringify({ ...emptyStats(), ...o });
  it('keeps a better Keep arguing record from either side', () => {
    // Only Keep arguing played on both sides: the backup's better run comes back.
    expect(mergeStats(st({ runs: 2, bestRun: 3 }), st({ runs: 5, bestRun: 9 }))).toMatchObject({ runs: 5, bestRun: 9 });
    // More dailies on this device, a better run in the backup: both survive.
    expect(mergeStats(st({ played: 4, totalScore: 30, runs: 1, bestRun: 2 }), st({ played: 2, totalScore: 15, runs: 3, bestRun: 7 })))
      .toMatchObject({ played: 4, totalScore: 30, runs: 3, bestRun: 7 });
    // More dailies in the backup: its daily record wins, the better run is kept.
    expect(mergeStats(st({ played: 1, bestRun: 12, runs: 9 }), st({ played: 6, bestRun: 4, runs: 2 }))).toMatchObject({ played: 6, bestRun: 12, runs: 9 });
  });
  it('changes nothing when the backup adds nothing, and ignores junk', () => {
    expect(mergeStats(st({ played: 4, runs: 2, bestRun: 5 }), st({ played: 3, runs: 1, bestRun: 5 }))).toBeNull();
    expect(mergeStats(st({ played: 4 }), '{nope')).toBeNull();
    expect(mergeStats(st({ played: 4 }), JSON.stringify({ played: -1 }))).toBeNull();
    expect(mergeStats(null, st({ played: 2 }))).toMatchObject({ played: 2 });
  });
});

describe('stats', () => {
  it('records a finished day once, with distribution and streaks', () => {
    recordFinish(1, right(7));
    recordFinish(1, right(10));
    recordFinish(2, right(10));
    recordFinish(4, right(3));
    const s = loadStats();
    expect(s.played).toBe(3);
    expect(s.totalScore).toBe(20);
    expect(s.bestScore).toBe(10);
    expect(s.streak).toBe(1);
    expect(s.bestStreak).toBe(2);
    expect(s.distribution[7]).toBe(1);
    expect(s.distribution[10]).toBe(1);
    expect(s.distribution[3]).toBe(1);
    expect(s.distribution).toHaveLength(11);
  });
  it('ignores unfinished days', () => {
    recordFinish(1, right(7).slice(0, 9));
    expect(loadStats().played).toBe(0);
  });
  it('tracks the best run', () => {
    expect(recordRun(4)).toBe(true);
    expect(recordRun(2)).toBe(false);
    expect(recordRun(9)).toBe(true);
    expect(loadStats()).toMatchObject({ runs: 3, bestRun: 9 });
  });
  it('rejects junk stats', () => {
    for (const j of [null, {}, { ...loadStats(), played: -1 }, { ...loadStats(), distribution: [1, 2] }, { ...loadStats(), bestScore: 11 }]) {
      expect(validStats(j)).toBe(false);
      memory.set('pub-argument:v1:stats', JSON.stringify(j));
      expect(loadStats().played).toBe(0);
    }
  });
});
