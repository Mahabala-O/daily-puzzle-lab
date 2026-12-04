import { ROUNDS } from './rounds.ts';

/**
 * Which round is the daily on each puzzle number, worked out from the bank
 * alone, so new days need no deploy and nobody has to pick rounds by hand.
 *
 * - Nº 1–6 were played before this schedule existed and keep their rounds.
 * - From then on, a round nobody has seen yet goes first. Once every round has
 *   been played, the day's round is drawn at random from the half of the bank
 *   that has rested longest, so a round never comes back within half a bank
 *   of days and the order never settles into a fixed loop.
 * - The draw is seeded by the puzzle number: everyone gets the same round.
 * - A round only joins on or after its `since` day, so appending rounds to the
 *   bank never changes a day that has already been played.
 */
export const LEGACY_DAYS = 6;

interface Slot {
  since?: number;
}

/** mulberry32: small, fast and deterministic. */
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Round indexes for puzzles 1..upTo, for any bank (the tests use small ones). */
export function buildSchedule(bank: readonly Slot[], upTo: number): number[] {
  const out: number[] = [];
  const lastUsed = new Map<number, number>();
  for (let day = 1; day <= upTo; day++) {
    let pick: number;
    if (day <= LEGACY_DAYS) {
      pick = (day - 1) % bank.length;
    } else {
      const eligible = bank.map((_, i) => i).filter((i) => (bank[i].since ?? 1) <= day && lastUsed.get(i) !== day - 1);
      const fresh = eligible.filter((i) => !lastUsed.has(i));
      const rested = [...eligible].sort((a, b) => lastUsed.get(a)! - lastUsed.get(b)! || a - b);
      const pool = fresh.length ? fresh : rested.slice(0, Math.max(1, Math.ceil(rested.length / 2)));
      const draw = rng(day * 2654435761);
      draw();
      pick = pool[Math.floor(draw() * pool.length)];
    }
    out.push(pick);
    lastUsed.set(pick, day);
  }
  return out;
}

let cache: number[] = [];

/** The bank index of the round for a puzzle number (1 or more). */
export function roundForDay(day: number): number {
  const d = Math.max(1, Math.floor(day));
  if (cache.length < d) cache = buildSchedule(ROUNDS, Math.max(d, cache.length * 2, 64));
  return cache[d - 1];
}

/** Rounds that were already a daily before `day`, so replaying them spoils nothing. */
export function pastRounds(day: number): number[] {
  const out = new Set<number>();
  for (let d = 1; d < day; d++) out.add(roundForDay(d));
  out.delete(roundForDay(day));
  return [...out].sort((a, b) => a - b);
}
