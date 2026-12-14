import { afterEach, describe, expect, it, vi } from 'vitest';
import { nextPuzzle, todayStates, type TodayStates } from './today.ts';
import { puzzleNumber } from './how-early/daily.ts';
import { dayNumber as closeDay } from './close/store.ts';
import { dayNumber as detailDay } from './detail/store.ts';

afterEach(() => vi.unstubAllGlobals());

const states = (early: TodayStates['early'], close: TodayStates['close'], detail: TodayStates['detail']): TodayStates => ({ early, close, detail });

describe('nextPuzzle', () => {
  it('points to the next unfinished game after the current one, with how many are left', () => {
    expect(nextPuzzle('early', states('done', 'new', 'new'))).toEqual({ kind: 'next', id: 'close', name: 'Close Enough', path: 'close-enough/', left: 2 });
    expect(nextPuzzle('close', states('new', 'done', 'playing'))).toMatchObject({ id: 'detail', left: 2 });
  });
  it('wraps round to games earlier in the set', () => {
    expect(nextPuzzle('detail', states('playing', 'done', 'done'))).toMatchObject({ id: 'early', left: 1 });
    expect(nextPuzzle('close', states('new', 'done', 'done'))).toMatchObject({ id: 'early', left: 1 });
  });
  it('offers the current game last, for a practice round played before today’s', () => {
    expect(nextPuzzle('detail', states('done', 'done', 'new'))).toMatchObject({ id: 'detail', left: 1 });
  });
  it('sends the player to stats once all three are done', () => {
    expect(nextPuzzle('early', states('done', 'done', 'done'))).toEqual({ kind: 'all-done' });
  });
});

describe('todayStates', () => {
  function stub(entries: Record<string, unknown>) {
    const memory = new Map(Object.entries(entries).map(([k, v]) => [k, JSON.stringify(v)]));
    vi.stubGlobal('localStorage', { getItem: (k: string) => memory.get(k) ?? null, setItem: (k: string, v: string) => memory.set(k, v) });
  }
  const now = new Date(2026, 11, 14, 12);
  const round = (outcome: string | null, deadline: number | null = null) => ({ guesses: [], wider: false, deadline, outcome, score: 0 });

  it('reads each game’s own save under its existing key', () => {
    stub({
      [`how-early:v2:game:day-${puzzleNumber(now)}`]: { revealed: 5, log: [{ text: 'x', atClue: 1, kind: 'pick' }], status: 'done' },
      [`close-enough:v1:day-${closeDay(now)}`]: { results: [{ answer: 1, score: 50 }, null, null, null, null], bagDraws: 0, routeSoFar: [] },
      [`in-detail:v1:day-${detailDay(now)}`]: { ids: ['a', 'b', 'c', 'd', 'e'], rounds: [round('correct'), round('missed'), round('skipped'), round('timeout'), round('correct')], current: 5 },
    });
    expect(todayStates(now)).toEqual({ early: 'done', close: 'playing', detail: 'done' });
  });
  it('treats a missing or untouched save as not started', () => {
    stub({
      [`how-early:v2:game:day-${puzzleNumber(now)}`]: { revealed: 1, log: [], status: 'playing' },
      [`in-detail:v1:day-${detailDay(now)}`]: { ids: ['a', 'b', 'c', 'd', 'e'], rounds: [round(null), round(null), round(null), round(null), round(null)], current: 0 },
    });
    expect(todayStates(now)).toEqual({ early: 'new', close: 'new', detail: 'new' });
  });
  it('counts a started In Detail clock as in progress', () => {
    stub({ [`in-detail:v1:day-${detailDay(now)}`]: { ids: ['a', 'b', 'c', 'd', 'e'], rounds: [round(null, 123), round(null), round(null), round(null), round(null)], current: 0 } });
    expect(todayStates(now).detail).toBe('playing');
  });
  it('survives blocked storage', () => {
    vi.stubGlobal('localStorage', { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } });
    expect(todayStates(now)).toEqual({ early: 'new', close: 'new', detail: 'new' });
  });
});
