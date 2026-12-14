import type { GameState } from './game.ts';

/* Types only from game.ts: the other games read this save through here and
   must not pull in How Early's word lists. */
export const CLUE_COUNT = 5;

/** Puzzle Nº 1 is this local date; the number goes up by one each day. */
const EPOCH = Date.UTC(2026, 10, 29);
const DAY_MS = 86_400_000;

/** Days are counted on the player's local calendar, independent of DST. */
export function puzzleNumber(now: Date = new Date()): number {
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.floor((today - EPOCH) / DAY_MS) + 1;
}

/** The local date a puzzle number falls on. */
export function dateOfPuzzle(n: number): Date {
  const d = new Date(EPOCH + (n - 1) * DAY_MS);
  return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
}

export { formatCountdown, msUntilTomorrow } from '../time.ts';

/* Browser storage can be missing or throw (private mode, blocked site data),
   so every read and write is wrapped and the game works without it. */

const PREFIX = 'how-early:v2:';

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

export function loadGame(key: string): GameState | null {
  const s = read<GameState>(`game:${key}`);
  const ok =
    !!s && Number.isInteger(s.revealed) && s.revealed >= 1 && s.revealed <= CLUE_COUNT &&
    Array.isArray(s.log) && s.log.every((e) => typeof e?.text === 'string' && Number.isInteger(e.atClue)) &&
    (s.status === 'playing' || s.status === 'done');
  return ok ? s : null;
}

export function saveGame(key: string, state: GameState): void {
  write(`game:${key}`, state);
}

export interface PlayRecord {
  /** Puzzle number of the last finished daily round. */
  last: number;
  streak: number;
  best: number;
  played: number;
  bestScore: number;
}

const EMPTY_RECORD: PlayRecord = { last: 0, streak: 0, best: 0, played: 0, bestScore: 0 };

export function loadRecord(): PlayRecord {
  return { ...EMPTY_RECORD, ...(read<PlayRecord>('record') ?? {}) };
}

/** Count a finished daily round once. Finishing yesterday's round too keeps the streak going. */
export function recordFinish(puzzle: number, score: number): PlayRecord {
  const r = loadRecord();
  if (r.last >= puzzle) return r;
  const streak = r.last === puzzle - 1 ? r.streak + 1 : 1;
  const next: PlayRecord = {
    last: puzzle,
    streak,
    best: Math.max(r.best, streak),
    played: r.played + 1,
    bestScore: Math.max(r.bestScore, score),
  };
  write('record', next);
  return next;
}

/** Whether this browser already sent its picks for a puzzle. */
export function hasSent(puzzle: number): boolean {
  return read<boolean>(`sent:${puzzle}`) === true;
}

export function markSent(puzzle: number): void {
  write(`sent:${puzzle}`, true);
}
