import type { Answer, Round } from './rounds.ts';

/** Inputs that are only a symbol are spelled out before matching. */
const WHOLE_SYMBOLS: Record<string, string> = {
  ';': 'semicolon',
  ':': 'colon',
  ',': 'comma',
  '?': 'question mark',
  '.': 'full stop',
  '-': 'hyphen',
};

const WORD_SYNONYMS: Record<string, string> = { command: 'cmd', control: 'ctrl' };
const ARTICLES = ['the', 'a', 'an'];

/** Lowercase words with accents and punctuation removed. */
export function words(raw: string): string[] {
  let s = raw.trim().toLowerCase();
  if (s in WHOLE_SYMBOLS) s = WHOLE_SYMBOLS[s];
  s = s
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/π/g, ' pi ')
    .replace(/⌘/g, ' cmd ')
    .replace(/&/g, ' and ')
    .replace(/['’`]/g, '');
  return s.split(/[^a-z0-9]+/).filter(Boolean).map((w) => WORD_SYNONYMS[w] ?? w);
}

/**
 * Reduce a guess to a canonical form: lowercase, no accents, punctuation or
 * spaces, and no leading article or listed prefix word.
 * "The Rubik's Cube!" -> "rubikscube"; with prefix "break", "break the ice" -> "ice".
 */
export function normalize(raw: string, prefixes: string[] = []): string {
  const w = words(raw);
  const skip = new Set([...ARTICLES, ...prefixes]);
  while (w.length > 1 && skip.has(w[0])) w.shift();
  return w.join('');
}

/** Plural-insensitive form: "keys" -> "key", "boxes" -> "box", "glasses" -> "glass". */
export function fold(s: string): string {
  if (s.length > 4 && /(ses|xes|zes|ches|shes)$/.test(s)) return s.slice(0, -2);
  if (s.length > 3 && s.endsWith('s') && !s.endsWith('ss')) return s.slice(0, -1);
  return s;
}

export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[b.length];
}

/** How many typos a word of this length may contain and still be suggested. */
function typoAllowance(length: number): number {
  if (length >= 8) return 2;
  if (length >= 4) return 1;
  return 0;
}

/** The comparable key for a guess or an answer spelling in this round. */
export function keyFor(round: Round, raw: string): string {
  const n = normalize(raw, round.prefixes);
  return round.plurals ? fold(n) : n;
}

function spellings(round: Round, answer: Answer): string[] {
  return [answer.label, ...(answer.aliases ?? [])].map((s) => keyFor(round, s)).filter(Boolean);
}

export type Verdict =
  | { kind: 'empty' }
  | { kind: 'answer'; answer: Answer }
  /** Close to a listed answer; ask the player before using it. */
  | { kind: 'suggest'; answer: Answer }
  | { kind: 'near'; reply: string }
  /** Obeys the category rule but isn't listed: no penalty. */
  | { kind: 'fits'; reply: string }
  | { kind: 'wrong'; reply?: string };

/**
 * Judge a guess. Order matters: exact answers, then hand-written near misses,
 * then a spelling suggestion, then the round's rule, then a plain miss.
 */
export function judge(round: Round, raw: string, { fuzzy = true } = {}): Verdict {
  const guess = keyFor(round, raw);
  if (!guess) return { kind: 'empty' };

  for (const answer of round.answers) {
    if (spellings(round, answer).includes(guess)) return { kind: 'answer', answer };
  }

  for (const near of round.near) {
    if (near.guesses.some((g) => keyFor(round, g) === guess)) return { kind: 'near', reply: near.reply };
  }

  if (fuzzy && !/^\d+$/.test(guess)) {
    let best: { answer: Answer; distance: number } | null = null;
    for (const answer of round.answers) {
      for (const s of spellings(round, answer)) {
        const allowance = Math.min(typoAllowance(s.length), typoAllowance(guess.length));
        if (allowance === 0 || Math.abs(s.length - guess.length) > allowance) continue;
        const d = levenshtein(guess, s);
        if (d <= allowance && (!best || d < best.distance)) best = { answer, distance: d };
      }
    }
    if (best) return { kind: 'suggest', answer: best.answer };
  }

  const ruled = round.rule?.(raw);
  if (ruled) return ruled.fits ? { kind: 'fits', reply: ruled.reply } : { kind: 'wrong', reply: ruled.reply };

  return { kind: 'wrong' };
}
