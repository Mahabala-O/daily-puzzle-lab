import { STAT_KEYS, type Answer, type EndlessRun, type Pairing } from './types.ts';
/* Types (and the list of stat names) only: the hub, today.ts and the stats page
   read Pub Argument's saves through this file, so it must not pull in the car list. */
const PREFIX = 'pub-argument:v1:';
/** 14 December 2026 (local calendar date) is Pub Argument #1. */
const EPOCH = Date.UTC(2026, 11, 14);
export const ROUNDS = 10;

export function dayNumber(now = new Date()): number {
  return Math.max(1, Math.floor((Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) - EPOCH) / 86_400_000) + 1);
}
function read(key: string): unknown { try { return JSON.parse(localStorage.getItem(PREFIX + key) ?? 'null'); } catch { return null; } }
function write(key: string, value: unknown): boolean { try { localStorage.setItem(PREFIX + key, JSON.stringify(value)); return true; } catch { return false; } }
function remove(key: string): void { try { localStorage.removeItem(PREFIX + key); } catch { /* blocked storage: nothing to clear */ } }

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const isId = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length <= 80;

/**
 * A check the page passes in with the car list: can this saved round still be
 * shown and scored (both cars exist and both still have the stat)? The hub,
 * today.ts and the stats page read saves without the car list and pass none.
 */
export type RoundCheck = (p: Pairing) => boolean;

export function validPairing(v: unknown, ok?: RoundCheck): v is Pairing {
  if (!isObj(v)) return false;
  return isId(v.a) && isId(v.b) && v.a !== v.b && (STAT_KEYS as readonly unknown[]).includes(v.stat) &&
    (!ok || ok(v as unknown as Pairing));
}
export function validAnswer(v: unknown): v is Answer {
  return isObj(v) && (v.pick === 0 || v.pick === 1) && typeof v.correct === 'boolean';
}

/** A day in progress: the ten rounds as dealt, and the answers so far (in order). */
export interface DayProgress {
  rounds: Pairing[];
  answers: Answer[];
  /**
   * Answers whose reveal the player has moved on from (pressed Next). One
   * less than `answers.length` while the last answer's reveal is on screen,
   * so a reload shows it again. Absent in older saves: all seen.
   */
  seen?: number;
}

/** The saved rounds (if any and well-formed) win over a fresh deal: a data change can't alter a day already started. */
export function validDay(v: unknown, ok?: RoundCheck): v is DayProgress {
  if (!isObj(v) || !Array.isArray(v.rounds) || !Array.isArray(v.answers)) return false;
  if (v.rounds.length !== ROUNDS || !v.rounds.every((r) => validPairing(r, ok))) return false;
  const ids = (v.rounds as Pairing[]).flatMap((r) => [r.a, r.b]);
  if (new Set(ids).size !== ids.length) return false;
  const n = v.answers.length;
  if (v.seen !== undefined && !(Number.isInteger(v.seen) && (v.seen === n || (n > 0 && v.seen === n - 1)))) return false;
  return n <= ROUNDS && v.answers.every(validAnswer);
}

/** Answers already moved on from: the last one's reveal is still showing when this is less than answers.length. */
export const seenCount = (p: DayProgress): number => p.seen ?? p.answers.length;

/**
 * The day's progress. `fresh` is today's deal from the engine; `ok` checks a
 * saved round can still be shown (a save naming a car or figure that has since
 * been removed can't be, so the day starts again from the fresh deal, and the
 * stale save is overwritten so the hub and stats page agree with the game).
 */
export function loadDay(day: number, fresh: Pairing[], ok?: RoundCheck): DayProgress {
  const v = read(`day-${day}`);
  if (validDay(v, ok)) {
    return {
      rounds: v.rounds.map(({ a, b, stat }) => ({ a, b, stat })),
      answers: v.answers.map(({ pick, correct }) => ({ pick, correct })),
      ...(v.seen !== undefined && v.seen < v.answers.length ? { seen: v.seen } : {}),
    };
  }
  const progress: DayProgress = { rounds: fresh, answers: [] };
  if (v !== null) write(`day-${day}`, progress);
  return progress;
}
export const saveDay = (day: number, p: DayProgress): boolean => write(`day-${day}`, p);

/** For the hub and the stats page: the saved day, without the car list. */
export function dailyProgress(day: number): DayProgress | null {
  const v = read(`day-${day}`);
  return validDay(v) ? v : null;
}
export function dayState(day: number): 'new' | 'playing' | 'done' {
  const p = dailyProgress(day);
  if (!p || p.answers.length === 0) return 'new';
  return p.answers.length >= ROUNDS ? 'done' : 'playing';
}

/* ------------------------------------------------------------- endless */

export function validRun(v: unknown, ok?: RoundCheck): v is EndlessRun {
  if (!isObj(v)) return false;
  const int = (n: unknown, max = 1e9) => Number.isInteger(n) && (n as number) >= 0 && (n as number) <= max;
  return int(v.seed, 4294967295) && int(v.step) && int(v.streak) && (v.streak as number) <= (v.step as number) &&
    validPairing(v.round, ok) && (v.prev === undefined || (!v.over && validAnswer(v.last) && validPairing(v.prev, ok))) && Array.isArray(v.recent) && v.recent.length <= 64 && v.recent.every(isId) &&
    typeof v.over === 'boolean' && (v.last === undefined || validAnswer(v.last)) && (!v.over || v.last !== undefined) &&
    (v.champion === undefined || (isId(v.champion) && (v.champion === (v.round as Pairing).a || v.champion === (v.round as Pairing).b)));
}
export function loadRun(ok?: RoundCheck): EndlessRun | null {
  const v = read('endless');
  return validRun(v, ok) ? v : null;
}
export const saveRun = (run: EndlessRun): boolean => write('endless', run);
export const clearRun = (): void => remove('endless');

/* --------------------------------------------------------------- stats */

export interface Stats {
  /** Daily sets finished. */
  played: number;
  /** Right answers across all finished dailies (average = totalScore / played). */
  totalScore: number;
  bestScore: number;
  /** Days in a row with a finished daily. */
  streak: number;
  bestStreak: number;
  lastDay: number;
  /** distribution[k] = days finished with k right, k = 0..10. */
  distribution: number[];
  /** "Keep arguing": runs finished and the best streak in one run. */
  runs: number;
  bestRun: number;
}
export const emptyStats = (): Stats => ({
  played: 0, totalScore: 0, bestScore: 0, streak: 0, bestStreak: 0, lastDay: 0,
  distribution: Array.from({ length: ROUNDS + 1 }, () => 0), runs: 0, bestRun: 0,
});
export function validStats(v: unknown): v is Stats {
  if (!isObj(v)) return false;
  const fields = ['played', 'totalScore', 'bestScore', 'streak', 'bestStreak', 'lastDay', 'runs', 'bestRun'] as const;
  return fields.every((k) => Number.isInteger(v[k]) && (v[k] as number) >= 0) && (v.bestScore as number) <= ROUNDS &&
    Array.isArray(v.distribution) && v.distribution.length === ROUNDS + 1 && v.distribution.every((n) => Number.isInteger(n) && n >= 0);
}
export function loadStats(): Stats {
  const v = read('stats');
  return validStats(v) ? v : emptyStats();
}
/**
 * Restoring a backup over saved stats: the copy with more finished dailies
 * wins for the daily record, and the Keep arguing record keeps the best of
 * both (a backup can hold a better run with fewer dailies). Returns the
 * merged record, or null when the backup is unreadable or adds nothing.
 */
export function mergeStats(currentRaw: string | null, backupRaw: string): Stats | null {
  const parse = (raw: string | null): Stats | null => {
    try { const v: unknown = JSON.parse(raw ?? 'null'); return validStats(v) ? v : null; } catch { return null; }
  };
  const backup = parse(backupRaw);
  if (!backup) return null;
  const current = parse(currentRaw);
  if (!current) return backup;
  const base = backup.played > current.played ? backup : current;
  const merged: Stats = { ...base, distribution: [...base.distribution], runs: Math.max(current.runs, backup.runs), bestRun: Math.max(current.bestRun, backup.bestRun) };
  return JSON.stringify(merged) === JSON.stringify(current) ? null : merged;
}

/** Records a finished daily once (a reload or a replay of an older day doesn't count twice). */
export function recordFinish(day: number, answers: Answer[]): void {
  if (answers.length !== ROUNDS || !answers.every(validAnswer)) return;
  const stats = loadStats();
  if (stats.lastDay >= day) return;
  const score = answers.filter((a) => a.correct).length;
  stats.played++; stats.totalScore += score;
  stats.bestScore = Math.max(stats.bestScore, score);
  stats.streak = stats.lastDay === day - 1 ? stats.streak + 1 : 1;
  stats.bestStreak = Math.max(stats.bestStreak, stats.streak);
  stats.lastDay = day; stats.distribution[score]++;
  write('stats', stats);
}
/** Records the end of a "Keep arguing" run. Returns true when it is a new best. */
export function recordRun(streak: number): boolean {
  if (!Number.isInteger(streak) || streak < 0) return false;
  const stats = loadStats();
  const best = streak > stats.bestRun;
  stats.runs++; stats.bestRun = Math.max(stats.bestRun, streak);
  write('stats', stats);
  return best;
}
/** First-ever visit: How to play starts open once, as in the other games. */
export function firstVisit(): boolean {
  if (read('help-seen') === true) return false;
  write('help-seen', true);
  return loadStats().played === 0;
}
