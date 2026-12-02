import { CLUE_COUNT, type GameState } from './game.ts';

/** Puzzle Nº 1 is this local date; the number goes up by one each day. */
const EPOCH = Date.UTC(2026, 10, 29);
const DAY_MS = 86_400_000;

/** Days are counted on the player's local calendar, independent of DST. */
export function puzzleNumber(now: Date = new Date()): number {
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.floor((today - EPOCH) / DAY_MS) + 1;
}

export function roundIndexFor(puzzle: number, bankSize: number): number {
  return (((puzzle - 1) % bankSize) + bankSize) % bankSize;
}

export function msUntilTomorrow(now: Date = new Date()): number {
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  return next.getTime() - now.getTime();
}

export function formatCountdown(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return `${h}h ${String(m).padStart(2, '0')}m ${String(s).padStart(2, '0')}s`;
}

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
