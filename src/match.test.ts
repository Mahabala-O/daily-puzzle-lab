import { describe, expect, it } from 'vitest';
import { fold, judge, keyFor, levenshtein, normalize } from './match.ts';
import { ROUNDS, type Round } from './rounds.ts';

const round = (id: string) => ROUNDS.find((r) => r.id === id)!;
const keys = round('keys');

describe('normalize', () => {
  it('ignores case, accents, punctuation, spacing and leading articles', () => {
    expect(normalize("  The Rubik's Cube! ")).toBe('rubikscube');
    expect(normalize('Ctrl + Z')).toBe('ctrlz');
    expect(normalize('Bashō')).toBe('basho');
    expect(normalize('a')).toBe('a');
  });
  it('drops listed prefix words before the article', () => {
    expect(normalize('break the ice', ['break'])).toBe('ice');
  });
});

describe('fold', () => {
  it('makes simple plurals match their singular', () => {
    expect(fold('keys')).toBe('key');
    expect(fold('boxes')).toBe('box');
    expect(fold('glasses')).toBe('glass');
    expect(fold('glass')).toBe('glass');
    expect(fold('bus')).toBe('bus');
  });
});

describe('levenshtein', () => {
  it('counts edits', () => {
    expect(levenshtein('kitten', 'sitting')).toBe(3);
    expect(levenshtein('', 'abc')).toBe(3);
  });
});

describe('judge', () => {
  it('finds listed answers through aliases and plurals', () => {
    expect(judge(keys, 'Pianos')).toMatchObject({ kind: 'answer', answer: { id: 'piano' } });
    expect(judge(keys, 'the Florida Keys')).toMatchObject({ kind: 'answer', answer: { id: 'florida' } });
    expect(judge(keys, 'laptop')).toMatchObject({ kind: 'answer', answer: { id: 'computer' } });
  });
  it('suggests a close spelling instead of silently accepting it', () => {
    expect(judge(keys, 'keybord')).toMatchObject({ kind: 'suggest', answer: { id: 'keyboard' } });
    expect(judge(keys, 'harpsicord')).toMatchObject({ kind: 'suggest', answer: { id: 'harpsichord' } });
  });
  it('can judge the literal text once a suggestion is turned down', () => {
    expect(judge(keys, 'keybord', { fuzzy: false }).kind).toBe('wrong');
  });
  it('does not suggest for short words or numbers', () => {
    expect(judge(keys, 'cap').kind).toBe('wrong');
    expect(judge(round('primes-under-100'), '98').kind).toBe('wrong');
  });
  it('prefers hand-written near misses', () => {
    expect(judge(keys, 'xylophone')).toEqual({ kind: 'near', reply: 'Those are bars, not keys.' });
  });
  it('uses the round rule for unlisted guesses', () => {
    expect(judge(round('palindromes'), 'Rotavator').kind).toBe('fits');
    expect(judge(round('palindromes'), 'hello', { fuzzy: false })).toEqual({ kind: 'wrong', reply: 'Backwards that\'s “olleh”.' });
    expect(judge(round('primes-under-100'), '101').kind).toBe('fits');
    expect(judge(round('primes-under-100'), '51')).toEqual({ kind: 'wrong', reply: "That's 3 × 17." });
    expect(judge(round('fibonacci'), '1597').kind).toBe('fits');
    expect(judge(round('fibonacci'), '100')).toEqual({ kind: 'wrong', reply: 'Not Fibonacci: it falls between 89 and 144.' });
    expect(judge(round('hidden-cat'), 'catharsis').kind).toBe('fits');
  });
  it('keeps spelling exact in word-play rounds', () => {
    expect(judge(round('palindromes'), 'kayaks').kind).toBe('near');
  });
  it('treats blank input as empty', () => {
    expect(judge(keys, '   ').kind).toBe('empty');
  });
});

describe('keyFor', () => {
  it('only folds plurals where the round allows it', () => {
    const plain: Round = { ...keys, plurals: false };
    expect(keyFor(keys, 'Keys')).toBe('key');
    expect(keyFor(plain, 'Keys')).toBe('keys');
  });
});
