/**
 * Day numbering and saved progress for Close Enough. Browser storage can be
 * missing or throw (private mode, blocked site data), so every access is
 * wrapped and the game still plays without it.
 */

/** Close Enough Nº 1 is this local date. */
const EPOCH = Date.UTC(2026, 11, 4);
const DAY_MS = 86_400_000;
const PREFIX = 'close-enough:v1:';

export function dayNumber(now: Date = new Date()): number {
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.floor((today - EPOCH) / DAY_MS) + 1;
}

/** The local date a given day number falls on. */
export function dateOf(n: number): Date {
  const d = new Date(EPOCH + (n - 1) * DAY_MS);
  return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
}

export interface Result {
  /** Angle, length, level, draws, or the route order. */
  answer: number | number[];
  score: number;
}

export interface Progress {
  results: (Result | null)[];
  /** Tokens drawn so far in the bag round, so a reload can't undo a bust. */
  bagDraws: number;
  /** Courier round: stops visited so far. Moves are final, so a reload keeps them. */
  routeSoFar: number[];
}

export interface Record {
  lastDay: number;
  streak: number;
  bestStreak: number;
  played: number;
  bestScore: number;
}

function read<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function write(key: string, value: unknown): void {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch {
    /* progress just won't survive a reload */
  }
}

const isResult = (r: unknown): r is Result =>
  !!r &&
  typeof r === 'object' &&
  Number.isInteger((r as Result).score) &&
  (typeof (r as Result).answer === 'number' || Array.isArray((r as Result).answer));

export function loadProgress(n: number): Progress {
  const p = read<Progress>(`day-${n}`);
  if (p && Array.isArray(p.results) && p.results.length === 5 && p.results.every((r) => r === null || isResult(r))) {
    const route = Array.isArray(p.routeSoFar) && p.routeSoFar.every((i) => Number.isInteger(i)) ? p.routeSoFar : [];
    return { results: p.results, bagDraws: Number.isInteger(p.bagDraws) ? p.bagDraws : 0, routeSoFar: route };
  }
  return { results: [null, null, null, null, null], bagDraws: 0, routeSoFar: [] };
}

export const saveProgress = (n: number, p: Progress) => write(`day-${n}`, p);

export function loadRecord(): Record {
  const r = read<Record>('record');
  return r && Number.isInteger(r.lastDay)
    ? r
    : { lastDay: 0, streak: 0, bestStreak: 0, played: 0, bestScore: 0 };
}

/** Count a finished day once; a streak needs consecutive days. */
export function recordFinish(n: number, total: number): Record {
  const r = loadRecord();
  if (r.lastDay === n) return r;
  const streak = r.lastDay === n - 1 ? r.streak + 1 : 1;
  const next: Record = {
    lastDay: n,
    streak,
    bestStreak: Math.max(r.bestStreak, streak),
    played: r.played + 1,
    bestScore: Math.max(r.bestScore, total),
  };
  write('record', next);
  return next;
}
