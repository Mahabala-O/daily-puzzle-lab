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
  /**
   * The round just won (its pick is `last`), while its reveal is on screen.
   * Cleared when the player moves on, so a reload shows the reveal again.
   */
  prev?: Pairing;
}
