import { STAT_KEYS, type Answer, type ClaimPart, type ClaimRound, type EndlessRun, type OrderAnswer, type OrderRound, type Pairing, type Round, type RoundAnswer, type SheetRound, type StatKey } from './types.ts';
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
const isStat = (v: unknown): v is StatKey => (STAT_KEYS as readonly unknown[]).includes(v);
const distinct = (xs: readonly string[]) => new Set(xs).size === xs.length;

/**
 * A check the page passes in with the car list: can this saved round still be
 * shown and scored (its cars exist and still have the stats)? The hub,
 * today.ts and the stats page read saves without the car list and pass none.
 */
export type RoundCheck = (r: Round) => boolean;
/** The v1 check, for Keep arguing rounds (always a plain pairing). */
export type PairingCheck = (p: Pairing) => boolean;

export function validPairing(v: unknown, ok?: PairingCheck): v is Pairing {
  if (!isObj(v)) return false;
  return isId(v.a) && isId(v.b) && v.a !== v.b && isStat(v.stat) && (!ok || ok(v as unknown as Pairing));
}
export function validAnswer(v: unknown): v is Answer {
  return isObj(v) && (v.pick === 0 || v.pick === 1) && typeof v.correct === 'boolean';
}

/**
 * A saved round, as a clean copy, or null when it is malformed. A round with
 * no `type` is a v1 higher-or-lower pairing (day #1 saves) and reads as 'hl'.
 */
export function readRound(v: unknown): Round | null {
  if (!isObj(v)) return null;
  const type = v.type ?? 'hl';
  switch (type) {
    case 'hl':
      return validPairing(v) ? { type: 'hl', a: v.a, b: v.b, stat: v.stat } : null;
    case 'claim': {
      if (!isId(v.a) || !isId(v.b) || v.a === v.b || !Array.isArray(v.parts) || (v.parts.length !== 1 && v.parts.length !== 2)) return null;
      if (!Number.isInteger(v.tpl) || (v.tpl as number) < 0 || (v.tpl as number) > 99) return null;
      const parts: ClaimPart[] = [];
      for (const p of v.parts as unknown[]) {
        if (!isObj(p) || !isStat(p.stat) || typeof p.wins !== 'boolean') return null;
        parts.push({ stat: p.stat, wins: p.wins });
      }
      if (parts.length === 2 && parts[0].stat === parts[1].stat) return null;
      return { type: 'claim', a: v.a, b: v.b, parts: parts as ClaimRound['parts'], tpl: v.tpl as number };
    }
    case 'sheet': {
      if (!isId(v.answer) || !Array.isArray(v.options) || v.options.length !== 3 || !v.options.every(isId) || !distinct(v.options as string[])) return null;
      if (!(v.options as string[]).includes(v.answer)) return null;
      if (!Array.isArray(v.stats) || v.stats.length < 3 || v.stats.length > 5 || !v.stats.every(isStat) || !distinct(v.stats as string[])) return null;
      if (typeof v.era !== 'string' || v.era.length === 0 || v.era.length > 40) return null;
      return { type: 'sheet', answer: v.answer, options: [...v.options] as SheetRound['options'], stats: [...v.stats] as StatKey[], era: v.era };
    }
    case 'order':
      if (!Array.isArray(v.cars) || v.cars.length !== 4 || !v.cars.every(isId) || !distinct(v.cars as string[]) || !isStat(v.stat)) return null;
      return { type: 'order', cars: [...v.cars] as OrderRound['cars'], stat: v.stat };
    case 'guess':
      if (!isId(v.car) || !isStat(v.stat)) return null;
      return { type: 'guess', car: v.car, stat: v.stat };
    default:
      return null;
  }
}

const isScore = (v: unknown, halves: boolean) => v === 0 || v === 1 || (halves && v === 0.5);

/**
 * A saved answer to `round`, as a clean copy, or null when it doesn't fit
 * the round. v1 answers (no `score`) read as 1 when correct, else 0.
 */
export function readAnswer(round: Round, v: unknown): RoundAnswer | null {
  if (!isObj(v) || typeof v.correct !== 'boolean') return null;
  const score = v.score ?? (round.type === 'hl' ? (v.correct ? 1 : 0) : undefined);
  const halves = round.type === 'order' || round.type === 'guess';
  if (!isScore(score, halves) || (score === 1) !== v.correct) return null;
  switch (round.type) {
    case 'hl':
      return v.pick === 0 || v.pick === 1 ? { pick: v.pick, correct: v.correct, score: score as 0 | 1 } : null;
    case 'claim':
      return v.pick === 0 || v.pick === 1 ? { pick: v.pick, correct: v.correct, score: score as 0 | 1 } : null;
    case 'sheet':
      return v.pick === 0 || v.pick === 1 || v.pick === 2 ? { pick: v.pick, correct: v.correct, score: score as 0 | 1 } : null;
    case 'order': {
      const o = v.order;
      if (!Array.isArray(o) || o.length !== 4 || !distinct(o as string[]) || !o.every((id) => round.cars.includes(id as string))) return null;
      return { order: [...o] as OrderAnswer['order'], correct: v.correct, score: score as 0 | 0.5 | 1 };
    }
    case 'guess':
      if (typeof v.guess !== 'number' || !Number.isFinite(v.guess) || v.guess < 0 || v.guess > 1e9) return null;
      return { guess: v.guess, correct: v.correct, score: score as 0 | 0.5 | 1 };
  }
}

/** An answer's points: 1, 0.5 or 0 (v1 answers: 1 when correct). */
export const answerScore = (a: Pick<RoundAnswer, 'correct'> & { score?: number }): number => a.score ?? (a.correct ? 1 : 0);
/** A day's points so far, in halves: 7.5 etc. */
export const dayScore = (p: { answers: readonly (Pick<RoundAnswer, 'correct'> & { score?: number })[] }): number => p.answers.reduce((s, a) => s + answerScore(a), 0);
/** "7.5", "10", "0". */
export const formatScore = (n: number): string => (Number.isInteger(n) ? String(n) : n.toFixed(1));

/** A day in progress: the ten rounds as dealt, and the answers so far (in order). */
export interface DayProgress {
  rounds: Round[];
  answers: RoundAnswer[];
  /**
   * Answers whose reveal the player has moved on from (pressed Next). One
   * less than `answers.length` while the last answer's reveal is on screen,
   * so a reload shows it again. Absent in older saves: all seen.
   */
  seen?: number;
}

/**
 * A saved day as a clean copy (v1 rounds read as 'hl'), or null when any
 * part is malformed or a round fails `ok`. The saved rounds win over a
 * fresh deal: a data change can't alter a day already started.
 */
export function readDay(v: unknown, ok?: RoundCheck): DayProgress | null {
  if (!isObj(v) || !Array.isArray(v.rounds) || !Array.isArray(v.answers) || v.rounds.length !== ROUNDS) return null;
  const rounds: Round[] = [];
  for (const r of v.rounds as unknown[]) {
    const round = readRound(r);
    if (!round || (ok && !ok(round))) return null;
    rounds.push(round);
  }
  const n = v.answers.length;
  if (n > ROUNDS) return null;
  if (v.seen !== undefined && !(Number.isInteger(v.seen) && (v.seen === n || (n > 0 && v.seen === n - 1)))) return null;
  const answers: RoundAnswer[] = [];
  for (let i = 0; i < n; i++) {
    const a = readAnswer(rounds[i], v.answers[i]);
    if (!a) return null;
    answers.push(a);
  }
  return { rounds, answers, ...(v.seen !== undefined && (v.seen as number) < n ? { seen: v.seen as number } : {}) };
}
export function validDay(v: unknown, ok?: RoundCheck): v is DayProgress {
  return readDay(v, ok) !== null;
}

/** Answers already moved on from: the last one's reveal is still showing when this is less than answers.length. */
export const seenCount = (p: DayProgress): number => p.seen ?? p.answers.length;

/**
 * The day's progress. `fresh` is today's deal from the engine; `ok` checks a
 * saved round can still be shown (a save naming a car or figure that has since
 * been removed can't be, so the day starts again from the fresh deal, and the
 * stale save is overwritten so the hub and stats page agree with the game).
 */
export function loadDay(day: number, fresh: Round[], ok?: RoundCheck): DayProgress {
  const v = read(`day-${day}`);
  const saved = readDay(v, ok);
  if (saved) return saved;
  const progress: DayProgress = { rounds: fresh, answers: [] };
  if (v !== null) write(`day-${day}`, progress);
  return progress;
}
export const saveDay = (day: number, p: DayProgress): boolean => write(`day-${day}`, p);

/** For the hub and the stats page: the saved day, without the car list. */
export function dailyProgress(day: number): DayProgress | null {
  return readDay(read(`day-${day}`));
}
export function dayState(day: number): 'new' | 'playing' | 'done' {
  const p = dailyProgress(day);
  if (!p || p.answers.length === 0) return 'new';
  return p.answers.length >= ROUNDS ? 'done' : 'playing';
}

/* ------------------------------------------------------------- endless */

export function validRun(v: unknown, ok?: PairingCheck): v is EndlessRun {
  if (!isObj(v)) return false;
  const int = (n: unknown, max = 1e9) => Number.isInteger(n) && (n as number) >= 0 && (n as number) <= max;
  return int(v.seed, 4294967295) && int(v.step) && int(v.streak) && (v.streak as number) <= (v.step as number) &&
    validPairing(v.round, ok) && (v.prev === undefined || (!v.over && validAnswer(v.last) && validPairing(v.prev, ok))) && Array.isArray(v.recent) && v.recent.length <= 64 && v.recent.every(isId) &&
    typeof v.over === 'boolean' && (v.last === undefined || validAnswer(v.last)) && (!v.over || v.last !== undefined) &&
    (v.champion === undefined || (isId(v.champion) && (v.champion === (v.round as Pairing).a || v.champion === (v.round as Pairing).b))) &&
    (v.wins === undefined || (v.champion !== undefined && int(v.wins, 1e6)));
}
export function loadRun(ok?: PairingCheck): EndlessRun | null {
  const v = read('endless');
  return validRun(v, ok) ? v : null;
}
export const saveRun = (run: EndlessRun): boolean => write('endless', run);
export const clearRun = (): void => remove('endless');

/* --------------------------------------------------------------- stats */

export interface Stats {
  /** Format version: 2 holds half points. v1 records (no `v`) are migrated on read. */
  v: 2;
  /** Daily sets finished. */
  played: number;
  /** Points across all finished dailies; may hold halves (average = totalScore / played). */
  totalScore: number;
  bestScore: number;
  /** Days in a row with a finished daily. */
  streak: number;
  bestStreak: number;
  lastDay: number;
  /** distribution[k] = days finished with k / 2 points, k = 0..20 (index = score × 2). */
  distribution: number[];
  /** "Keep arguing": runs finished and the best streak in one run. */
  runs: number;
  bestRun: number;
}
/** Half-point buckets: 0, 0.5, … 10. */
export const BUCKETS = ROUNDS * 2 + 1;
export const emptyStats = (): Stats => ({
  v: 2, played: 0, totalScore: 0, bestScore: 0, streak: 0, bestStreak: 0, lastDay: 0,
  distribution: Array.from({ length: BUCKETS }, () => 0), runs: 0, bestRun: 0,
});
const COUNTS = ['played', 'streak', 'bestStreak', 'lastDay', 'runs', 'bestRun'] as const;
const nat = (n: unknown) => Number.isInteger(n) && (n as number) >= 0;
const halves = (n: unknown) => typeof n === 'number' && n >= 0 && Number.isInteger(n * 2);
export function validStats(v: unknown): v is Stats {
  if (!isObj(v) || v.v !== 2) return false;
  return COUNTS.every((k) => nat(v[k])) && halves(v.totalScore) && halves(v.bestScore) && (v.bestScore as number) <= ROUNDS &&
    Array.isArray(v.distribution) && v.distribution.length === BUCKETS && v.distribution.every(nat);
}
/** A v1 record: whole-point scores, an 11-slot distribution, no `v`. */
function validStatsV1(v: unknown): v is Omit<Stats, 'v'> {
  if (!isObj(v) || v.v !== undefined) return false;
  return [...COUNTS, 'totalScore', 'bestScore'].every((k) => nat(v[k])) && (v.bestScore as number) <= ROUNDS &&
    Array.isArray(v.distribution) && v.distribution.length === ROUNDS + 1 && v.distribution.every(nat);
}
/** A stored record (v2, or v1 migrated without losing anything), or null when unreadable. */
export function readStats(v: unknown): Stats | null {
  if (validStats(v)) return { ...v, distribution: [...v.distribution] };
  if (!validStatsV1(v)) return null;
  const distribution = Array.from({ length: BUCKETS }, (_, k) => (k % 2 === 0 ? v.distribution[k / 2] : 0));
  return {
    v: 2, played: v.played, totalScore: v.totalScore, bestScore: v.bestScore, streak: v.streak, bestStreak: v.bestStreak,
    lastDay: v.lastDay, distribution, runs: v.runs, bestRun: v.bestRun,
  };
}
export function loadStats(): Stats {
  return readStats(read('stats')) ?? emptyStats();
}
/**
 * Restoring a backup over saved stats: the copy with more finished dailies
 * wins for the daily record, and the Keep arguing record keeps the best of
 * both (a backup can hold a better run with fewer dailies). Either side may
 * be a v1 record. Returns the merged record, or null when the backup is
 * unreadable or adds nothing.
 */
export function mergeStats(currentRaw: string | null, backupRaw: string): Stats | null {
  const parse = (raw: string | null): Stats | null => {
    try { return readStats(JSON.parse(raw ?? 'null')); } catch { return null; }
  };
  const backup = parse(backupRaw);
  if (!backup) return null;
  const current = parse(currentRaw);
  if (!current) return backup;
  const base = backup.played > current.played ? backup : current;
  const merged: Stats = { ...base, distribution: [...base.distribution], runs: Math.max(current.runs, backup.runs), bestRun: Math.max(current.bestRun, backup.bestRun) };
  return JSON.stringify(merged) === JSON.stringify(current) ? null : merged;
}

/** Records a finished daily once (a reload or a replay of an older day doesn't count twice). Scores may be halves. */
export function recordFinish(day: number, answers: readonly (Pick<RoundAnswer, 'correct'> & { score?: number })[]): void {
  if (answers.length !== ROUNDS || !answers.every((a) => typeof a.correct === 'boolean' && (a.score === undefined || isScore(a.score, true)))) return;
  const stats = loadStats();
  if (stats.lastDay >= day) return;
  const score = dayScore({ answers });
  stats.played++; stats.totalScore += score;
  stats.bestScore = Math.max(stats.bestScore, score);
  stats.streak = stats.lastDay === day - 1 ? stats.streak + 1 : 1;
  stats.bestStreak = Math.max(stats.bestStreak, stats.streak);
  stats.lastDay = day; stats.distribution[Math.round(score * 2)]++;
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
