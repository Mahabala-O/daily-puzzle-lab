/**
 * Today's set across every game: where each one stands, read from the
 * games' own saves, and which one to play next. The hub's status chips and
 * every game's end screen use this, so they always agree.
 */
import { h } from './dom.ts';
import { loadGame, puzzleNumber } from './how-early/daily.ts';
import { dayNumber as closeDay, loadProgress as loadCloseProgress } from './close/store.ts';
import { dailyProgress, dayNumber as detailDay } from './detail/store.ts';
import { dayNumber as pubDay, dayState as pubDayState } from './pub/store.ts';

export type GameId = 'early' | 'close' | 'detail' | 'pub';
export type PlayState = 'new' | 'playing' | 'done';
export type TodayStates = Record<GameId, PlayState>;

/** The games in hub order. Paths are relative to the site root. Counts in copy derive from its length. */
export const TODAY_GAMES: readonly { id: GameId; name: string; path: string }[] = [
  { id: 'early', name: 'How Early?', path: 'how-early/' },
  { id: 'close', name: 'Close Enough', path: 'close-enough/' },
  { id: 'detail', name: 'In Detail', path: 'in-detail/' },
  { id: 'pub', name: 'Pub Argument', path: 'pub-argument/' },
];

const WORDS = ['none', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
/** "four" for 4, so copy like "All four done" follows the number of games. */
export function countWord(n: number): string {
  return WORDS[n] ?? String(n);
}
/** How many games make up today's set, as a word ("four"). */
export const GAMES_WORD = countWord(TODAY_GAMES.length);

export function howEarlyState(now = new Date()): PlayState {
  const game = loadGame(`day-${puzzleNumber(now)}`);
  if (!game || (game.status === 'playing' && game.log.length === 0 && game.revealed === 1)) return 'new';
  return game.status === 'done' ? 'done' : 'playing';
}

export function closeEnoughState(now = new Date()): PlayState {
  const p = loadCloseProgress(closeDay(now));
  const done = p.results.filter(Boolean).length;
  if (done === 0 && p.bagDraws === 0) return 'new';
  return done < 5 ? 'playing' : 'done';
}

export function inDetailState(now = new Date()): PlayState {
  const progress = dailyProgress(detailDay(now));
  const done = progress?.rounds.filter((r) => r.outcome).length ?? 0;
  if (done === 5) return 'done';
  return done || progress?.rounds.some((r) => r.deadline !== null) ? 'playing' : 'new';
}

export function pubArgumentState(now = new Date()): PlayState {
  return pubDayState(pubDay(now));
}

export function todayStates(now = new Date()): TodayStates {
  return { early: howEarlyState(now), close: closeEnoughState(now), detail: inDetailState(now), pub: pubArgumentState(now) };
}

export type NextPuzzle =
  | { kind: 'next'; id: GameId; name: string; path: string; left: number }
  | { kind: 'all-done' };

/**
 * The next game still to finish today, starting after the current one and
 * wrapping round. The current game comes last, so a practice round can point
 * back to today's unplayed puzzle once the others are done.
 */
export function nextPuzzle(current: GameId, states: TodayStates): NextPuzzle {
  const left = TODAY_GAMES.filter((g) => states[g.id] !== 'done').length;
  const start = TODAY_GAMES.findIndex((g) => g.id === current);
  for (let k = 1; k <= TODAY_GAMES.length; k++) {
    const g = TODAY_GAMES[(start + k) % TODAY_GAMES.length];
    if (states[g.id] !== 'done') return { kind: 'next', id: g.id, name: g.name, path: g.path, left };
  }
  return { kind: 'all-done' };
}

/**
 * The end-screen handoff: a quiet link to the next unplayed game with a
 * one-mark-per-game tally of today's set, or to the stats page once all are done.
 * `root` is the path from the current page to the site root.
 */
export function nextPuzzleLink(current: GameId, root = '../', states: TodayStates = todayStates()): HTMLElement {
  const next = nextPuzzle(current, states);
  const tally = h('span', { class: 'np-tally', 'aria-hidden': 'true' },
    ...TODAY_GAMES.map((g) => h('i', { class: states[g.id] === 'done' ? 'on' : '' })));
  if (next.kind === 'all-done') {
    return h('a', { class: 'next-puzzle all-done', href: `${root}stats/` },
      h('span', { class: 'np-line' }, tally, 'Today’s set'),
      h('span', { class: 'np-name' }, `All ${GAMES_WORD} done — see your stats`, h('span', { class: 'np-go', 'aria-hidden': 'true' }, '→')));
  }
  const href = next.id === current ? './' : `${root}${next.path}`;
  return h('a', { class: 'next-puzzle', href, 'aria-label': `Next puzzle: ${next.name}. ${next.left} of ${TODAY_GAMES.length} left today.` },
    h('span', { class: 'np-line' }, tally, h('span', {}, 'Next puzzle · ', h('span', { class: 'np-left' }, `${next.left} of ${TODAY_GAMES.length} left`))),
    h('span', { class: 'np-name' }, next.name, h('span', { class: 'np-go', 'aria-hidden': 'true' }, '→')));
}
