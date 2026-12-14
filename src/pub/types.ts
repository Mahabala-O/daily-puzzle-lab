/**
 * Pub Argument: the shapes shared by the engine, the saves and the page.
 * No imports and no data, so store.ts (read by the hub, today.ts and the
 * stats page) can use these without pulling in the car list.
 */

/** The stats a round can ask about. priceNew is left out: mixed currencies and years. */
export const STAT_KEYS = ['power', 'torque', 'accel', 'topSpeed', 'curbWeight', 'displacement', 'cylinders', 'produced'] as const;
export type StatKey = (typeof STAT_KEYS)[number];

/** One sourced figure, trimmed for the browser. `url` is the pinned Wikipedia revision. */
export interface StatValue {
  value: number;
  unit: string;
  /**
   * Weight only. Absent means curb (kerb) weight; "dry" is dry weight;
   * "unknown" (source doesn't say) and "measured" (a magazine test weight)
   * are never asked.
   */
  basis?: string;
  /** A short player-facing footnote (test figure, limiter, estimate). */
  note?: string;
  url: string;
}

export interface PubCar {
  id: string;
  make: string;
  model: string;
  variant: string;
  generation: string | null;
  years: string;
  market: string | null;
  stats: Partial<Record<StatKey, StatValue>>;
}

/** One question: two car ids (left, right) and the stat. Saves keep exactly this. */
export interface Pairing {
  a: string;
  b: string;
  stat: StatKey;
}

/** Which card was picked (0 = a, 1 = b) and whether it was right, fixed at answer time. */
export interface Answer {
  pick: 0 | 1;
  correct: boolean;
}

/** A "Keep arguing" run in progress: enough to resume it exactly after a reload. */
export interface EndlessRun {
  /** Random seed for the run; with `step` it fixes every challenger. */
  seed: number;
  /** Rounds dealt so far, starting at 0. */
  step: number;
  /** Correct answers in a row so far. */
  streak: number;
  /** The round on the table. */
  round: Pairing;
  /** Ids seen recently, newest last, so challengers don't come straight back. */
  recent: string[];
  /** Set once a wrong answer ends the run. */
  over: boolean;
  /** The pick that ended it, kept so a reload shows the same end. */
  last?: Answer;
  /** The car that won the last round and stayed on (absent on a fresh pair). */
  champion?: string;
  /** How many rounds in a row the champion has won (with `champion`; absent in older saves). */
  wins?: number;
  /**
   * The round just won (its pick is `last`), while its reveal is on screen.
   * Cleared when the player moves on, so a reload shows the reveal again.
   */
  prev?: Pairing;
}

/* ------------------------------------------------------------ round types (v2) */

/**
 * The five kinds of round in a daily set. Saves from v1 have no `type`: they
 * are all 'hl' (a plain Pairing) and read as such.
 */
export const ROUND_TYPES = ['hl', 'claim', 'sheet', 'order', 'guess'] as const;
export type RoundType = (typeof ROUND_TYPES)[number];
/** Round labels for the strip, the end screen and the stats page. */
export const ROUND_LABELS: Readonly<Record<RoundType, string>> = {
  hl: 'Higher or lower', claim: 'Pub claim', sheet: 'Whose spec sheet?', order: 'In order', guess: 'Guess the figure',
};

/** Higher or lower: two cars, one stat, pick the winner. */
export interface HlRound extends Pairing { type: 'hl' }

/**
 * One part of a pub claim: "a beats b on stat" when `wins` is true (more
 * power, quicker, lighter, ...), "a loses to b on stat" when false (less
 * power, slower, heavier, ...).
 */
export interface ClaimPart { stat: StatKey; wins: boolean }

/**
 * A pub claim about car `a` against car `b`: one part, or two joined by
 * "and" (true only when both parts are). `tpl` picks the phrasing.
 */
export interface ClaimRound {
  type: 'claim';
  a: string;
  b: string;
  parts: [ClaimPart] | [ClaimPart, ClaimPart];
  tpl: number;
}

/** Whose spec sheet? `stats` of `answer` are shown; the player picks it from `options`. */
export interface SheetRound {
  type: 'sheet';
  answer: string;
  /** Three car ids, in the order shown; one is `answer`. */
  options: [string, string, string];
  /** The stats shown on the sheet, in order (3–5). */
  stats: StatKey[];
  /** A vague era hint true of all three options, e.g. "Late 1980s", "1990s–2000s". */
  era: string;
}

/** Put them in order: four cars as dealt (shuffled); the player orders them best first. */
export interface OrderRound {
  type: 'order';
  cars: [string, string, string, string];
  stat: StatKey;
}

/** Guess the figure: one car, one stat, in the car's own unit. */
export interface GuessRound {
  type: 'guess';
  car: string;
  stat: StatKey;
}

export type Round = HlRound | ClaimRound | SheetRound | OrderRound | GuessRound;

/**
 * An answer, fixed at answer time. `score` is 1, 0.5 or 0; `correct` is
 * score === 1 (kept so v1 readers that count `correct` stay sensible).
 * v1 answers have no `score`: read as correct ? 1 : 0.
 */
export interface HlAnswer { pick: 0 | 1; correct: boolean; score?: 0 | 1 }
/** pick 0 = "Rubbish", 1 = "True". */
export interface ClaimAnswer { pick: 0 | 1; correct: boolean; score: 0 | 1 }
/** pick is the index into options. */
export interface SheetAnswer { pick: 0 | 1 | 2; correct: boolean; score: 0 | 1 }
/** The player's order, best first, as car ids. */
export interface OrderAnswer { order: [string, string, string, string]; correct: boolean; score: 0 | 0.5 | 1 }
/** The player's guess, in the car's own unit for that stat. */
export interface GuessAnswer { guess: number; correct: boolean; score: 0 | 0.5 | 1 }
export type RoundAnswer = HlAnswer | ClaimAnswer | SheetAnswer | OrderAnswer | GuessAnswer;
