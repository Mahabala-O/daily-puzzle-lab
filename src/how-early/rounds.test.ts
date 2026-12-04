import { describe, expect, it } from 'vitest';
import { judge, keyFor, words } from './match.ts';
import { ROUNDS, slug, type Round } from './rounds.ts';

const each = ROUNDS.map((r) => [r.id, r] as const);
const spellings = (r: Round) => r.answers.flatMap((a) => [a.label, ...(a.aliases ?? [])].map((s) => [a.id, keyFor(r, s)] as const));
const letters = (s: string) => s.toLowerCase().replace(/[^a-z]/g, '');

describe('round bank', () => {
  it('has unique round ids', () => {
    expect(new Set(ROUNDS.map((r) => r.id)).size).toBe(ROUNDS.length);
  });

  it.each(each)('%s: five clues, unique answer ids, every tier used', (_, r) => {
    expect(r.clues).toHaveLength(5);
    expect(new Set(r.answers.map((a) => a.id)).size).toBe(r.answers.length);
    for (const a of r.answers) expect(a.id).toBe(slug(a.label));
    expect(new Set(r.answers.map((a) => a.tier))).toEqual(new Set(['common', 'uncommon', 'rare']));
  });

  it.each(each)('%s: no spelling belongs to two answers', (_, r) => {
    const owner = new Map<string, string>();
    for (const [id, key] of spellings(r)) {
      expect(owner.get(key) ?? id, `"${key}" is used by ${owner.get(key)} and ${id}`).toBe(id);
      owner.set(key, id);
    }
  });

  it.each(each)('%s: every spelling is judged as its own answer', (_, r) => {
    for (const a of r.answers) {
      for (const s of [a.label, ...(a.aliases ?? [])]) expect(judge(r, s), `${s}`).toMatchObject({ kind: 'answer', answer: { id: a.id } });
    }
  });

  it.each(each)('%s: near misses are not also answers', (_, r) => {
    for (const n of r.near) for (const g of n.guesses) expect(judge(r, g).kind, g).toBe('near');
  });

  it.each(each)('%s: the first three clues name no answer', (_, r) => {
    for (const clue of r.clues.slice(0, 3)) {
      const text = ` ${words(clue).join(' ')} `;
      for (const a of r.answers) {
        for (const s of [a.label, ...(a.aliases ?? [])]) {
          const phrase = words(s).join(' ');
          expect(text.includes(` ${phrase} `), `"${clue}" names "${s}"`).toBe(false);
        }
      }
    }
  });
});

describe('answers obey their category', () => {
  const r = (id: string) => ROUNDS.find((x) => x.id === id)!;
  it('palindromes', () => {
    for (const a of r('palindromes').answers) expect(letters(a.label), a.label).toBe([...letters(a.label)].reverse().join(''));
  });
  it('semordnilaps', () => {
    for (const a of r('semordnilaps').answers) {
      const [x, y] = a.label.split(' / ').map(letters);
      expect([...x].reverse().join(''), a.label).toBe(y);
    }
  });
  it.each([['hidden-cat', 'cat'], ['silent-k', 'kn'], ['ough', 'ough']])('%s contains %s', (id, needle) => {
    for (const a of r(id).answers) expect(letters(a.label), a.label).toContain(needle);
  });
  it('primes below 100: all 25, and nothing else', () => {
    const listed = r('primes-under-100').answers.map((a) => Number(a.label)).sort((a, b) => a - b);
    const primes = Array.from({ length: 98 }, (_, i) => i + 2).filter((n) => Array.from({ length: n - 2 }, (_, i) => i + 2).every((d) => n % d));
    expect(listed).toEqual(primes);
  });
  it('double doubles: two separate doubled letters', () => {
    for (const a of r('double-doubles').answers) {
      const s = letters(a.label);
      let n = 0;
      for (let i = 0; i < s.length - 1; i++) if (s[i] === s[i + 1]) { n++; i++; }
      expect(n, a.label).toBeGreaterThanOrEqual(2);
    }
  });
  it('five vowels: every answer has all five', () => {
    for (const a of r('five-vowels').answers) for (const v of 'aeiou') expect(letters(a.label), a.label).toContain(v);
  });
  it('only Y: no other vowel', () => {
    for (const a of r('y-only').answers) {
      expect(letters(a.label), a.label).toMatch(/y/);
      expect(letters(a.label), a.label).not.toMatch(/[aeiou]/);
    }
  });
  it('Q without U', () => {
    for (const a of r('q-without-u').answers) expect(letters(a.label), a.label).toMatch(/q(?!u)/);
  });
  it('hidden numbers', () => {
    const nums = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
    for (const a of r('hidden-number').answers) expect(nums.some((n) => letters(a.label).includes(n)), a.label).toBe(true);
  });
  it('rules accept unlisted words that fit and explain ones that do not', () => {
    expect(judge(r('double-doubles'), 'bookkeeping').kind).toBe('fits');
    expect(judge(r('double-doubles'), 'apple')).toMatchObject({ kind: 'wrong', reply: expect.stringContaining('Only one') });
    expect(judge(r('five-vowels'), 'housewife')).toMatchObject({ kind: 'wrong', reply: 'Missing A.' });
    expect(judge(r('y-only'), 'glycyl').kind).toBe('fits');
    expect(judge(r('q-without-u'), 'qabalah').kind).toBe('fits');
    expect(judge(r('hidden-number'), 'abalone').kind).toBe('fits');
    expect(judge(r('latin-symbols'), 'carbon')).toMatchObject({ kind: 'wrong', reply: 'Its symbol is C. That matches.' });
  });
  it('fibonacci below 1000: all of them', () => {
    const listed = r('fibonacci').answers.map((a) => Number(a.label)).sort((a, b) => a - b);
    expect(listed).toEqual([0, 1, 2, 3, 5, 8, 13, 21, 34, 55, 89, 144, 233, 377, 610, 987]);
  });
});
