/**
 * Everything the stats page shows, worked out from what each game already
 * saves per day. Nothing new is stored, so history goes back to the first
 * game this browser played.
 */
import { dateOfPuzzle, loadGame, puzzleNumber } from '../how-early/daily.ts';
import { picks, totalScore, type GameState } from '../how-early/game.ts';
import { ROUNDS as EARLY_ROUNDS, type Tier } from '../how-early/rounds.ts';
import { roundForDay } from '../how-early/schedule.ts';
import { bagOutcome, bestRoute, dayPuzzles, isFullRoute, routeLength } from '../close/puzzles.ts';
import { dateOf, dayNumber, loadProgress, type Progress } from '../close/store.ts';
import { dailyProgress } from '../detail/store.ts';
import type { Progress as DetailProgress } from '../detail/game.ts';
import { answerScore as pubAnswerScore, dailyProgress as pubProgress, dayNumber as pubDayNumber, ROUNDS as PUB_ROUNDS, type DayProgress as PubProgress } from '../pub/store.ts';
import type { RoundType, StatKey } from '../pub/types.ts';

export const CLOSE_MAX = 500;
export const EARLY_MAX = 45;
export const DETAIL_MAX = 500;
export const PUB_MAX = PUB_ROUNDS;

export interface PubDay {
  n: number;
  date: Date;
  /** Points out of ten (half points from orders and guesses). */
  score: number;
  /**
   * Each round's kind, the stats it compared (both parts of a two-part
   * claim; none for a spec sheet), its points and whether it was fully
   * right, in order.
   */
  rounds: { type: RoundType; stats: StatKey[]; score: number; correct: boolean }[];
}

/** Pub Argument Nº 1 is 14 December 2026 (local date). */
export const pubDate = (n: number) => new Date(2026, 11, 14 + n - 1);

export function pubDay(n: number, progress: PubProgress): PubDay | null {
  if (progress.rounds.length !== PUB_ROUNDS || progress.answers.length !== PUB_ROUNDS) return null;
  const rounds = progress.rounds.map((r, i) => ({
    type: r.type,
    stats: r.type === 'claim' ? r.parts.map((p) => p.stat) : r.type === 'sheet' ? [] : [r.stat],
    score: pubAnswerScore(progress.answers[i]),
    correct: progress.answers[i].correct,
  }));
  return { n, date: pubDate(n), score: rounds.reduce((s, r) => s + r.score, 0), rounds };
}

export interface DetailDay {
  n: number;
  date: Date;
  total: number;
  scores: number[];
  correct: number;
  timeouts: number;
  hints: number;
}

export function detailDay(n: number, progress: DetailProgress): DetailDay | null {
  if (progress.rounds.length !== 5 || progress.rounds.some(r => !r.outcome)) return null;
  const scores = progress.rounds.map(r => r.score);
  return { n, date: dateOf(n), total: scores.reduce((sum, s) => sum + s, 0), scores,
    correct: progress.rounds.filter(r => r.outcome === 'correct').length,
    timeouts: progress.rounds.filter(r => r.outcome === 'timeout').length,
    hints: progress.rounds.filter(r => r.wider).length };
}

export interface CloseDay {
  n: number;
  date: Date;
  total: number;
  scores: number[];
  busted: boolean;
  /** How much longer the courier route was than the best, as a fraction (0 = perfect). */
  routeExtra: number | null;
}

export interface EarlyPick {
  label: string;
  tier: Tier;
  /** 1–5: the clue that was showing. */
  clue: number;
  points: number;
}

export interface EarlyDay {
  n: number;
  date: Date;
  score: number;
  category: string;
  picks: EarlyPick[];
}

export function closeDay(n: number, p: Progress): CloseDay | null {
  if (!p.results.every(Boolean)) return null;
  const scores = p.results.map((r) => r!.score);
  const day = dayPuzzles(n);
  const draws = p.results[3]!.answer;
  const route = p.results[4]!.answer;
  const best = bestRoute(day.route).length;
  return {
    n,
    date: dateOf(n),
    total: scores.reduce((a, b) => a + b, 0),
    scores,
    busted: typeof draws === 'number' && bagOutcome(day.bag, draws).busted,
    routeExtra: isFullRoute(route) ? Math.max(0, routeLength(day.route, route) / best - 1) : null,
  };
}

export function earlyDay(n: number, g: GameState): EarlyDay | null {
  if (g.status !== 'done') return null;
  const round = EARLY_ROUNDS[roundForDay(n)];
  const byId = new Map(round.answers.map((a) => [a.id, a]));
  return {
    n,
    date: dateOfPuzzle(n),
    score: totalScore(g),
    category: round.category,
    picks: picks(g).flatMap((e) => {
      const a = e.answerId ? byId.get(e.answerId) : undefined;
      return a ? [{ label: a.label, tier: a.tier, clue: e.atClue + 1, points: e.points ?? 0 }] : [];
    }),
  };
}

export function loadHistory(): { close: CloseDay[]; early: EarlyDay[]; detail: DetailDay[]; pub: PubDay[] } {
  const close: CloseDay[] = [];
  for (let n = 1; n <= dayNumber(); n++) {
    const d = closeDay(n, loadProgress(n));
    if (d) close.push(d);
  }
  const early: EarlyDay[] = [];
  for (let n = 1; n <= puzzleNumber(); n++) {
    const g = loadGame(`day-${n}`);
    const d = g && earlyDay(n, g);
    if (d) early.push(d);
  }
  const detail: DetailDay[] = [];
  for (let n = 1; n <= dayNumber(); n++) {
    const progress = dailyProgress(n);
    const day = progress && detailDay(n, progress);
    if (day) detail.push(day);
  }
  const pub: PubDay[] = [];
  for (let n = 1; n <= pubDayNumber(); n++) {
    const progress = pubProgress(n);
    const day = progress && pubDay(n, progress);
    if (day) pub.push(day);
  }
  return { close, early, detail, pub };
}

/* ---------------------------------------------------------------- maths */

export const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

export interface Streaks {
  /** Days in a row up to today, or up to yesterday if today isn't done yet. */
  current: number;
  best: number;
}

export function streaks(days: number[], today: number): Streaks {
  const set = new Set(days);
  let best = 0, run = 0, prev = -Infinity;
  for (const d of [...set].sort((a, b) => a - b)) {
    run = d === prev + 1 ? run + 1 : 1;
    best = Math.max(best, run);
    prev = d;
  }
  let current = 0;
  for (let d = set.has(today) ? today : today - 1; set.has(d); d--) current++;
  return { current, best };
}

export interface Summary {
  played: number;
  average: number;
  best: { score: number; date: Date } | null;
  /** Average of the last seven games played, and of the seven before them. */
  recent: number | null;
  before: number | null;
  streaks: Streaks;
}

export function summarize(days: { n: number; date: Date }[], score: (d: never) => number, today: number): Summary {
  const s = days.map((d) => score(d as never));
  const top = s.length ? s.indexOf(Math.max(...s)) : -1;
  return {
    played: days.length,
    average: mean(s),
    best: top >= 0 ? { score: s[top], date: days[top].date } : null,
    recent: s.length >= 3 ? mean(s.slice(-7)) : null,
    before: s.length >= 10 ? mean(s.slice(-14, -7)) : null,
    streaks: streaks(days.map((d) => d.n), today),
  };
}

/** Plain-date key, so both games line up on the calendar despite different numbering. */
export const dateKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/**
 * How many week columns the activity calendar shows: from a couple of weeks
 * before the first saved day up to this week, at least `min` and at most
 * `max`, so a new player never sees months of empty weeks.
 */
export function calendarWeeks(first: Date | null, today: Date, max: number, lead = 2, min = 4): number {
  if (!first) return Math.min(min, max);
  const monday = (d: Date) => {
    const offset = (d.getDay() + 6) % 7;
    return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate() - offset);
  };
  const span = Math.round((monday(today) - monday(first)) / (7 * 86_400_000)) + 1;
  return Math.max(Math.min(min, max), Math.min(max, Math.max(span, 1) + lead));
}
