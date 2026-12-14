import { judge, keyFor } from './match.ts';
import { TIER_MULTIPLIER, type Answer, type Round } from './rounds.ts';
import { CLUE_COUNT } from './daily.ts';

export { CLUE_COUNT };
export const MAX_PICKS = 3;

export type EntryKind = 'pick' | 'near' | 'wrong' | 'fits';

export interface Entry {
  text: string;
  /** Index of the last clue that was showing when this was entered. */
  atClue: number;
  kind: EntryKind;
  answerId?: string;
  points?: number;
  reply?: string;
}

export interface GameState {
  /** Number of clues showing, 1 to 5. */
  revealed: number;
  log: Entry[];
  status: 'playing' | 'done';
}

export type Outcome =
  | { type: 'ignored' }
  | { type: 'repeat'; message: string }
  | { type: 'suggest'; answer: Answer }
  | { type: 'pick'; entry: Entry }
  | { type: 'miss'; entry: Entry }
  | { type: 'fits'; entry: Entry };

export function newGame(): GameState {
  return { revealed: 1, log: [], status: 'playing' };
}

/** What one clue level is worth before rarity: 5 with one clue showing, 1 with all five. */
export function clueValue(state: GameState): number {
  return CLUE_COUNT + 1 - state.revealed;
}

export function picks(state: GameState): Entry[] {
  return state.log.filter((e) => e.kind === 'pick');
}

export function totalScore(state: GameState): number {
  return picks(state).reduce((sum, e) => sum + (e.points ?? 0), 0);
}

export function reveal(state: GameState): GameState {
  if (state.status !== 'playing' || state.revealed >= CLUE_COUNT) return state;
  return { ...state, revealed: state.revealed + 1 };
}

/** Bank the points so far (or give up with none). */
export function finish(state: GameState): GameState {
  return state.status === 'playing' ? { ...state, status: 'done' } : state;
}

export interface GuessOptions {
  /** The player accepted a spelling suggestion for this answer. */
  acceptId?: string;
  /** The player turned a suggestion down: judge the text as typed. */
  literal?: boolean;
}

/**
 * Apply a guess. A listed answer becomes a pick worth clue value × rarity.
 * A miss opens the next clue, or ends the round if all five were showing.
 * A guess that fits the rule but isn't listed is noted and costs nothing.
 */
export function guess(state: GameState, round: Round, text: string, opts: GuessOptions = {}): { state: GameState; outcome: Outcome } {
  const unchanged = (outcome: Outcome) => ({ state, outcome });
  if (state.status !== 'playing') return unchanged({ type: 'ignored' });
  const trimmed = text.trim();

  const accepted = opts.acceptId ? round.answers.find((a) => a.id === opts.acceptId) : undefined;
  const verdict = accepted ? { kind: 'answer' as const, answer: accepted } : judge(round, trimmed, { fuzzy: !opts.literal });
  if (verdict.kind === 'empty') return unchanged({ type: 'ignored' });

  const picked = new Set(picks(state).map((e) => e.answerId));
  if ((verdict.kind === 'answer' || verdict.kind === 'suggest') && picked.has(verdict.answer.id)) {
    return unchanged({ type: 'repeat', message: `You already have ${verdict.answer.label}.` });
  }
  const key = keyFor(round, trimmed);
  if (verdict.kind !== 'answer' && state.log.some((e) => keyFor(round, e.text) === key)) {
    return unchanged({ type: 'repeat', message: 'You already tried that one.' });
  }
  if (verdict.kind === 'suggest') return unchanged({ type: 'suggest', answer: verdict.answer });

  const atClue = state.revealed - 1;

  if (verdict.kind === 'answer') {
    const entry: Entry = {
      text: trimmed,
      atClue,
      kind: 'pick',
      answerId: verdict.answer.id,
      points: clueValue(state) * TIER_MULTIPLIER[verdict.answer.tier],
      reply: verdict.answer.note,
    };
    const log = [...state.log, entry];
    const done = log.filter((e) => e.kind === 'pick').length >= MAX_PICKS;
    return { state: { ...state, log, status: done ? 'done' : 'playing' }, outcome: { type: 'pick', entry } };
  }

  if (verdict.kind === 'fits') {
    const entry: Entry = { text: trimmed, atClue, kind: 'fits', reply: verdict.reply };
    return { state: { ...state, log: [...state.log, entry] }, outcome: { type: 'fits', entry } };
  }

  const entry: Entry = {
    text: trimmed,
    atClue,
    kind: verdict.kind,
    reply: verdict.reply ?? genericReply(key),
  };
  const log = [...state.log, entry];
  const next: GameState =
    state.revealed >= CLUE_COUNT ? { ...state, log, status: 'done' } : { ...state, log, revealed: state.revealed + 1 };
  return { state: next, outcome: { type: 'miss', entry } };
}

const GENERIC_MISSES = [
  'Not on the list. Look at the clues again.',
  'Nope. Try another angle.',
  'Not what we had in mind.',
  'No, but bold of you to try.',
  'Cold. Keep thinking.',
];

function genericReply(key: string): string {
  let h = 0;
  for (const ch of key) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return GENERIC_MISSES[h % GENERIC_MISSES.length];
}

const TIER_SQUARE = { rare: '🟥', uncommon: '⬛', common: '⬜' } as const;

/** A spoiler-free summary: the score, then each pick's rarity and clue. */
export function shareText(state: GameState, round: Round, label: string, url?: string): string {
  const lines = [`How Early? ${label} · ${totalScore(state)} pts`];
  const mine = picks(state);
  for (const p of mine) {
    const answer = round.answers.find((a) => a.id === p.answerId);
    if (answer) lines.push(`${TIER_SQUARE[answer.tier]} ${answer.tier} on clue ${p.atClue + 1}`);
  }
  if (!mine.length) lines.push('No picks today');
  if (url) lines.push(url);
  return lines.join('\n');
}
