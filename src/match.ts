import type { Round } from './rounds.ts';

/** Inputs that are only a symbol are spelled out before matching. */
const WHOLE_SYMBOLS: Record<string, string> = {
  ';': 'semicolon',
  ':': 'colon',
  ',': 'comma',
  '?': 'question mark',
  '.': 'full stop',
  '-': 'hyphen',
};

const WORD_SYNONYMS: Record<string, string> = {
  command: 'cmd',
  control: 'ctrl',
};

const LEADING_ARTICLES = new Set(['the', 'a', 'an']);

/**
 * Reduce a guess to a canonical form: lowercase, no accents, no punctuation
 * or spaces, no leading article. "The Rubik's Cube!" -> "rubikscube".
 */
export function normalize(raw: string): string {
  let s = raw.trim().toLowerCase();
  if (s in WHOLE_SYMBOLS) s = WHOLE_SYMBOLS[s];
  s = s
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/π/g, ' pi ')
    .replace(/τ/g, ' tau ')
    .replace(/⌘/g, ' cmd ')
    .replace(/&/g, ' and ')
    .replace(/['’`]/g, '');
  const words = s.split(/[^a-z0-9]+/).filter(Boolean).map((w) => WORD_SYNONYMS[w] ?? w);
  if (words.length > 1 && LEADING_ARTICLES.has(words[0])) words.shift();
  return words.join('');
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

/** How many typos a word of this length may contain and still count. */
function typoAllowance(length: number): number {
  if (length >= 9) return 2;
  if (length >= 5) return 1;
  return 0;
}

export type Verdict =
  | { kind: 'correct'; typo: boolean }
  | { kind: 'near'; reply: string }
  | { kind: 'wrong' }
  | { kind: 'empty' };

export function judge(round: Round, raw: string): Verdict {
  const guess = normalize(raw);
  if (!guess) return { kind: 'empty' };

  const accepted = round.accept.map(normalize);
  if (accepted.includes(guess)) return { kind: 'correct', typo: false };

  // Exact near misses win over typo forgiveness, so "colon" never sneaks
  // through as a misspelt "semicolon".
  for (const near of round.near) {
    if (near.guesses.map(normalize).includes(guess)) return { kind: 'near', reply: near.reply };
  }

  for (const answer of accepted) {
    const allowance = Math.min(typoAllowance(answer.length), typoAllowance(guess.length));
    if (allowance > 0 && levenshtein(guess, answer) <= allowance) return { kind: 'correct', typo: true };
  }

  return { kind: 'wrong' };
}
