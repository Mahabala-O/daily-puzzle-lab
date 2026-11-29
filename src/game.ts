import { judge, normalize } from './match.ts';
import type { Round } from './rounds.ts';

export const CLUE_COUNT = 5;

export interface Guess {
  text: string;
  /** Index of the last clue that was showing when this guess was made. */
  atClue: number;
  result: 'correct' | 'near' | 'wrong';
  reply?: string;
}

export interface GameState {
  /** Number of clues showing, 1 to 5. */
  revealed: number;
  guesses: Guess[];
  status: 'playing' | 'won' | 'lost';
}

export type GuessEvent = 'empty' | 'repeat' | 'correct' | 'near' | 'wrong';

export function newGame(): GameState {
  return { revealed: 1, guesses: [], status: 'playing' };
}

/** Points on offer right now: 5 with one clue showing, down to 1 with all five. */
export function pointsInPlay(state: GameState): number {
  return CLUE_COUNT + 1 - state.revealed;
}

export function finalScore(state: GameState): number {
  return state.status === 'won' ? pointsInPlay(state) : 0;
}

export function reveal(state: GameState): GameState {
  if (state.status !== 'playing' || state.revealed >= CLUE_COUNT) return state;
  return { ...state, revealed: state.revealed + 1 };
}

const GENERIC_MISSES = [
  'Not it. Look at the clues again.',
  'Nope. The stripes are still bending.',
  'Cold. Try another angle.',
  'Not quite what we had in mind.',
  'No, but bold of you to try.',
];

function genericReply(guess: string): string {
  let h = 0;
  for (const ch of normalize(guess)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return GENERIC_MISSES[h % GENERIC_MISSES.length];
}

/**
 * Apply a guess. A wrong or near guess costs a clue: the next one opens,
 * or the round is lost if all five were already showing.
 */
export function guess(state: GameState, round: Round, text: string): { state: GameState; event: GuessEvent; typo?: boolean } {
  if (state.status !== 'playing') return { state, event: 'empty' };
  const verdict = judge(round, text);
  if (verdict.kind === 'empty') return { state, event: 'empty' };

  const key = normalize(text);
  if (state.guesses.some((g) => normalize(g.text) === key)) return { state, event: 'repeat' };

  const atClue = state.revealed - 1;
  const trimmed = text.trim();

  if (verdict.kind === 'correct') {
    const next: GameState = { ...state, status: 'won', guesses: [...state.guesses, { text: trimmed, atClue, result: 'correct' }] };
    return { state: next, event: 'correct', typo: verdict.typo };
  }

  const reply = verdict.kind === 'near' ? verdict.reply : genericReply(trimmed);
  const guesses = [...state.guesses, { text: trimmed, atClue, result: verdict.kind, reply }];
  const next: GameState =
    state.revealed >= CLUE_COUNT
      ? { ...state, guesses, status: 'lost' }
      : { ...state, guesses, revealed: state.revealed + 1 };
  return { state: next, event: verdict.kind };
}

/** A spoiler-free result line plus one square per clue. */
export function shareText(state: GameState, puzzleLabel: string): string {
  const squares: string[] = [];
  for (let i = 0; i < CLUE_COUNT; i++) {
    const here = state.guesses.filter((g) => g.atClue === i);
    if (here.some((g) => g.result === 'correct')) squares.push('🟩');
    else if (here.length) squares.push('🟥');
    else if (i < state.revealed) squares.push('⬛');
    else squares.push('⬜');
  }
  const headline =
    state.status === 'won'
      ? `got it on clue ${state.revealed} · ${finalScore(state)}/5`
      : 'it resolved without me · 0/5';
  return `How Early? ${puzzleLabel}: ${headline}\n${squares.join('')}`;
}
