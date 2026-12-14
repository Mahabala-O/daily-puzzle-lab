import { describe, expect, it } from 'vitest';
import { calendarWeeks, closeDay, detailDay, earlyDay, mean, pubDate, pubDay, streaks, summarize } from './data.ts';
import { freshRound } from '../detail/game.ts';
import { ROUNDS } from '../how-early/rounds.ts';
import { roundForDay } from '../how-early/schedule.ts';

describe('streaks', () => {
  it('counts the run up to today', () => expect(streaks([1, 2, 4, 5, 6], 6)).toEqual({ current: 3, best: 3 }));
  it('keeps the run alive until today is over', () => expect(streaks([3, 4, 5], 6)).toEqual({ current: 3, best: 3 }));
  it('breaks after a missed day', () => expect(streaks([1, 2, 3, 4], 6)).toEqual({ current: 0, best: 4 }));
  it('ignores duplicates and order', () => expect(streaks([5, 3, 4, 4], 5)).toEqual({ current: 3, best: 3 }));
  it('handles nothing played', () => expect(streaks([], 9)).toEqual({ current: 0, best: 0 }));
});

describe('summaries', () => {
  const days = Array.from({ length: 14 }, (_, i) => ({ n: i + 1, date: new Date(2026, 11, i + 1), v: i < 7 ? 10 : 20 }));
  const sum = summarize(days, (d: { v: number }) => d.v, 14);
  it('averages and finds the best day', () => {
    expect(sum.average).toBe(15);
    expect(sum.best?.score).toBe(20);
    expect(sum.played).toBe(14);
  });
  it('compares the last seven games with the seven before', () => {
    expect(sum.recent).toBe(20);
    expect(sum.before).toBe(10);
  });
  it('waits for enough games before showing a trend', () => {
    expect(summarize(days.slice(0, 2), (d: { v: number }) => d.v, 2).recent).toBeNull();
  });
  it('mean of nothing is zero', () => expect(mean([])).toBe(0));
});

describe('reading saved days', () => {
  it('reads only finished Pub Argument days, with each round’s stat', () => {
    const rounds = Array.from({ length: 10 }, (_, i) => ({ type: 'hl' as const, a: `a${i}`, b: `b${i}`, stat: i % 2 ? 'power' as const : 'accel' as const }));
    const answers = Array.from({ length: 9 }, (_, i) => ({ pick: 0 as const, correct: i < 6 }));
    expect(pubDay(1, { rounds, answers })).toBeNull();
    const day = pubDay(3, { rounds, answers: [...answers, { pick: 1, correct: true }] });
    expect(day).toMatchObject({ n: 3, score: 7 });
    expect(day!.rounds[1]).toEqual({ type: 'hl', stats: ['power'], score: 1, correct: true });
    expect(day!.date).toEqual(new Date(2026, 11, 16));
    expect(pubDate(1)).toEqual(new Date(2026, 11, 14));
  });
  it('counts a two-part claim under both of its stats, and a spec sheet under none', () => {
    const rounds = [
      { type: 'claim' as const, a: 'a', b: 'b', parts: [{ stat: 'power' as const, wins: true }, { stat: 'curbWeight' as const, wins: false }] as [{ stat: 'power'; wins: boolean }, { stat: 'curbWeight'; wins: boolean }], tpl: 0 },
      { type: 'sheet' as const, answer: 'a', options: ['a', 'b', 'c'] as [string, string, string], stats: ['power', 'torque', 'accel'] as ('power' | 'torque' | 'accel')[], era: '1980s' },
      ...Array.from({ length: 8 }, (_, i) => ({ type: 'hl' as const, a: `a${i}`, b: `b${i}`, stat: 'accel' as const })),
    ];
    const answers = Array.from({ length: 10 }, () => ({ pick: 0 as const, correct: true, score: 1 as const }));
    const day = pubDay(2, { rounds, answers })!;
    expect(day.rounds[0].stats).toEqual(['power', 'curbWeight']);
    expect(day.rounds[1].stats).toEqual([]);
    expect(day.rounds[2].stats).toEqual(['accel']);
  });
  it('reads only completed In Detail games, including hint and timeout counts', () => {
    const progress = { ids: ['1', '2', '3', '4', '5'], current: 0, rounds: Array.from({ length: 5 }, freshRound) };
    expect(detailDay(1, progress)).toBeNull();
    progress.rounds.forEach((r, i) => { r.outcome = i < 3 ? 'correct' : 'timeout'; r.score = i < 3 ? 100 : 0; });
    progress.rounds[0].wider = true;
    expect(detailDay(1, progress)).toMatchObject({ n: 1, total: 300, correct: 3, timeouts: 2, hints: 1, scores: [100, 100, 100, 0, 0] });
  });
  it('skips a Close Enough day that is not finished', () => {
    expect(closeDay(3, { results: [{ answer: 30, score: 80 }, null, null, null, null], bagDraws: 0, routeSoFar: [] })).toBeNull();
  });

  it('reads a finished Close Enough day', () => {
    const route = [0, 5, 1, 6, 2, 7, 3, 8, 4, 9];
    const d = closeDay(3, {
      results: [{ answer: 30, score: 80 }, { answer: 300, score: 70 }, { answer: 50, score: 60 }, { answer: 0, score: 0 }, { answer: route, score: 50 }],
      bagDraws: 0,
      routeSoFar: route,
    })!;
    expect(d.total).toBe(260);
    expect(d.busted).toBe(false);
    expect(d.routeExtra).toBeGreaterThanOrEqual(0);
  });

  it('reads a finished How Early? round with its category and picks', () => {
    const round = ROUNDS[roundForDay(10)];
    const a = round.answers.find((x) => x.tier === 'rare')!;
    const d = earlyDay(10, { revealed: 2, status: 'done', log: [{ text: a.label, atClue: 1, kind: 'pick', answerId: a.id, points: 12 }] })!;
    expect(d.category).toBe(round.category);
    expect(d.picks).toEqual([{ label: a.label, tier: 'rare', clue: 2, points: 12 }]);
    expect(d.score).toBe(12);
  });
});

describe('calendar weeks', () => {
  const today = new Date(2026, 11, 14); // a Monday
  it('shows a few weeks for a new player', () => expect(calendarWeeks(null, today, 26)).toBe(4));
  it('starts a couple of weeks before the first saved day', () => {
    expect(calendarWeeks(new Date(2026, 11, 14), today, 26)).toBe(4);
    expect(calendarWeeks(new Date(2026, 9, 5), today, 26)).toBe(13);
  });
  it('never shows more than the maximum', () => expect(calendarWeeks(new Date(2025, 0, 1), today, 16)).toBe(16));
});
