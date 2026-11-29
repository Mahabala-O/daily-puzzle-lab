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

const PREFIX = 'how-early:v1:';

/** Browser storage can be missing or throw (private mode, blocked site data). */
export function loadGame(key: string): GameState | null {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    if (!raw) return null;
    const s = JSON.parse(raw) as GameState;
    const ok =
      Number.isInteger(s.revealed) && s.revealed >= 1 && s.revealed <= CLUE_COUNT &&
      Array.isArray(s.guesses) && ['playing', 'won', 'lost'].includes(s.status);
    return ok ? s : null;
  } catch {
    return null;
  }
}

export function saveGame(key: string, state: GameState): void {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(state));
  } catch {
    /* progress just won't survive a reload */
  }
}
